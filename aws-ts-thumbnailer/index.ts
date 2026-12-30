// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";
import * as pulumi from "@pulumi/pulumi";

// A simple cluster to run our tasks in.
const cluster = new aws.ecs.Cluster("cluster");

// The default VPC. Our tasks run in its public subnets.
const vpc = new awsx.ec2.DefaultVpc("default-vpc");

// A bucket to store videos and thumbnails.
const bucket = new aws.s3.Bucket("bucket");

// Export the bucket name.
export const bucketName = bucket.id;

// Create a repository for hte FFMPEG image.
const repo = new awsx.ecr.Repository("repo", {
    forceDelete: true,
});

// A task which runs a containerized FFMPEG job to extract a thumbnail image.
const ffmpegThumbnailTask = new awsx.ecs.FargateTaskDefinition("ffmpegThumbTask", {
    // Keep the logs for one day. Without a limit, AWS keeps them forever.
    logGroup: { args: { retentionInDays: 1 } },
    container: {
        name: "container",
        image: new awsx.ecr.Image("ffmpegThumbTask", {
            repositoryUrl: repo.url,
            dockerfile: "./docker-ffmpeg-thumb/Dockerfile",
            platform: "linux/amd64",
        }).imageUri,
        memoryReservation: 512,
    },
});
const taskDefinitionArn = ffmpegThumbnailTask.taskDefinition.arn;

const taskS3Access = new aws.iam.RolePolicy("taskS3Access", {
    role: ffmpegThumbnailTask.taskRole.apply(role => role!.name),
    policy: {
        Version: "2012-10-17",
        Statement: [{
            Effect: "Allow",
            Action: ["s3:GetObject", "s3:PutObject"],
            Resource: pulumi.interpolate`${bucket.arn}/*`,
        }],
    },
});

// When a new video is uploaded, run the FFMPEG task on the video file.
// Use the time index specified in the filename (e.g. cat_00-01.mp4 uses timestamp 00:01)
bucket.onObjectCreated("onNewVideo", new aws.lambda.CallbackFunction<aws.s3.BucketEvent, void>("onNewVideo", {
    runtime: aws.lambda.Runtime.NodeJS24dX,
    // Specify appropriate policies so that this AWS lambda can run EC2 tasks.
    policies: [
        aws.iam.ManagedPolicy.AWSLambdaBasicExecutionRole,     // Provides access to CloudWatch Logs
        aws.iam.ManagedPolicy.AmazonECSFullAccess,             // Required for lambda compute to be able to run Tasks
    ],
    callback: async bucketArgs => {
        console.log("onNewVideo called");
        if (!bucketArgs.Records) {
            return;
        }

        const { ECS } = require("@aws-sdk/client-ecs");
        const ecs = new ECS({});

        for (const record of bucketArgs.Records) {
            console.log(`*** New video: file ${record.s3.object.key} was uploaded at ${record.eventTime}.`);
            // S3 encodes the name: "my cat.mp4" is "my+cat.mp4" in the event.
            const file = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));

            const thumbnailFile = file.substring(0, file.indexOf("_")) + ".jpg";
            const framePos = file.substring(file.indexOf("_")+1, file.indexOf(".")).replace("-", ":");

            const { failures } = await ecs.runTask({
                cluster: cluster.arn.get(),
                taskDefinition: taskDefinitionArn.get(),
                launchType: "FARGATE",
                networkConfiguration: {
                    awsvpcConfiguration: {
                        assignPublicIp: "ENABLED",
                        subnets: vpc.publicSubnetIds.get(),
                    },
                },
                overrides: {
                    containerOverrides: [{
                        name: "container",
                        environment: [
                            { name: "S3_BUCKET", value: bucketName.get() },
                            { name: "INPUT_VIDEO", value: file },
                            { name: "TIME_OFFSET", value: framePos },
                            { name: "OUTPUT_FILE", value: thumbnailFile },
                        ],
                    }],
                },
            });
            // AWS can accept the request and not start the task. After an error, Lambda tries again.
            if (failures?.length) {
                throw new Error(`The thumbnailer task did not start: ${JSON.stringify(failures)}`);
            }

            console.log("Running thumbnailer task.");
        }
    },
}), { filterSuffix: ".mp4" });

// When a new thumbnail is created, log a message.
bucket.onObjectCreated("onNewThumbnail", new aws.lambda.CallbackFunction<aws.s3.BucketEvent, void>("onNewThumbnail", {
    runtime: aws.lambda.Runtime.NodeJS24dX,
    callback: async bucketArgs => {
        console.log("onNewThumbnail called");
        if (!bucketArgs.Records) {
            return;
        }

        for (const record of bucketArgs.Records) {
            console.log(`*** New thumbnail: file ${record.s3.object.key} was saved at ${record.eventTime}.`);
        }
    },
}), { filterSuffix: ".jpg" });
