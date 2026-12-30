// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";

// Create a resource group
const resourceGroup = new azure.core.ResourceGroup("resourceGroup");

// Create a storage account for Blobs
const storageAccount = new azure.storage.Account("storage", {
    resourceGroupName: resourceGroup.name,
    accountReplicationType: "LRS",
    accountTier: "Standard",
});

// The container to put our files into
const storageContainer = new azure.storage.Container("files", {
    storageAccountId: storageAccount.id,
    containerAccessType: "private",
});

// The App Service is the admin of the SQL Server, so it is created first. Its connection string contains the names of the
// server and the database, so we choose them here. The name of a SQL Server has to be globally unique.
const sqlServerName = new random.RandomId("sqlserver-name", { prefix: "sqlserver", byteLength: 4 }).hex;
const databaseName = "sqldb";

// The connection string that has no credentials in it: authertication will come through MSI
const connectionString = pulumi.interpolate`Server=tcp:${sqlServerName}.database.windows.net;Database=${databaseName};`;

// A file in Blob Storage that we want to access from the application
const textBlob = new azure.storage.Blob("text", {
    storageContainerId: storageContainer.id,
    type: "Block",
    source: "./README.md",
});

// A plan to host the App Service
const appServicePlan = new azure.appservice.ServicePlan("asp", {
    resourceGroupName: resourceGroup.name,
    osType: "Windows",
    skuName: "B1",
});

// ASP.NET deployment package
const blob = new azure.storage.Blob("zip", {
    storageContainerId: storageContainer.id,
    type: "Block",

    source: new pulumi.asset.FileArchive("./webapp/bin/Release/net10.0/publish"),
});

const clientConfig = azure.core.getClientConfig({ async: true });
const tenantId = clientConfig.then(config => config.tenantId);
const currentPrincipal = clientConfig.then(config => config.objectId);

// Key Vault to store secrets (e.g. Blob URL with SAS)
const vault = new azure.keyvault.KeyVault("vault", {
    resourceGroupName: resourceGroup.name,
    skuName: "standard",
    tenantId: tenantId,
});

// The current principal has to be granted permissions to Key Vault so that it can actually add and then remove
// secrets to/from the Key Vault. Otherwise, 'pulumi up' and 'pulumi destroy' operations will fail.
const currentPolicy = new azure.keyvault.AccessPolicy("current-policy", {
    keyVaultId: vault.id,
    tenantId: tenantId,
    objectId: currentPrincipal,
    secretPermissions: ["Delete", "Get", "List", "Purge", "Set"],
});

// Put the URL of the zip Blob to KV
const secret = new azure.keyvault.Secret("deployment-zip", {
    keyVaultId: vault.id,
    value: azure.storage.signedBlobReadUrl(blob, storageAccount),
}, { dependsOn: currentPolicy });
const secretUri = pulumi.interpolate`${vault.vaultUri}secrets/${secret.name}/${secret.version}`;

// The application hosted in App Service
const app = new azure.appservice.WindowsWebApp("app", {
    resourceGroupName: resourceGroup.name,
    servicePlanId: appServicePlan.id,

    // A system-assigned managed service identity to be used for authentication and authorization to the SQL Database and the Blob Storage
    identity: {
        type: "SystemAssigned",
    },

    siteConfig: {
        // Start the application with the first request: by then it has access to the Key Vault
        alwaysOn: false,
        applicationStack: {
            currentStack: "dotnet",
            dotnetVersion: "v10.0",
        },
    },

    appSettings: {
        // Website is deployed from a URL read from the Key Vault
        "WEBSITE_RUN_FROM_PACKAGE": pulumi.interpolate`@Microsoft.KeyVault(SecretUri=${secretUri})`,

        // Note that we simply provide the URL without SAS or keys
        "StorageBlobUrl": textBlob.url,
    },

    // A SQL connection string, still without secrets in it
    connectionStrings: [{
        name: "db",
        value: connectionString,
        type: "SQLAzure",
    }],
});

// Work around a preview issue https://github.com/pulumi/pulumi-azure/issues/192
const principalId = app.identity.apply(id => id!.principalId || "11111111-1111-1111-1111-111111111111");

// Grant App Service access to KV secrets
const policy = new azure.keyvault.AccessPolicy("app-policy", {
    keyVaultId: vault.id,
    tenantId: tenantId,
    objectId: principalId,
    secretPermissions: ["Get"],
});

// Azure SQL Server that we want to access from the application
const administratorLoginPassword = new random.RandomPassword("password", { length: 16, special: true }).result;
const sqlServer = new azure.mssql.Server("sqlserver", {
    name: sqlServerName,
    resourceGroupName: resourceGroup.name,
    // The login and password are required but won't be used in our application
    administratorLogin: "manualadmin",
    administratorLoginPassword,
    version: "12.0",
    // Make the App Service the admin of the SQL Server (double check if you want a more fine-grained security model in your real app)
    azureadAdministrator: {
        loginUsername: "adadmin",
        objectId: principalId,
        tenantId: tenantId,
    },
});

// Azure SQL Database that we want to access from the application
const database = new azure.mssql.Database("sqldb", {
    name: databaseName,
    serverId: sqlServer.id,
    skuName: "Basic",
});

// Grant access from App Service to the container in the storage
const blobPermission = new azure.authorization.Assignment("readblob", {
    principalId,
    scope: pulumi.interpolate`${storageAccount.id}/blobServices/default/containers/${storageContainer.name}`,
    roleDefinitionName: "Storage Blob Data Reader",
});

// Add SQL firewall exceptions
const firewallRules = app.outboundIpAddresses.apply(
    ips => ips.split(",").map(
        ip => new azure.mssql.FirewallRule(`FR${ip}`, {
            serverId: sqlServer.id,
            startIpAddress: ip,
            endIpAddress: ip,
        }),
    ));

export const endpoint = pulumi.interpolate `https://${app.defaultHostname}`;
export const appId = app.id;
