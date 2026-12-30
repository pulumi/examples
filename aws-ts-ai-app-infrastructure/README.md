[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-ai-app-infrastructure/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-ai-app-infrastructure/README.md#gh-dark-mode-only)

# Serverless AI inference endpoint with Amazon Bedrock

A minimal, production-shaped starting point for a generative-AI feature: an HTTP endpoint that takes a prompt, calls an [Amazon Bedrock](https://aws.amazon.com/bedrock/) foundation model, and returns the generated text.

It provisions:

- A **Lambda function** that invokes a Bedrock model, with a public **Function URL** so you can call it over HTTPS.
- An **IAM role** scoped to least privilege - the function may call `bedrock:InvokeModel` on the configured model and nothing else.
- A **CloudWatch log group** with a retention policy for the function's logs.

The function code lives in `lambda/` and uses the AWS SDK for JavaScript's Bedrock Runtime client (bundled with the Lambda Node.js 24 runtime).

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
1. If your AWS account has never used the Bedrock model, open it in the playground of the [Bedrock console](https://console.aws.amazon.com/bedrock/home) and send it a prompt. The first call to a third-party model, such as the default one, [enables the model for the account](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html), and the function's role doesn't have the permissions for that. You may first have to submit the details of your use case.

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Set the AWS region (and optionally the model):

    ```bash
    pulumi config set aws:region us-west-2
    # Optional - defaults to us.anthropic.claude-haiku-5-5
    pulumi config set modelId us.anthropic.claude-haiku-5-5
    ```

    In most regions, Bedrock offers Claude Haiku 5.5 only through an [inference profile](https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html), which sends each request to one of several regions. The prefix of the ID must fit your region: `us.` in the United States and Canada, `ca.` in Canada only, `eu.` in Europe, `au.` in Australia, `jp.` in Japan, and `in.` in India. The prefix `global.` fits every commercial region that offers the model, but Bedrock can then process your requests in any part of the world. The [model card](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-5-5.html) lists all IDs and regions.

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Run `pulumi up` to preview and deploy:

    ```bash
    pulumi up
    ```

1.  Call the endpoint with a prompt:

    ```bash
    curl -X POST "$(pulumi stack output endpointUrl)" \
      -H "content-type: application/json" \
      -d '{"prompt":"Write one sentence about infrastructure as code."}'
    ```

    ```json
    {"text":"Infrastructure as code lets you define and manage cloud resources with the same version control, review, and automation practices you use for application code."}
    ```

## Cleaning up

To tear down the resources, run:

```bash
pulumi destroy
pulumi stack rm
```

## Summary

In this example you deployed a serverless inference endpoint on AWS: a Lambda Function URL that invokes an Amazon Bedrock foundation model with a least-privilege IAM policy. Point the `modelId` config at any Bedrock model you have access to, and swap the handler in `lambda/` to shape prompts and responses for your own application.
