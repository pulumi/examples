// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as fs from "fs";
import * as input from "@pulumi/kubernetes/types/input";
import * as k8s from "@pulumi/kubernetes";
import * as pulumi from "@pulumi/pulumi";
import { externalIp } from ".";

function createDeploymentArgs(args: JenkinsArgs): input.apps.v1.Deployment {
    const image = args.image || {
        registry: "docker.io",
        repository: "jenkins/jenkins",
        tag: "2.580.3-lts",
        pullPolicy: "IfNotPresent",
    };

    // This object is a projection of the Kubernetes object model into the Pulumi object model.
    // Its structure is derived from the Deployment object in the Kubernetes API.
    return {
        metadata: {
            name: args.name,
        },
        spec: {
            replicas: 1,
            // Two instances must not use the volume at the same time.
            strategy: {
                type: "Recreate",
            },
            selector: {
                matchLabels:  {
                    app: args.name,
                },
            },
            template: {
                metadata: {
                    labels: {
                        app: args.name,
                    },
                },
                spec: {
                    // Jenkins runs as user 1000 and has to be able to write to the volume.
                    securityContext: {
                        fsGroup: 1000,
                    },
                    volumes: [
                        {
                            name: "jenkins-data",
                            persistentVolumeClaim: {
                                claimName: args.name,
                            },
                        },
                        {
                            name: "jenkins-init",
                            configMap: {
                                name: args.name,
                            },
                        },
                    ],
                    // Jenkins answers HTTPS requests only if it has a key store. This container creates one at the first
                    // start, with a new key and a self-signed certificate. The key store stays on the volume.
                    initContainers: [
                        {
                            name: "https-key",
                            image: `${image.registry}/${image.repository}:${image.tag}`,
                            imagePullPolicy: image.pullPolicy,
                            workingDir: "/var/jenkins_home",
                            command: [
                                "sh",
                                "-c",
                                "test -s https.p12 || " +
                                "openssl req -x509 -newkey rsa:2048 -noenc -days 730 -subj /CN=jenkins " +
                                "-addext extendedKeyUsage=serverAuth -keyout - | " +
                                "openssl pkcs12 -export -passout pass: -out https.p12",
                            ],
                            volumeMounts: [
                                {
                                    name: "jenkins-data",
                                    mountPath: "/var/jenkins_home",
                                },
                            ],
                        },
                    ],
                    containers: [
                        {
                            name: args.name,
                            image: `${image.registry}/${image.repository}:${image.tag}`,
                            imagePullPolicy: image.pullPolicy,
                            env: [
                                {
                                    name: "JENKINS_USERNAME",
                                    value: args.credentials.username,
                                },
                                {
                                    name: "JENKINS_PASSWORD",
                                    valueFrom: {
                                        secretKeyRef: {
                                            name: args.name,
                                            key: "jenkins-password",
                                        },
                                    },
                                },
                                // The key store does not have a password.
                                {
                                    name: "JENKINS_OPTS",
                                    value: "--httpsPort=8443 --httpsKeyStore=/var/jenkins_home/https.p12 " +
                                        "--httpsKeyStorePassword=",
                                },
                            ],
                            ports: [
                                {
                                    name: "http",
                                    containerPort: 8080,
                                },
                                {
                                    name: "https",
                                    containerPort: 8443,
                                },
                            ],
                            livenessProbe: {
                                httpGet: {
                                    path: "/login",
                                    port: "http",
                                },
                                initialDelaySeconds: 180,
                                timeoutSeconds: 5,
                                failureThreshold: 6,
                            },
                            readinessProbe: {
                                httpGet: {
                                    path: "/login",
                                    port: "http",
                                },
                                initialDelaySeconds: 90,
                                timeoutSeconds: 5,
                                periodSeconds: 6,
                            },
                            volumeMounts: [
                                {
                                    name: "jenkins-data",
                                    mountPath: "/var/jenkins_home",
                                },
                                // The image copies the files in this folder to the volume, unless they are there already.
                                {
                                    name: "jenkins-init",
                                    mountPath: "/usr/share/jenkins/ref/config.xml",
                                    subPath: "config.xml",
                                },
                                {
                                    name: "jenkins-init",
                                    mountPath: "/usr/share/jenkins/ref/init.groovy.d/admin.groovy",
                                    subPath: "admin.groovy",
                                },
                            ],
                            resources: {
                                requests: {
                                    memory: args.resources.memory,
                                    cpu: args.resources.cpu,
                                },
                            },
                        }, // container
                    ], // containers
                }, // spec
            }, // template
        }, // spec
    }; // deployment
}

