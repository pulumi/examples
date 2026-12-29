[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-ts-aks-keda/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-ts-aks-keda/README.md#gh-dark-mode-only)

# Azure Kubernetes Service (AKS) cluster and Azure Functions with KEDA

This example demonstrates creating an Azure Kubernetes Service (AKS) Cluster, and deploying an Azure Function App with Kubernetes-based Event Driven Autoscaling (KEDA) into it, all in one Pulumi program. Please see <https://docs.microsoft.com/en-us/azure/aks/> for more information about AKS and <https://docs.microsoft.com/en-us/azure/azure-functions/functions-kubernetes-keda> for more information about KEDA.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Azure credentials](https://www.pulumi.com/docs/intro/cloud-providers/azure/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1. Create a new stack, which is an isolated deployment target for this example:

    ```bash
    pulumi stack init
    ```

1. Set the Azure region to deploy to:

    ```bash
    pulumi config set azure:location <value>
    pulumi config set azure:subscriptionId <YOUR_SUBSCRIPTION_ID>
    ```

1. Install dependencies:

    ```bash
    npm install
    ```

1. Deploy everything with the `pulumi up` command. This provisions all the Azure resources necessary, including an Active Directory service principal, AKS cluster, and then deploys the KEDA Helm chart, and an Azure Function managed by KEDA, all in a single gesture:

    > **Note**: Due to a propagation delay in Entra ID, the Service Principal created for the cluster may not be available the moment
    > the cluster is provisioned. If you get a "Service Principal not found" error, run `pulumi up` again and it should complete successfully.

    ```bash
    pulumi up
    ```

1. After a couple minutes, your cluster and Azure Function app will be ready. Four output variables will be printed, reflecting your cluster name (`clusterName`), Kubernetes config (`kubeConfig`), Storage Account name (`storageAccountName`), and storage queue name (`queueName`).

   Using these output variables, you may configure your `kubectl` client using the `kubeConfig` configuration:

   ```bash
   pulumi stack output kubeConfig --show-secrets > kubeconfig.yaml
   KUBECONFIG=./kubeconfig.yaml kubectl get deployment
   ```

   ```
   NAME                              READY   UP-TO-DATE   AVAILABLE   AGE
   keda-admission-webhooks           1/1     1            1           2m35s
   keda-operator                     1/1     1            1           2m35s
   keda-operator-metrics-apiserver   1/1     1            1           2m35s
   queue-handler-50f463be            0/0     0            0           35s
   ```

   Now, go ahead an enqueue a new message to the storage queue. You may use a tool like [Microsoft Azure Storage Explorer](https://azure.microsoft.com/en-us/features/storage-explorer/) to navigate to the queue and add a new message.

   Wait for a minute and then query the deployments again:

   ```bash
   KUBECONFIG=./kubeconfig.yaml kubectl get deployment
   ```

   ```
   NAME                              READY   UP-TO-DATE   AVAILABLE   AGE
   keda-admission-webhooks           1/1     1            1           4m56s
   keda-operator                     1/1     1            1           4m56s
   keda-operator-metrics-apiserver   1/1     1            1           4m56s
   queue-handler-50f463be            1/1     1            1           2m56s
   ```

   Note that the `queue-handler` deployment got 1 instance ready. Looking at the pods:

   ```bash
   KUBECONFIG=./kubeconfig.yaml kubectl get pod
   ```

   ```
   NAME                                               READY   STATUS    RESTARTS        AGE
   keda-admission-webhooks-6687b4cb9b-n7tjz           1/1     Running   0               5m2s
   keda-operator-59fb59f445-sfvpc                     1/1     Running   1 (4m47s ago)   5m2s
   keda-operator-metrics-apiserver-64d6f8c4cb-5s6rf   1/1     Running   0               5m2s
   queue-handler-50f463be-86cf7cc6cd-b57mz            1/1     Running   0               19s
   ```

   There's now a pod processing queue messages. The message should be gone from the storage queue at this point. Query the logs of the pod:

   ```bash
   KUBECONFIG=./kubeconfig.yaml kubectl logs queue-handler-50f463be-86cf7cc6cd-b57mz
   ```

   ```
   ...
   info: Function.queue.User[0]
         C# Queue trigger function processed: Test Message
   info: Function.queue[2]
         Executed 'Functions.queue' (Succeeded, Id=4c6314aa-e8ab-4ec1-8c1e-7a1cf3441f29, Duration=129ms)
   ...
   ```

1. At this point, you have a running cluster. Feel free to modify your program, and run `pulumi up` to redeploy changes.  The Pulumi CLI automatically detects what has changed and makes the minimal edits necessary to accomplish these changes. This could be altering the existing chart, adding new Azure or Kubernetes resources, or anything, really.

## Cleaning up

Once you are done, destroy all of the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```
