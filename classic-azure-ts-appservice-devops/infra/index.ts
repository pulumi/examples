// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure";
import * as pulumi from "@pulumi/pulumi";

// use first 10 characters of the stackname as prefix for resource names
const prefix = pulumi.getStack().substring(0, 9);

const resourceGroup = new azure.core.ResourceGroup(`${prefix}-rg`, {
        location: azure.Locations.WestUS2,
    });

const resourceGroupArgs = {
    resourceGroupName: resourceGroup.name,
    location: resourceGroup.location,
};

// Storage Account name must be lowercase and cannot have any dash characters
const storageAccountName = `${prefix.toLowerCase().replace(/-/g, "")}sa`;
const storageAccount = new azure.storage.Account(storageAccountName, {
    ...resourceGroupArgs,

    accountKind: "StorageV2",
    accountTier: "Standard",
    accountReplicationType: "LRS",
});


const appServicePlan = new azure.appservice.ServicePlan(`${prefix}-asp`, {
    ...resourceGroupArgs,

    osType: "Windows",
    skuName: "B1",
});



const storageContainer = new azure.storage.Container(`${prefix}-c`, {
    storageAccountId: storageAccount.id,
    containerAccessType: "private",
});

const blob = new azure.storage.Blob(`${prefix}-b`, {
    storageContainerId: storageContainer.id,
    type: "Block",

    source: new pulumi.asset.FileArchive("../src/bin/Release/net8.0/publish"),
});

const codeBlobUrl = azure.storage.signedBlobReadUrl(blob, storageAccount);

const appInsights = new azure.appinsights.Insights(`${prefix}-ai`, {
    ...resourceGroupArgs,

    applicationType: "web",
});


// Get the password to use for SQL from config.
const config = new pulumi.Config();
const username = config.require("sqlUsername");
const pwd = config.require("sqlPassword");

const sqlServer = new azure.mssql.Server(`${prefix}-sql`, {
    ...resourceGroupArgs,

    administratorLogin: username,
    administratorLoginPassword: pwd,
    version: "12.0",
});

const database = new azure.mssql.Database(`${prefix}-db`, {
    serverId: sqlServer.id,
    skuName: "Basic",
    // The most that Basic allows. Without it, the update of an existing database keeps the old maximum, which can be higher.
    maxSizeGb: 2,
});

const app = new azure.appservice.WindowsWebApp(`${prefix}-as`, {
    ...resourceGroupArgs,

    servicePlanId: appServicePlan.id,

    siteConfig: {
        // The app opens the database when it starts. Always On could start it before the firewall rules below exist.
        alwaysOn: false,
        applicationStack: {
            currentStack: "dotnet",
            dotnetVersion: "v8.0",
        },
    },

    appSettings: {
        APPINSIGHTS_INSTRUMENTATIONKEY: appInsights.instrumentationKey,
        APPLICATIONINSIGHTS_CONNECTION_STRING: pulumi.interpolate`InstrumentationKey=${appInsights.instrumentationKey}`,
        ApplicationInsightsAgent_EXTENSION_VERSION: "~2",
        ASPNETCORE_ENVIRONMENT: "Development",
        WEBSITE_RUN_FROM_PACKAGE: codeBlobUrl,
    },

    connectionStrings: [{
        name: "MyDbConnection",
        value:
            pulumi.all([sqlServer.name, database.name]).apply(([server, db]) =>
                `Server=tcp:${server}.database.windows.net;initial catalog=${db};user ID=${username};password=${pwd};Min Pool Size=0;Max Pool Size=30;Persist Security Info=true;`),
        type: "SQLAzure",
    }],
});

const firewallRules = app.outboundIpAddresses.apply(
    ips => ips.split(",").map(
        ip => new azure.mssql.FirewallRule(`FR${ip}`, {
            endIpAddress: ip,
            serverId: sqlServer.id,
            startIpAddress: ip,
        }),
    ));

export const endpoint = pulumi.interpolate `https://${app.defaultHostname}`;
