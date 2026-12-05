[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/gcp-ts-oidc-provider-pulumi-cloud/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/gcp-ts-oidc-provider-pulumi-cloud/README.md#gh-dark-mode-only)

# Google Cloud OIDC credentials for Pulumi ESC

This example sets up [Pulumi ESC](https://www.pulumi.com/docs/esc/) environments that issue short-lived Google Cloud credentials through OpenID Connect (OIDC) and [workload identity federation](https://cloud.google.com/iam/docs/workload-identity-federation), instead of service account keys. Pulumi programs, [Pulumi Discovery](https://www.pulumi.com/docs/discovery-governance/), and any CLI, such as `gcloud` or `kubectl`, can use the credentials from an ESC environment.

It creates:

- A **workload identity pool** and an **OIDC provider** that accept tokens only from your Pulumi organization.
- An **admin service account** with `roles/editor`, for Pulumi programs. Set `adminRoles` to `["roles/owner"]` if those programs manage IAM.
- A **read-only service account** with `roles/viewer`, for Discovery scans and other tools that only read.
- Two **ESC environments**, `<project>-admin` and `<project>-readonly`, each the only environment that can use its service account.
- When `tokenLifetime` is longer than 1h, an **org policy** on the host project that lets the two service accounts' credentials last that long.

## Design

- The OIDC provider accepts tokens only from your Pulumi organization, through both its allowed audience and an attribute condition.
- Each service account trusts exactly one ESC environment, and the environments that import it, through a `principalSet://…/attribute.env/<esc-project>/<environment>` binding.
- Pulumi Discovery and other read-only tools get their own environment, whose service account can't change anything.
- Cloud Audit Logs name the user and environment behind every change made with the credentials.
- Roles are granted with `IAMMember` resources, so other stacks can add their own grants to the same service accounts.
- The admin service account gets `roles/editor` by default, which can't grant roles. Pulumi programs that manage IAM need `setIamPolicy` permissions, and `roles/owner` is the only basic role that has them.

For how the token exchange works, and why each of these matters, see [Configuring OpenID Connect for Google Cloud](https://www.pulumi.com/docs/esc/guides/configuring-oidc/gcp/).

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Configure GCP credentials](https://www.pulumi.com/docs/intro/cloud-providers/gcp/setup/)
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
1. A Google Cloud project to hold the workload identity pool and the service accounts, and `roles/owner` on it and on every project in `targetProjects`.
1. Only for a `tokenLifetime` longer than 1h: `roles/orgpolicy.policyAdmin`, which Google Cloud grants only on an organization, and a host project that belongs to that organization.

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Set the project that holds the workload identity pool and the service accounts:

    ```bash
    pulumi config set gcp:project <project-id>
    ```

1.  Optionally, give the service accounts roles on other projects. The list replaces the default, so include the host project if it needs roles too:

    ```bash
    pulumi config set --path 'targetProjects[0]' <project-id>
    pulumi config set --path 'targetProjects[1]' <other-project-id>
    ```

1.  Optionally, let the credentials last longer than an hour, for Pulumi operations that run longer than that:

    ```bash
    pulumi config set tokenLifetime 2h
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

    New IAM bindings can take a few minutes to take effect. Until then, the command fails with `Permission 'iam.serviceAccounts.getAccessToken' denied`.

## Using the credentials

- **In a Pulumi stack**, add the admin environment to the stack's configuration file, `Pulumi.<stack>.yaml`. The environment sets `gcp:project` and the access token, so the stack needs no other Google Cloud configuration:

    ```yaml
    environment:
      - gcp/<project-id>-admin
    ```

- **With a CLI**, run commands through the environment:

    ```bash
    pulumi env run gcp/<project-id>-admin -- gcloud storage buckets list
    ```

- **For Pulumi Discovery**, choose the read-only environment when you [add a cloud account](https://www.pulumi.com/docs/discovery-governance/).

To find the changes made through an environment, see [Audit logs](https://www.pulumi.com/docs/esc/guides/configuring-oidc/gcp/#audit-logs).

- **For several stacks with different needs**, create your own environments that import one of these two and add stack-specific values. They get the same access as the environment they import.

## Configuration

| Key | Default | Description |
|-----|---------|-------------|
| `gcp:project` | (required) | The project that holds the workload identity pool and the service accounts. |
| `gcp:region` | (none) | Also sets `gcp:region` in the generated environments. |
| `targetProjects` | `[<gcp:project>]` | The projects the service accounts get roles on. |
| `adminRoles` | `["roles/editor"]` | The admin service account's roles on each target project. Use `["roles/owner"]` for programs that manage IAM. |
| `readOnlyRoles` | `["roles/viewer"]` | The read-only service account's roles on each target project. |
| `escEnvOrg` | The stack's organization | The Pulumi organization whose environments can use the service accounts. |
| `escEnvProject` | `gcp` | The ESC project for the generated environments. |
| `tokenLifetime` | `1h` | How long each credential lasts, up to `12h`. Anything over `1h` also creates an org policy, which needs `roles/orgpolicy.policyAdmin`. |

## Limits

- The user login, ESC project, and environment name together must stay under about 125 characters. See [Subject longer than 127 bytes](https://www.pulumi.com/docs/esc/guides/configuring-oidc/gcp/#subject-longer-than-127-bytes).
- A `tokenLifetime` over `1h` creates an org policy that replaces any existing `iam.allowServiceAccountCredentialLifetimeExtension` policy on the host project. Destroying the stack removes it. See [Credential lifetime](https://www.pulumi.com/docs/esc/guides/configuring-oidc/gcp/#credential-lifetime).

## Cleaning up

To remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

Google Cloud keeps a deleted workload identity pool for 30 days, and its ID can't be reused during that time. The program adds a random suffix to the pool ID, so you can deploy the stack again right away.

## Related resources

- [Configuring OpenID Connect for Google Cloud](https://www.pulumi.com/docs/esc/guides/configuring-oidc/gcp/) in the Pulumi ESC docs
- [The `gcp-login` provider](https://www.pulumi.com/docs/esc/providers/login/gcp-login/), for the values the generated environments set
- [Best practices for using workload identity federation](https://cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation) in the Google Cloud docs
- [Importing environments](https://www.pulumi.com/docs/esc/concepts/imports/) in the Pulumi ESC docs
