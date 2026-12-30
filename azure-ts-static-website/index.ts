// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as cdn from "@pulumi/azure-native/cdn";
import * as pulumi from "@pulumi/pulumi";
import * as resources from "@pulumi/azure-native/resources";
import * as storage from "@pulumi/azure-native/storage";

const resourceGroup = new resources.ResourceGroup("resourceGroup");

const profile = new cdn.Profile("profile", {
    location: "global",
    resourceGroupName: resourceGroup.name,
    sku: {
        name: cdn.SkuName.Standard_AzureFrontDoor,
    },
});

const storageAccount = new storage.StorageAccount("storageaccount", {
    enableHttpsTrafficOnly: true,
    kind: storage.Kind.StorageV2,
    resourceGroupName: resourceGroup.name,
    sku: {
        name: storage.SkuName.Standard_LRS,
    },
});

// Enable static website support
const staticWebsite = new storage.StorageAccountStaticWebsite("staticWebsite", {
    accountName: storageAccount.name,
    resourceGroupName: resourceGroup.name,
    indexDocument: "index.html",
    error404Document: "404.html",
});

// Upload the files
["index.html", "404.html"].map(name =>
    new storage.Blob(name, {
        resourceGroupName: resourceGroup.name,
        accountName: storageAccount.name,
        containerName: staticWebsite.containerName,
        source: new pulumi.asset.FileAsset(`./wwwroot/${name}`),
        contentType: "text/html",
    }),
);

// Web endpoint to the website
export const staticEndpoint = storageAccount.primaryEndpoints.web;

// Optionally, add a CDN.
const endpointOrigin = storageAccount.primaryEndpoints.apply(ep => ep.web.replace("https://", "").replace("/", ""));
const endpoint = new cdn.AFDEndpoint("endpoint", {
    enabledState: cdn.EnabledState.Enabled,
    location: "global",
    profileName: profile.name,
    resourceGroupName: resourceGroup.name,
});

const originGroup = new cdn.AFDOriginGroup("originGroup", {
    loadBalancingSettings: {
        sampleSize: 4,
        successfulSamplesRequired: 3,
    },
    profileName: profile.name,
    resourceGroupName: resourceGroup.name,
});

const origin = new cdn.AFDOrigin("origin", {
    hostName: endpointOrigin,
    originGroupName: originGroup.name,
    originHostHeader: endpointOrigin,
    priority: 1,
    profileName: profile.name,
    resourceGroupName: resourceGroup.name,
    weight: 1000,
});

const route = new cdn.Route("route", {
    // Without this setting, Front Door does not cache.
    cacheConfiguration: {
        queryStringCachingBehavior: cdn.AfdQueryStringCachingBehavior.IgnoreQueryString,
    },
    endpointName: endpoint.name,
    forwardingProtocol: cdn.ForwardingProtocol.HttpsOnly,
    linkToDefaultDomain: cdn.LinkToDefaultDomain.Enabled,
    originGroup: {
        id: originGroup.id,
    },
    patternsToMatch: ["/*"],
    profileName: profile.name,
    resourceGroupName: resourceGroup.name,
    supportedProtocols: [cdn.AFDEndpointProtocols.Https],
}, {
    // The origin group must not be empty when the route is created.
    dependsOn: [origin],
});

// CDN endpoint to the website.
// Allow it some time after the deployment to get ready.
export const cdnEndpoint = pulumi.interpolate`https://${endpoint.hostName}/`;
