[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-langserve/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-py-langserve/README.md#gh-dark-mode-only)

# AWS Python LangChain example

This example demonstrates how to deploy a simple LangChain app using Pulumi in Python. The app uses [FastAPI](https://fastapi.tiangolo.com/) to serve an OpenAI model over HTTP. You can change the model in `app/server.py`.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Python](https://www.pulumi.com/docs/intro/languages/python/)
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

    This command will show you a preview of the resources that will be created. After reviewing the changes, you will be prompted to continue. Once confirmed, Pulumi will deploy your LangChain app to AWS.

    The whole deployment process will take a couple of minutes. Once it's done, you will see the URL of your LangChain app in the output.

    ```
    Outputs:
        url: "http://<dns>.elb.amazonaws.com"

    Resources:
        + 31 created
    ```

    You can now ask the model a question:

    ```bash
    curl "$(pulumi stack output url)/openai/invoke" \
        -H "Content-Type: application/json" \
        -d '{"input": "What is Pulumi?"}'
    ```

    To try it in the browser instead, add `/docs` to the URL you got from the output.

    > [!NOTE]
    > It may take a few minutes for the load balancer to be ready to accept requests. If you see a 503 error, wait a few minutes and try again.

## Cleaning up

To clean up the resources created by this example, run the following commands. You will be prompted to confirm the deletion of the resources.

```bash
pulumi destroy
pulumi stack rm
```
