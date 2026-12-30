[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-twitter-athena/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/aws-ts-twitter-athena/README.md#gh-dark-mode-only)

# Twitter search in Athena

A sample project that searches X (formerly Twitter) once a day and stores the results in S3. The project also sets up an Athena table and query. This project demonstrates using `aws.cloudwatch.EventRule` to run a Lambda on an interval.

Before deploying, create an app in the [X developer console](https://console.x.com) so you have the bearer token used below, and buy credits there. X [charges for each post and each user](https://docs.x.com/x-api/getting-started/pricing) that a search returns, so this project gets only 10 posts per search.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Configure AWS credentials](https://www.pulumi.com/docs/intro/cloud-providers/aws/setup/)
3. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init twitter-athena
    ```

1.  In the X developer console, get the bearer token of your app. Set it as a configuration value. Use the `--secret` flag to securely encrypt it.

    ```bash
    pulumi config set --secret twitterBearerToken <Value for Bearer Token>
    ```

1.  Set a search term to query for:

    ```bash
    pulumi config set twitterQuery "Amazon Web Services"
    ```

1.  Set the AWS region to deploy into:

    ```bash
    pulumi config set aws:region us-west-2
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Preview and deploy the app. A total of 16 resources are created.

    ```bash
    pulumi up
    ```

1.  View the stack outputs:

    ```bash
    pulumi stack output
    ```

    ```
    Please choose a stack: aws-serverless-js-twitter-dev
    Current stack outputs (5):
        OUTPUT                                           VALUE
        athenaDatabase                                   tweets_database
        bucketName                                       tweet-bucket-de18828
        createTableQueryUri                              https://us-west-2.console.aws.amazon.com/athena/home?force#query/saved/e394800e-a35e-44b3-b8ca-8b47b0f74469
        functionName                                     on-timer-event-5f0c2b7
        topUsersQueryUri                                 https://us-west-2.console.aws.amazon.com/athena/home?force#query/saved/51fa5744-bab6-4e5f-8cd6-9447b6619f06
    ```

1.  The timer runs the search once a day. To get the first tweets now, invoke the function with the AWS CLI:

    ```bash
    aws lambda invoke \
    --function-name $(pulumi stack output functionName) \
    --region $(pulumi config get aws:region) \
    /dev/stdout
    ```

    The function returns `null` if the search worked, and an error message if it did not.

1.  Navigate to the URL for `createTableQueryUri` and run the query in the Athena console. This will create a table called `tweets`.

1.  Navigate to the URL for `topUsersQueryUri` and run the query in Athena. You'll see tweets for your search term, by users with more than 1000 followers. While there are only a few tweets, the list can be empty.

    ![Athena console](athena-screenshot.png)

## Cleaning up

To clean up resources, destroy your stack and remove it:

```bash
pulumi destroy
pulumi stack rm
```
