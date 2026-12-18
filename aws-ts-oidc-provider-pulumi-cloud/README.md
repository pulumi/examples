[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-oidc-provider-pulumi-cloud/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-oidc-provider-pulumi-cloud/README.md#gh-dark-mode-only)

# AWS OIDC credentials for Pulumi ESC

This example sets up [Pulumi ESC](https://www.pulumi.com/docs/esc/) environments that issue short-lived AWS credentials through OpenID Connect (OIDC), instead of access keys. Pulumi programs, [Pulumi Discovery](https://www.pulumi.com/docs/discovery-governance/), and any CLI, such as `aws` or `kubectl`, can use the credentials from an ESC environment.

It creates:

- The account's **OIDC provider** for `https://api.pulumi.com/oidc`, or for your self-hosted Pulumi Cloud's issuer if you set `issuer`. If the account already has one, set `createOidcProvider` to `false`, and the example uses that one instead.
- An **admin IAM role** with `AdministratorAccess`, for Pulumi programs. Set `adminPolicyArns` to grant something narrower.
- A **read-only IAM role** with `ReadOnlyAccess`, for Discovery scans and other tools that only read. An inline policy denies reading the data inside resources: S3 objects, DynamoDB items, SSM parameter values, CloudWatch log events and Secrets Manager secret values.
- Two **ESC environments**, `<account-id>-admin` and `<account-id>-readonly`, each the only environment that can assume its role.

Why it's built this way:

- Each role's trust policy accepts tokens only for your Pulumi organization's audience, `aws:<org>`, and only with the subject of one environment.
- The environments set `subjectAttributes: [currentEnvironment.name]`, so the subject names the environment that defines the login, even when another environment imports it.
- Pulumi Discovery and other read-only tools get their own environment, whose role can't change anything or read the data stored in your resources.
- The role's maximum session duration and the environment's `duration` come from one setting, so they can't drift apart.

AWS allows only one OIDC provider per issuer URL in an account, and the provider's list of audiences has no resource of its own. So only one stack should create the provider. Every other stack sets `createOidcProvider` to `false` and looks it up. If the provider doesn't accept this organization's audience yet, `pulumi preview` fails with the `aws` command that adds it. The stack that creates the provider sets its first audience and then leaves the list alone, so audiences added this way stay. If you change `escEnvOrg` on that stack later, add the new audience with the same command.

For how the token exchange works, and why each of these matters, see [Configuring OpenID Connect for AWS](https://www.pulumi.com/docs/esc/guides/configuring-oidc/aws/).

## Prerequisites

- [Install Pulumi](https://www.pulumi.com/docs/install/)
- [Configure AWS credentials](https://www.pulumi.com/registry/packages/aws/installation-configuration/)
- [Install Node.js](https://www.pulumi.com/docs/iac/languages-sdks/javascript/)

You need to be logged in to Pulumi Cloud, and your AWS credentials must be able to create IAM roles and, unless the account already has one, an OIDC provider.

## Deploying the example

1.  Create a project from the example:

    ```bash
    pulumi new https://github.com/pulumi/examples/tree/master/aws-ts-oidc-provider-pulumi-cloud
    ```

    It prompts for the [configuration](#configuration). Press Enter to accept each default; leave `escEnvOrg` blank to use the stack's organization.

1.  Check whether the account already has an OIDC provider for Pulumi Cloud:

    ```bash
    aws iam list-open-id-connect-providers
    ```

    If one of the ARNs ends in `oidc-provider/api.pulumi.com/oidc`, use that provider instead of creating one, and make sure it accepts your organization's audience:

    ```bash
    pulumi config set createOidcProvider false
    aws iam add-client-id-to-open-id-connect-provider \
      --open-id-connect-provider-arn arn:aws:iam::<account-id>:oidc-provider/api.pulumi.com/oidc \
      --client-id aws:<org>
    ```

1.  Optionally, grant the admin role something narrower than `AdministratorAccess`, such as `PowerUserAccess` for programs that don't manage IAM:

    ```bash
    pulumi config set --path 'adminPolicyArns[0]' arn:aws:iam::aws:policy/PowerUserAccess
    ```

1.  Optionally, change how long the credentials last. The default is 2 hours. Raise it for Pulumi operations that run longer than that:

    ```bash
    pulumi config set sessionDuration 4h
    ```

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

1.  Open the admin environment to check that it returns credentials:

    ```bash
    pulumi env open $(pulumi stack output adminEnvironment)
    ```

### Configuration

| Key | Default | Description |
|-----|---------|-------------|
| `aws:region` | Your AWS configuration's region | The region the AWS provider uses. The generated environments set it as `aws:region` and `AWS_REGION`. |
| `createOidcProvider` | `true` | Whether to create the account's OIDC provider for the issuer. Set it to `false` in every stack but the one that owns the provider. |
| `adminPolicyArns` | `["arn:aws:iam::aws:policy/AdministratorAccess"]` | The managed policies attached to the admin role. |
| `readOnlyPolicyArns` | `["arn:aws:iam::aws:policy/ReadOnlyAccess"]` | The managed policies attached to the read-only role. |
| `escEnvOrg` | The stack's organization | The Pulumi organization whose environments can assume the roles. Set it when the environments live in a different organization from the stack. |
| `escEnvProject` | `aws` | The ESC project for the generated environments. It can't be `default`. |
| `issuer` | `https://api.pulumi.com/oidc` | The Pulumi Cloud OIDC issuer URL. For self-hosted Pulumi Cloud, set it to your API's `/oidc` URL. |
| `sessionDuration` | `2h` | How long each credential lasts, from `1h` to `12h`. Sets both the roles' maximum session duration and the environments' `duration`. |

### Using the credentials

- **In a Pulumi stack**, add the admin environment to the stack's configuration file, `Pulumi.<stack>.yaml`:

    ```yaml
    environment:
      - aws/<account-id>-admin
    ```

- **With a CLI**, run commands through the environment:

    ```bash
    pulumi env run aws/<account-id>-admin -- aws s3 ls
    ```

- **For Pulumi Discovery**, choose the read-only environment when you [add a cloud account](https://www.pulumi.com/docs/discovery-governance/).

- **For several stacks with different needs**, create your own environments that import one of these two and add stack-specific values. They get the same access as the environment they import.

## Cleaning up

To remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

If this stack created the OIDC provider, destroying it removes the provider, and every other role in the account that trusts it stops working.

## Next steps

- [Configuring OpenID Connect for AWS](https://www.pulumi.com/docs/esc/guides/configuring-oidc/aws/) in the Pulumi ESC docs
- [The `aws-login` provider](https://www.pulumi.com/docs/esc/providers/login/aws-login/), for the values the generated environments set
- [Importing environments](https://www.pulumi.com/docs/esc/concepts/imports/) in the Pulumi ESC docs
