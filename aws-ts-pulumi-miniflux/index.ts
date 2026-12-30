// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";
import * as pulumi from "@pulumi/pulumi";

// Import our Pulumi configuration.
const config = new pulumi.Config();
const dbName = config.require("db_name");
const dbUsername = config.require("db_username");
const dbPassword = config.requireSecret("db_password");
const adminUsername = config.require("admin_username");
const adminPassword = config.requireSecret("admin_password");

// Get the default VPC of your account and its subnets.
const vpc = new aws.ec2.DefaultVpc("defaultVpc", {});
const subnets = aws.ec2.getSubnetsOutput({ filters: [{ name: "vpc-id", values: [vpc.id] }] });

// Create a new subnet group for the database.
const subnetGroup = new aws.rds.SubnetGroup("dbsubnets", {
    subnetIds: subnets.ids,
});

// Create a load balancer that sends the requests to the port of the Miniflux service.
const loadBalancer = new awsx.lb.ApplicationLoadBalancer("loadbalancer", { defaultTargetGroupPort: 8080 });

// The service accepts connections only from the load balancer.
const serviceSecurityGroup = new aws.ec2.SecurityGroup("servicesecuritygroup", {
    vpcId: vpc.id,
    ingress: [{ protocol: "tcp", fromPort: 8080, toPort: 8080, securityGroups: loadBalancer.loadBalancer.securityGroups }],
    egress: [{ protocol: "-1", fromPort: 0, toPort: 0, cidrBlocks: ["0.0.0.0/0"] }],
});

// The database accepts connections only from the service.
const dbSecurityGroup = new aws.ec2.SecurityGroup("dbsecuritygroup", {
    vpcId: vpc.id,
    ingress: [{ protocol: "tcp", fromPort: 5432, toPort: 5432, securityGroups: [serviceSecurityGroup.id] }],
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

// Create a Fargate service consisting of just one container instance (since that's all we
// really need), passing it the cluster, DB connection and Pulumi config settings.
const service = new awsx.ecs.FargateService("service", {
    cluster: cluster.arn,
    desiredCount: 1,
    networkConfiguration: {
        subnets: loadBalancer.loadBalancer.subnets,
        securityGroups: [serviceSecurityGroup.id],
        // The default VPC has only public subnets. In these, the service must have
        // a public IP address to get its image.
        assignPublicIp: true,
    },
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
