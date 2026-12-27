// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";
import * as pulumi from "@pulumi/pulumi";

// Get the password to use for Redis from config.
const config = new pulumi.Config();
const redisPassword = config.require("redisPassword");
const redisPort = 6379;

// An explicit cluster to run the services in. Without one, the services fall back
// to an account's "default" cluster, which does not necessarily exist.
const cluster = new aws.ecs.Cluster("voting-app-cluster", {});

// The load balancer in front of Redis. Redis does not use HTTP, so this is a network
// load balancer. It is internal, because only the frontend connects to Redis.
const redisLB = new awsx.lb.NetworkLoadBalancer("voting-app-cache", {
    internal: true,
    listener: { port: redisPort },
    // With `networkMode: awsvpc`, the target type must be `ip` and the target group
    // port must match the container port.
    defaultTargetGroup: { port: redisPort, targetType: "ip" },
});

// The Redis task has a public IP, so this security group accepts connections only
// from the VPC.
const vpc = aws.ec2.getVpcOutput({ default: true });
const redisSecurityGroup = new aws.ec2.SecurityGroup("voting-app-cache", {
    vpcId: vpc.id,
    ingress: [{ protocol: "tcp", fromPort: redisPort, toPort: redisPort, cidrBlocks: [vpc.cidrBlock] }],
    egress: [{ protocol: "-1", fromPort: 0, toPort: 0, cidrBlocks: ["0.0.0.0/0"] }],
});

// The data layer for the application
// Use the 'image' property to point to a pre-built Docker image.
const redisCache = new awsx.ecs.FargateService("voting-app-cache", {
    cluster: cluster.arn,
    networkConfiguration: {
        subnets: redisLB.loadBalancer.subnets,
        securityGroups: [redisSecurityGroup.id],
        // The default VPC has no private subnets, so the tasks need a public IP in
        // order to pull their images.
        assignPublicIp: true,
    },
    taskDefinitionArgs: {
        container: {
            name: "redis",
            image: "redis:alpine",
            memory: 512,
            portMappings: [{ containerPort: redisPort, targetGroup: redisLB.defaultTargetGroup }],
            command: ["redis-server", "--requirepass", redisPassword],
        },
    },
});

const redisEndpoint = redisLB.loadBalancer.dnsName;
const redistHostPort = redisLB.defaultTargetGroup.port;

// A custom container for the frontend, which is a Python Flask app
// Use the 'build' property to specify a folder that contains a Dockerfile.
// Pulumi builds the container for you and pushes to an ECR registry
const frontendLB = new awsx.lb.ApplicationLoadBalancer("voting-app-frontend", {});
const repo = new awsx.ecr.Repository("repo", {});
const image = new awsx.ecr.Image("voting-app-frontend", {
    repositoryUrl: repo.url,
    context: "./frontend",
    // Fargate uses x86_64 by default. Without this line, an ARM machine builds an ARM image.
    platform: "linux/amd64",
});
const frontend = new awsx.ecs.FargateService("voting-app-frontend", {
    cluster: cluster.arn,
    assignPublicIp: true,
    taskDefinitionArgs: {
        container: {
            name: "votingAppFrontend",
            image: image.imageUri,
            memory: 512,
            portMappings: [{ containerPort: 80, targetGroup: frontendLB.defaultTargetGroup }],
            environment: pulumi.all([redisEndpoint, redistHostPort]).apply(([e, p]) => [
                { name: "REDIS", value: e },
                { name: "REDIS_PORT", value: p?.toString() },
                { name: "REDIS_PWD", value: redisPassword },
            ]),
        },
    },
});

// Export a variable that will be displayed during 'pulumi up'
export const frontendURL = pulumi.interpolate`http://${frontendLB.loadBalancer.dnsName}:${frontendLB.defaultTargetGroup.port}`;
