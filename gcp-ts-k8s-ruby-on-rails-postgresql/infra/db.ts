// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as config from "./config";
import * as gcp from "@pulumi/gcp";

// Provision a database for our Rails app.
export const instance = new gcp.sql.DatabaseInstance("web-db", {
    databaseVersion: "POSTGRES_18",
    settings: {
        // This small tier does not exist in the default edition, Enterprise Plus.
        edition: "ENTERPRISE",
        tier: "db-f1-micro",
        ipConfiguration: {
            authorizedNetworks: [{ value: "0.0.0.0/0" }],
        },
    },
    // Lets `pulumi destroy` delete the database. In production, keep the default, `true`.
    deletionProtection: false,
});

// Create a user with the configured credentials for the Rails app to use.
const user = new gcp.sql.User("web-db-user", {
    instance: instance.name,
    name: config.dbUsername,
    password: config.dbPassword,
}, {
    // Cloud SQL does not delete a user that owns tables. `pulumi destroy` deletes this one with its instance.
    deletedWith: instance,
});
