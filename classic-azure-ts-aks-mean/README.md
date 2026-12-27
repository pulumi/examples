[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-ts-aks-mean/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-ts-aks-mean/README.md#gh-dark-mode-only)

# Azure Kubernetes Service (AKS) app using Cosmos DB

Stands up an [Azure Kubernetes Service][aks] (AKS) cluster and a MongoDB-flavored instance of
[CosmosDB][cosmos]. On top of the AKS cluster, we also deploy a [Helm][helm] Chart with a simple
Node.js TODO app ([`node`](node)), swapping out the usual in-cluster MongoDB instance
with our managed CosmosDB instance.

The app uses MongoDB, Express, AngularJS, and Node.js. It comes from [scotch-io/node-todo](https://github.com/scotch-io/node-todo).
The support for AngularJS [ended in January 2022](https://docs.angularjs.org/misc/version-support-status), so use a
different framework for a new app.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Azure credentials](https://www.pulumi.com/docs/intro/cloud-providers/azure/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init
    ```

1. Set the required configuration variables for this program, and log into Azure:

    ```bash
    pulumi config set azure:environment public
    pulumi config set azure:subscriptionId <YOUR_SUBSCRIPTION_ID>
    ssh-keygen -t rsa -f key.rsa
    pulumi config set sshPublicKey < key.rsa.pub
    az login
    ```

1. Install dependencies:

    ```bash
    npm install
    ```

1. Perform the deployment:

    ```bash
    pulumi up
    ```

    ```
    Updating stack 'azure-mean'
    Performing changes:

         Type                                         Name                   Status
     +   pulumi:pulumi:Stack                          azure-mean-azure-mean  created
     +   ├─ azure:core:ResourceGroup                  aks                    created
     +   ├─ azuread:index:Application                 aks                    created
     +   ├─ azuread:index:ServicePrincipal            aksSp                  created
     +   ├─ azuread:index:ServicePrincipalPassword    aksSpPassword          created
     +   ├─ azure:cosmosdb:Account                    cosmosDb               created
     +   ├─ azure:containerservice:KubernetesCluster  aksCluster             created
     +   ├─ pulumi:providers:kubernetes               aksK8s                 created
     +   ├─ kubernetes:core/v1:Secret                 mongo-secrets          created
     +   └─ kubernetes:helm.sh/v3:Chart               node                   created
     +      ├─ kubernetes:core/v1:ConfigMap           default/node           created
     +      ├─ kubernetes:core/v1:Service             default/node           created
     +      └─ kubernetes:apps/v1:Deployment          default/node           created

    ---outputs:---
    cluster        : "aksclusterbfb9388b"
    frontendAddress: "40.76.25.71"
    kubeconfig     : "[secret]"

    info: 13 changes performed:
        + 13 resources created
    Update duration: 14m33.922322098s

    Permalink: https://app.pulumi.com/hausdorff/azure-mean/updates/1
    ```

    We can see here in the `---outputs:---` section that our Node.js app was allocated a public IP,
    in this case `40.76.25.71`. It is exported with a stack output variable, `frontendAddress`. We
    can use `curl` and `grep` to retrieve the `<title>` of the site the proxy points at.

    ```bash
    curl -sL $(pulumi stack output frontendAddress) | grep "<title>"
    ```

    ```
        <title>Node/Angular Todo App</title>
    ```

    Open this address in a browser to add and remove TODOs.

## Cleaning up

Once you are done, destroy all of the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

## Next steps

One of the interesting aspects of this example is the way it demonstrates how easy it is to use
Azure resources to configure Kubernetes resources, without the need for intermediate APIs such as
[Azure Service Operator](https://github.com/Azure/azure-service-operator). In particular, this example uses the connection strings exposed by the CosmosDB instance to configure the `node` Helm Chart to connect to CosmosDB, instead of
creating and connecting to an in-cluster MongoDB instance.

In `index.ts`, we see the MongoDB-flavored CosmosDB resource definition:

```javascript
// Create a MongoDB-flavored instance of CosmosDB.
const cosmosdb = new azure.cosmosdb.Account("cosmosDb", {
    kind: "MongoDB",
    mongoServerVersion: "7.0",
    resourceGroupName: config.resourceGroup.name,
    consistencyPolicy: {
        consistencyLevel: "BoundedStaleness",
        maxIntervalInSeconds: 300,
        maxStalenessPrefix: 100000,
    },
    offerType: "Standard",
    automaticFailoverEnabled: true,
    geoLocations: [
        { location: config.location, failoverPriority: 0 },
        { location: config.failoverLocation, failoverPriority: 1 },
    ],
});
```

And then subsequently, in the same file, we see that we use this CosmosDB object to create a
Kubernetes `Secret` containing the connection credentials, which is then consumed by the
`node` Helm chart to connect.

```javascript
// Create secret from MongoDB connection string.
const mongoConnStrings = new k8s.core.v1.Secret(
    "mongo-secrets",
    {
        metadata: { name: "mongo-secrets" },
        data: mongoHelpers.parseConnString(cosmosdb.primaryMongodbConnectionString),
    },
    { provider: k8sProvider },
);

// Boot up the Node.js Helm chart in ./node using CosmosDB in place of in-cluster MongoDB.
const node = new k8s.helm.v3.Chart(
    "node",
    {
        path: "./node",
        values: {
            serviceType: "LoadBalancer",
            externaldb: { secretName: "mongo-secrets" },
        },
    },
    { providers: { kubernetes: k8sProvider }, dependsOn: mongoConnStrings },
);
```

[aks]: https://azure.microsoft.com/en-us/services/kubernetes-service/
[cosmos]: https://azure.microsoft.com/en-us/services/cosmos-db/
[helm]: https://www.helm.sh/
