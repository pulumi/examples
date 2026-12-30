# Copyright 2016-2021, Pulumi Corporation.  All rights reserved.

"""Provisions NGINX via a Helm chart onto an AKS cluster created in
`cluster.py`.

"""

import pulumi
from pulumi.resource import ResourceOptions
from pulumi_kubernetes.helm.v3 import Chart, ChartOpts

import cluster

nginx = Chart(
    "nginx-chart",
    ChartOpts(
        chart="oci://registry-1.docker.io/bitnamicharts/nginx",
        version="25.2.22",
        namespace="default",
        # With TLS on, the chart would make a new certificate at every update.
        values={"tls": {"enabled": False}},
    ),
    ResourceOptions(provider=cluster.k8s_provider),
)


# Until the cluster exists, as in the first preview, the chart has no resources.
nginx_service_ip = cluster.kubeconfig.apply(
    lambda _: nginx.get_resource("v1/Service", "nginx-chart", "default")
).apply(lambda res: res.status.load_balancer.ingress[0].ip)


pulumi.export("cluster_name", cluster.k8s_cluster.name)
pulumi.export("kubeconfig", cluster.kubeconfig)
pulumi.export("nginx_service_ip", nginx_service_ip)
