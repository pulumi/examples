[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/kubernetes-ts-staged-rollout-with-prometheus/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/kubernetes-ts-staged-rollout-with-prometheus/README.md#gh-dark-mode-only)

# Staged app rollout gated by Prometheus checks

Demonstrates how to create a staged rollout (from 3-replica canary -> 10-replica staging), gated by
checking that the P90 response time reported by Prometheus is less than some amount. We first deploy
[Prometheus][p8s] using a [Helm][helm] Chart, then deploy a Prometheus-instrumented application
using two `Deployment` objects, with a gated check between them.

The relevant gating code in `index.ts` looks like this:

```typescript
// Canary ring. Replicate instrumented Pod 3 times.
const canaryLabels = { app: "example-app", ring: "canary" };
const canary = new k8s.apps.v1.Deployment(
    "canary-example-app",
    {
        spec: {
            replicas: 1,
            selector: { matchLabels: canaryLabels },
            template: instrumentedPod(canaryLabels)
        }
    },
    { dependsOn: p8sDeployment }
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
                forwarderHandle: forwarderHandle
            })
        }
    },
    spec: {
        replicas: 1,
        selector: { matchLabels: stagingLabels },
        template: instrumentedPod(stagingLabels)
    }
});
```

When the program is run, it will look something like the following (although this is sped up by 8x).
Most of the time is taken up by deploying Prometheus and by the check, which takes 2 minutes.
Towards the end, at the bottom, you can see `canary-example-app` and `staging-example-app` created.

![gatedDeployment](images/gatedDeployment.gif "Deployment gated by Prometheus check")

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Kubernetes](https://www.pulumi.com/docs/intro/cloud-providers/kubernetes/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1. Install dependencies:

   ```bash
   npm install
   ```

1. Create a new stack:

   ```bash
   pulumi stack init staged-rollout
   ```

1. **IMPORTANT NOTE:** The code in `index.ts` is meant to be run out-of-cluster (_e.g._, on your
   local machine). It will thus call `kubectl port-forward` on your behalf so that the Prometheus
   service is forwarded to your local machine, which allows this program to poll for metrics. **If
   you are running Pulumi in-cluster, you can comment out this part of the example.**

1. Deploy the stack:

   ```bash
   pulumi up
   ```

   The update looks something like this:

   ```
   Updating (staged-rollout):

        Type                                                              Name                                  Status
    +   pulumi:pulumi:Stack                                               staged-rollout-staged-rollout         created
    +   ├─ kubernetes:helm.sh/v3:Chart                                    p8s                                   created
    +   │  ├─ kubernetes:core/v1:PersistentVolumeClaim                    default/p8s-prometheus-server         created
    +   │  ├─ kubernetes:rbac.authorization.k8s.io/v1:ClusterRoleBinding  p8s-prometheus-server                 created
    +   │  ├─ kubernetes:core/v1:ServiceAccount                           default/p8s-prometheus-node-exporter  created
    +   │  ├─ kubernetes:apps/v1:Deployment                               default/p8s-kube-state-metrics        created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-prometheus-node-exporter  created
    +   │  ├─ kubernetes:core/v1:ServiceAccount                           default/p8s-alertmanager              created
    +   │  ├─ kubernetes:rbac.authorization.k8s.io/v1:ClusterRole         p8s-prometheus-server                 created
    +   │  ├─ kubernetes:core/v1:ConfigMap                                default/p8s-prometheus-server         created
    +   │  ├─ kubernetes:core/v1:ServiceAccount                           default/p8s-kube-state-metrics        created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-prometheus-server         created
    +   │  ├─ kubernetes:core/v1:ConfigMap                                default/p8s-alertmanager              created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-prometheus-pushgateway    created
    +   │  ├─ kubernetes:core/v1:ServiceAccount                           default/p8s-prometheus-pushgateway    created
    +   │  ├─ kubernetes:core/v1:ServiceAccount                           default/p8s-prometheus-server         created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-alertmanager-headless     created
    +   │  ├─ kubernetes:apps/v1:Deployment                               default/p8s-prometheus-server         created
    +   │  ├─ kubernetes:apps/v1:DaemonSet                                default/p8s-prometheus-node-exporter  created
    +   │  ├─ kubernetes:apps/v1:Deployment                               default/p8s-prometheus-pushgateway    created
    +   │  ├─ kubernetes:rbac.authorization.k8s.io/v1:ClusterRoleBinding  p8s-kube-state-metrics                created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-kube-state-metrics        created
    +   │  ├─ kubernetes:core/v1:Service                                  default/p8s-alertmanager              created
    +   │  ├─ kubernetes:rbac.authorization.k8s.io/v1:ClusterRole         p8s-kube-state-metrics                created
    +   │  └─ kubernetes:apps/v1:StatefulSet                              default/p8s-alertmanager              created
    +   ├─ kubernetes:apps/v1:Deployment                                  canary-example-app                    created
    +   └─ kubernetes:apps/v1:Deployment                                  staging-example-app                   created

   Diagnostics:
     pulumi:pulumi:Stack (staged-rollout-staged-rollout):
       Checking HTTP metrics

   Outputs:
       p90ResponseTime: "43704.825146576615"

   Resources:
       + 27 created

   Duration: 2m57s
   ```

   One useful sidenote, we can see here in the `Outputs` section that the `p90ResponseTime`
   that was computed by the promise is `export`ed, which causes Pulumi to report its value just
   before it terminates.

## Cleaning up

Once you're finished experimenting, destroy your stack and remove it to avoid incurring any additional cost:

```bash
pulumi destroy
pulumi stack rm
```

[p8s]: https://prometheus.io/
[helm]: https://www.helm.sh/
