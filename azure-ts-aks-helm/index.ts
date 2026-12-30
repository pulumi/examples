// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.
import * as cluster from "./cluster";
import * as k8s from "@pulumi/kubernetes";
import * as pulumi from "@pulumi/pulumi";

export const clusterName = cluster.k8sCluster.name;

export const kubeconfig = pulumi.secret(cluster.kubeconfig);

const nginx = new k8s.helm.v3.Chart(
    "nginx-chart",
    {
        chart: "oci://registry-1.docker.io/bitnamicharts/nginx",
        version: "25.2.22",
        // With TLS on, the chart would make a new certificate at every update.
        values: { tls: { enabled: false } },
    },
    { provider: cluster.k8sProvider },
);

export const nginxServiceIP = cluster.kubeconfig.apply(kubeconfig => nginx
    .getResourceProperty("v1/Service", "default", "nginx-chart", "status")
    .apply(status => status.loadBalancer.ingress[0].ip));