/**
 * ComponentResource for a Jenkins instance running in a Kubernetes cluster.
 */
export class Instance extends pulumi.ComponentResource {

    externalIp: pulumi.Output<string>;

    constructor(args: JenkinsArgs, opts?: pulumi.ResourceOptions) {
        super("jenkins:jenkins:Instance", args.name, args, opts);

        // The Secret will contain the root password for this instance.
        const secret = new k8s.core.v1.Secret(`${args.name}-secret`, {
            metadata: {
                name: args.name,
            },
            type: "Opaque",
            data: {
                "jenkins-password": Buffer.from(args.credentials.password).toString("base64"),
            },
        }, { parent: this });

        // The ConfigMap contains the files that turn on security and create the user.
        const configMap = new k8s.core.v1.ConfigMap(`${args.name}-init`, {
            metadata: {
                name: args.name,
            },
            data: {
                "config.xml": fs.readFileSync("config.xml", "utf8"),
                "admin.groovy": fs.readFileSync("admin.groovy", "utf8"),
            },
        }, { parent: this });

        // The PVC provides persistent storage for Jenkins state.
        const pvc = new k8s.core.v1.PersistentVolumeClaim(`${args.name}-pvc`, {
            metadata: {
                name: args.name,
            },
            spec: {
                accessModes: ["ReadWriteOnce"],
                resources: {
                    requests: {
                        storage: "8Gi",
                    },
                },
            },
        }, { parent: this });

        // The Deployment describes the desired state for our Jenkins setup.
        const deploymentArgs = createDeploymentArgs(args);
        const deployment = new k8s.apps.v1.Deployment(`${args.name}-deploy`, deploymentArgs, { parent: this });

        // The Service exposes Jenkins to the external internet by providing load-balanced ingress for HTTP and HTTPS.
        const service = new k8s.core.v1.Service(`${args.name}-service`, {
            metadata: {
                name: args.name,
            },
            spec: {
                type: "LoadBalancer",
                ports: [
                    {
                        name: "http",
                        port: 80,
                        targetPort: "http",
                    },
                    {
                        name: "https",
                        port: 443,
                        targetPort: "https",
                    },
                ],
                selector: {
                    app: args.name,
                },
            },
        }, { parent: this });
        this.externalIp = service.status.loadBalancer.ingress[0].ip;
        this.registerOutputs({externalIp: externalIp});
    }
}

/**
 * Arguments for Jenkins instances.
 */
export interface JenkinsArgs {
    /**
     * The name of the instance. All Kubernetes objects will be tagged with this name
     * in their metadata.
     */
    readonly name: string;

    /**
     * Credentials for accessing the created Jenkins instance.
     */
    readonly credentials: JenkinsCredentials;

    /**
     * The Docker image to use to launch this instance of Jenkins.
     */
    readonly image?: JenkinsImage;

    /**
     * Resource requests for this instance.
     */
    readonly resources: JenkinsResources;

    /**
     * Storage class to use for the persistent volume claim.
     */
    readonly storageClass?: string;
}

/**
 * Credentials to access the newly-created Jenkins instance.
 */
export interface JenkinsCredentials {
    /**
     * Username for the root user.
     */
    readonly username: string;

    /**
     * Password for the root user.
     */
    readonly password: string;
}

/**
 * The image to use when launching Jenkins.
 */
export interface JenkinsImage {
    /**
     * The registry from which to draw Docker images.
     */
    readonly registry: string;

    /**
     * The Docker repository name for the target image.
     */
    readonly repository: string;

    /**
     * The Docker image tag for the target image.
     */
    readonly tag: string;

    /**
     * Pull policy for this image.
     */
    readonly pullPolicy: string;
}

/**
 * Resource requests for this Jenkins instance.
 */
export interface JenkinsResources {
    /**
     * Requested memory.
     */
    readonly memory: string;

    /**
     * Requested CPU.
     */
    readonly cpu: string;
}
