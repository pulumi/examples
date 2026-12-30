[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/kubernetes-go-helm-wordpress/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/kubernetes-go-helm-wordpress/README.md#gh-dark-mode-only)

# WordPress Helm chart

Uses the Helm API of `pulumi-kubernetes` to deploy `v34.2.16` of the WordPress Helm chart to a
Kubernetes cluster. Pulumi will expand the Helm chart and submit the expanded YAML to the cluster.
The chart uses the `latest` images of WordPress and MariaDB, the only ones that Bitnami publishes for free.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure Kubernetes](https://www.pulumi.com/docs/intro/cloud-providers/kubernetes/setup/)
3. [Install Go](https://www.pulumi.com/docs/intro/languages/go/)

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init wordpress-dev
    ```

1.  Install dependencies:

    ```bash
    go mod download
    ```

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

    ```
    Updating (wordpress-dev)

    View Live: https://app.pulumi.com/.../updates/7

         Type                                                 Name                                        Status
     +   pulumi:pulumi:Stack                                  kubernetes-go-helm-wordpress-wordpress-dev  created
     +   └─ kubernetes:helm.sh/v3:Chart                       wpdev                                       created
     +      ├─ kubernetes:networking.k8s.io/v1:NetworkPolicy  default/wpdev-mariadb                       created
     +      ├─ kubernetes:networking.k8s.io/v1:NetworkPolicy  default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:Secret                      default/wpdev-mariadb                       created
     +      ├─ kubernetes:core/v1:ServiceAccount              default/wpdev-mariadb                       created
     +      ├─ kubernetes:policy/v1:PodDisruptionBudget       default/wpdev-mariadb                       created
     +      ├─ kubernetes:policy/v1:PodDisruptionBudget       default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:ConfigMap                   default/wpdev-mariadb                       created
     +      ├─ kubernetes:core/v1:Service                     default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:PersistentVolumeClaim       default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:ServiceAccount              default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:Secret                      default/wpdev-wordpress                     created
     +      ├─ kubernetes:core/v1:Service                     default/wpdev-mariadb                       created
     +      ├─ kubernetes:core/v1:Service                     default/wpdev-mariadb-headless              created
     +      ├─ kubernetes:apps/v1:StatefulSet                 default/wpdev-mariadb                       created
     +      └─ kubernetes:apps/v1:Deployment                  default/wpdev-wordpress                     created

    Outputs:
        frontendIp: "35.193.210.254"

    Resources:
        + 17 created

    Duration: 53s
    ```

1.  WordPress was allocated a public IP, in this case `35.193.210.254`, exported as the stack output
    `frontendIp`. Use `curl` and `grep` to retrieve the `<title>` of the site:

    ```bash
    curl -sL $(pulumi stack output frontendIp):80 | grep "<title>"
    ```

    ```
    <title>User&#039;s Blog!</title>
    ```

    You can also navigate to the site in a web browser.

## Cleaning up

Once you're finished experimenting, you can destroy your stack and remove it to avoid incurring any additional cost:

```bash
pulumi destroy
pulumi stack rm
```
