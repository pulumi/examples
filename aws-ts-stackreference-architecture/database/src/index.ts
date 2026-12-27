// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.
import * as aws from "@pulumi/aws";
import * as random from "@pulumi/random";
import { Config, StackReference, getStack } from "@pulumi/pulumi";
import {RdsInstance} from "./database.js";

const config = new Config();

export const dbUsername = config.require("dbUsername");
export const dbPassword = config.requireSecret("dbPassword");
export const dbName = config.require("dbName");

const finalSnapshotIdentifier = config.get("finalSnapshotIdentifier")
    || new random.RandomString("my-random-string", {
    length: 10,
    numeric: false,
    special: false,
}).result;
const networkingStack = new StackReference(config.require("networkingStack"));
const baseTags = {
    Project: "Pulumi Demo",
    PulumiStack: getStack(),
};

const rds = new RdsInstance("db-instance", {
    description: `${baseTags.Project} DB Instance`,
    baseTags: baseTags,

    subnetIds: networkingStack.getOutput("dataVpcPrivateSubnetIds"),

    username: dbUsername,
    password: dbPassword,
    initalDbName: dbName,

    allocatedStorage: 40,
    engineVersion: "17",
    instanceClass: aws.rds.InstanceType.R5_Large,
    storageType: "gp2",

    finalSnapshotIdentifier: finalSnapshotIdentifier,

    sendEnhancedLogsToCloudwatch: true,
    monitoringInterval: 10,

    securityGroupIds: [networkingStack.getOutput("peeredSecurityGroupId")],
});

export const dbEndpoint = rds.instanceEndpoint();
export const dbPort = rds.instancePort();
export const dbAddress = rds.instanceAddress();
