[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-cmk-pulumi-cloud/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-cmk-pulumi-cloud/README.md#gh-dark-mode-only)

# AWS KMS customer managed key for Pulumi Cloud

A Pulumi program that sets up an AWS KMS key for use as a [customer managed key](https://www.pulumi.com/docs/administration/concepts/customer-managed-keys/) in Pulumi Cloud. It creates:

- An IAM role that only Pulumi Cloud's customer managed key requests for your organization can assume.
- A symmetric KMS key with automatic rotation, whose key policy lets the role use it.

It uses the account's `api.pulumi.com/oidc` OIDC provider but doesn't create it, because other things in the account, such as Pulumi ESC and the stack for a replacement key, share it.

The program outputs the role ARN and key ARN, which you then add in Pulumi Cloud.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/) for the account that will hold the key
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
1. Admin access to a Pulumi Cloud organization on an edition that includes customer managed keys

## Deploying the example

1.  An AWS account has at most one OIDC provider for `https://api.pulumi.com/oidc`.
    Check whether the account already has one, for example from setting up [Pulumi ESC with AWS](https://www.pulumi.com/docs/esc/guides/configuring-oidc/aws/):

    ```bash
    aws iam list-open-id-connect-providers
    ```

    If it lists an ARN ending in `oidc-provider/api.pulumi.com/oidc`, add your organization's audience to it:

    ```bash
    aws iam add-client-id-to-open-id-connect-provider \
      --open-id-connect-provider-arn <provider-arn> \
      --client-id aws:<org-name>
    ```

    Otherwise, create it:

    ```bash
    aws iam create-open-id-connect-provider \
      --url https://api.pulumi.com/oidc \
      --client-id-list aws:<org-name>
    ```

1.  Create a project from this example, with its stack in the Pulumi Cloud organization the key is for:

    ```bash
    pulumi login
    pulumi new https://github.com/pulumi/examples/tree/master/aws-ts-cmk-pulumi-cloud --dir my-pulumi-cmk --stack <org-name>/dev
    cd my-pulumi-cmk
    ```

    When `pulumi new` asks for `oidcProviderArn`, enter the OIDC provider's ARN.
    To set it later, run `pulumi config set oidcProviderArn <arn>`.

    The key protects the organization the stack belongs to.
    To set up a key for a different organization, run `pulumi config set pulumiOrganization <org-name>`.

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

1.  In Pulumi Cloud, go to **Settings** > **Organization** > **Customer Managed Keys**, select **Add customer-managed key**, select **AWS KMS**, and enter the `roleArn` and `keyArn` outputs:

    ```bash
    pulumi stack output roleArn
    pulumi stack output keyArn
    ```

To replace the key later, create another stack in this project, such as `<org-name>/rotation`, with the same `oidcProviderArn`.
See [Rotate or stop using customer managed keys](https://www.pulumi.com/docs/administration/guides/customer-managed-keys/rotate-or-stop-using/).

## Cleaning up

The KMS key is [protected](https://www.pulumi.com/docs/iac/concepts/resources/options/protect/), because deleting it makes all the data it protects unrecoverable.
Before you delete it, disable the key in Pulumi Cloud and wait for Pulumi Cloud to finish re-encrypting your data with another key.
Then remove the protection and destroy the stack:

```bash
pulumi state unprotect --all
pulumi destroy
pulumi stack rm
```

AWS waits 30 days before it deletes the key, and you can cancel the deletion during that time.
