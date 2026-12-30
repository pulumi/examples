// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as bodyParser from "body-parser";
import crypto = require("crypto");
import express = require("express");
import * as gcp from "@pulumi/gcp";
import * as gfirestore from "@google-cloud/firestore";
import * as gpubsub from "@google-cloud/pubsub";
import * as pulumi from "@pulumi/pulumi";
// With `import * as`, Pulumi before 3.265.0 packs Firestore in place of superagent into the function.
import superagent = require("superagent");

// A simple slack bot that, when requested, will monitor for @mentions of your name and post them to
// the channel you contacted the bot from.

const firestoreMentionUsersCollectionName = "mentionUsers";

const config = new pulumi.Config("mentionbot");

// The functions read the secrets from their environment. Thus, the secrets are not in the code of the functions, and
// Pulumi encrypts them in the state.
const environmentVariables = {
    SLACK_TOKEN: config.getSecret("slackToken"),
    SLACK_SIGNING_SECRET: config.getSecret("signingSecret"),
};

// Slack has strict requirements on how fast you must be when responding to their messages. In order
// to ensure we don't respond too slowly, all we do is enqueue messages to this topic, and then
// return immediately.
const messageTopic = new gcp.pubsub.Topic("messages");

// Shapes of the slack messages we receive.

interface SlackRequest {
    type: "url_verification" | "event_callback";
}

interface UrlVerificationRequest extends SlackRequest {
    type: "url_verification";
    challenge: string;
}

interface EventCallbackRequest extends SlackRequest {
    type: "event_callback";
    team_id: string;
    api_app_id: string;
    event: Event;
    event_id: string;
    event_time: number;
}

interface Event {
    client_msg_id: string;
    type: "message" | "app_mention";
    text: string;
    user: string;
    ts: string;
    channel: string;
    event_ts: string;
    channel_type: string;
}

type AsyncRequestHandler = (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<void>;

const asyncMiddleware = (fn: AsyncRequestHandler) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };

// Create an API endpoint that slack will use to push events to us with.
const endpoint = new gcp.cloudfunctions.HttpCallbackFunction("mentionbot", {
    runtime: "nodejs22", // the newest one for 1st gen functions: https://docs.cloud.google.com/functions/1stgendocs/runtime-support
    environmentVariables,
    callbackFactory: () => {
        const app = express();

        app.use(bodyParser.json());

        app.post("/events", asyncMiddleware(handleIncomingHttpRequest));

        return app;
    },
});

async function handleIncomingHttpRequest(req: express.Request, res: express.Response) {
    try {
        const signingSecret = process.env.SLACK_SIGNING_SECRET;
        if (!signingSecret) {
            throw new Error("mentionbot:signingSecret was not provided");
        }

        if (!isSignedBySlack(req, signingSecret)) {
            console.log("Error: Invalid signature");
            res.status(401).json({ status: "Invalid signature" });
            return;
        }

        switch (req.body.type) {
            case "url_verification":
                // url_verification is the simple message slack sends to our endpoint to
                // just make sure we're setup properly.  All we have to do is get the
                // challenge data they send us and return it untouched.
                const verificationRequest = <UrlVerificationRequest>req.body;
                const challenge = verificationRequest.challenge;
                res.status(200).json({ challenge });
                return;

            case "event_callback":
                const eventRequest = <EventCallbackRequest>req.body;

                if (!process.env.SLACK_TOKEN) {
                    throw new Error("mentionbot:slackToken was not provided");
                }

                await onEventCallback(eventRequest);
                break;

            default:
                console.log("Unknown event type: " + req.body.type);
                break;
        }
    } catch (err) {
        console.log("Error: " + (err instanceof Error ? err.message : err));
        // Fall through. Even in the event of an error, we want to return '200' so that slack
        // doesn't just repeat the message, causing the same error.
    }

    // Always return success so that Slack doesn't just immediately resend this message to us.
    res.status(200).end();
}

