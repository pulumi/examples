// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import { Runtime } from "@pulumi/aws/lambda";

interface Config {
    language: string;
    handler: string;
    runtime: Runtime;
    // The zip file that the image exports. Without it, Pulumi archives the whole folder.
    zipFile?: string;
}

export const lambdaSetup: Config[] = [
    {
        language: "dotnet",
        handler: "DotnetLambda::Lambda.Function::FunctionHandler",
        runtime: Runtime.Dotnet10,
    },
    {
        language: "go",
        handler: "bootstrap",
        runtime: Runtime.CustomAL2023,
        // This runtime needs an executable file, but Pulumi writes no file modes when it archives a folder.
        zipFile: "bootstrap.zip",
    },
    {
        language: "typescript",
        handler: "index.handler",
        runtime: Runtime.NodeJS24dX,
    },
    {
        language: "python",
        handler: "lambda.handler",
        runtime: Runtime.Python3d12,
    },
];
