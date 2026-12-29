// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

export const getS3Location = (bucket: aws.s3.Bucket, tableName: string): pulumi.Output<string> => {
    return bucket.arn.apply(a => `s3://${a.split(":::")[1]}/${tableName}`);
};

// Runs an Athena query, waits until it is done, and returns its rows without the header row.
// Reads only the first page of the results, which has up to 1,000 rows.
export const runAthenaQuery = async (query: string, outputLocation: string, region: string): Promise<string[][]> => {
    const { Athena } = require("@aws-sdk/client-athena");
    const athena = new Athena({ region });
    const { QueryExecutionId } = await athena.startQueryExecution({
        QueryString: query,
        ResultConfiguration: { OutputLocation: outputLocation },
    });

    let status;
    do {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const { QueryExecution } = await athena.getQueryExecution({ QueryExecutionId });
        status = QueryExecution.Status;
    } while (status.State === "QUEUED" || status.State === "RUNNING");

    if (status.State !== "SUCCEEDED") {
        throw new Error(`Athena query ${QueryExecutionId} ended as ${status.State}: ${status.StateChangeReason}`);
    }

    const { ResultSet } = await athena.getQueryResults({ QueryExecutionId });
    // A statement such as ALTER TABLE can have no rows
    const rows: any[] = (ResultSet?.Rows ?? []).slice(1);
    return rows.map(row => row.Data.map((column: any) => column.VarCharValue));
};
