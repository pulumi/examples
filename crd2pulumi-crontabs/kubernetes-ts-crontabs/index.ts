// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as crontabs from "@pulumi/crontabs";
import * as k8s from "@pulumi/kubernetes";
import * as pulumi from "@pulumi/pulumi";

// Register the CronTab CRD.
const cronTabDefinition = new k8s.yaml.v2.ConfigFile("my-crontab-definition", {
    file: "../crontab.yaml",
});

// Here's the old way using the untyped CustomResource API:
//
// const myCronTab = new k8s.apiextensions.CustomResource(
//    "my-new-cron-object",
//    {
//        apiVersion: "stable.example.com/v1",
//        kind: "CronTab",
//        metadata: {
//            name: "my-new-cron-object",
//        },
//        spec: {
//            cronSpec: "* * * * */5",
//            image: "my-awesome-cron-image"
//        }
//    }
// )

const myCronTab = new crontabs.stable.v1.CronTab("my-new-cron-object",
{
    metadata: {
        name: "my-new-cron-object",
    },
    spec: {
        cronSpec: "* * * * */5",
        image: "my-awesome-cron-image",
    },
}, { dependsOn: cronTabDefinition });

export const urn = myCronTab.urn;
