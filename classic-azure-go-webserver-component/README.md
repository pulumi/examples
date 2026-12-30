[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-go-webserver-component/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-go-webserver-component/README.md#gh-dark-mode-only)

# Web server component using Azure Virtual Machine

This example provisions a configurable number of Linux web servers in an Azure Virtual Machine, and returns the
resulting public IP addresses. This example uses a reusable [Pulumi component](
https://www.pulumi.com/docs/intro/concepts/resources/#components) to simplify the creation of new virtual machines. By
defining a `WebServer` class, we can hide many details (see [here](./webserver.go) for its definition).

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Azure credentials](https://www.pulumi.com/docs/intro/cloud-providers/azure/setup/)
3. [Install Go](https://www.pulumi.com/docs/intro/languages/go/)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1. Log in to the Azure CLI (you will be prompted to do this during deployment if you forget this step):

    ```bash
    az login
    ```

1. Configure the deployment. The username and password here will be used to configure the Virtual Machine. The
    password must adhere to the [Azure restrictions on VM passwords](
    https://docs.microsoft.com/en-us/azure/virtual-machines/windows/faq#what-are-the-password-requirements-when-creating-a-vm).
    Note that `--secret` ensures your password is encrypted safely.

    ```bash
    pulumi config set azure:location westus  # any valid Azure region will do
    pulumi config set azure:subscriptionId <YOUR_SUBSCRIPTION_ID>
    pulumi config set username webmaster
    pulumi config set password <your-password> --secret
    pulumi config set count 5                # optional -- will default to 2 if left out
    ```

    Some subscriptions have no quota for the default size of the virtual machines, `Standard_B2ats_v2`. To use a different
    size, run `pulumi config set vmSize <size>`. The size must support images of
    [generation 1](https://learn.microsoft.com/en-us/azure/virtual-machines/generation-2).

1. Install dependencies:

    ```bash
    go mod download
    ```

1. Run `pulumi up` to preview and deploy changes:

    ```bash
    pulumi up
    ```

    ```
    Previewing changes:
    ...

    Performing changes:
    ...
    info: 15 changes performed:
        + 15 resources created
    Update duration: 4m27s
    ```

1. Check the resulting IP addresses:

    ```bash
    pulumi stack output ipAddresses
    ```

    ```
    [ 40.112.181.239, ..., 40.112.181.240 ]
    ```

## Cleaning up

Once you are done, destroy the stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
