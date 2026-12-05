// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as gcp from "@pulumi/gcp";
import * as pcloud from "@pulumi/pulumiservice";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";

const config = new pulumi.Config();
const gcpConfig = new pulumi.Config("gcp");

// The project that holds the workload identity pool and the service accounts.
const hostProject = gcpConfig.require("project");
const region = gcpConfig.get("region");

// The projects the service accounts get roles on. Defaults to the host project.
const targetProjects = config.getObject<string[]>("targetProjects") || [hostProject];

// roles/editor can't grant roles. A Pulumi program that manages IAM on projects,
// service accounts, or other resources needs setIamPolicy, and roles/owner is the
// only basic role that includes it.
const adminRoles = config.getObject<string[]>("adminRoles") || ["roles/editor"];
const readOnlyRoles = config.getObject<string[]>("readOnlyRoles") || ["roles/viewer"];

const escEnvOrg = config.get("escEnvOrg") || pulumi.getOrganization();
const escEnvProject = config.get("escEnvProject") || "gcp";
const issuer = config.get("issuer") || "https://api.pulumi.com/oidc";

// Google caps service account tokens at 1h unless an org policy allows up to
// 12h. Setting that policy needs org-level permissions, so 1h is the default.
const tokenLifetime = config.get("tokenLifetime") || "1h";
const tokenLifetimeSeconds = parseDuration(tokenLifetime);
if (tokenLifetimeSeconds > 12 * 60 * 60) {
  throw new Error(`tokenLifetime ${tokenLifetime} is longer than Google Cloud's 12h maximum`);
}

// Pools are soft-deleted for 30 days and their IDs can't be reused in that time.
// The provider doesn't autoname pool IDs yet (pulumi/pulumi-gcp#4319), so a random
// suffix lets this stack be destroyed and recreated.
const suffix = new random.RandomString("suffix", {
  length: 5,
  lower: true,
  upper: false,
  special: false,
}).result;

const apis = ["iam.googleapis.com", "iamcredentials.googleapis.com", "sts.googleapis.com"];
if (tokenLifetimeSeconds > 3600) {
  apis.push("orgpolicy.googleapis.com");
}
const services = apis.map(api => new gcp.projects.Service(api, {
  project: hostProject,
  service: api,
  disableOnDestroy: false,
}));

const pool = new gcp.iam.WorkloadIdentityPool("pool", {
  project: hostProject,
  workloadIdentityPoolId: pulumi.interpolate`pulumi-esc-${suffix}`,
  description: `Pulumi ESC environments in the ${escEnvOrg} organization`,
}, { dependsOn: services });

// The allowed audience already limits tokens to this Pulumi organization. The
// attribute condition states the same rule in the pool itself, so it still
// holds if you later add audiences for your other Pulumi organizations.
//
// google.subject names the user and the environment, so Cloud Audit Logs show
// both on every change made with these credentials. Google limits it to 127 bytes.
//
// attribute.env is the environment that declares fn::open::gcp-login, even when
// another environment imports it, so the service account bindings below match
// every environment that imports the generated one.
const provider = new gcp.iam.WorkloadIdentityPoolProvider("provider", {
  project: hostProject,
  workloadIdentityPoolId: pool.workloadIdentityPoolId,
  workloadIdentityPoolProviderId: "pulumi-esc",
  oidc: {
    issuerUri: issuer,
    allowedAudiences: [`gcp:${escEnvOrg}`],
  },
  attributeMapping: {
    "google.subject": "assertion.trigger_user + '@' + assertion.current_env",
    "attribute.env": "assertion.current_env",
  },
  attributeCondition: `assertion.org == '${escEnvOrg}'`,
});

const hostProjectNumber = gcp.organizations.getProjectOutput({ projectId: hostProject }).number;

interface Identity {
  name: string;
  roles: string[];
}

const identities: Identity[] = [
  { name: "admin", roles: adminRoles },
  { name: "readonly", roles: readOnlyRoles },
];

