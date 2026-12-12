// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pcloud from "@pulumi/pulumiservice";
import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();
const awsConfig = new pulumi.Config("aws");

const region = awsConfig.get("region");

// AWS allows one OIDC provider per issuer URL in an account. Create it only in
// the stack that owns it; every other stack looks it up.
const createOidcProvider = config.getBoolean("createOidcProvider") ?? false;

// AdministratorAccess matches what `pulumi env setup aws` grants for Pulumi
// programs. PowerUserAccess is enough for programs that don't manage IAM.
const adminPolicyArns = config.getObject<string[]>("adminPolicyArns") || ["arn:aws:iam::aws:policy/AdministratorAccess"];
const readOnlyPolicyArns = config.getObject<string[]>("readOnlyPolicyArns") || ["arn:aws:iam::aws:policy/ReadOnlyAccess"];

const escEnvOrg = config.get("escEnvOrg") || pulumi.getOrganization();
const escEnvProject = config.get("escEnvProject") || "aws";
const issuer = config.get("issuer") || "https://api.pulumi.com/oidc";
// IAM condition keys name the provider by its URL without the scheme.
const issuerKey = issuer.replace(/^https:\/\//, "");
const audience = `aws:${escEnvOrg}`;

// An IAM role allows 1h sessions unless its maximum is raised, and a Pulumi
// operation fails once its credentials expire. 2h matches aws-login's default.
// Setting the role's maximum and the environment's duration from one value
// keeps them in step.
const sessionDuration = config.get("sessionDuration") || "2h";
const sessionDurationSeconds = parseDuration(sessionDuration);
if (sessionDurationSeconds < 3600 || sessionDurationSeconds > 12 * 3600) {
    throw new Error(`sessionDuration ${sessionDuration} must be between 1h and 12h`);
}

const accountId = aws.getCallerIdentityOutput().accountId;

let oidcProviderArn: pulumi.Output<string>;
if (createOidcProvider) {
    oidcProviderArn = new aws.iam.OpenIdConnectProvider("pulumi-esc", {
        url: issuer,
        clientIdLists: [audience],
    }).arn;
} else {
    // The provider's audiences are one list with no resource of its own, so this
    // stack can't add to it without overwriting other stacks' audiences.
    const existing = aws.iam.getOpenIdConnectProviderOutput({ url: issuer });
    oidcProviderArn = pulumi.all([existing.arn, existing.clientIdLists]).apply(([arn, clientIds]) => {
        if (!clientIds.includes(audience)) {
            throw new Error(
                `The OIDC provider ${arn} doesn't accept the audience ${audience}. Add it with:\n` +
                `  aws iam add-client-id-to-open-id-connect-provider --open-id-connect-provider-arn ${arn} --client-id ${audience}`);
        }
        return arn;
    });
}

interface Identity {
    name: string;
    policyArns: string[];
}

const identities: Identity[] = [
    { name: "admin", policyArns: adminPolicyArns },
    { name: "readonly", policyArns: readOnlyPolicyArns },
];

const created = identities.map(identity => {
    const envName = pulumi.interpolate`${accountId}-${identity.name}`;

    // The subject names the environment that defines fn::open::aws-login, even
    // when another environment imports it, because the environment sets
    // subjectAttributes to currentEnvironment.name. Without the sub condition,
    // every environment in the organization could assume the role.
    const role = new aws.iam.Role(`pulumi-esc-${identity.name}`, {
        description: pulumi.interpolate`Pulumi ESC environment ${escEnvOrg}/${escEnvProject}/${envName}`,
        maxSessionDuration: sessionDurationSeconds,
        assumeRolePolicy: pulumi.jsonStringify({
            Version: "2012-10-17",
            Statement: [{
                Effect: "Allow",
                Principal: { Federated: oidcProviderArn },
                Action: "sts:AssumeRoleWithWebIdentity",
                Condition: {
                    StringEquals: {
                        [`${issuerKey}:aud`]: audience,
                        [`${issuerKey}:sub`]: pulumi.interpolate`pulumi:environments:pulumi.organization.login:${escEnvOrg}:currentEnvironment.name:${escEnvProject}/${envName}`,
                    },
                },
            }],
        }),
    });

    identity.policyArns.forEach((policyArn, i) => {
        new aws.iam.RolePolicyAttachment(`pulumi-esc-${identity.name}-${i}`, {
            role: role.name,
            policyArn,
        });
    });

    const regionConfig = region ? `
  pulumiConfig:
    aws:region: ${region}` : "";
    const regionEnvVar = region ? `
    AWS_REGION: ${region}` : "";

    const yaml = pulumi.interpolate`values:
  aws:
    login:
      fn::open::aws-login:
        oidc:
          roleArn: ${role.arn}
          sessionName: pulumi-esc
          duration: ${sessionDuration}
          subjectAttributes:
            - currentEnvironment.name${regionConfig}
  environmentVariables:
    AWS_ACCESS_KEY_ID: \${aws.login.accessKeyId}
    AWS_SECRET_ACCESS_KEY: \${aws.login.secretAccessKey}
    AWS_SESSION_TOKEN: \${aws.login.sessionToken}${regionEnvVar}
`;

    const environment = new pcloud.Environment(identity.name, {
        organization: escEnvOrg,
        project: escEnvProject,
        name: envName,
        yaml,
    });

    return { role, environment };
});

export const oidcProvider = oidcProviderArn;
export const adminRoleArn = created[0].role.arn;
export const readOnlyRoleArn = created[1].role.arn;
export const adminEnvironment = pulumi.interpolate`${escEnvOrg}/${escEnvProject}/${created[0].environment.name}`;
export const readOnlyEnvironment = pulumi.interpolate`${escEnvOrg}/${escEnvProject}/${created[1].environment.name}`;

function parseDuration(duration: string): number {
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(duration);
    if (!match || duration === "") {
        throw new Error(`sessionDuration ${duration} must look like 2h, 90m, or 1h30m`);
    }
    const [, h, m, s] = match.map(v => Number(v || 0));
    return h * 3600 + m * 60 + s;
}
