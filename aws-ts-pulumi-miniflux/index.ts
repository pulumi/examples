// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";
import * as pulumi from "@pulumi/pulumi";

// Import our Pulumi configuration.
const config = new pulumi.Config();
const dbName = config.require("db_name");
const dbUsername = config.require("db_username");
const dbPassword = config.require("db_password");
const adminUsername = config.require("admin_username");
const adminPassword = config.require("admin_password");

// Get the default VPC of your account and its subnets.
const vpc = new aws.ec2.DefaultVpc("defaultVpc", {});
const subnets = aws.ec2.getSubnetsOutput({ filters: [{ name: "vpc-id", values: [vpc.id] }] });

// Create a new subnet group for the database.
const subnetGroup = new aws.rds.SubnetGroup("dbsubnets", {
    subnetIds: subnets.ids,
});

// Create a security group that lets the service, which runs in the same VPC, connect to the database.
const dbSecurityGroup = new aws.ec2.SecurityGroup("dbsecuritygroup", {
    vpcId: vpc.id,
    ingress: [{ protocol: "tcp", fromPort: 5432, toPort: 5432, cidrBlocks: [vpc.cidrBlock] }],
});

const cluster = new aws.ecs.Cluster("cluster", {});

// Create a new database, using the subnet and security groups.
const db = new aws.rds.Instance("db", {
    engine: "postgres",
    instanceClass: aws.rds.InstanceType.T3_Micro,
    allocatedStorage: 20,
    dbSubnetGroupName: subnetGroup.id,
    vpcSecurityGroupIds: [dbSecurityGroup.id],
    dbName: dbName,
    username: dbUsername,
    password: dbPassword,
    skipFinalSnapshot: true,
});

// Assemble a connection string for the Miniflux service.
const connectionString = pulumi.interpolate `postgres://${dbUsername}:${dbPassword}@${db.endpoint}/${dbName}?sslmode=require`;

const loadBalancer = new awsx.lb.ApplicationLoadBalancer("loadbalancer", { defaultTargetGroupPort: 8080 });

// Create a Fargate service consisting of just one container instance (since that's all we
// really need), passing it the cluster, DB connection and Pulumi config settings.
const service = new awsx.ecs.FargateService("service", {
    cluster: cluster.arn,
    desiredCount: 1,
    assignPublicIp: true,
    taskDefinitionArgs: {
        container: {
            name: "service",
            image: "miniflux/miniflux:latest",
            portMappings: [
                {containerPort: 8080, targetGroup: loadBalancer.defaultTargetGroup},
            ],
            environment: [
                { name: "DATABASE_URL", value: connectionString },
                { name: "RUN_MIGRATIONS", value: "1" },
                { name: "CREATE_ADMIN", value: "1" },
                { name: "ADMIN_USERNAME", value: adminUsername },
                { name: "ADMIN_PASSWORD", value: adminPassword },
            ],
        },
    },
}, {
    customTimeouts: {
        create: "20m",
        update: "20m",
        delete: "20m",
    },
});

// Export the publicly accessible URL.
export const url = pulumi.interpolate `http://${loadBalancer.loadBalancer.dnsName}:8080`;
