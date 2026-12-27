[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-apigatewayv2-http-api-quickcreate/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-apigatewayv2-http-api-quickcreate/README.md#gh-dark-mode-only)

# AWS API Gateway V2 HTTP API quickstart

Set up a simple HTTP API using AWS API Gateway V2. The API executes a simple Lambda function found in `/app/index.js`.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Python](https://www.pulumi.com/docs/intro/languages/python/)
4. [Install version 2 of the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## Deploying the example

Note: some values in this example will be different from run to run. These values are indicated with `***`.

1.  Create a new stack:

    ```bash
    pulumi stack init http-api
    ```

1.  Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-east-2
    ```

1.  Install dependencies:

    ```bash
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    ```

1.  Run `pulumi up` to preview and deploy changes:

    ```bash
    pulumi up
    ```

    ```
    Previewing update (http-api)
    ...

    Updating (http-api)

        Type                             Name                                     Status
    +   pulumi:pulumi:Stack              aws-py-apigatewayv2-quickstart-http-api  created
    +   ├─ aws:iam:Role                  lambdaRole                               created
    +   ├─ aws:lambda:Function           lambdaFunction                           created
    +   ├─ aws:iam:RolePolicyAttachment  lambdaRoleAttachment                     created
    +   ├─ aws:apigatewayv2:Api          httpApiGateway                           created
    +   └─ aws:lambda:Permission         lambdapermission                         created

    Outputs:
        endpoint     : "https://***.execute-api.us-east-2.amazonaws.com"
        function_name: "lambdaFunction-***"

    Resources:
        + 6 created

    Duration: 22s
    ```

1.  View the endpoint URL and curl a few routes:

    ```bash
    pulumi stack output
    ```

    ```
    Current stack outputs (2):
        OUTPUT            VALUE
        endpoint          https://***.execute-api.us-east-2.amazonaws.com
        function_name     lambdaFunction-***
    ```

    ```bash
    curl $(pulumi stack output endpoint)
    ```

    ```
    Hello, Pulumi!
    ```

1.  To view the runtime logs of the Lambda function, use the `aws logs tail` command. To get a log stream, add `--follow`.

    ```bash
    aws logs tail "/aws/lambda/$(pulumi stack output function_name)" --region $(pulumi config get aws:region)
    ```

1.  At this point, you have a running HTTP API. Feel free to modify your program, and run `pulumi up` to redeploy changes. The Pulumi CLI automatically detects what has changed and makes the minimal edits necessary to accomplish these changes. This could be altering the function used by the Lambda, or anything else you'd like!

## Cleaning up

1.  Run `pulumi destroy` to tear down all resources.

1.  To delete the stack itself, run `pulumi stack rm`. Note that this command deletes all deployment history from the Pulumi console.
