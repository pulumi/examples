// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";

// Create an ECS Fargate cluster.
const cluster = new aws.ecs.Cluster("cluster");

// Create a load balancer that listens on port 80 and accepts traffic from the Internet.
const alb = new awsx.lb.ApplicationLoadBalancer("net-lb");

// Create a repository for container images.
const repo = new awsx.ecr.Repository("repo", {
    forceDelete: true,
});

// Build and publish a Docker image to a private ECR registry.
const img = new awsx.ecr.Image("app-img", {
    repositoryUrl: repo.url,
    context: "./app",
    platform: "linux/amd64",
});

// Create a Fargate service task that can scale out.
const appService = new awsx.ecs.FargateService("app-svc", {
    cluster: cluster.arn,
    assignPublicIp: true,
    taskDefinitionArgs: {
        // Keep the logs for one day. Without a limit, AWS keeps them forever.
        logGroup: { args: { retentionInDays: 1 } },
        container: {
            name: "app",
            image: img.imageUri,
            cpu: 102 /* 10% of 1024*/,
            memory: 50 /* MB*/,
            portMappings: [{
                containerPort: 80,
                targetGroup: alb.defaultTargetGroup,
            }],
        },
    },
    desiredCount: 5,
});

// Export the Internet address for the service.
export const url = alb.loadBalancer.dnsName;
