// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as awsx from "@pulumi/awsx";
import * as echoserver from "./echoserver";
import * as eks from "@pulumi/eks";
import * as iam from "./iam";
import * as k8s from "@pulumi/kubernetes";
import * as nginx from "./nginx";
import * as pulumi from "@pulumi/pulumi";
import * as utils from "./utils";

const projectName = pulumi.getProject();

// Allocate a new VPC with custom settings, and a public & private subnet per AZ.
const vpc = new awsx.ec2.Vpc(`${projectName}`, {
    cidrBlock: "172.16.0.0/16",
    subnetSpecs: [
        { type: awsx.ec2.SubnetType.Public },
        { type: awsx.ec2.SubnetType.Private },
    ],
});

// Export VPC ID and Subnets.
export const vpcId = vpc.vpcId;
export const allVpcSubnets = pulumi.all([vpc.privateSubnetIds, vpc.publicSubnetIds])
                            .apply(([privateSubnetIds, publicSubnetIds]) => privateSubnetIds.concat(publicSubnetIds));

// Create 3 IAM Roles and matching InstanceProfiles to use with the nodegroups.
const roles = iam.createRoles(projectName, 3);
const instanceProfiles = iam.createInstanceProfiles(projectName, roles);

// Create an EKS cluster. The access entries let the nodes of each role join it.
const myCluster = new eks.Cluster(`${projectName}`, {
    vpcId: vpcId,
    subnetIds: allVpcSubnets,
    nodeAssociatePublicIpAddress: false,
    skipDefaultNodeGroup: true,
    authenticationMode: eks.AuthenticationMode.Api,
    accessEntries: Object.fromEntries(roles.map((role, i) => [
        `node-role-${i}`,
        { principalArn: role.arn, type: eks.AccessEntryType.EC2Linux },
    ])),
    enabledClusterLogTypes: ["api", "audit", "authenticator",
        "controllerManager", "scheduler"],
});
export const kubeconfig = myCluster.kubeconfig;
export const clusterName = myCluster.core.cluster.name;

// Create a Standard node group of t3.medium workers.
const ngStandard = utils.createNodeGroup(`${projectName}-ng-standard`, {
    instanceType: "t3.medium",
    desiredCapacity: 3,
    cluster: myCluster,
    instanceProfile: instanceProfiles[0],
});

// Create a 2xlarge node group of t3.2xlarge workers with taints on the nodes
// dedicated for the NGINX Ingress Controller.
const ng2xlarge = utils.createNodeGroup(`${projectName}-ng-2xlarge`, {
    instanceType: "t3.2xlarge",
    desiredCapacity: 3,
    cluster: myCluster,
    instanceProfile: instanceProfiles[1],
    taints: {"nginx": { value: "true", effect: "NoSchedule"}},
});

// Create a Namespace for NGINX Ingress Controller and the echoserver workload.
const namespace = new k8s.core.v1.Namespace("apps", undefined, { provider: myCluster.provider });
export const namespaceName = namespace.metadata.name;

// Deploy the NGINX Ingress Controller on the specified node group.
const image: string = "registry.k8s.io/ingress-nginx/controller:v1.15.1";
const ingressClass: string = "my-nginx-class";
const nginxService = nginx.create("nginx-ing-cntlr", {
    image: image,
    replicas: 3,
    namespace: namespaceName,
    ingressClass: ingressClass,
    provider: myCluster.provider,
    nodeSelectorTermValues: ["t3.2xlarge"],
});
export const nginxServiceUrl = nginxService.status.loadBalancer.ingress[0].hostname;

// Deploy the echoserver Workload on the Standard node group.
const echoserverDeployment = echoserver.create("echoserver", {
    replicas: 3,
    namespace: namespaceName,
    ingressClass: ingressClass,
    provider: myCluster.provider,
});
