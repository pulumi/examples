// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { LambdaCronJob, LambdaCronJobArgs } from "../lambdaCron";
import { getS3Location, runAthenaQuery } from "../../utils";
import { CallbackFunction } from "@pulumi/aws/lambda";
import { EventRuleEvent } from "@pulumi/aws/cloudwatch";
import { createPartitionDDLStatement } from "./partitionHelper";

export class HourlyPartitionRegistrar extends pulumi.ComponentResource {

    constructor(name: string, args: PartitionRegistrarArgs, opts?: pulumi.ComponentResourceOptions) {
        super("serverless:partition_registrar", name, opts);
        const { dataWarehouseBucket, athenaResultsBucket, scheduleExpression, table, partitionKey } = args;
        const location = getS3Location(dataWarehouseBucket, table);

        const resultsBucket = athenaResultsBucket.arn.apply(a => `s3://${a.split(":::")[1]}`);

        // AmazonAthenaFullAccess does not give these rights for the buckets of this example.
        const bucketAccess = new aws.iam.Policy(`${name}-bucket-access`, {
            policy: pulumi.jsonStringify({
                Version: "2012-10-17",
                Statement: [{
                    Effect: "Allow",
                    Action: ["s3:GetObject", "s3:PutObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
                    Resource: [
                        pulumi.interpolate`${dataWarehouseBucket.arn}/*`,
                        pulumi.interpolate`${athenaResultsBucket.arn}/*`,
                    ],
                }, {
                    Effect: "Allow",
                    Action: ["s3:GetBucketLocation", "s3:ListBucket", "s3:ListBucketMultipartUploads"],
                    Resource: [dataWarehouseBucket.arn, athenaResultsBucket.arn],
                }],
            }),
        }, { parent: this });

        const policyARNsToAttach = [
            aws.iam.ManagedPolicy.AmazonAthenaFullAccess,
            bucketAccess.arn,
        ];

        const schedule = scheduleExpression ? scheduleExpression : "rate(1 hour)";

        const partitionRegistrarFn = async (event: EventRuleEvent) => {
            const query = createPartitionDDLStatement(args.database.name.get(), table, location.get(), partitionKey, event.time);

            await runAthenaQuery(query, resultsBucket.get(), args.region);
        };

        const cronArgs: LambdaCronJobArgs = {
            jobFn: partitionRegistrarFn,
            scheduleExpression: schedule,
            policyARNsToAttach,
        };

        const partitionLambda = new LambdaCronJob(name, cronArgs, { parent: this });
    }
}

export interface PartitionRegistrarArgs {
    table: string;
    partitionKey: string;
    dataWarehouseBucket: aws.s3.Bucket;
    athenaResultsBucket: aws.s3.Bucket;
    database: aws.glue.CatalogDatabase;
    region: string;
    scheduleExpression?: string;
}
