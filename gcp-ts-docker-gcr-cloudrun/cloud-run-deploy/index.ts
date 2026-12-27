// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as docker from "@pulumi/docker";
import * as gcp from "@pulumi/gcp";
import * as pulumi from "@pulumi/pulumi";

const location = gcp.config.region || "us-central1";

const config = new pulumi.Config();

const configFile = config.require("docker-config-file");

// Default to using ruby-app since that is the name of the image for the example.
const imageName = config.get("image-name") ?? "ruby-app";

// The Artifact Registry repository that the docker-build-push-gcr project creates in the same region.
const registryHost = `${location}-docker.pkg.dev`;
const repository = `${registryHost}/${gcp.config.project}/docker-cloudrun-example`;

const dockerProvider = new docker.Provider("artifact-registry", {
    registryAuth: [{
        address: registryHost,
        configFile: configFile,
    }],
});

// Used to get the image from Artifact Registry.  Output is required to make sure that the provider is in sync with this call.
const registryImage = pulumi.output(
    docker.getRegistryImage({
    name: `${repository}/${imageName}:latest`,
}, {provider: dockerProvider}));


// Using the value from the registryImage to pull the image if it's new, pullTriggers looks for a new sha.
const dockerImage = registryImage.apply(r => new docker.RemoteImage(`${imageName}-docker-image`, {
    name: r.name!,
    pullTriggers: [registryImage.sha256Digest!],
    keepLocally: true,
}, {provider: dockerProvider}));

// String used to force the update using the new image.
const truncatedSha = registryImage.sha256Digest.apply(d => imageName + "-" + d.substr(8,20));

// Deploy to Cloud Run if there is a difference in the sha, denoted above.
const rubyService = new gcp.cloudrun.Service("ruby", {
    location,
    name: truncatedSha,
    template: {
        spec: {
            containers: [{
                image: dockerImage.name,
            }],
        },
    },
}, {dependsOn: dockerImage});

// Open the service to public unrestricted access
const iamRuby = new gcp.cloudrun.IamMember("ruby-everyone", {
    service: rubyService.name,
    location,
    role: "roles/run.invoker",
    member: "allUsers",
});

export const rubyUrl = rubyService.statuses.apply(statuses => statuses[0].url);

