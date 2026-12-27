[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-apigateway-lambda-serverless/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-apigateway-lambda-serverless/README.md#gh-dark-mode-only)

# Lambda-backed REST API

A simple API demonstrating an integration between AWS API Gateway (REST) and AWS Lambda.

This example provides API endpoints which are executed by lambda using TypeScript and AWS.

This sample uses the following AWS products:

- [Amazon API Gateway](https://aws.amazon.com/api-gateway/) is used as an API proxy
- [AWS Lambda](https://aws.amazon.com/lambda/) is used to process API events by executing typescript/javascript code

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install version 2 of the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init aws-ts-apigateway-lambda-serverless
    ```

1.  Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-east-2
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

    ```
    Updating (aws-ts-apigateway-lambda-serverless)

    View Live: https://app.pulumi.com/***/aws-ts-apigateway-lambda-serverless/aws-ts-apigateway-lambda-serverless/updates/1

        Type                                Name                                                                     Status
    +   pulumi:pulumi:Stack                 aws-ts-apigateway-lambda-serverless-aws-ts-apigateway-lambda-serverless  created
    +   └─ aws:apigateway:x:API             hello-world                                                              created
    +      ├─ aws:iam:Role                  hello-world40ecbb97                                                      created
    +      ├─ aws:iam:Policy                hello-world2bb21f83-LambdaFullAccess                                     created
    +      ├─ aws:iam:Role                  hello-world2bb21f83                                                      created
    +      ├─ aws:iam:Role                  hello-world4fcc7b60                                                      created
    +      ├─ aws:iam:Policy                hello-world40ecbb97-LambdaFullAccess                                     created
    +      ├─ aws:iam:Policy                hello-world4fcc7b60-LambdaFullAccess                                     created
    +      ├─ aws:lambda:Function           hello-world40ecbb97                                                      created
    +      ├─ aws:lambda:Function           hello-world2bb21f83                                                      created
    +      ├─ aws:iam:RolePolicyAttachment  hello-world2bb21f83-lambdaFullAccessCopyAttachment                       created
    +      ├─ aws:iam:RolePolicyAttachment  hello-world40ecbb97-lambdaFullAccessCopyAttachment                       created
    +      ├─ aws:lambda:Function           hello-world4fcc7b60                                                      created
    +      ├─ aws:iam:RolePolicyAttachment  hello-world4fcc7b60-lambdaFullAccessCopyAttachment                       created
    +      ├─ aws:apigateway:RestApi        hello-world                                                              created
    +      ├─ aws:apigateway:Deployment     hello-world                                                              created
    +      ├─ aws:lambda:Permission         hello-world-29d762f7                                                     created
    +      ├─ aws:lambda:Permission         hello-world-86405973                                                     created
    +      ├─ aws:lambda:Permission         hello-world-d21e9c98                                                     created
    +      └─ aws:apigateway:Stage          hello-world                                                              created

    Outputs:
        deleteHandlerName: "delete-handler-***"
        endpointUrl      : "https://***.execute-api.us-east-2.amazonaws.com/stage/"
        getHandlerName   : "get-handler-***"
        postHandlerName  : "post-handler-***"

    Resources:
        + 20 created

    Duration: 36s
    ```

1.  Send a request to the API:

    ```bash
    curl "$(pulumi stack output endpointUrl)hello"
    ```

    ```
    {"route":"hello","affirmation":"Nice job, you've done it! :D","requestBodyEcho":null}
    ```

1.  To view the runtime logs of the Lambda function that handles the `GET` requests, use the `aws logs tail` command. To get a log stream, add `--follow`. For the `POST` and `DELETE` requests, use the outputs `postHandlerName` and `deleteHandlerName`.

    ```bash
    aws logs tail "/aws/lambda/$(pulumi stack output getHandlerName)" --region $(pulumi config get aws:region)
    ```

## Cleaning up

1.  Run `pulumi destroy` to tear down all resources.

2.  To delete the stack itself, run `pulumi stack rm`. Note that this command deletes all deployment history from the Pulumi console.

## Summary

In this tutorial, you built a lambda-backed API on AWS using API Gateway, lambda functions, and Pulumi. This serverless solution is highly scaleable, resilient, and stateless.

## Next steps

- [Create a frontend to interact with this api](https://www.pulumi.com/docs/tutorials/aws/s3-website/)
