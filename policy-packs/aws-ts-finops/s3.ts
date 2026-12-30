// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import {
    EnforcementLevel,
    PolicyResource,
    ReportViolation,
    ResourceValidationArgs,
    ResourceValidationPolicy,
    StackValidationPolicy,
    validateResourceOfType,
} from "@pulumi/policy";

// Bucket Lifecycle exists
export function requireBucketLifecycleRules(
    name: string,
    enforcementLevel: EnforcementLevel,
): StackValidationPolicy {
    return {
        name: name,
        description: "Bucket should have lifecycle rules",
        enforcementLevel: enforcementLevel,
        // A stack policy, because the rules can be in a separate resource.
        validateStack: (stack, reportViolation) => {
            // The buckets that have a separate configuration. The dependency of
            // the property `bucket` identifies them, because a preview does not
            // know every name.
            const configured = new Set<string>();
            for (const resource of stack.resources) {
                const configuration = resource.asType(
                    aws.s3.BucketLifecycleConfiguration,
                );
                if (configuration?.rules?.length) {
                    const buckets = resource.propertyDependencies.bucket ?? [];
                    for (const bucket of buckets) {
                        configured.add(bucket.urn);
                    }
                }
            }
            for (const resource of stack.resources) {
                if (
                    resource.isType(aws.s3.Bucket) &&
                    !configured.has(resource.urn) &&
                    !hasLifecycleRules(resource)
                ) {
                    reportViolation(
                        "S3 Bucket must have lifecycle rules",
                        resource.urn,
                    );
                }
            }
        },
    };
}

// Rules on the bucket itself, in the deprecated property lifecycleRules.
function hasLifecycleRules(bucket: PolicyResource): boolean {
    try {
        return bucket.props.lifecycleRules?.length > 0;
    } catch {
        // A preview does not know the value for a new bucket. Then the bucket
        // has rules only if the program gets them from a different resource.
        return bucket.propertyDependencies.lifecycleRules?.length > 0;
    }
}

export function requireSpecificBucketExpirationDays(
    name: string,
    numDays: number,
    enforcementLevel: EnforcementLevel,
): ResourceValidationPolicy {
    return {
        name: name,
        description: "S3 Bucket Expiration Set",
        enforcementLevel: enforcementLevel,
        validateResource: [
            validateResourceOfType(
                aws.s3.Bucket,
                (bucket, args, reportViolation) => {
                    checkExpirationDays(
                        bucket.lifecycleRules,
                        numDays,
                        reportViolation,
                    );
                },
            ),
            validateResourceOfType(
                aws.s3.BucketLifecycleConfiguration,
                (configuration, args, reportViolation) => {
                    checkExpirationDays(
                        configuration.rules,
                        numDays,
                        reportViolation,
                    );
                },
            ),
        ],
    };
}

function checkExpirationDays(
    rules: { expiration?: { days?: number } }[] | undefined,
    numDays: number,
    reportViolation: ReportViolation,
) {
    for (const rule of rules ?? []) {
        const days = rule.expiration?.days;
        if (days === undefined || days > numDays) {
            reportViolation(
                `S3 Bucket lifecycle expiration should be set to ${numDays.toString()} days or less`,
            );
        }
    }
}
