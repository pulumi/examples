// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pcloud from "@pulumi/pulumiservice";
import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();

// AWS allows one OIDC provider per issuer URL in an account. In an account
// that already has one, set createOidcProvider to false to look it up instead.
const createOidcProvider = config.getBoolean("createOidcProvider") ?? true;

// AdministratorAccess matches what `pulumi env setup aws` grants for Pulumi
// programs. PowerUserAccess is enough for programs that don't manage IAM.
const adminPolicyArns = config.getObject<string[]>("adminPolicyArns") || ["arn:aws:iam::aws:policy/AdministratorAccess"];
const readOnlyPolicyArns = config.getObject<string[]>("readOnlyPolicyArns") || ["arn:aws:iam::aws:policy/ReadOnlyAccess"];

const escEnvOrg = config.get("escEnvOrg") || pulumi.getOrganization();
const escEnvProject = config.get("escEnvProject") || "aws";
// ESC gives environments in the "default" project a different OIDC audience
// and subject, so the trust policies below wouldn't match them.
if (escEnvProject === "default") {
    throw new Error("escEnvProject can't be \"default\": ESC uses a different OIDC audience and subject for that project, so the roles this example creates wouldn't trust it. Use another project name.");
}
const issuer = config.get("issuer") || "https://api.pulumi.com/oidc";
// IAM condition keys name the provider by its URL without the scheme.
const issuerKey = issuer.replace(/^https:\/\//, "");
const audience = `aws:${escEnvOrg}`;

// At the time of writing, ESC's aws-login defaults to a 2h session, but an IAM
// role allows only 1h unless its maximum session duration is raised. Setting
// both from one value keeps them in step. A Pulumi operation fails once its
// credentials expire, so raise this for operations that run longer.
const sessionDuration = config.get("sessionDuration") || "2h";
const sessionDurationSeconds = parseDuration(sessionDuration);
if (sessionDurationSeconds < 3600 || sessionDurationSeconds > 12 * 3600) {
    throw new Error(`sessionDuration ${sessionDuration} must be between 1h and 12h`);
}

const accountId = aws.getCallerIdentityOutput().accountId;
const region = aws.getRegionOutput().region;

let oidcProviderArn: pulumi.Output<string>;
if (createOidcProvider) {
    // Other stacks add their own audiences to this provider with the AWS CLI,
    // so this stack sets only the first audience and never resets the list.
    oidcProviderArn = new aws.iam.OpenIdConnectProvider("pulumi-esc", {
        url: issuer,
        clientIdLists: [audience],
    }, { ignoreChanges: ["clientIdLists"] }).arn;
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

// ReadOnlyAccess also allows reading the data inside resources. Denying those
// reads keeps the read-only environment to listing and describing the account's
// infrastructure, which is all Pulumi needs to preview or discover it.
const dataReadActions = [
    "s3:GetObject",
    "s3:GetObjectVersion",
    "dynamodb:GetItem",
    "dynamodb:BatchGetItem",
    "dynamodb:Query",
    "dynamodb:Scan",
    "ssm:GetParameter",
    "ssm:GetParameters",
    "ssm:GetParametersByPath",
    "ssm:GetParameterHistory",
    "logs:GetLogEvents",
    "logs:FilterLogEvents",
    "secretsmanager:GetSecretValue",
];

interface Identity {
    name: string;
    policyArns: string[];
    deniedActions?: string[];
}

const identities: Identity[] = [
    { name: "admin", policyArns: adminPolicyArns },
    { name: "readonly", policyArns: readOnlyPolicyArns, deniedActions: dataReadActions },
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

    if (identity.deniedActions) {
        new aws.iam.RolePolicy(`pulumi-esc-${identity.name}-deny-data-reads`, {
            role: role.name,
            policy: JSON.stringify({
                Version: "2012-10-17",
                Statement: [{
                    Effect: "Deny",
                    Action: identity.deniedActions,
                    Resource: "*",
                }],
            }),
        });
    }

    const yaml = pulumi.interpolate`values:
  aws:
    login:
      fn::open::aws-login:
        oidc:
          roleArn: ${role.arn}
          sessionName: pulumi-esc
          duration: ${sessionDuration}
          subjectAttributes:
            - currentEnvironment.name
  pulumiConfig:
    aws:region: ${region}
  environmentVariables:
    AWS_ACCESS_KEY_ID: \${aws.login.accessKeyId}
    AWS_SECRET_ACCESS_KEY: \${aws.login.secretAccessKey}
    AWS_SESSION_TOKEN: \${aws.login.sessionToken}
    AWS_REGION: ${region}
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
