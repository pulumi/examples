// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as apigateway from "@pulumi/aws-apigateway";
import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { IncomingWebhook, IncomingWebhookSendArguments } from "@slack/webhook";
import { createHmac, timingSafeEqual } from "crypto";
import { formatSlackMessage } from "./util";

const config = new pulumi.Config();

const stackConfig = {
    slackChannel: config.require("slackChannel"),
};

// The function reads the secrets from its environment. Thus, the secrets are not in the code of the function, and
// Pulumi encrypts them in the state.
const sharedSecret = config.getSecret("sharedSecret");
const environment = {
    variables: {
        // Webhook secret used to authenticate messages. Must match the value on the
        // webhook's settings.
        ...(sharedSecret && { SHARED_SECRET: sharedSecret }),

        SLACK_WEBHOOK: config.requireSecret("slackWebhook"),
    },
};

// Returns the value of a header. API Gateway does not change the case of the header names.
function getHeader(req: APIGatewayProxyEvent, name: string): string {
    const headers = req.headers || {};
    return headers[Object.keys(headers).find(h => h.toLowerCase() === name) || ""] || "";
}

// Just logs information from an incoming webhook request.
function logRequest(req: APIGatewayProxyEvent) {
    const webhookID = getHeader(req, "pulumi-webhook-id");
    const webhookKind = getHeader(req, "pulumi-webhook-kind");
    console.log(`Received webhook from Pulumi ${webhookID} [${webhookKind}]`);
}

// Webhooks can optionally be configured with a shared secret, so that webhook handlers like this app can authenticate
// message integrity. Rejects any incoming requests that don't have a valid "pulumi-webhook-signature" header.
function authenticateRequest(req: APIGatewayProxyEvent): APIGatewayProxyResult | undefined {
    const sharedSecret = process.env.SHARED_SECRET;
    if (!sharedSecret) {
        return undefined;
    }

    const webhookSig = getHeader(req, "pulumi-webhook-signature");
    if (!webhookSig) {
        console.log("The request does not have a signature.");
        return { statusCode: 400, body: "Unable to authenticate message: No signature" };
    }

    const payload = Buffer.from(req.body!.toString(), req.isBase64Encoded ? "base64" : "utf8");
    const hmacAlg = createHmac("sha256", sharedSecret);
    const hmac = hmacAlg.update(payload).digest("hex");

    // timingSafeEqual stops with an error if the lengths are different.
    const expected = Buffer.from(hmac);
    const actual = Buffer.from(webhookSig);
    const result = actual.length === expected.length && timingSafeEqual(actual, expected);
    if (!result) {
        console.log("Mismatch between expected signature and HMAC.");
        return { statusCode: 400, body: "Unable to authenticate message: Mismatch between signature and HMAC" };
    }

    return undefined;
}

const webhookHandler = new apigateway.RestAPI("pulumi-webhook-handler", {
    binaryMediaTypes: ["application/json"],
    routes: [{
        path: "/",
        method: "GET",
        eventHandler: new aws.lambda.CallbackFunction("pulumi-webhook-handler-get", {
            runtime: aws.lambda.Runtime.NodeJS24dX,
            callback: async () => ({
                statusCode: 200,
                body: "🍹 Pulumi Webhook Responder🍹\n",
            }),
        }),
    }, {
        path: "/",
        method: "POST",
        eventHandler: new aws.lambda.CallbackFunction("pulumi-webhook-handler-post", {
            runtime: aws.lambda.Runtime.NodeJS24dX,
            environment,
            callback: async (req: APIGatewayProxyEvent) => {
                logRequest(req);
                const authenticateResult = authenticateRequest(req);
                if (authenticateResult) {
                    return authenticateResult;
                }

                const webhookKind = getHeader(req, "pulumi-webhook-kind");
                const bytes = req.body!.toString();
                const payload = Buffer.from(bytes, "base64").toString();
                const parsedPayload = JSON.parse(payload);
                const prettyPrintedPayload = JSON.stringify(parsedPayload, null, 2);

                const webhook = new IncomingWebhook(process.env.SLACK_WEBHOOK!);

                const fallbackText = `Pulumi Cloud Webhook (\`${webhookKind}\`)\n` + "```\n" + prettyPrintedPayload + "```\n";
                const messageArgs: IncomingWebhookSendArguments = {
                    channel: stackConfig.slackChannel,
                    text: fallbackText,
                };

                // Format the Slack message based on the kind of webhook received.
                const formattedMessageArgs = formatSlackMessage(webhookKind, parsedPayload, messageArgs);

                try {
                    await webhook.send(formattedMessageArgs);
                } catch (error) {
                    // The error object contains the address of the webhook, which is a secret. Keep only its message.
                    throw new Error((error as Error).message);
                }
                return { statusCode: 200, body: `posted to Slack channel ${stackConfig.slackChannel}\n` };
            },
        }),
    }],
});

export const url = webhookHandler.url;
