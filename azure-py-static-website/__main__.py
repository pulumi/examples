# Copyright 2016-2021, Pulumi Corporation.  All rights reserved.

import pulumi
import pulumi_azure_native.cdn as cdn
import pulumi_azure_native.resources as resources
import pulumi_azure_native.storage as storage

resource_group = resources.ResourceGroup("resourceGroup")

profile = cdn.Profile(
    "profile",
    location="global",
    resource_group_name=resource_group.name,
    sku=cdn.SkuArgs(
        name=cdn.SkuName.STANDARD_AZURE_FRONT_DOOR,
    ),
)

storage_account = storage.StorageAccount(
    "storageaccount",
    access_tier=storage.AccessTier.HOT,
    enable_https_traffic_only=True,
    encryption=storage.EncryptionArgs(
        key_source=storage.KeySource.MICROSOFT_STORAGE,
        services=storage.EncryptionServicesArgs(
            blob=storage.EncryptionServiceArgs(
                enabled=True,
            ),
            file=storage.EncryptionServiceArgs(
                enabled=True,
            ),
        ),
    ),
    kind=storage.Kind.STORAGE_V2,
    network_rule_set=storage.NetworkRuleSetArgs(
        bypass=storage.Bypass.AZURE_SERVICES,
        default_action=storage.DefaultAction.ALLOW,
    ),
    resource_group_name=resource_group.name,
    sku=storage.SkuArgs(
        name=storage.SkuName.STANDARD_LRS,
    ),
)

endpoint_origin = storage_account.primary_endpoints.apply(
    lambda primary_endpoints: primary_endpoints.web.replace("https://", "").replace("/", "")
)

endpoint = cdn.AFDEndpoint(
    "endpoint",
    enabled_state=cdn.EnabledState.ENABLED,
    location="global",
    profile_name=profile.name,
    resource_group_name=resource_group.name,
)

origin_group = cdn.AFDOriginGroup(
    "originGroup",
    load_balancing_settings=cdn.LoadBalancingSettingsParametersArgs(
        sample_size=4,
        successful_samples_required=3,
    ),
    profile_name=profile.name,
    resource_group_name=resource_group.name,
)

origin = cdn.AFDOrigin(
    "origin",
    host_name=endpoint_origin,
    origin_group_name=origin_group.name,
    origin_host_header=endpoint_origin,
    priority=1,
    profile_name=profile.name,
    resource_group_name=resource_group.name,
    weight=1000,
)

route = cdn.Route(
    "route",
    # Without this setting, Front Door does not cache.
    cache_configuration=cdn.AfdRouteCacheConfigurationArgs(
        query_string_caching_behavior=cdn.AfdQueryStringCachingBehavior.IGNORE_QUERY_STRING,
    ),
    endpoint_name=endpoint.name,
    forwarding_protocol=cdn.ForwardingProtocol.HTTPS_ONLY,
    link_to_default_domain=cdn.LinkToDefaultDomain.ENABLED,
    origin_group=cdn.ResourceReferenceArgs(
        id=origin_group.id,
    ),
    patterns_to_match=["/*"],
    profile_name=profile.name,
    resource_group_name=resource_group.name,
    supported_protocols=[cdn.AFDEndpointProtocols.HTTPS],
    # The origin group must not be empty when the route is created.
    opts=pulumi.ResourceOptions(depends_on=[origin]),
)

# Enable static website support
static_website = storage.StorageAccountStaticWebsite(
    "staticWebsite",
    account_name=storage_account.name,
    resource_group_name=resource_group.name,
    index_document="index.html",
    error404_document="404.html",
)

# Upload the files
index_html = storage.Blob(
    "index_html",
    resource_group_name=resource_group.name,
    account_name=storage_account.name,
    container_name=static_website.container_name,
    source=pulumi.FileAsset("./wwwroot/index.html"),
    content_type="text/html",
)
notfound_html = storage.Blob(
    "notfound_html",
    resource_group_name=resource_group.name,
    account_name=storage_account.name,
    container_name=static_website.container_name,
    source=pulumi.FileAsset("./wwwroot/404.html"),
    content_type="text/html",
)

# Web endpoint to the website
pulumi.export("staticEndpoint", storage_account.primary_endpoints.web)

# CDN endpoint to the website.
# Allow it some time after the deployment to get ready.
pulumi.export("cdnEndpoint", endpoint.host_name.apply(lambda host_name: f"https://{host_name}"))
