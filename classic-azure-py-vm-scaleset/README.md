[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-py-vm-scaleset/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/classic-azure-py-vm-scaleset/README.md#gh-dark-mode-only)

# Azure VM scale sets

This example provisions a Scale Set of Linux web servers with nginx deployed, configures auto-scaling based on CPU load, puts a Load Balancer in front of them, and gives it a public IP address.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Azure credentials](https://www.pulumi.com/docs/intro/cloud-providers/azure/setup/)
3. [Install Python](https://www.pulumi.com/docs/intro/languages/python/)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1. Log in to the Azure CLI (you will be prompted to do this during deployment if you forget this step):

    ```bash
    az login
    ```

1. Configure the app deployment:

    ```bash
    pulumi config set azure:location westus    # any valid Azure region will do
    pulumi config set azure:subscriptionId <YOUR_SUBSCRIPTION_ID>
    ```

    Optionally, configure the username and password for the admin user. Otherwise, they will be auto-generated.
    Note that `--secret` ensures your password is encrypted safely.

    ```bash
    pulumi config set adminUser webmaster
    pulumi config set adminPassword <your-password> --secret
    ```

    Some subscriptions have no quota for the default size of the virtual machines, `Standard_B2ats_v2`. To use a different
    size, run `pulumi config set vmSize <size>`. The size must support images of
    [generation 1](https://learn.microsoft.com/en-us/azure/virtual-machines/generation-2).

1. Install dependencies:

    ```bash
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    ```

1. Run `pulumi up` to preview and deploy changes:

    ```bash
    pulumi up
    ```

    ```
    Previewing update:
    ...

    Updating:
    ...
    Resources:
        13 created
    Update duration: 2m19s
    ```

1. Check the domain name of the PIP:

    ```bash
    pulumi stack output public_address
    curl http://$(pulumi stack output public_address)
    ```

    ```
    dsuv3vqbgi.westeurope.cloudapp.azure.com
    #nginx welcome screen HTML is returned
    ```

## Cleaning up

Once you are done, destroy the stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
