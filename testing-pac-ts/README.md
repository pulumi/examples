# Writing policies for testing Pulumi programs

An example of writing tests based on [Pulumi Policies](https://www.pulumi.com/docs/discovery-governance/concepts/policy-as-code/) with both infrastructure definition and tests written in TypeScript.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## Running the tests

The tests run at the end of `pulumi up`, after Pulumi deploys all resources.

1.  Install the dependencies of the program and of the policy pack:

    ```bash
    npm install
    (cd tests && npm install)
    ```

2.  Create a new stack, which is an isolated deployment target for this example:

    ```bash
    pulumi stack init
    ```

3.  Set the AWS region for this program:

    ```bash
    pulumi config set aws:region us-west-2
    ```

4.  Run `pulumi up` with the `tests` folder as the policy pack:

    ```bash
    pulumi up --policy-pack tests
    ```

    The preview loads the policy pack, but it cannot run the test yet, because the ID of the VPC is not known before the deployment:

    ```
    Policies:
        ⚠️ tests-pack@v0.0.1 (local: tests)
            - [advisory]  eks-test  (pulumi:pulumi:Stack: pac-ts-eks-dev)
              can't run policy 'eks-test' from policy pack 'tests-pack@v0.0.1' during preview: string value at .vpcConfig.vpcId can't be known during preview
    ```

    Confirm the preview with `yes`. The test runs when the deployment is complete. If it passes, the output shows:

    ```
    Policies:
        ✅ tests-pack@v0.0.1 (local: tests)
    ```

    If the test fails, `pulumi up` ends with an error. The resources stay in your AWS account until you destroy the stack in the next step.

5.  Tear down your stack's resources by destroying and removing it:

    ```bash
    pulumi destroy --yes
    pulumi stack rm --yes
    ```

## Learn more

Learn more about testing Pulumi programs:

- [Testing Guide](https://www.pulumi.com/docs/iac/guides/testing/)
- [Write a policy pack](https://www.pulumi.com/docs/discovery-governance/guides/write-a-policy-pack/)
