// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.
import * as pulumi from "@pulumi/pulumi";
import { AiApp } from "./components/ai-app";

const config = new pulumi.Config();

// The Bedrock model to invoke. Most regions offer Claude Haiku 5.5 only through
// an inference profile. "us." is the profile for regions in the US and Canada;
// the README lists the others, and says how to get access to the model.
const modelId = config.get("modelId") ?? "us.anthropic.claude-haiku-5-5";

const app = new AiApp("ai-app", {
    namePrefix: `${pulumi.getProject()}-${pulumi.getStack()}`,
    modelId,
    tags: {
        Project: "ai-app-infrastructure",
        Environment: pulumi.getStack(),
    },
});

export const endpointUrl = app.endpointUrl;
export const logResource = app.logResource;
export const runtimeIdentity = app.runtimeIdentity;
