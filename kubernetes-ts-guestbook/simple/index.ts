// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as k8s from "@pulumi/kubernetes";
import * as pulumi from "@pulumi/pulumi";

// Minikube does not implement services of type `LoadBalancer`; require the user to specify if we're
// running on minikube, and if so, create only services of type ClusterIP.
const config = new pulumi.Config();
const isMinikube = config.getBoolean("isMinikube");

const monitoringNs = new k8s.core.v1.Namespace("monitoring", {
    metadata: {
        name: "monitoring",
    },
});

// Prometheus initialization

const prometheus = new k8s.helm.v3.Chart("prometheus", {

    chart: "kube-prometheus-stack",

    fetchOpts: {
        repo: "https://prometheus-community.github.io/helm-charts",
    },

    namespace: monitoringNs.metadata.name,

    values: {
        grafana: {
            enabled: false,
        },

        prometheus: {
            prometheusSpec: {
                serviceMonitorSelectorNilUsesHelmValues: false,
            },
        },
    },
});

// Grafana implementation

const grafana = new k8s.helm.v3.Chart("grafana", {

    chart: "grafana",

    fetchOpts: {
        repo: "https://grafana.github.io/helm-charts",
    },

    namespace: monitoringNs.metadata.name,

    values: {

        adminUser: "admin",
        adminPassword: "admin123",

        service: {
            type: "NodePort",
            nodePort: 32000,
        },
    },
});

// Grafana Monitor Service

const serviceMonitor = new k8s.apiextensions.CustomResource("guestbook-monitor", {

    apiVersion: "monitoring.coreos.com/v1",

    kind: "ServiceMonitor",

    metadata: {
        name: "guestbook-monitor",
        namespace: "monitoring",
    },

    spec: {

        selector: {
            matchLabels: {
                app: "frontend",
            },
        },

        namespaceSelector: {
            any: true,
        },

        endpoints: [
            {
                port: "http",
                path: "/metrics",
                interval: "15s",
            },
        ],
    },
});


//
// REDIS LEADER.
//

const redisLeaderLabels = { app: "redis-leader" };
const redisLeaderDeployment = new k8s.apps.v1.Deployment("redis-leader", {
    spec: {
        selector: { matchLabels: redisLeaderLabels },
        template: {
            metadata: { labels: redisLeaderLabels },
            spec: {
                containers: [
                    {
                        name: "redis-leader",
                        image: "redis:8.2",
                        resources: { requests: { cpu: "100m", memory: "100Mi" } },
                        ports: [{ containerPort: 6379 }],
                    },
                ],
            },
        },
    },
});
const redisLeaderService = new k8s.core.v1.Service("redis-leader", {
    metadata: {
        name: "redis-leader",
        labels: redisLeaderDeployment.metadata.labels,
    },
    spec: {
        ports: [{ port: 6379, targetPort: 6379 }],
        selector: redisLeaderDeployment.spec.template.metadata.labels,
    },
});

//
// REDIS REPLICA.
//

const redisReplicaLabels = { app: "redis-replica" };
const redisReplicaDeployment = new k8s.apps.v1.Deployment("redis-replica", {
    spec: {
        selector: { matchLabels: redisReplicaLabels },
        template: {
            metadata: { labels: redisReplicaLabels },
            spec: {
                containers: [
                    {
                        name: "replica",
                        image: "redis:8.2",
                        // If your cluster config does not include a dns service, then to instead use the address of
                        // the leader's service, change `metadata.name` to read `spec.clusterIP`.
                        args: ["redis-server", "--replicaof", redisLeaderService.metadata.name, "6379"],
                        resources: { requests: { cpu: "100m", memory: "100Mi" } },
                        ports: [{ containerPort: 6379 }],
                    },
                ],
            },
        },
    },
});
const redisReplicaService = new k8s.core.v1.Service("redis-replica", {
    metadata: {
        name: "redis-replica",
        labels: redisReplicaDeployment.metadata.labels,
    },
    spec: {
        ports: [{ port: 6379, targetPort: 6379 }],
        selector: redisReplicaDeployment.spec.template.metadata.labels,
    },
});

//
// FRONTEND
//

const frontendLabels = { app: "frontend" };
const frontendDeployment = new k8s.apps.v1.Deployment("frontend", {
           spec: {
                selector: { matchLabels: frontendLabels },
                replicas: 3,
                template: {
                    metadata: {

                       labels: frontendLabels,

                       annotations: {
                           "prometheus.io/scrape": "true",
                           "prometheus.io/port": "80",
                           "prometheus.io/path": "/metrics",
                      },
                      },
            spec: {
                containers: [
                    {
                        name: "frontend",
                        image: "pulumi/guestbook-php-redis",
                        resources: { requests: { cpu: "100m", memory: "100Mi" } },
                        // If your cluster config does not include a dns service, then to instead access an environment
                        // variable to find the master service's host, change `value: "dns"` to read `value: "env"`.
                        env: [{ name: "GET_HOSTS_FROM", value: "dns" /* value: "env"*/ }],
                        ports: [{ containerPort: 80 }],
                    },
                ],
            },
        },
    },
});
const frontendService = new k8s.core.v1.Service("frontend", {
    metadata: {
        labels: frontendDeployment.metadata.labels,
        name: "frontend",
    },
    spec: {
        type: isMinikube ? "ClusterIP" : "LoadBalancer",
        ports: [{ port: 80 }],
        selector: frontendDeployment.spec.template.metadata.labels,
    },
});

// Export the frontend IP.
export let frontendIp: pulumi.Output<string>;
if (isMinikube) {
    frontendIp = frontendService.spec.clusterIP;
} else {
    frontendIp = frontendService.status.loadBalancer.ingress[0].ip;
}


//  Add pulumi vars
export const grafanaUrl = "http://localhost:32000";

export const grafanaUser = "admin";

export const grafanaPassword = "admin123";
