// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as dockerbuild from "@pulumi/docker-build";
import * as gcp from "@pulumi/gcp";
import * as pulumi from "@pulumi/pulumi";

// Create an Artifact Registry repository, then build the image and push it there

const repository = new gcp.artifactregistry.Repository("images", {
    location: gcp.config.region || "us-central1",
    // The cloud-run-deploy project looks for the image in this repository
    repositoryId: "docker-cloudrun-example",
    format: "DOCKER",
});

const imageName = "ruby-app";

const myImage = new dockerbuild.Image(imageName, {
    tags: [pulumi.interpolate`${repository.registryUri}/${imageName}:latest`],
    context: {
        location: "./app",
    },
    push: true,
});

// The fully-qualified `<tag>@sha256:...` reference of the pushed image.
export const ref = myImage.ref;
// Digest exported so it's easy to match updates happening in cloud run project
export const digest = myImage.digest;
