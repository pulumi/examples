[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/tree/master/crd2pulumi-crontabs/kubernetes-ts-crontabs#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/tree/master/crd2pulumi-crontabs/kubernetes-ts-crontabs#gh-dark-mode-only)

# Generating CronTab CustomResources from a CRD

This example generates a strongly-typed CronTab CustomResource from the Kubernetes CRD specified in `crontab.yaml` in TypeScript and Go. Afterwards, we'll use Pulumi to deploy the CRD, and this generated code to create an instance. For more documentation, check out the guide to [typed CustomResources with provider extensions](https://www.pulumi.com/registry/packages/kubernetes/how-to-guides/typed-customresources-with-provider-extensions/).

This directory contains two standalone Pulumi projects that demonstrate the same workflow:

- [kubernetes-ts-crontabs/](./kubernetes-ts-crontabs) — the TypeScript variant.
- [kubernetes-go-crontabs/](./kubernetes-go-crontabs) — the Go variant.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/install/), version 3.257.0 or later
2. [Configure Kubernetes](https://www.pulumi.com/registry/packages/kubernetes/installation-configuration/)
3. [Install Node.js](https://www.pulumi.com/docs/iac/languages-sdks/javascript/) (for the TypeScript variant) or [Install Go](https://www.pulumi.com/docs/iac/languages-sdks/go/) (for the Go variant)

## Generating the types

Both projects were set up with this command:

```bash
pulumi package add kubernetes@4.35.2 --extension "name=crontabs crd-manifest=../crontab.yaml"
```

It extends the Kubernetes provider with the CRD, generates an SDK in the `sdks` folder, and adds the package to `Pulumi.yaml` and to the dependencies of the project. The `sdks` folder isn't checked in, but you don't have to run the command again: `pulumi install` generates the SDK from the information in `Pulumi.yaml`. If you change `crontab.yaml`, run `pulumi install` again.

> `crontab.yaml` is a k8s CRD that specifies a CronTab CustomResource. It's also used as an example in the [Kubernetes Documentation](https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/).

## Deploying with TypeScript

Create a new stack:

```bash
cd kubernetes-ts-crontabs
pulumi stack init dev
```

At first, the provided `index.ts` program shouldn't run, since we haven't actually generated the `@pulumi/crontabs` package yet. Generate the strongly-typed CronTab resource and install the dependencies:

```bash
pulumi install
```

This should generate a `./sdks/crontabs` folder with the package, from which we can import the useful class `stable.v1.CronTab`.

> This saves us a lot of time, since we get typed arguments in the CustomResource. If you're curious, the comments contain the code that we would've written without the generated types.

Perform the deployment:

```bash
pulumi up
```

```
Previewing update (dev):

     Type                                                               Name                                               Plan
 +   pulumi:pulumi:Stack                                                kubernetes-ts-crontabs-dev                         create
 +   ├─ kubernetes:yaml/v2:ConfigFile                                   my-crontab-definition                              create
 +   │  └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  my-crontab-definition:crontabs.stable.example.com  create
 +   └─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object                                 create

Outputs:
    urn: "urn:pulumi:dev::kubernetes-ts-crontabs::crontabs:stable.example.com/v1:CronTab::my-new-cron-object"

Resources:
    + 4 to create

Do you want to perform this update? yes
Updating (dev):

     Type                                                               Name                                               Status
 +   pulumi:pulumi:Stack                                                kubernetes-ts-crontabs-dev                         created (3s)
 +   ├─ kubernetes:yaml/v2:ConfigFile                                   my-crontab-definition                              created
 +   │  └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  my-crontab-definition:crontabs.stable.example.com  created (0.02s)
 +   └─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object                                 created (2s)

Outputs:
    urn: "urn:pulumi:dev::kubernetes-ts-crontabs::crontabs:stable.example.com/v1:CronTab::my-new-cron-object"

Resources:
    + 4 created

Duration: 5s
```

It looks like both the CronTab definition and instance were both created! Finally, let's verify that they were created by manually viewing the raw YAML data:

```bash
kubectl get ct -o yaml
```

```yaml
apiVersion: v1
items:
- apiVersion: stable.example.com/v1
  kind: CronTab
  metadata:
    creationTimestamp: "2026-12-26T22:56:19Z"
    generation: 1
    name: my-new-cron-object
    namespace: default
    resourceVersion: "11801"
    uid: 673a7bd4-ece5-492a-98c3-282f6fea9711
  spec:
    cronSpec: '* * * * */5'
    image: my-awesome-cron-image
kind: List
metadata:
  resourceVersion: ""
```

Destroy the CRD and CustomResource object so we can re-create them in Go:

```bash
pulumi destroy
```

```
Previewing destroy (dev):

     Type                                                                  Name                                               Plan
     pulumi:pulumi:Stack                                                   kubernetes-ts-crontabs-dev
 -   └─ pulumi:pulumi:Stack                                                kubernetes-ts-crontabs-dev                         delete
 -      ├─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object                                 delete
 -      └─ kubernetes:yaml/v2:ConfigFile                                   my-crontab-definition                              delete
 -         └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  my-crontab-definition:crontabs.stable.example.com  delete

Resources:
    - 4 to delete

Do you want to perform this destroy? yes
Destroying (dev):

     Type                                                                  Name                                               Status
     pulumi:pulumi:Stack                                                   kubernetes-ts-crontabs-dev
 -   └─ pulumi:pulumi:Stack                                                kubernetes-ts-crontabs-dev                         deleted (0.01s)
 -      ├─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object                                 deleted (6s)
 -      └─ kubernetes:yaml/v2:ConfigFile                                   my-crontab-definition                              deleted (0.00s)
 -         └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  my-crontab-definition:crontabs.stable.example.com  deleted (0.24s)

Resources:
    - 4 deleted

Duration: 8s

The resources in the stack have been deleted, but the history and configuration associated with the stack are still maintained.
If you want to remove the stack completely, run `pulumi stack rm dev`.
```

## Deploying with Go

First, if you haven't already, [install Go](https://golang.org/doc/install). Then create a new stack:

```bash
cd ../kubernetes-go-crontabs
pulumi stack init dev
```

Like before, `main.go` shouldn't compile since we haven't generated the `crontabs` module yet. Let's do that:

```bash
pulumi install
```

This creates a `crontabs` module in the `./sdks/crontabs` folder. Its package `crontabs/kubernetes/stable/v1` contains the useful constructor `NewCronTab()`.

> If you're curious, the commented code is what we would've had to write without the generated types. Previously we would have had to input the `Spec` arguments into a generic `map[string]interface{}` with zero type-checking.

Perform the deployment:

```bash
pulumi up --yes
```

```
Previewing update (dev):

     Type                                                               Name                         Plan
 +   pulumi:pulumi:Stack                                                kubernetes-go-crontabs-dev   create
 +   ├─ kubernetes:yaml:ConfigFile                                      my-crontab-definition        create
 +   │  └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  crontabs.stable.example.com  create
 +   └─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object           create

Outputs:
    urn: "urn:pulumi:dev::kubernetes-go-crontabs::crontabs:stable.example.com/v1:CronTab::my-new-cron-object"

Resources:
    + 4 to create

Updating (dev):

     Type                                                               Name                         Status
 +   pulumi:pulumi:Stack                                                kubernetes-go-crontabs-dev   created (2s)
 +   ├─ kubernetes:yaml:ConfigFile                                      my-crontab-definition        created (0.10s)
 +   │  └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  crontabs.stable.example.com  created (0.02s)
 +   └─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object           created (2s)

Outputs:
    urn: "urn:pulumi:dev::kubernetes-go-crontabs::crontabs:stable.example.com/v1:CronTab::my-new-cron-object"

Resources:
    + 4 created

Duration: 15s
```

Like before, you can run `kubectl get ct -o yaml` to verify that the CronTab object was actually created.

## Cleaning up

Once you are done, remove everything you have created:

```bash
pulumi destroy --yes
pulumi stack rm --yes
```

```
Previewing destroy (dev):

     Type                                                                  Name                         Plan
     pulumi:pulumi:Stack                                                   kubernetes-go-crontabs-dev
 -   └─ pulumi:pulumi:Stack                                                kubernetes-go-crontabs-dev   delete
 -      ├─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object           delete
 -      └─ kubernetes:yaml:ConfigFile                                      my-crontab-definition        delete
 -         └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  crontabs.stable.example.com  delete

Resources:
    - 4 to delete

Destroying (dev):

     Type                                                                  Name                         Status
     pulumi:pulumi:Stack                                                   kubernetes-go-crontabs-dev
 -   └─ pulumi:pulumi:Stack                                                kubernetes-go-crontabs-dev   deleted (0.00s)
 -      ├─ crontabs:stable.example.com/v1:CronTab                          my-new-cron-object           deleted (0.12s)
 -      └─ kubernetes:yaml:ConfigFile                                      my-crontab-definition        deleted (0.00s)
 -         └─ kubernetes:apiextensions.k8s.io/v1:CustomResourceDefinition  crontabs.stable.example.com  deleted (0.12s)

Resources:
    - 4 deleted

Duration: 1s
```
