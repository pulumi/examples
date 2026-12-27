// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as compute from "./compute";
import { PolicyPack } from "@pulumi/policy";

// `ami-0abcdef1234567890` is an example. Replace it with the IDs of your own images (AMIs).
const policies = new PolicyPack("awsSecRules", {
    policies: [
        compute.requireApprovedAmisById("approved-amis-by-id", [
            "ami-0abcdef1234567890",
        ]),
        compute.requireHealthChecksOnAsgElb("autoscaling-group-elb-healthcheck-required"),
        compute.requireInstanceTenancy(
            "dedicated-instance-tenancy",
            "DEDICATED",
            /* amis:*/ ["ami-0abcdef1234567890"],
            /* host IDs:*/ [],
        ),
        compute.requireInstanceType("desired-instance-type", /* instanceTypes:*/ []),
        compute.requireEbsOptimization("ebs-optimized-instance"),
        compute.requireDetailedMonitoring("ec2-instance-detailed-monitoring-enabled"),
        compute.requireEbsVolumesOnEc2Instances("ec2-volume-inuse-check"),
        compute.requireEbsEncryption("encrypted-volumes"),
        compute.requireElbLogging("elb-logging-enabled"),
    ],
});
