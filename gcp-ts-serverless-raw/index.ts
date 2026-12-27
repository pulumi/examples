// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as gcp from "@pulumi/gcp";
import { asset } from "@pulumi/pulumi";

const location = gcp.config.region ?? "us-central1";

const bucket = new gcp.storage.Bucket("bucket", {
  location: "US",
});

// Google Cloud Function in Python

const bucketObjectPython = new gcp.storage.BucketObject("python-zip", {
  bucket: bucket.name,
  source: new asset.AssetArchive({
    ".": new asset.FileArchive("./pythonfunc"),
  }),
});

const functionPython = new gcp.cloudfunctionsv2.Function("python-func", {
  location,
  buildConfig: {
    runtime: "python314",
    entryPoint: "handler",
    source: {
      storageSource: {
        bucket: bucket.name,
        object: bucketObjectPython.name,
        generation: bucketObjectPython.generation,
      },
    },
  },
  serviceConfig: {
    availableMemory: "128Mi",
  },
});

// Allow everyone to call the function, which is a Cloud Run service with the same name.
const pyInvoker = new gcp.cloudrunv2.ServiceIamMember("py-invoker", {
  project: functionPython.project,
  location: functionPython.location,
  name: functionPython.name,
  role: "roles/run.invoker",
  member: "allUsers",
});

export const pythonEndpoint = functionPython.url;

// Google Cloud Function in Go

const bucketObjectGo = new gcp.storage.BucketObject("go-zip", {
  bucket: bucket.name,
  source: new asset.AssetArchive({
    ".": new asset.FileArchive("./gofunc"),
  }),
});

const functionGo = new gcp.cloudfunctionsv2.Function("go-func", {
  location,
  buildConfig: {
    runtime: "go127",
    entryPoint: "Handler",
    source: {
      storageSource: {
        bucket: bucket.name,
        object: bucketObjectGo.name,
        generation: bucketObjectGo.generation,
      },
    },
  },
  serviceConfig: {
    availableMemory: "128Mi",
  },
});

const goInvoker = new gcp.cloudrunv2.ServiceIamMember("go-invoker", {
  project: functionGo.project,
  location: functionGo.location,
  name: functionGo.name,
  role: "roles/run.invoker",
  member: "allUsers",
});

export const goEndpoint = functionGo.url;

// Google Cloud Function in TypeScript

const tsBucketObject = new gcp.storage.BucketObject("ts-zip", {
  bucket: bucket.name,
  source: new asset.AssetArchive({
    ".": new asset.FileArchive("./typescriptfunc"),
  }),
});

const tsFunction = new gcp.cloudfunctionsv2.Function("ts-func", {
  location,
  buildConfig: {
    runtime: "nodejs24",
    entryPoint: "handler",
    source: {
      storageSource: {
        bucket: bucket.name,
        object: tsBucketObject.name,
        generation: tsBucketObject.generation,
      },
    },
  },
  serviceConfig: {
    availableMemory: "256Mi",
  },
});

const tsInvoker = new gcp.cloudrunv2.ServiceIamMember("ts-invoker", {
  project: tsFunction.project,
  location: tsFunction.location,
  name: tsFunction.name,
  role: "roles/run.invoker",
  member: "allUsers",
});

export const tsEndpoint = tsFunction.url;
