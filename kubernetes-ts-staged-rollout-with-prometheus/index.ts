// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as k8s from "@pulumi/kubernetes";
import * as util from "./util";

// Install Prometheus on the cluster.
const prometheus = new k8s.helm.v3.Chart("p8s", {
    chart: "prometheus",
    version: "31.3.1",
    fetchOpts: {
        repo: "https://prometheus-community.github.io/helm-charts",
    },
    // Without this setting, the volume of Alertmanager stays after `pulumi destroy`.
    values: { alertmanager: { persistence: { enabled: false } } },
});

const containerName = "example-app";
// Define Pod template that deploys an instrumented app. Annotation `prometheus.io/scrape` instructs
// Prometheus to scrape this pod for metrics.
const instrumentedPod = (labels: { app: string; ring: string }) => ({
    metadata: { annotations: { "prometheus.io/scrape": "true" }, labels },
    spec: {
        containers: [
            {
                name: containerName,
                // Prometheus-instrumented app that generates artificial load on itself.
                image: "julius/prometheus-demo-service:0.13.0",
                ports: [{ name: "web", containerPort: 8080 }],
            },
        ],
    },
});

const p8sService = prometheus.getResource("v1/Service", "default", "p8s-prometheus-server");
const p8sDeployment = prometheus.getResource(
    "apps/v1/Deployment",
    "default",
    "p8s-prometheus-server",
);

// IMPORTANT: This forwards the Prometheus service to localhost, so we can check it. If you are
// running in-cluster, you probably don't need this!
const localPort = 9090;
const forwarderHandle = util.forwardPrometheusService(p8sService, p8sDeployment, {
    localPort,
});

// Canary ring. Replicate instrumented Pod 3 times.
const canaryLabels = { app: "example-app", ring: "canary" };
const canary = new k8s.apps.v1.Deployment(
    "canary-example-app",
    {
        spec: {
            replicas: 1,
            selector: { matchLabels: canaryLabels },
            template: instrumentedPod(canaryLabels),
        },
    },
    { dependsOn: p8sDeployment },
);

// Staging ring. Replicate instrumented Pod 10 times.
const stagingLabels = { app: "example-app", ring: "staging" };
const staging = new k8s.apps.v1.Deployment("staging-example-app", {
    metadata: {
        annotations: {
            // Check P90 latency is < 100,000 microseconds. Returns a `Promise<string>` with the P90
            // response time. It must resolve correctly before this deployment rolls out. In
            // general any `Promise<T>` could go here.
            "example.com/p90ResponseTime": util.checkHttpLatency(canary, containerName, {
                // Prometheus scrapes the Pod once per minute, so the check has to last longer.
                durationSeconds: 120,
                quantile: 0.9,
                thresholdMicroseconds: 100000,
                prometheusEndpoint: `localhost:${localPort}`,
                forwarderHandle,
            }),
        },
    },
    spec: {
        replicas: 1,
        selector: { matchLabels: stagingLabels },
        template: instrumentedPod(stagingLabels),
    },
});

export const p90ResponseTime = staging.metadata.annotations["example.com/p90ResponseTime"];
