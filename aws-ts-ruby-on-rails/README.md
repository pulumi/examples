[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-ruby-on-rails/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-ruby-on-rails/README.md#gh-dark-mode-only)

# Ruby on Rails server using Amazon EC2

This is a conversion of the AWS CloudFormation Application Framework template for a basic Ruby on Rails server.
It creates a single EC2 virtual machine instance and uses a local MariaDB database for storage. MariaDB is compatible
with MySQL.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1. Create a new stack, which is an isolated deployment target for this example:

    ```bash
    pulumi stack init
    ```

2. Set the required configuration variables for this program:

    ```bash
    pulumi config set aws:region us-east-1
    pulumi config set dbUser [your-mariadb-user-here]
    pulumi config set dbPassword [your-mariadb-password-here] --secret
    pulumi config set dbRootPassword [your-mariadb-root-password-here] --secret
    ```

3. Install dependencies:

    ```bash
    npm install
    ```

4. Stand up the VM, which will also install and configure Ruby on Rails and MariaDB:

    ```bash
    pulumi up
    ```

5. After several minutes, your VM will be ready, and two stack outputs are printed:

    ```bash
    pulumi stack output
    ```

    ```
    Current stack outputs (2):
    OUTPUT          VALUE
    vmIP            53.40.227.82
    websiteURL      http://ec2-53-40-227-82.us-west-2.compute.amazonaws.com/notes
    ```

6. Visit your new website by entering the websiteURL into your browser, or running:

    ```bash
    curl $(pulumi stack output websiteURL)
    ```

7. From there, feel free to experiment. Simply making edits and running `pulumi up` will update your stack. If you change
   the setup of the VM, Pulumi replaces the VM, and the notes in its database are lost.

## Cleaning up

Once you're finished, destroy your stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
