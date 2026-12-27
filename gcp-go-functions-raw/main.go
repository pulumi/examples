package main

import (
	"github.com/pulumi/pulumi-gcp/sdk/v10/go/gcp/cloudfunctionsv2"
	"github.com/pulumi/pulumi-gcp/sdk/v10/go/gcp/cloudrunv2"
	"github.com/pulumi/pulumi-gcp/sdk/v10/go/gcp/config"
	"github.com/pulumi/pulumi-gcp/sdk/v10/go/gcp/storage"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

func main() {
	pulumi.Run(func(ctx *pulumi.Context) error {
		// Create a bucket.
		bucket, err := storage.NewBucket(ctx, "bucket", &storage.BucketArgs{
			Location: pulumi.String("US"),
		})
		if err != nil {
			return err
		}

		// Create an object in our bucket with our function.
		bucketObjectArgs := &storage.BucketObjectArgs{
			Bucket: bucket.Name,
			Source: pulumi.NewFileArchive("pythonfunc"),
		}
		bucketObject, err := storage.NewBucketObject(ctx, "python-zip", bucketObjectArgs)
		if err != nil {
			return err
		}

		region := config.GetRegion(ctx)
		if region == "" {
			region = "us-central1"
		}

		// Set arguments for creating the function resource.
		args := &cloudfunctionsv2.FunctionArgs{
			Location: pulumi.String(region),
			BuildConfig: &cloudfunctionsv2.FunctionBuildConfigArgs{
				Runtime:    pulumi.String("python314"),
				EntryPoint: pulumi.String("handler"),
				Source: &cloudfunctionsv2.FunctionBuildConfigSourceArgs{
					StorageSource: &cloudfunctionsv2.FunctionBuildConfigSourceStorageSourceArgs{
						Bucket:     bucket.Name,
						Object:     bucketObject.Name,
						Generation: bucketObject.Generation,
					},
				},
			},
			ServiceConfig: &cloudfunctionsv2.FunctionServiceConfigArgs{
				AvailableMemory: pulumi.String("128Mi"),
			},
		}

		// Create the function using the args.
		function, err := cloudfunctionsv2.NewFunction(ctx, "basic-function", args)
		if err != nil {
			return err
		}

		// Allow everyone to call the function, which is a Cloud Run service with the same name.
		_, err = cloudrunv2.NewServiceIamMember(ctx, "invoker", &cloudrunv2.ServiceIamMemberArgs{
			Project:  function.Project,
			Location: function.Location,
			Name:     function.Name,
			Role:     pulumi.String("roles/run.invoker"),
			Member:   pulumi.String("allUsers"),
		})
		if err != nil {
			return err
		}

		// Export the trigger URL.
		ctx.Export("function", function.Url)
		return nil
	})
}
