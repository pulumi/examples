[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/twilio-ts-component/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/twilio-ts-component/README.md#gh-dark-mode-only)

# Twilio SMS handler

A sample for interacting with Twilio SMS. This sample includes a custom Component Resource that abstracts the tedium of interacting with API Gateway and parsing incoming messages from Twilio. This sample requires you to have a Twilio number which can handle SMS.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init twilio-test
    ```

2. Set the AWS region:

    ```bash
    pulumi config set aws:region us-west-2
    ```

3. Configure Twilio settings:

    ```bash
    pulumi config set twilio:accountSid <your account sid from https://www.twilio.com/console>
    pulumi config set --secret twilio:authToken <your auth token from https://www.twilio.com/console>
    pulumi config set phoneNumberSid <the phone number sid from https://www.twilio.com/console/phone-numbers/>
    ```

4. Install dependencies:

    ```bash
    npm install
    ```

5. Preview and deploy with `pulumi up`:

    ```bash
    pulumi up
    ```

    ```
    Previewing update (twilio-test):
    ...

    Updating (twilio-test):

         Type                                Name                             Status
     +   pulumi:pulumi:Stack                 twilio-ts-component-twilio-test  created (23s)
     +   └─ twilio:rest:IncomingPhoneNumber  twilio-example                   created (18s)
     +      ├─ aws:iam:Role                  twilio-example-sms               created (0.16s)
     +      ├─ aws:iam:RolePolicyAttachment  twilio-example-sms-58ed699a      created (0.01s)
     +      ├─ aws:lambda:Function           twilio-example-sms               created (5s)
     +      └─ aws-apigateway:index:RestAPI  twilio-example-api               created (8s)
     +         ├─ aws:apigateway:RestApi     twilio-example-api               created (0.65s)
     +         ├─ aws:apigateway:Deployment  twilio-example-api               created (0.13s)
     +         ├─ aws:lambda:Permission      twilio-example-api-5a1bf149      created (0.13s)
     +         └─ aws:apigateway:Stage       twilio-example-api               created (0.04s)

    Outputs:
        smsUrl: "https://k44yktdqf8.execute-api.us-west-2.amazonaws.com/stage/sms"

    Resources:
        + 10 created

    Duration: 25s
    ```

6. Send an SMS message to the phone number you have registered with Twilio, or make a request by hand with cURL (you may wish to pass additional data with your request, see https://www.twilio.com/docs/sms/twiml#request-parameters for the complete set of data that Twilio sends):

    ```bash
    curl -X POST -d "From=+12065555555" -d "Body=Hello!" $(pulumi stack output smsUrl)
    ```

## Cleaning up

To clean up resources, run `pulumi destroy` and answer the confirmation question at the prompt. Then remove the stack with `pulumi stack rm`.

## About the code

This example builds and uses a custom `pulumi.CustomResource` to make it easy to spin up a SMS handler on Twilio. It could be extended to support Voice as well, by adding an additional handler to `twilio.IncomingPhoneNumberArgs`.

The custom resource itself is in [`twilio.ts`](./twilio.ts) and handles the work to use `@pulumi/aws-apigateway` to create a REST endpoint with `apigateway.RestAPI`. The handler registered with API Gateway does some of the tedious work of decoding the incoming event data and then delegates to the actual handler provided to the custom resource.

In addition, at deployment time, the custom resource uses the Twilio SDK to update the SMS Handler for the provided phone number, instead of forcing you to register it by hand in the Twilio console.

Twilio can handle either responses with `text/plain` or `application/xml` Content-Types (when `application/xml` is used, Twilio treats the response as TwiML). Responses default to `application/json`, which will cause Twilio to fail to process the response, so we explicitly set the Content-Type header to `text/plain` in this example.
