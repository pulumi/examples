// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

const bucket = new aws.s3.Bucket("tweet-bucket", {
    forceDestroy: true, // We require this in the example as we are not managing the contents of the bucket via Pulumi
});

const myBucketSseConfig = new aws.s3.BucketServerSideEncryptionConfiguration("my-bucket-sse-config", {
    bucket: bucket.bucket,
    rules: [{
        applyServerSideEncryptionByDefault: {
            sseAlgorithm: "AES256",
        },
    }],
});

export const bucketName = bucket.bucket;

const config = new pulumi.Config();
const twitterBearerToken = config.requireSecret("twitterBearerToken");

const twitterQuery = config.require("twitterQuery");
const outputFolder = "tweets";

const eventRule = new aws.cloudwatch.EventRule("twitter-search-timer", {
    // X charges for each post and each user that a search returns, so don't search more often than you need.
    scheduleExpression: "rate(1 day)",
});

async function storeTweets() {
    console.log("Timer fired.");

    const parameters = new URLSearchParams({
        "query": twitterQuery,
        "max_results": "10",
        "tweet.fields": "author_id,created_at,entities,referenced_tweets",
        "expansions": "author_id",
        "user.fields": "username,verified,public_metrics",
    });
    const response = await fetch(`https://api.x.com/2/tweets/search/recent?${parameters}`, {
        headers: { "Authorization": `Bearer ${process.env.TWITTER_BEARER_TOKEN}` },
    });
    if (!response.ok) {
        throw new Error(`The search failed with status ${response.status}: ${await response.text()}`);
    }
    const result: any = await response.json();

    // `data` and `includes` are missing if the search found nothing.
    const users = new Map<string, any>(result.includes?.users?.map((u: any) => [u.id, u]));
    const tweets: string[] = (result.data ?? []).map((t: any) => {
        const user = users.get(t.author_id);

        return JSON.stringify({
            created_at: t.created_at,
            id: t.id,
            text: t.text,
            user: user?.username,
            hashtags: t.entities?.hashtags ?? [],
            followers: user?.public_metrics.followers_count,
            isVerified: user?.verified,
            isRetweet: (t.referenced_tweets ?? []).some((r: any) => r.type === "retweeted"),
            url: `https://x.com/${user?.username}/status/${t.id}`,
        });
    });

    console.log(`Got ${tweets.length} tweets from Twitter for query ${twitterQuery}`);

    const filename = `${outputFolder}/${Date.now()}`;
    const contents = Buffer.from(tweets.join("\n"), "utf8");

    const { S3 } = require("@aws-sdk/client-s3");
    const s3 = new S3({});
    await s3.putObject({
        Bucket: bucket.id.get(),
        Key: filename,
        Body: contents,
    });
}

const searchFunction = new aws.lambda.CallbackFunction("on-timer-event", {
    runtime: aws.lambda.Runtime.NodeJS24dX,
    environment: {
        variables: {
            TWITTER_BEARER_TOKEN: twitterBearerToken,
        },
    },
    callback: storeTweets,
});

export const functionName = searchFunction.name;

const handler = eventRule.onEvent("on-timer-event", searchFunction);

// athena setup
const athena = new aws.athena.Database("tweets_database_1",
    { bucket: bucket.bucket, forceDestroy: true },
);

// Sadly, there isn't support for Athena tables in Terraform.
// See https://github.com/terraform-providers/terraform-provider-aws/pull/1893#issuecomment-351300973
// So, we'll instead create a query for the table definition
function createTableQuery(bucket: string) {
    return `CREATE EXTERNAL TABLE IF NOT EXISTS tweets (
        id string,
        text string,
        user string,
        isVerified boolean,
        url string,
        followers int,
        hashtags string,
        isRetweet boolean
    )
    ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
    LOCATION 's3://${bucket}/${outputFolder}/';`;
}

const topUsersQuery =
    `select distinct user, followers, text, url
    from tweets
    where isRetweet = false and followers > 1000
    order by followers desc`;

const createTableAthenaQuery = new aws.athena.NamedQuery(
    "createTable", { database: athena.id, query: bucketName.apply(createTableQuery)});

const topUsersAthenaQuery = new aws.athena.NamedQuery("topUsers", { database: athena.id, query: topUsersQuery});

function getQueryUri(queryId: string) {
    const config = new pulumi.Config("aws");
    const region = config.require("region");
    return `https://${region}.console.aws.amazon.com/athena/home?force#query/saved/${queryId}`;
}

export const athenaDatabase = athena.id;
export const topUsersQueryUri = topUsersAthenaQuery.id.apply(getQueryUri);
export const createTableQueryUri = createTableAthenaQuery.id.apply(getQueryUri);
