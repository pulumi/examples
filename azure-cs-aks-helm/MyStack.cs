// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Kubernetes.Core.V1;
using Pulumi.Kubernetes.Helm;
using Pulumi.Kubernetes.Helm.V3;

class MyStack : Stack
{
    [Output]
    public Output<string> NginxServiceIP { get; set; }

    [Output]
    public Output<string> ClusterName { get; set; }

    [Output]
    public Output<string> Kubeconfig { get; set; }

    public MyStack()
    {
        var myConfig = new MyConfig();
        var myCluster = new MyCluster(myConfig);

        var chart = new Chart("nginx-chart", new ChartArgs
        {
            Chart = "oci://registry-1.docker.io/bitnamicharts/nginx",
            Version = "25.2.22",
            Namespace = "default",
            // With TLS on, the chart would make a new certificate at every update.
            Values =
            {
                { "tls", new { enabled = false } }
            }
        }, new ComponentResourceOptions
        {
            Provider = myCluster.Provider
        });

        // Until the cluster exists, as in the first preview, the chart has no resources.
        this.NginxServiceIP = myCluster.Kubeconfig
            .Apply(_ => chart.GetResource<Service>("nginx-chart", "default"))
            .Apply(svc => svc.Status.Apply(s => s.LoadBalancer.Ingress[0].Ip));

        this.ClusterName = myCluster.ClusterName;
        this.Kubeconfig = myCluster.Kubeconfig;
    }
}
