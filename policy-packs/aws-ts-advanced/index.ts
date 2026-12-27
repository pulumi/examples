// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as compute from "./compute";
import { PolicyPack } from "@pulumi/policy";

// The image ID (AMI) `ami-0abcdef1234567890` and the instance type `t3.micro` are examples. Replace them with your own values.
const policies = new PolicyPack("awsSecRules", {
    policies: [
        compute.requireApprovedAmisById("approved-amis-by-id", [
            "ami-0abcdef1234567890",
        ]),
        compute.requireHealthChecksOnAsgElb("autoscaling-group-elb-healthcheck-required"),
        compute.requireInstanceTenancy(
            "dedicated-instance-tenancy",
            "dedicated",
            /* amis:*/ ["ami-0abcdef1234567890"],
            /* host IDs:*/ [],
        ),
        compute.requireInstanceType("desired-instance-type", /* instanceTypes:*/ ["t3.micro"]),
        compute.requireEbsOptimization("ebs-optimized-instance"),
        compute.requireDetailedMonitoring("ec2-instance-detailed-monitoring-enabled"),
        compute.requireEbsVolumesOnEc2Instances("ec2-volume-inuse-check"),
        compute.requireEbsEncryption("encrypted-volumes"),
        compute.requireElbLogging("elb-logging-enabled"),
    ],
});
