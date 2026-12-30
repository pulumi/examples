// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { LambdaCronJob, LambdaCronJobArgs } from "../../datawarehouse/lambdaCron";
import { EventRuleEvent } from "@pulumi/aws/cloudwatch";

export class EventGenerator extends pulumi.ComponentResource {
    constructor(name: string, args: EventGeneratorArgs, opts?: pulumi.CustomResourceOptions) {
        super("serverless:event_generator", name, opts);

        const { eventType, inputStreamName } = args;

        const eventGenCallback = async (event: EventRuleEvent) => {
            const { Kinesis } = require("@aws-sdk/client-kinesis");
            const { randomUUID } = require("crypto");
            const kinesis = new Kinesis({});
            const records: any = [];

            const sessionId = randomUUID();
            const eventId = randomUUID();
            const record = {
                Data: Buffer.from(JSON.stringify({
                    id: eventId,
                    session_id: sessionId,
                    event_time: event.time,
                })),
                PartitionKey: sessionId,
            };
            records.push(record);

            await kinesis.putRecords({
                Records: records,
                StreamName: inputStreamName.get(),
            });
        };

        const lambdaCronArgs: LambdaCronJobArgs = {
            jobFn: eventGenCallback,
            scheduleExpression: "rate(1 minute)",
            policyARNsToAttach: [
                aws.iam.ManagedPolicy.AmazonKinesisFullAccess,
            ],
        };

        const eventGenerator = new LambdaCronJob(`${eventType}-eventGenerator`, lambdaCronArgs, { parent: this });
    }
}

export interface EventGeneratorArgs {
    inputStreamName: pulumi.Output<string>;
    eventType: string;
}
