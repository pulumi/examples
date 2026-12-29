// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as apigateway from "@pulumi/aws-apigateway";
import * as aws from "@pulumi/aws";

// Create a mapping from 'route' to a count
const counterTable = new aws.dynamodb.Table("counterTable", {
    attributes: [{
        name: "id",
        type: "S",
    }],
    hashKey: "id",
    readCapacity: 5,
    writeCapacity: 5,
});

const getHandler = new aws.lambda.CallbackFunction("GET", {
    runtime: aws.lambda.Runtime.NodeJS24dX,
    policies: [aws.iam.ManagedPolicy.AWSLambdaBasicExecutionRole],
    callback: async (ev, ctx) => {
        const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
        const { DynamoDBDocument } = require("@aws-sdk/lib-dynamodb");
        const event = <any>ev;
        const route = event.pathParameters!["route"];
        console.log(`Getting count for '${route}'`);

        const dynoClient = new DynamoDBClient({});
        const doc = DynamoDBDocument.from(dynoClient);

        // get previous value and increment
        // reference outer `counterTable` object
        const tableData = await doc.get({
            TableName: counterTable.name.get(),
            Key: { id: route },
            ConsistentRead: true,
        });

        const value = tableData.Item;
        let count = (value && value.count) || 0;

        await doc.put({
            TableName: counterTable.name.get(),
            Item: { id: route, count: ++count },
        });

        console.log(`Got count ${count} for '${route}'`);
        return {
            statusCode: 200,
            body: JSON.stringify({ route, count }),
        };
    },
});

// Let the function read and write the counts in the table.
const tableAccess = new aws.iam.RolePolicy("tableAccess", {
    role: getHandler.roleInstance!,
    policy: {
        Version: "2012-10-17",
        Statement: [{
            Effect: "Allow",
            Action: ["dynamodb:GetItem", "dynamodb:PutItem"],
            Resource: counterTable.arn,
        }],
    },
});

// Create an API endpoint
const endpoint = new apigateway.RestAPI("hello-world", {
    routes: [{
        path: "/{route+}",
        method: "GET",
        eventHandler: getHandler,
    }],
}, { dependsOn: tableAccess });

exports.endpoint = endpoint.url;
exports.functionName = getHandler.name;
