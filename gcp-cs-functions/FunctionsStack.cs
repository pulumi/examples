// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Gcp.CloudFunctionsV2;
using Pulumi.Gcp.CloudFunctionsV2.Inputs;
using Pulumi.Gcp.CloudRunV2;
using Pulumi.Gcp.Storage;

class FunctionsStack : Stack
{
    public FunctionsStack()
    {
        var bucket = new Bucket("bucket", new BucketArgs
        {
            Location = "US"
        });

        var bucketObject = new BucketObject("python-zip", new BucketObjectArgs
        {
            Bucket = bucket.Name,
            Source = new FileArchive("./pythonfunc")
        });

        var function = new Function("python-func", new FunctionArgs
        {
            Location = Pulumi.Gcp.Config.Region ?? "us-central1",
            BuildConfig = new FunctionBuildConfigArgs
            {
                Runtime = "python314",
                EntryPoint = "handler",
                Source = new FunctionBuildConfigSourceArgs
                {
                    StorageSource = new FunctionBuildConfigSourceStorageSourceArgs
                    {
                        Bucket = bucket.Name,
                        Object = bucketObject.Name
                    }
                }
            },
            ServiceConfig = new FunctionServiceConfigArgs
            {
                AvailableMemory = "128Mi"
            }
        });

        // Allow everyone to call the function, which is a Cloud Run service with the same name
        var invoker = new ServiceIamMember("invoker", new ServiceIamMemberArgs
        {
            Project = function.Project,
            Location = function.Location,
            Name = function.Name,
            Role = "roles/run.invoker",
            Member = "allUsers"
        });

        // Export the URL of the function
        this.PythonEndpoint = function.Url;
    }

    [Output] public Output<string> PythonEndpoint { get; set; }
}
