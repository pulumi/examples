// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure";
import * as pulumi from "@pulumi/pulumi";
import { CosmosApp, GlobalContext, RegionalContext } from "./cosmosApp";
import { CosmosClient } from "@azure/cosmos";

// Read a list of target locations from the config file:
// Expecting a comma-separated list, e.g., "westus,eastus,westeurope"
const locations = new pulumi.Config().require("locations").split(",");

const resourceGroup = new azure.core.ResourceGroup("cosmosfunc-rg", {
    location: locations[0],
});

export const functions = new CosmosApp("functions", {
    resourceGroup,
    locations,
    databaseName: "productsdb",
    containerName: "products",
    factory: buildFunctionApp,
});

function buildFunctionApp({ cosmosAccount, database, container, opts }: GlobalContext) {
    return ({ location }: RegionalContext) => {
        const fn = new azure.appservice.HttpEventSubscription(`geturl-${location}`, {
            resourceGroup,
            location,
            route: "{key}",
            // The default is Node.js 14, which Azure Functions no longer supports. Node.js 24 needs a 64-bit process.
            nodeVersion: "~24",
            siteConfig: { use32BitWorkerProcess: false },
            callbackFactory: () => {
                const client = new CosmosClient({
                    endpoint: cosmosAccount.endpoint.get(),
                    key: cosmosAccount.primaryKey.get(),
                    connectionPolicy: { preferredLocations: [location] },
                });
                const collection = client.database(database.name.get()).container(container.name.get());

                return async (_, request: azure.appservice.HttpRequest) => {
                    const key = request.params.key;
                    if (key === "ping") {
                        // Handle traffic manager live pings
                        return { status: 200, body: "Ping ACK" };
                    }

                    try {
                        const response = await collection.item(key, key).read();

                        return { status: 200, body: response.resource || `Document '${key}' not found` };
                    } catch (e) {
                        // Cosmos SDK throws an error for non-existing documents
                        return { status: 200, body: `Document '${key}' not found` };
                    }
                };
            },
        }, opts);

        return {
            id: fn.functionApp.id,
        };
    };
}
