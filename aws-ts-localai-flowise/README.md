[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-localai-flowise/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-localai-flowise/README.md#gh-dark-mode-only)

# Deploy LocalAI and Flowise on AWS EKS

This example deploys LocalAI and Flowise on an Amazon EKS cluster using Pulumi in TypeScript.

> The makers of Flowise [archived the project in August 2026](https://github.com/FlowiseAI/Flowise/discussions/6727), so
> it gets no more updates. This example installs version 1.3.4 from 2023 without a login, and this version has known
> security problems. Use it only for a short test, and stop `kubectl port-forward` after the test.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

> If you run Pulumi for the first time, you will be asked to log in. Follow the instructions on the screen to
> login. You may need to create an account first, don't worry it is free.

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region eu-central-1
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Deploy the infrastructure:

    ```bash
    pulumi up
    ```

1.  Port forward the Flowise UI. First, retrieve the kubeconfig file:

    ```bash
    pulumi stack output kubeconfig --show-secrets > kubeconfig.yaml
    export KUBECONFIG=$PWD/kubeconfig.yaml
    ```

    As the program does not deploy a LoadBalancer, you need to port forward the UI to your local machine:

    ```bash
    kubectl port-forward -n flowise $(kubectl get service -n flowise -o name) 3000:3000
    ```

1.  Open http://localhost:3000 and use the model in a chat flow. LocalAI downloads the model (2.4 GB) when it starts, so
    it can take a few minutes until it answers. In the ChatLocalAI node, set the model name to
    `Phi-3-mini-4k-instruct-q4.gguf` and the base path to `http://SERVICE.local-ai/v1`. To get the name of the service,
    run this command in a second terminal:

    ```bash
    KUBECONFIG=./kubeconfig.yaml kubectl get service -n local-ai
    ```

    The default nodes are small (`t3.large`), so the model writes only a few words per second. For faster answers, set a
    larger instance type before you deploy the example:

    ```bash
    pulumi config set eksNodeInstanceType m6i.2xlarge
    ```

## Cleaning up

Once you're finished, destroy the resources and remove the stack:

```bash
pulumi destroy
pulumi stack rm
```
