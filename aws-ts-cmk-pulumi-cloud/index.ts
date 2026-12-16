// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.
import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();

// The Pulumi Cloud organization whose data the key protects. Defaults to the
// organization this stack belongs to.
const pulumiOrg = config.get("pulumiOrganization") || pulumi.getOrganization();

// The account's api.pulumi.com/oidc OIDC provider. It's shared by everything in the
// account that trusts Pulumi OIDC tokens, such as Pulumi ESC and other keys' stacks,
// so this program uses it rather than owning it.
const oidcProviderArn = config.require("oidcProviderArn");

const oidcIssuer = "api.pulumi.com/oidc";
const audience = `aws:${pulumiOrg}`;
const subject = `pulumi:cmk:pulumi.organization.login:${pulumiOrg}`;

const providerArn = aws.iam.getOpenIdConnectProviderOutput({ arn: oidcProviderArn }).apply(p => {
    if (!p.clientIdLists.includes(audience)) {
        throw new Error(
            `The OIDC provider ${p.arn} doesn't list the audience "${audience}". ` +
            "Add it to the provider's audiences, then run this program again.");
    }
    return p.arn;
});

// The role trusts only the tokens Pulumi Cloud issues for this organization's
// customer managed keys, so other Pulumi OIDC tokens for the same audience can't assume it.
const role = new aws.iam.Role("pulumi-cloud-cmk", {
    description: `Lets Pulumi Cloud use the customer managed key for the ${pulumiOrg} organization`,
    assumeRolePolicy: aws.iam.getPolicyDocumentOutput({
        statements: [{
            effect: "Allow",
            actions: ["sts:AssumeRoleWithWebIdentity"],
            principals: [{ type: "Federated", identifiers: [providerArn] }],
            conditions: [
                { test: "StringEquals", variable: `${oidcIssuer}:aud`, values: [audience] },
                { test: "StringEquals", variable: `${oidcIssuer}:sub`, values: [subject] },
            ],
        }],
    }).json,
});

const accountId = aws.getCallerIdentityOutput().accountId;
const partition = aws.getPartitionOutput().partition;

// Deleting the key makes everything it protects unrecoverable, so the stack
// refuses to delete it. To stop using the key, disable it in Pulumi Cloud first.
const key = new aws.kms.Key("pulumi-cloud-cmk", {
    description: `Pulumi Cloud customer managed key for the ${pulumiOrg} organization`,
    keyUsage: "ENCRYPT_DECRYPT",
    customerMasterKeySpec: "SYMMETRIC_DEFAULT",
    enableKeyRotation: true,
    deletionWindowInDays: 30,
    policy: aws.iam.getPolicyDocumentOutput({
        statements: [
            {
                sid: "EnableAccountAdministration",
                effect: "Allow",
                principals: [{ type: "AWS", identifiers: [pulumi.interpolate`arn:${partition}:iam::${accountId}:root`] }],
                actions: ["kms:*"],
                resources: ["*"],
            },
            {
                sid: "AllowPulumiCloudUse",
                effect: "Allow",
                principals: [{ type: "AWS", identifiers: [role.arn] }],
                actions: ["kms:Encrypt", "kms:Decrypt", "kms:GenerateDataKey"],
                resources: ["*"],
            },
        ],
    }).json,
}, {
    protect: true,
});

// Includes the stack name so that a second key for the same organization, such as
// a replacement during rotation, can live in the same account and Region. Alias
// names allow only letters, digits, and ":/_-", and stack names can contain periods.
const aliasSafe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "-");
new aws.kms.Alias("pulumi-cloud-cmk", {
    name: `alias/pulumi-cloud-${aliasSafe(pulumiOrg)}-${aliasSafe(pulumi.getStack())}`,
    targetKeyId: key.keyId,
});

export const roleArn = role.arn;
export const keyArn = key.arn;
