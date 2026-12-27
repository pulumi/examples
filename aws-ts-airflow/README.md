[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-airflow/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-airflow/README.md#gh-dark-mode-only)

# RDS Postgres and containerized Airflow

A Pulumi program to deploy an RDS Postgres instance and containerized Airflow.

Airflow runs on an ECS cluster of four servers, in three services: a controller (the API server, the scheduler and the DAG processor), three Celery workers, and Flower, which monitors the workers. The workers get their tasks from an ElastiCache Redis cluster.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install Docker](https://docs.docker.com/get-docker/)

## Deploying the example

1. Create a new stack:

    ```bash
    pulumi stack init airflow
    ```

1. Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-east-1
    ```

1. Set the desired RDS password:

    ```bash
    pulumi config set --secret airflow:dbPassword DESIREDPASSWORD
    ```

1. Install dependencies:

    ```bash
    npm install
    ```

1. Deploy the stack. After the preview is shown you will be prompted whether to continue or not.

    ```bash
    pulumi up
    ```

    ```
    Previewing update of stack 'airflow'
    Previewing changes:

         Type                                           Name                              Plan       Info
     +   pulumi:pulumi:Stack                            airflow                           create
    ...
    ```

1. Open the address in the `airflowEndpoint` output, and log in as `admin`. This command shows the password:

    ```bash
    pulumi stack output airflowPassword --show-secrets
    ```

    The first page shows `Triggerer` in red, because this example does not run a triggerer. Add one if your DAGs use [deferrable operators](https://airflow.apache.org/docs/apache-airflow/stable/authoring-and-scheduling/deferring.html).

1. The `tutorial` DAG from `airflow-container/dags` is paused at first. Turn it on, and Airflow starts a run.

1. Open the address in the `flowerEndpoint` output to see the workers. The user and the password are the same.

This example uses HTTP, so your browser sends the password without encryption. Before you use Airflow with real data, add an HTTPS listener with a certificate for your own domain to the two load balancers.

## Cleaning up

Once you're finished experimenting, destroy your stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
