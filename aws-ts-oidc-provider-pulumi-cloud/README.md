[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-oidc-provider-pulumi-cloud/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-oidc-provider-pulumi-cloud/README.md#gh-dark-mode-only)

# AWS OIDC credentials for Pulumi ESC

This example sets up [Pulumi ESC](https://www.pulumi.com/docs/esc/) environments that issue short-lived AWS credentials through OpenID Connect (OIDC), instead of access keys. Pulumi programs, [Pulumi Discovery](https://www.pulumi.com/docs/discovery-governance/), and any CLI, such as `aws` or `kubectl`, can use the credentials from an ESC environment.

It creates:

- The account's **OIDC provider** for `https://api.pulumi.com/oidc`, if you set `createOidcProvider` to `true`. Otherwise it uses the one the account already has.
- An **admin IAM role** with `AdministratorAccess`, for Pulumi programs. Set `adminPolicyArns` to grant something narrower.
- A **read-only IAM role** with `ReadOnlyAccess`, for Discovery scans and other tools that only read.
- Two **ESC environments**, `<account-id>-admin` and `<account-id>-readonly`, each the only environment that can assume its role.

## Design

- Each role's trust policy accepts tokens only for your Pulumi organization's audience, `aws:<org>`, and only with the subject of one environment.
- The environments set `subjectAttributes: [currentEnvironment.name]`, so the subject names the environment that defines the login, even when another environment imports it.
- Pulumi Discovery and other read-only tools get their own environment, whose role can't change anything.
- The role's maximum session duration and the environment's `duration` come from one setting, so they can't drift apart.

AWS allows only one OIDC provider per issuer URL in an account, and the provider's list of audiences has no resource of its own. So only one stack should create the provider. Every other stack looks it up, and if the provider doesn't accept this organization's audience yet, `pulumi preview` fails with the `aws` command that adds it.

For how the token exchange works, and why each of these matters, see [Configuring OpenID Connect for AWS](https://www.pulumi.com/docs/esc/guides/configuring-oidc/aws/).

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/) that can create IAM roles, and, if you set `createOidcProvider`, OIDC providers.
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Check whether the account already has an OIDC provider for Pulumi Cloud:

    ```bash
    aws iam list-open-id-connect-providers
    ```

    If none of the ARNs ends in `oidc-provider/api.pulumi.com/oidc`, let this stack create it:

    ```bash
    pulumi config set createOidcProvider true
    ```

    If one does, make sure it accepts your organization's audience:

    ```bash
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

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

1.  Open the admin environment to check that it returns credentials:

    ```bash
    pulumi env open $(pulumi stack output adminEnvironment)
    ```

## Using the credentials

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

## Configuration

| Key | Default | Description |
|-----|---------|-------------|
| `aws:region` | Your AWS configuration's region | The region the AWS provider uses. The generated environments set it as `aws:region` and `AWS_REGION`. |
| `createOidcProvider` | `false` | Whether to create the account's OIDC provider for the issuer. Set it in only one stack per account. |
| `adminPolicyArns` | `["arn:aws:iam::aws:policy/AdministratorAccess"]` | The managed policies attached to the admin role. |
| `readOnlyPolicyArns` | `["arn:aws:iam::aws:policy/ReadOnlyAccess"]` | The managed policies attached to the read-only role. |
| `escEnvOrg` | The stack's organization | The Pulumi organization whose environments can assume the roles. |
| `escEnvProject` | `aws` | The ESC project for the generated environments. |
| `sessionDuration` | `2h` | How long each credential lasts, from `1h` to `12h`. Sets both the roles' maximum session duration and the environments' `duration`. |

## Cleaning up

To remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

If this stack created the OIDC provider, destroying it removes the provider, and every other role in the account that trusts it stops working.

## Related resources

- [Configuring OpenID Connect for AWS](https://www.pulumi.com/docs/esc/guides/configuring-oidc/aws/) in the Pulumi ESC docs
- [The `aws-login` provider](https://www.pulumi.com/docs/esc/providers/login/aws-login/), for the values the generated environments set
- [Importing environments](https://www.pulumi.com/docs/esc/concepts/imports/) in the Pulumi ESC docs
