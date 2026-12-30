[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-thumbnailer/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-thumbnailer/README.md#gh-dark-mode-only)

# Video thumbnailer using AWS Fargate

A video thumbnail extractor using serverless functions and containers. It combines the two into a single distributed application, using AWS Lambda functions as event triggers and a container running on AWS Fargate for the longer-running work: when a new video is uploaded to S3, a Lambda launches a Fargate task that extracts a thumbnail with FFmpeg and writes it back to S3.

Loosely derived from the example at https://serverless.com/blog/serverless-application-for-long-running-process-fargate-lambda/.

![When a new video is uploaded, extract a thumbnail](thumbnailer-diagram.png)

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
4. [Install Docker](https://docs.docker.com/get-docker/)
5. [Install version 2 of the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)
6. [Install `jq`](https://jqlang.org/download/)

## Deploying the example

Note: some values in this example will be different from run to run. These values are indicated with `***`.

1.  Create a new stack:

    ```bash
    pulumi stack init thumbnailer-testing
    ```

1.  Configure Pulumi to use an AWS region where Fargate is supported, which is currently only available in `us-east-1`, `us-east-2`, `us-west-2`, and `eu-west-1`:

    ```bash
    pulumi config set aws:region us-west-2
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Preview and deploy the app. The preview will take some time, as it builds a Docker container. A total of 32 resources are created.

    ```bash
    pulumi up
    ```

    ```
    Previewing update of stack 'thumbnailer-testing'
    Previewing changes:

        Type                                Name                                   Plan          Info
    *   global                              global                                 no change     1 info message. info: Building container image 'pulum-
    +   pulumi:pulumi:Stack                       video-thumbnailer-thumbnailer-testing  create...     1 info message. info: Successfully tagged pulum-
    ...

    Do you want to perform this update? yes
    Updating stack 'thumbnailer-testing'
    Performing changes:

        Type                                Name                                   Status        Info
    *   global                              global                                 unchanged     1 info message. info: Building container image 'pulum-
    +   pulumi:pulumi:Stack                 video-thumbnailer-thumbnailer-testing  created      1 info message. info: 081c66fa4b0c: Pushed
    + ...
    ...

    info: 32 changes performed:
        + 32 resources created
    Update duration: ***

    Permalink: https://app.pulumi.com/***
    ```

1.  View the stack outputs:

    ```bash
    pulumi stack output
    ```

    ```
    Current stack outputs (1):
        OUTPUT                                           VALUE
        bucketName                                       ***
    ```

1.  Upload a video, embedding the timestamp in the filename:

    ```bash
    aws s3 cp ./sample/cat.mp4 s3://$(pulumi stack output bucketName)/cat_00-01.mp4
    ```

    ```
    upload: sample/cat.mp4 to s3://***/cat_00-01.mp4
    ```

1.  View the logs from the ECS task:

    ```bash
    LOG_GROUP=$(pulumi stack export | jq -r '.deployment.resources[] | select(.type == "aws:cloudwatch/logGroup:LogGroup") | .outputs.name')
    aws logs tail "$LOG_GROUP" --region $(pulumi config get aws:region) --follow
    ```

    ```
    ... Starting ffmpeg task...
    ... Copying video from S3 bucket-5ea6b28/cat_00-01.mp4 to cat_00-01.mp4...
    ... Completed 256.0 KiB/666.5 KiB (2.5 MiB/s) with 1 fildownload: s3://bucket-5ea6b28/cat_00-01.mp4 to ./cat_00-01.mp4
    ... Copying cat.jpg to S3 at bucket-5ea6b28/cat.jpg ...
    ... Completed 86.6 KiB/86.6 KiB (619.7 KiB/s) with 1 filupload: ./cat.jpg to s3://bucket-5ea6b28/cat.jpg
    ```

1.  Press `^C` to exit `aws logs tail`, and then view the logs from both Lambda functions:

    ```bash
    for name in $(pulumi stack export | jq -r '.deployment.resources[] | select(.type == "aws:lambda/function:Function") | .outputs.name'); do
        aws logs tail "/aws/lambda/$name" --region $(pulumi config get aws:region)
    done | sort
    ```

    ```
    ... *** New video: file cat_00-01.mp4 was uploaded at 2018-05-25T19:57:25.507Z.
    ... Running thumbnailer task.
    ... *** New thumbnail: file cat.jpg was saved at 2018-05-25T19:58:43.028Z.
    ```

1.  Download the key frame:

    ```bash
    aws s3 cp s3://$(pulumi stack output bucketName)/cat.jpg .
    ```

    ```
    download: s3://***/cat.jpg to ./cat.jpg
    ```

## Cleaning up

To clean up the resources, you will first need to clear the contents of the bucket:

```bash
aws s3 rm s3://$(pulumi stack output bucketName) --recursive
```

Then, destroy your stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
