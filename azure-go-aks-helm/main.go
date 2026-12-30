// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

package main

import (
	v1 "github.com/pulumi/pulumi-kubernetes/sdk/v4/go/kubernetes/core/v1"
	"github.com/pulumi/pulumi-kubernetes/sdk/v4/go/kubernetes/helm/v3"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

func main() {
	pulumi.Run(func(ctx *pulumi.Context) error {
		cfg, err := configure(ctx)
		if err != nil {
			return err
		}

		k8sCluster, err := buildCluster(ctx, cfg)
		if err != nil {
			return err
		}

		kubeconfig := getKubeconfig(ctx, k8sCluster)

		k8sProvider, err := buildProvider(ctx, k8sCluster, kubeconfig)
		if err != nil {
			return err
		}

		chartArgs := helm.ChartArgs{
			Chart:     pulumi.String("oci://registry-1.docker.io/bitnamicharts/nginx"),
			Version:   pulumi.String("25.2.22"),
			Namespace: pulumi.String("default"),
			// With TLS on, the chart would make a new certificate at every update.
			Values: pulumi.Map{"tls": pulumi.Map{"enabled": pulumi.Bool(false)}},
		}

		chart, err := helm.NewChart(ctx, "nginx-chart", chartArgs,
			pulumi.Providers(k8sProvider))
		if err != nil {
			return err
		}

		// Until the cluster exists, as in the first preview, the chart has no resources.
		ip := kubeconfig.ApplyT(func(string) pulumi.AnyOutput {
			return chart.GetResource("v1/Service", "nginx-chart", "default")
		}).ApplyT(func(input interface{}) pulumi.StringPtrOutput {
			service := input.(*v1.Service)
			return service.Status.LoadBalancer().
				Ingress().Index(pulumi.Int(0)).Ip()
		})

		ctx.Export("nginxServiceIP", ip)
		ctx.Export("kubeconfig", kubeconfig)
		ctx.Export("clusterName", k8sCluster.ManagedCluster.Name)

		return nil
	})
}
