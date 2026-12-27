from pulumi_gcp import cloudfunctionsv2, cloudrunv2, config, storage
from pulumi import export, asset

location = config.region or "us-central1"

bucket = storage.Bucket("bucket", location="US")

py_bucket_object = storage.BucketObject(
    "python-zip",
    bucket=bucket.name,
    source=asset.AssetArchive({".": asset.FileArchive("./pythonfunc")}),
)

py_function = cloudfunctionsv2.Function(
    "python-func",
    location=location,
    build_config=cloudfunctionsv2.FunctionBuildConfigArgs(
        runtime="python314",
        entry_point="handler",
        source=cloudfunctionsv2.FunctionBuildConfigSourceArgs(
            storage_source=cloudfunctionsv2.FunctionBuildConfigSourceStorageSourceArgs(
                bucket=bucket.name,
                object=py_bucket_object.name,
                generation=py_bucket_object.generation,
            ),
        ),
    ),
    service_config=cloudfunctionsv2.FunctionServiceConfigArgs(available_memory="128Mi"),
)

# Allow everyone to call the function, which is a Cloud Run service with the same name.
py_invoker = cloudrunv2.ServiceIamMember(
    "py-invoker",
    project=py_function.project,
    location=py_function.location,
    name=py_function.name,
    role="roles/run.invoker",
    member="allUsers",
)

export("python_endpoint", py_function.url)

go_bucket_object = storage.BucketObject(
    "go-zip",
    bucket=bucket.name,
    source=asset.AssetArchive({".": asset.FileArchive("./gofunc")}),
)

go_function = cloudfunctionsv2.Function(
    "go-func",
    location=location,
    build_config=cloudfunctionsv2.FunctionBuildConfigArgs(
        runtime="go127",
        entry_point="Handler",
        source=cloudfunctionsv2.FunctionBuildConfigSourceArgs(
            storage_source=cloudfunctionsv2.FunctionBuildConfigSourceStorageSourceArgs(
                bucket=bucket.name,
                object=go_bucket_object.name,
                generation=go_bucket_object.generation,
            ),
        ),
    ),
    service_config=cloudfunctionsv2.FunctionServiceConfigArgs(available_memory="128Mi"),
)

go_invoker = cloudrunv2.ServiceIamMember(
    "go-invoker",
    project=go_function.project,
    location=go_function.location,
    name=go_function.name,
    role="roles/run.invoker",
    member="allUsers",
)

export("go_endpoint", go_function.url)
