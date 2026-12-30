[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-apigateway/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-apigateway/README.md#gh-dark-mode-only)

# Serverless REST API

A simple REST API that counts the number of times a route has been hit. For a detailed walkthrough of this example, see the article [Create a Serverless REST API](https://www.pulumi.com/docs/tutorials/aws/rest-api/).

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install version 2 of the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## Deploying the example

Note: some values in this example will be different from run to run.  These values are indicated
with `***`.

1.  Create a new stack:

    ```bash
    pulumi stack init count-api-testing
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
    Previewing update of stack 'count-api-testing'
    ...

    Updating (count-api-testing):

         Type                             Name                                 Status      Info
     +   pulumi:pulumi:Stack              aws-ts-apigateway-count-api-testing  created
     +   ├─ aws:dynamodb:Table            counterTable                         created
     +   ├─ aws:iam:Role                  GET                                  created
     +   ├─ aws:iam:RolePolicyAttachment  GET-58ed699a                         created
     +   ├─ aws:iam:RolePolicy            tableAccess                          created
     +   ├─ aws:lambda:Function           GET                                  created
     +   └─ aws-apigateway:index:RestAPI  hello-world                          created
     +      ├─ aws:apigateway:RestApi     hello-world                          created
     +      ├─ aws:apigateway:Deployment  hello-world                          created     1 warning
     +      ├─ aws:lambda:Permission      hello-world-86405973                 created
     +      └─ aws:apigateway:Stage       hello-world                          created

    Outputs:
        endpoint    : "https://***execute-api.us-east-2.amazonaws.com/stage/"
        functionName: "GET-***"

    Resources:
        + 11 created

    Duration: 24s
    ```

1.  View the endpoint URL and curl a few routes:

    ```bash
    pulumi stack output
    curl $(pulumi stack output endpoint)/hello
    curl $(pulumi stack output endpoint)/hello
    curl $(pulumi stack output endpoint)/woohoo
    ```

    ```
    Current stack outputs (2):
        OUTPUT            VALUE
        endpoint          https://***.us-east-2.amazonaws.com/stage/
        functionName      GET-***

    {"route":"hello","count":1}
    {"route":"hello","count":2}
    {"route":"woohoo","count":1}
    ```

1.  To view the runtime logs of the Lambda function, use the `aws logs tail` command. To get a log stream, add `--follow`.

    ```bash
    aws logs tail "/aws/lambda/$(pulumi stack output functionName)" --region $(pulumi config get aws:region)
    ```

## Cleaning up

1.  Run `pulumi destroy` to tear down all resources.

1.  To delete the stack itself, run `pulumi stack rm`. Note that this command deletes all deployment history from the Pulumi console.
