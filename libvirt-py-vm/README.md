[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/libvirt-py-vm/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/libvirt-py-vm/README.md#gh-dark-mode-only)

# Using the libvirt provider to deploy a VM on a KVM server

Deploys a KVM server in Azure and then deploys a small Linux VM on that KVM server.
It uses the [libvirt provider for Terraform](https://search.opentofu.org/provider/dmacvicar/libvirt/v0.8.3) and nested virtualization that is supported by certain Azure instance types to accomplish this.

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

1. Install dependencies:

   ```bash
   pulumi install
   ```

   This also [generates the Python SDK](https://www.pulumi.com/docs/iac/concepts/providers/any-terraform-provider/) for the libvirt provider in the `sdks` folder. The provider and its version are in `Pulumi.yaml`, where `pulumi package add terraform-provider registry.opentofu.org/dmacvicar/libvirt 0.8.3` added them. `pip install -r requirements.txt` alone does not work, because the file also lists the generated SDK.

1. Set the Azure region location to use:

   ```bash
   pulumi config set azure-native:location westus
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
   Resources:
       + 13 created
   Duration: 3m36s
   ```

1. Check the VM on the KVM host. The stack generates an output that provides a string you can execute to run `virsh` remotely on the KVM host. It looks something like:

   ```
   echo virsh list | ssh -i libvirt-ex-dev-kvm_server.priv kvmuser@1.2.3.4
   ```

   Additionally, you can ssh to the KVM host and use virsh locally to explore more details.

## Cleaning up

Once you're finished experimenting, destroy your stack and remove it to avoid incurring any additional cost:

```bash
pulumi destroy
pulumi stack rm
```
