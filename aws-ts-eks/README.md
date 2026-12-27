[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-eks/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-eks/README.md#gh-dark-mode-only)

# Amazon EKS cluster

This example deploys an EKS Kubernetes cluster with an EBS-backed StorageClass.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install `aws-iam-authenticator`](https://docs.aws.amazon.com/eks/latest/userguide/install-aws-iam-authenticator.html)

## Deploying the example

After cloning this repo, from this working directory, run these commands:

1. Install the required Node.js packages:

    ```bash
    npm install
    ```

1. Create a new stack, which is an isolated deployment target for this example:

    ```bash
    pulumi stack init
    ```

1. Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-west-2
    ```

   We recommend using `us-west-2` to host your EKS cluster as other regions (notably `us-east-1`) may have capacity
   issues that prevent EKS clusters from creating:

    ```
    Diagnostics:
      aws:eks:Cluster: eksCluster
        error: Plan apply failed: creating urn:pulumi:aws-ts-eks-example::aws-ts-eks::EKSCluster$aws:eks/cluster:Cluster::eksCluster: error creating EKS Cluster (eksCluster-233c968): UnsupportedAvailabilityZoneException: Cannot create cluster 'eksCluster-233c968' because us-east-1a, the targeted availability zone, does not currently have sufficient capacity to support the cluster. Retry and choose from these availability zones: us-east-1b, us-east-1c, us-east-1d
            status code: 400, request id: 9f031e89-a0b0-11e8-96f8-534c1d26a353
    ```

    We are tracking enabling the creation of VPCs limited to specific AZs to unblock this in `us-east-1`: pulumi/pulumi-awsx#32

1. Stand up the EKS cluster:

    ```bash
    pulumi up
    ```

1. After 10-15 minutes, your cluster will be ready, and the kubeconfig JSON you'll use to connect to the cluster will
   be available as an output. You can save this kubeconfig to a file like so:

    ```bash
    pulumi stack output kubeconfig --show-secrets >kubeconfig.json
    ```

    Once you have this file in hand, you can interact with your new cluster as usual via `kubectl`:

    ```bash
    KUBECONFIG=./kubeconfig.json kubectl get nodes
    ```

1. From there, feel free to experiment. Make edits and run `pulumi up` to incrementally update your stack.
   For example, in order to deploy a Helm chart into your cluster, run `npm install @pulumi/kubernetes`, add a `Chart`
   resource that targets the EKS cluster to `index.ts`, and run `pulumi up`. The Kubernetes provider renders the chart
   itself, so you don't need to install Helm.

    ```typescript
    import * as k8s from "@pulumi/kubernetes";

    // ... existing code here ...

    const podinfo = new k8s.helm.v4.Chart("podinfo", {
        chart: "podinfo",
        version: "7.1.0",
        repositoryOpts: {
            repo: "https://stefanprodan.github.io/podinfo",
        },
        values: {
            // Expose the podinfo web app via a load balancer.
            service: {
                type: "LoadBalancer",
                externalPort: 80,
            },
        },
    }, { provider: cluster.provider });
    ```

    Once the chart has been deployed, you can find its public, load-balanced endpoint in the `EXTERNAL-IP` column of the
    service:

    ```bash
    KUBECONFIG=./kubeconfig.json kubectl get service podinfo
    ```

    The web app podinfo has no login, and each visitor can stop it or store files in it. Remove the chart after your test.

## Cleaning up

Once you've finished experimenting, tear down your stack's resources by destroying and removing it:

```bash
pulumi destroy
pulumi stack rm
```
