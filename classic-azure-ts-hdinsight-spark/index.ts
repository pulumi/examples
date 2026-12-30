// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure";
import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();
const username = config.require("username");
const password = config.require("password");

// Create an Azure Resource Group
const resourceGroup = new azure.core.ResourceGroup("spark-rg");

// Create a storage account and a container for Spark
const storageAccount = new azure.storage.Account("sparksa", {
    resourceGroupName: resourceGroup.name,
    accountReplicationType: "LRS",
    accountTier: "Standard",
});

const storageContainer = new azure.storage.Container("spark", {
    storageAccountId: storageAccount.id,
    containerAccessType: "private",
});

// Create a Spark cluster in HDInsight
const sparkCluster = new azure.hdinsight.SparkCluster("myspark", {
    resourceGroupName: resourceGroup.name,
    clusterVersion: "5.1",
    componentVersion: {
        spark: "3.3",
    },
    tier: "Standard",
    tlsMinVersion: "1.2",
    storageAccounts: [{
        isDefault: true,
        storageAccountKey: storageAccount.primaryAccessKey,
        storageContainerId: pulumi.interpolate`${storageAccount.primaryBlobEndpoint}${storageContainer.name}`,
    }],
    gateway: {
        username,
        password,
    },
    roles: {
        headNode: {
            vmSize: "Standard_D4a_V4",
            username,
            password,
        },
        workerNode: {
            targetInstanceCount: 3,
            vmSize: "Standard_E2a_V4",
            username,
            password,
        },
        zookeeperNode: {
            vmSize: "Standard_D2a_V4",
            username,
            password,
        },
    },
});

// Export the endpoint
export const endpoint = pulumi.interpolate`https://${sparkCluster.httpsEndpoint}/`;