// Slack signs each request with the signing secret of the app.  Check the signature as described in
// https://docs.slack.dev/authentication/verifying-requests-from-slack/
function isSignedBySlack(req: express.Request, secret: string) {
    const timestamp = req.header("X-Slack-Request-Timestamp");
    const signature = req.header("X-Slack-Signature");
    // Cloud Functions parses the body, and keeps the bytes that Slack signed in `rawBody`.
    const body: Buffer | undefined = (<any>req).rawBody;
    if (!timestamp || !signature || !body) {
        return false;
    }

    // Do not accept old requests: somebody could have recorded them to send them again.
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 5 * 60) {
        return false;
    }

    const digest = crypto.createHmac("sha256", secret).update(`v0:${timestamp}:`).update(body).digest("hex");
    const expected = Buffer.from(`v0=${digest}`);
    const actual = Buffer.from(signature);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function onEventCallback(request: EventCallbackRequest) {
    const event = request.event;
    if (!event) {
        // No event in request, not processing any further.
        return;
    }

    // Just enqueue the request to our topic and return immediately.  We have a strict time limit from
    // slack and they will resend messages if we don't get back to them ASAP.
    const pubSub: gpubsub.PubSub = new gpubsub.PubSub();
    const topic = pubSub.topic(messageTopic.name.get());
    await topic.publishMessage({ data: Buffer.from(JSON.stringify(request)) });
}

// Hook up a cloud-function that will then process the topic when possible.
messageTopic.onMessagePublished("processTopicMessage", {
    runtime: "nodejs22",
    environmentVariables,
    callback: async (data) => {
        try {
            const request = <EventCallbackRequest>JSON.parse(Buffer.from(data.data, "base64").toString());

            switch (request.event.type) {
                case "message":
                    return await onMessageEventCallback(request);
                case "app_mention":
                    return await onAppMentionEventCallback(request);
                default:
                    console.log("Unknown event type: " + request.event.type);
            }
        } catch (err) {
            console.log("Error: " + (err instanceof Error ? (err.stack || err.message) : err));
        }
    },
});

// Called when we hear about a message posted to slack.
async function onMessageEventCallback(request: EventCallbackRequest) {
    const event = request.event;
    if (!event.text) {
        // No text for the message, so nothing to do.
        return;
    }

    // Look to see if there are any @mentions.
    const matches = event.text.match(/<@[A-Z0-9]+>/gi);
    if (!matches || matches.length === 0) {
        // No @mentions in the message, so nothing to do.
        return;
    }

    const firestore = new gfirestore.Firestore();

    // There might be multiple @mentions to the same person in the same message.
    // So make into a set to make things unique.
    for (const match of new Set(matches)) {
        // Now, notify each unique user they got a message.
        await processMatch(match);
    }

    return;

    async function processMatch(match: string) {
        const id = match.substring("@<".length, match.length - ">".length);

        const doc = await firestore.collection(firestoreMentionUsersCollectionName).doc(id);
        if (!doc) {
            // No subscription found for this user.
            return;
        }

        const snapshot = await doc.get();
        if (!snapshot) {
            return;
        }

        const snapshotData = snapshot.data();
        if (!snapshotData) {
            return;
        }

        const permaLink = await getPermalink(event.channel, event.event_ts);
        const text = `New mention at: ${permaLink}`;

        await sendChannelMessage(snapshotData.channel, text);
    }
}

async function sendChannelMessage(channel: string, text: string) {
    await superagent.post("https://slack.com/api/chat.postMessage")
        .set("Authorization", `Bearer ${process.env.SLACK_TOKEN}`)
        .send({ channel, text });
}

async function getPermalink(channel: string, timestamp: string) {
    const result = await superagent.get("https://slack.com/api/chat.getPermalink")
        .set("Authorization", `Bearer ${process.env.SLACK_TOKEN}`)
        .query({ channel, message_ts: timestamp });
    return JSON.parse(result.text).permalink;
}

async function onAppMentionEventCallback(request: EventCallbackRequest) {
    // Got an app_mention to @mentionbot.
    const event = request.event;
    const promise = event.text.toLowerCase().indexOf("unsubscribe") >= 0
        ? unsubscribeFromMentions(event)
        : subscribeToMentions(event);

    return await promise;
}

async function unsubscribeFromMentions(event: Event) {
    const firestore = new gfirestore.Firestore();

    // User is unsubscribing.  Remove them from subscription table.
    const doc = firestore.collection(firestoreMentionUsersCollectionName).doc(event.user);
    if (doc) {
        await doc.delete();
    }

    const text = `Hi <@${event.user}>.  You've been unsubscribed from @ mentions. Mention me again to resubscribe.`;
    await sendChannelMessage(event.channel, text);
}

async function subscribeToMentions(event: Event) {
    const firestore = new gfirestore.Firestore();

    // User is subscribing.  Add them from subscription table.
    await firestore.collection(firestoreMentionUsersCollectionName).doc(event.user).set({
        channel: event.channel,
    });

    const text = `Hi <@${event.user}>.  You've been subscribed to @ mentions. Send me an message containing 'unsubscribe' to stop receiving these notifications.`;
    await sendChannelMessage(event.channel, text);
}

export const url = endpoint.httpsTriggerUrl;
