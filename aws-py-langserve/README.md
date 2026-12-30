[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-langserve/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-langserve/README.md#gh-dark-mode-only)

# AWS Python LangServe example

This example demonstrates how to deploy a simple LangServe app using Pulumi in Python.

> [!NOTE]
> LangChain stopped the development of [LangServe](https://github.com/langchain-ai/langserve). It deprecated the library on November 18, 2024, and archived the repository on May 5, 2026.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/install/)
2. [Configure AWS credentials](https://www.pulumi.com/registry/packages/aws/installation-configuration/)
3. [Install Python](https://www.pulumi.com/docs/iac/languages-sdks/python/)
4. [Install Docker](https://docs.docker.com/get-docker/)
5. [Install the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1. Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-east-2
    ```

1. Set your OpenAI API key:

    ```bash
    pulumi config set open-api-key --secret
    ```

1. Install dependencies:

    ```bash
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    ```

1. Deploy the stack:

    ```bash
    pulumi up
    ```

    This command will show you a preview of the resources that will be created. After reviewing the changes, you will be prompted to continue. Once confirmed, Pulumi will deploy your LangServe app to AWS.

    The whole deployment process will take a couple of minutes. Once it's done, you will see the URL of your LangServe app in the output.

    ```
    Outputs:
        url: "http://<dns>.elb.amazonaws.com"

    Resources:
        + 31 created
    ```

    You can now access the LangServe playground by adding `/openai/playground` to the URL you got from the output.

    The app has no login. Each person who knows the URL can send questions, and OpenAI charges your account.

    > [!NOTE]
    > It may take a few minutes for the load balancer to be ready to accept requests. If you see a 503 error, wait a few minutes and try again.

## Cleaning up

To clean up the resources created by this example, run the following commands. You will be prompted to confirm the deletion of the resources.

```bash
pulumi destroy
pulumi stack rm
```
