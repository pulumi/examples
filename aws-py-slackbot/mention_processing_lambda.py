import urllib3
import hashlib
import hmac
import json
import os
import re
import time
import boto3

###################################################
#
# Lambda function to handle slack webhooks
#
###################################################
slack_token = os.environ["SLACK_TOKEN"]
signing_secret = os.environ["SLACK_SIGNING_SECRET"]
subscriptions_table_name = os.environ["SUBSCRIPTIONS_TABLE_NAME"]


########
# Route slack requests
#  - Verification of the signature
#  - Initial verification of the endpoint
#  - Event callback
########
def webhook_handler(event, context):
    try:
        if not slack_token:
            raise Exception("mentionbot:slackToken was not provided")
        if not signing_secret:
            raise Exception("mentionbot:signingSecret was not provided")
        if not subscriptions_table_name:
            raise Exception("mentionbot:subscriptions_table_name was not provided")

        if not is_signed_by_slack(event["headers"], event["body"]):
            print("Error: Invalid signature")

            return {"statusCode": 401, "body": "Invalid signature"}

        request = json.loads(event["body"])

        print("Parsed request...")
        print(request)
        if request["type"] == "url_verification":
            # url_verification is the simple message slack sends to our endpoint to
            # just make sure we're setup properly.  All we have to do is get the
            # challenge data they send us and return it untouched.
            challenge = request["challenge"]

            return {"statusCode": 200, "body": json.dumps({"challenge": challenge})}

        elif request["type"] == "event_callback":
            on_event_callback(request)

            return {"statusCode": 200, "body": json.dumps({"challenge": challenge})}
        else:
            print("Unknown event type: " + request.type)
    except Exception as err:
        print("Error processing this request")
        print(err)
        print(event)
        # Fall through. Even in the event of an error, we want to return '200' so that slack
        # doesn't just repeat the message, causing the same error.

        # Always return success so that Slack doesn't just immediately resend this message to us.
        return {"statusCode": 200, "body": err}


#####
# Slack signs each request with the signing secret of the app. Check the signature as described in
# https://docs.slack.dev/authentication/verifying-requests-from-slack/
#####
def is_signed_by_slack(headers, body):
    # The names of HTTP headers are not case-sensitive.
    headers = {name.lower(): value for name, value in headers.items()}
    timestamp = headers.get("x-slack-request-timestamp", "")
    signature = headers.get("x-slack-signature", "")

    # Do not accept old requests: somebody could have recorded them to send them again.
    if not timestamp.isdecimal() or abs(time.time() - int(timestamp)) > 5 * 60:
        return False

    message = "v0:" + timestamp + ":" + body
    digest = hmac.new(signing_secret.encode(), message.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(("v0=" + digest).encode(), signature.encode())


#####
# Process a slack event
#####
def on_event_callback(request):
    print("request event")
    print(request["event"])
    event = request["event"]

    if "message" == event["type"]:
        print("event_type: message")
        on_message_event_callback(event)
    elif "app_mention" == event["type"]:
        print("event_type: app_mention")
        on_app_mention_event_callback(event)
    else:
        print("Unknown event type: " + event["type"])


####
# Notify the user that they have been mentioned
####
def process_match(event, match):
    print("getting " + match + " from subscriptions table.")
    client = boto3.client("dynamodb")
    resp = client.get_item(TableName=subscriptions_table_name, Key={"id": {"S": match}})

    print("Get match response")
    print(resp)

    if not resp:
        return

    # print('Printing item')
    # print(resp["Item"])

    perma_link = get_permalink(channel=event["channel"], timestamp=event["event_ts"])

    print("perma_link")
    print(perma_link)

    message = "New mention at " + perma_link
    send_channel_message(resp["Item"]["channel"], message)


######
# Check whether the user is mentioned. If they are mentioned, process the mention
######
def on_message_event_callback(event):
    if not event["text"]:
        print("No text in message.")
        # No text for the message, so nothing to do.
        return

    print(event["text"])
    # find all values that match the shape <@ **** >
    search = re.compile(r"<@(.*?)>")
    matches = search.findall(event["text"])

    if not matches:
        print("No matches found")
        # No @mentions in the message, so nothing to do.
        return

    # There might be multiple @mentions to the same person in the same message.
    # So make into a set to make things unique.
    for match in list(set(matches)):
        print("Process match " + match)
        process_match(event=event, match=match)


####
# Post a message to the slack channel
####
def send_channel_message(channel, text):
    message = {"channel": channel, "text": text}

    print("Sending channel message")
    print(message)

    r = urllib3.PoolManager().request(
        "POST",
        "https://slack.com/api/chat.postMessage",
        body=json.dumps(message),
        headers={
            "Authorization": "Bearer " + slack_token,
            "Content-Type": "application/json",
        },
    )

    resp = json.loads(r.data)
    print("Send message response")
    print(resp)


######
# Get permanent link to the message
######
def get_permalink(channel, timestamp):
    print("Getting permalink")

    url = "https://slack.com/api/chat.getPermalink?channel=" + channel + "&message_ts=" + timestamp

    print(url)

    r = urllib3.PoolManager().request(
        "GET",
        "https://slack.com/api/chat.getPermalink?channel=" + channel + "&message_ts=" + timestamp,
        headers={"Authorization": "Bearer " + slack_token},
    )

    print("After get permalink ")
    print("request ", r.status)
    resp = json.loads(r.data)
    print("permalink response", resp)
    return resp["permalink"]


def on_app_mention_event_callback(event):
    if "unsubscribe" in event["text"].lower():
        print("Unsubscribing user")
        unsubscribe_from_mentions(event)
    else:
        print("Subscribing user")
        subscribe_to_mentions(event)


####
# Unsubscribe user by deleting record from dynamo table
####
def unsubscribe_from_mentions(event):
    client = boto3.client("dynamodb")
    client.delete_item(TableName=subscriptions_table_name, Key={"id": {"S": event["user"]}})
    text = (
        "Hi <@"
        + event["user"]
        + ">. You've been unsubscribed from @ mentions. Mention me again to resubscribe."
    )
    send_channel_message(event["channel"], text)


####
# Subscribe user by adding record to dynamo table
####
def subscribe_to_mentions(event):
    channel = event["channel"]
    print(channel)
    dynamodb_client = boto3.client("dynamodb")
    dynamodb_client.put_item(
        TableName=subscriptions_table_name,
        Item={
            "id": {
                "S": event["user"],
            },
            "channel": {"S": event["channel"]},
        },
    )
    text = (
        "Hi <@"
        + event["user"]
        + ">. You've been subscribed to @ mentions. Send me a message containing 'unsubscribe' to stop receiving those notifications."
    )

    print(text)
    send_channel_message(event["channel"], text)
