// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";

const config = new pulumi.Config("airflow");
const dbPassword = config.requireSecret("dbPassword");

const vpc = new awsx.ec2.DefaultVpc("default");

const cluster = new aws.ecs.Cluster("airflow");

// Create a load balancer for the Airflow UI, and one for Flower, which monitors the workers
const controllerLoadBalancer = new awsx.lb.ApplicationLoadBalancer("airflowcontroller", {
    listener: { port: 8080 },
    defaultTargetGroup: { healthCheck: { path: "/api/v2/monitor/health" } },
});

const flowerLoadBalancer = new awsx.lb.ApplicationLoadBalancer("airflower", {
    listener: { port: 5555 },
    defaultTargetGroup: { healthCheck: { path: "/healthcheck" } },
});

// The containers, the database and the cache can reach each other. From outside, only the load balancers
// can reach the containers.
const securityGroup = new aws.ec2.SecurityGroup("airflow", {
    vpcId: vpc.vpcId,
    ingress: [
        { protocol: "-1", fromPort: 0, toPort: 0, self: true },
        {
            protocol: "tcp",
            fromPort: 8080,
            toPort: 8080,
            securityGroups: [controllerLoadBalancer.defaultSecurityGroup.apply(g => g!.id)],
        },
        {
            protocol: "tcp",
            fromPort: 5555,
            toPort: 5555,
            securityGroups: [flowerLoadBalancer.defaultSecurityGroup.apply(g => g!.id)],
        },
    ],
    egress: [{ protocol: "-1", fromPort: 0, toPort: 0, cidrBlocks: ["0.0.0.0/0"] }],
});

const dbSubnets = new aws.rds.SubnetGroup("dbsubnets", {
    subnetIds: vpc.publicSubnetIds,
});

const db = new aws.rds.Instance("postgresdb", {
    engine: "postgres",

    instanceClass: "db.t3.micro",
    allocatedStorage: 20,

    dbSubnetGroupName: dbSubnets.id,
    vpcSecurityGroupIds: [securityGroup.id],

    dbName: "airflow",
    username: "airflow",
    password: dbPassword,

    skipFinalSnapshot: true,
});

const cacheSubnets = new aws.elasticache.SubnetGroup("cachesubnets", {
    subnetIds: vpc.publicSubnetIds,
});

const cacheCluster = new aws.elasticache.Cluster("cachecluster", {
    engine: "redis",

    nodeType: "cache.t3.micro",
    numCacheNodes: 1,

    subnetGroupName: cacheSubnets.id,
    securityGroupIds: [securityGroup.id],
});

const adminPassword = new random.RandomPassword("adminpassword", { length: 20, special: false });
const fernetKey = new random.RandomBytes("fernetkey", { length: 32 });
const secretKey = new random.RandomBytes("secretkey", { length: 64 });
const jwtSecret = new random.RandomBytes("jwtsecret", { length: 64 });

// All containers have the same settings. The base URL is the address of the UI, and also the address where the
// workers reach the API server.
const baseUrl = pulumi.interpolate`http://${controllerLoadBalancer.loadBalancer.dnsName}:8080`;
const environment = [
    { name: "AIRFLOW__CORE__EXECUTOR", value: "CeleryExecutor" },
    { name: "AIRFLOW__CORE__AUTH_MANAGER", value: "airflow.providers.fab.auth_manager.fab_auth_manager.FabAuthManager" },
    { name: "AIRFLOW__CORE__FERNET_KEY", value: fernetKey.base64 },
    { name: "AIRFLOW__API__BASE_URL", value: baseUrl },
    { name: "AIRFLOW__API__SECRET_KEY", value: secretKey.base64 },
    { name: "AIRFLOW__API_AUTH__JWT_SECRET", value: jwtSecret.base64 },
    {
        name: "AIRFLOW__DATABASE__SQL_ALCHEMY_CONN",
        value: pulumi.interpolate`postgresql+psycopg://airflow:${dbPassword.apply(encodeURIComponent)}@${db.endpoint}/airflow`,
    },
    { name: "AIRFLOW__CELERY__BROKER_URL", value: pulumi.interpolate`redis://${cacheCluster.cacheNodes[0].address}:6379/0` },
];

const repo = new awsx.ecr.Repository("repo", {
    forceDelete: true,
});

// All containers run the same image, with different commands
const image = new awsx.ecr.Image("airflow", {
    repositoryUrl: repo.url,
    context: "./airflow-container",
    platform: "linux/amd64",
}).imageUri;

const networkConfiguration = {
    subnets: vpc.publicSubnetIds,
    securityGroups: [securityGroup.id],
    assignPublicIp: true,
};

// The other containers of the controller wait until "migrate" is done
const dependsOn = [{ containerName: "migrate", condition: "SUCCESS" }];

const airflowController = new awsx.ecs.FargateService("airflowcontroller", {
    cluster: cluster.arn,
    networkConfiguration,
    desiredCount: 1,
    // The API server answers only after the migration of the database
    healthCheckGracePeriodSeconds: 600,
    taskDefinitionArgs: {
        cpu: "1024",
        memory: "4096",
        containers: {
            // Creates the tables in the database and the user "admin", and then stops
            "migrate": {
                name: "migrate",
                image,
                essential: false,
                environment: [
                    ...environment,
                    { name: "_AIRFLOW_DB_MIGRATE", value: "true" },
                    { name: "_AIRFLOW_WWW_USER_CREATE", value: "true" },
                    { name: "_AIRFLOW_WWW_USER_PASSWORD", value: adminPassword.result },
                ],
            },

            "api-server": {
                name: "api-server",
                image,
                portMappings: [{ containerPort: 8080, targetGroup: controllerLoadBalancer.defaultTargetGroup }],
                environment,
                command: ["api-server"],
                dependsOn,
            },

            "scheduler": {
                name: "scheduler",
                image,
                environment,
                command: ["scheduler"],
                dependsOn,
            },

            "dag-processor": {
                name: "dag-processor",
                image,
                environment,
                command: ["dag-processor"],
                dependsOn,
            },
        },
    },
});

const airflower = new awsx.ecs.FargateService("airflower", {
    cluster: cluster.arn,
    networkConfiguration,
    desiredCount: 1,
    healthCheckGracePeriodSeconds: 600,
    taskDefinitionArgs: {
        cpu: "512",
        memory: "1024",
        containers: {
            "flower": {
                name: "flower",
                image,
                portMappings: [{ containerPort: 5555, targetGroup: flowerLoadBalancer.defaultTargetGroup }],
                environment: [
                    ...environment,
                    // Flower shows the arguments of the tasks, and these contain tokens for the API server
                    { name: "AIRFLOW__CELERY__FLOWER_BASIC_AUTH", value: pulumi.interpolate`admin:${adminPassword.result}` },
                ],
                command: ["celery", "flower"],
            },
        },
    },
});

const airflowWorkers = new awsx.ecs.FargateService("airflowworkers", {
    cluster: cluster.arn,
    networkConfiguration,
    desiredCount: 3,
    taskDefinitionArgs: {
        cpu: "512",
        memory: "2048",
        containers: {
            "worker": {
                name: "worker",
                image,
                environment,
                command: ["celery", "worker"],
            },
        },
    },
});

export const airflowEndpoint = baseUrl;
export const flowerEndpoint = pulumi.interpolate`http://${flowerLoadBalancer.loadBalancer.dnsName}:5555`;
export const airflowPassword = adminPassword.result;
