// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import {
    EnforcementLevel,
    ReportViolation,
    ResourceValidationArgs,
    ResourceValidationPolicy,
    StackValidationPolicy,
    validateResourceOfType,
} from "@pulumi/policy";

export function requireCloudWatchLogRetention(
    name: string,
    numDays: number,
    enforcementLevel: EnforcementLevel,
): ResourceValidationPolicy {
    return {
        name: name,
        description: "CloudWatch Log Retention Days Should Be Set",
        enforcementLevel: enforcementLevel,
        validateResource: validateResourceOfType(
            aws.cloudwatch.LogGroup,
            (logGroup, args, reportViolation) => {
                // Without a value, and with the value 0, the logs never expire.
                if (
                    !logGroup.retentionInDays ||
                    logGroup.retentionInDays > numDays
                ) {
                    reportViolation(
                        `Log Group Retention must be set to ${numDays.toString()} days or less`,
                    );
                }
            },
        ),
    };
}