const created = identities.map(identity => {
  const envName = `${hostProject}-${identity.name}`;

  const account = new gcp.serviceaccount.Account(`pulumi-esc-${identity.name}`, {
    project: hostProject,
    displayName: `Pulumi ESC ${identity.name} (${escEnvOrg}/${escEnvProject}/${envName})`,
  }, { dependsOn: services });

  for (const project of targetProjects) {
    for (const role of identity.roles) {
      new gcp.projects.IAMMember(`${identity.name}-${project}-${role}`, {
        project,
        role,
        member: account.member,
      });
    }
  }

  // IAMMember adds one member without touching the others, so other stacks can
  // add their own environments to this service account.
  new gcp.serviceaccount.IAMMember(`${identity.name}-workload-identity-user`, {
    serviceAccountId: account.name,
    role: "roles/iam.workloadIdentityUser",
    member: pulumi.interpolate`principalSet://iam.googleapis.com/${pool.name}/attribute.env/${escEnvProject}/${envName}`,
  });

  const regionConfig = region ? `\n    gcp:region: ${region}` : "";

  // gcp-login takes the project number. Some Google APIs reject a project
  // number as the default project, so everything else uses the project ID.
  const yaml = pulumi.interpolate`values:
  gcp:
    login:
      fn::open::gcp-login:
        project: ${hostProjectNumber}
        oidc:
          workloadPoolId: ${pool.workloadIdentityPoolId}
          providerId: ${provider.workloadIdentityPoolProviderId}
          serviceAccount: ${account.email}
          tokenLifetime: ${tokenLifetime}
  pulumiConfig:
    gcp:project: ${hostProject}${regionConfig}
  environmentVariables:
    # Used by Pulumi Cloud account scans and Terraform:
    GOOGLE_PROJECT: ${hostProject}
    # Used by the Google Cloud client libraries:
    GOOGLE_CLOUD_PROJECT: ${hostProject}
    # The gcloud CLI reads the project from a different env var.
    # See: https://cloud.google.com/sdk/docs/properties#setting_properties_using_environment_variables
    CLOUDSDK_CORE_PROJECT: ${hostProject}
    GOOGLE_OAUTH_ACCESS_TOKEN: \${gcp.login.accessToken}
    CLOUDSDK_AUTH_ACCESS_TOKEN: \${gcp.login.accessToken}
    USE_GKE_GCLOUD_AUTH_PLUGIN: True
`;

  const environment = new pcloud.Environment(identity.name, {
    organization: escEnvOrg,
    project: escEnvProject,
    name: envName,
    yaml,
  });

  return { account, environment };
});

// Allows the service accounts' tokens to outlive Google's 1h default. This
// policy replaces any existing policy for the constraint on the host project.
if (tokenLifetimeSeconds > 3600) {
  // The Org Policy API rejects user credentials that don't name a quota project.
  const orgPolicyProvider = new gcp.Provider("orgpolicy", {
    project: hostProject,
    billingProject: hostProject,
    userProjectOverride: true,
  });

  new gcp.orgpolicy.Policy("token-lifetime", {
    parent: `projects/${hostProject}`,
    name: `projects/${hostProject}/policies/iam.allowServiceAccountCredentialLifetimeExtension`,
    spec: {
      rules: [{
        values: {
          allowedValues: created.map(c => c.account.email),
        },
      }],
    },
  }, { provider: orgPolicyProvider, dependsOn: services });
}

export const workloadIdentityPoolId = pool.workloadIdentityPoolId;
export const adminEnvironment = pulumi.interpolate`${escEnvOrg}/${escEnvProject}/${created[0].environment.name}`;
export const readOnlyEnvironment = pulumi.interpolate`${escEnvOrg}/${escEnvProject}/${created[1].environment.name}`;

function parseDuration(duration: string): number {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(duration);
  if (!match || duration === "") {
    throw new Error(`tokenLifetime ${duration} must look like 2h, 90m, or 1h30m`);
  }
  const [, h, m, s] = match.map(v => Number(v || 0));
  return h * 3600 + m * 60 + s;
}
