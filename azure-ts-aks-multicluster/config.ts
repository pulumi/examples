// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure-native";
import * as pulumi from "@pulumi/pulumi";

// Parse and export configuration variables for this stack.
const config = new pulumi.Config();
export const location = config.get("location") || "eastus";
export const sshPublicKey = config.require("sshPublicKey");
export const resourceGroup = new azure.resources.ResourceGroup("aks", {location: location});
