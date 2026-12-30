// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as docker from "@pulumi/docker";
import * as gcp from "@pulumi/gcp";
import * as pulumi from "@pulumi/pulumi";

// Location to deploy Cloud Run services
const location = gcp.config.region || "us-central1";

// Enable Cloud Run service for the current project
// Commented out not to disable the service at every destroy
// const enableCloudRun = new gcp.projects.Service("EnableCloudRun", {
//    service: "run.googleapis.com",
// });

// ----------------------------------------------- //
// Deploy a pre-existing Hello Cloud Run container //
// ----------------------------------------------- //
const helloService = new gcp.cloudrun.Service("hello", {
    location,
    template: {
        spec: {
            containers: [
                { image: "gcr.io/cloudrun/hello" },
            ],
        },
    },
});

// Open the service to public unrestricted access
const iamHello = new gcp.cloudrun.IamMember("hello-everyone", {
    service: helloService.name,
    location,
    role: "roles/run.invoker",
    member: "allUsers",
});

// Export the URL
export const helloUrl = helloService.statuses[0].url;


// -------------------------------------- //
// Deploy a custom container to Cloud Run //
// -------------------------------------- //

// Create an Artifact Registry repository for the image
const repository = new gcp.artifactregistry.Repository("images", {
    location,
    // Repository IDs can contain only lowercase letters, digits, and hyphens
    repositoryId: `cloudrun-example-${pulumi.getStack()}`.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
    format: "DOCKER",
});

// Build a Docker image from our sample Ruby app and push it to Artifact Registry.
// Note: Run `gcloud auth configure-docker <region>-docker.pkg.dev` in your command line to configure auth to Artifact Registry.
const imageName = "ruby-app";
const myImage = new docker.Image(imageName, {
    imageName: pulumi.interpolate`${repository.registryUri}/${imageName}:v1.0.0`,
    build: {
        context: "./app",
        platform: "linux/amd64",

    },
});

// Deploy to Cloud Run. Some extra parameters like concurrency and memory are set for illustration purpose.
const rubyService = new gcp.cloudrun.Service("ruby", {
    location,
    template: {
        spec: {
            containers: [{
                image: myImage.imageName,
                resources: {
                    limits: {
                        memory: "1Gi",
                    },
                },
                ports: [
                    {
                        containerPort: 8080,
                    },
                ],
            }],
            containerConcurrency: 50,
        },
    },
});

// Open the service to public unrestricted access
const iamRuby = new gcp.cloudrun.IamMember("ruby-everyone", {
    service: rubyService.name,
    location,
    role: "roles/run.invoker",
    member: "allUsers",
});

// Export the URL
export const rubyUrl = rubyService.statuses[0].url;
