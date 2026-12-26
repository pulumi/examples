// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using System;
using Pulumi;
using AzureNative = Pulumi.AzureNative;
using Cdn = Pulumi.AzureNative.Cdn;
using Resources = Pulumi.AzureNative.Resources;
using Storage = Pulumi.AzureNative.Storage;
using Pulumi.Random;

class MyStack : Stack
{
    public MyStack()
    {
        var resourceGroup = new Resources.ResourceGroup("resourceGroup");

        var storageAccount = new Storage.StorageAccount("storageaccount", new Storage.StorageAccountArgs
        {
            Kind = Storage.Kind.StorageV2,
            ResourceGroupName = resourceGroup.Name,
            Sku = new Storage.Inputs.SkuArgs
            {
                Name = Storage.SkuName.Standard_LRS,
            },
        });

        // Enable static website support
        var staticWebsite = new Storage.StorageAccountStaticWebsite("staticWebsite", new Storage.StorageAccountStaticWebsiteArgs
        {
            AccountName = storageAccount.Name,
            ResourceGroupName = resourceGroup.Name,
            IndexDocument = "index.html",
            Error404Document = "404.html",
        });

        var index_html = new Storage.Blob("index.html", new Storage.BlobArgs
        {
            ResourceGroupName = resourceGroup.Name,
            AccountName = storageAccount.Name,
            ContainerName = staticWebsite.ContainerName,
            Source = new FileAsset("./wwwroot/index.html"),
            ContentType = "text/html",
        });
        var notfound_html = new Storage.Blob("404.html", new Storage.BlobArgs
        {
            ResourceGroupName = resourceGroup.Name,
            AccountName = storageAccount.Name,
            ContainerName = staticWebsite.ContainerName,
            Source = new FileAsset("./wwwroot/404.html"),
            ContentType = "text/html",
        });

        // Web endpoint to the website
        this.StaticEndpoint = storageAccount.PrimaryEndpoints.Apply(primaryEndpoints => primaryEndpoints.Web);

        // (Optional) Add a CDN in front of the storage account.
        var profile = new Cdn.Profile("profile", new Cdn.ProfileArgs
        {
            ResourceGroupName = resourceGroup.Name,
            Location = "global",
            Sku = new Cdn.Inputs.SkuArgs
            {
                Name = Cdn.SkuName.Standard_AzureFrontDoor,
            },
        });

        var endpointOrigin = storageAccount.PrimaryEndpoints.Apply(pe => pe.Web.Replace("https://", "").Replace("/", ""));

        var endpoint = new Cdn.AFDEndpoint("endpoint", new Cdn.AFDEndpointArgs
        {
            EnabledState = Cdn.EnabledState.Enabled,
            Location = "global",
            ProfileName = profile.Name,
            ResourceGroupName = resourceGroup.Name,
        });

        var originGroup = new Cdn.AFDOriginGroup("originGroup", new Cdn.AFDOriginGroupArgs
        {
            LoadBalancingSettings = new Cdn.Inputs.LoadBalancingSettingsParametersArgs
            {
                SampleSize = 4,
                SuccessfulSamplesRequired = 3,
            },
            ProfileName = profile.Name,
            ResourceGroupName = resourceGroup.Name,
        });

        var origin = new Cdn.AFDOrigin("origin", new Cdn.AFDOriginArgs
        {
            HostName = endpointOrigin,
            OriginGroupName = originGroup.Name,
            OriginHostHeader = endpointOrigin,
            Priority = 1,
            ProfileName = profile.Name,
            ResourceGroupName = resourceGroup.Name,
            Weight = 1000,
        });

        var route = new Cdn.Route("route", new Cdn.RouteArgs
        {
            // Without this setting, Front Door does not cache.
            CacheConfiguration = new Cdn.Inputs.AfdRouteCacheConfigurationArgs
            {
                QueryStringCachingBehavior = Cdn.AfdQueryStringCachingBehavior.IgnoreQueryString,
            },
            EndpointName = endpoint.Name,
            ForwardingProtocol = Cdn.ForwardingProtocol.HttpsOnly,
            LinkToDefaultDomain = Cdn.LinkToDefaultDomain.Enabled,
            OriginGroup = new Cdn.Inputs.ResourceReferenceArgs
            {
                Id = originGroup.Id,
            },
            PatternsToMatch = { "/*" },
            ProfileName = profile.Name,
            ResourceGroupName = resourceGroup.Name,
            SupportedProtocols = { Cdn.AFDEndpointProtocols.Https },
        }, new CustomResourceOptions
        {
            // The origin group must not be empty when the route is created.
            DependsOn = { origin },
        });

        // CDN endpoint to the website.
        // Allow it some time after the deployment to get ready.
        this.CdnEndpoint = endpoint.HostName.Apply(hostName => $"https://{hostName}");
    }

    [Output("staticEndpoint")]
    public Output<string> StaticEndpoint { get; set; }

    [Output("cdnEndpoint")]
    public Output<string> CdnEndpoint { get; set; }
}
