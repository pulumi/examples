// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

package main

import (
	"fmt"
	"strings"

	"github.com/pulumi/pulumi-azure-native-sdk/cdn/v3"
	"github.com/pulumi/pulumi-azure-native-sdk/resources/v3"
	"github.com/pulumi/pulumi-azure-native-sdk/storage/v3"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

func main() {
	pulumi.Run(func(ctx *pulumi.Context) error {
		resourceGroup, err := resources.NewResourceGroup(ctx, "website-rg", nil)
		if err != nil {
			return err
		}

		profile, err := cdn.NewProfile(ctx, "profile", &cdn.ProfileArgs{
			Location:          pulumi.String("global"),
			ResourceGroupName: resourceGroup.Name,
			Sku: &cdn.SkuArgs{
				Name: pulumi.String(cdn.SkuName_Standard_AzureFrontDoor),
			},
		})
		if err != nil {
			return err
		}

		storageAccount, err := storage.NewStorageAccount(ctx, "sa", &storage.StorageAccountArgs{
			ResourceGroupName: resourceGroup.Name,
			Kind:              pulumi.String(storage.KindStorageV2),
			Sku: &storage.SkuArgs{
				Name: pulumi.String(storage.SkuName_Standard_LRS),
			},
		})
		if err != nil {
			return err
		}

		endpointOrigin := storageAccount.PrimaryEndpoints.Web().ApplyT(func(endpoint string) string {
			endpoint = strings.ReplaceAll(endpoint, "https://", "")
			endpoint = strings.ReplaceAll(endpoint, "/", "")
			return endpoint
		}).(pulumi.StringOutput)

		endpoint, err := cdn.NewAFDEndpoint(ctx, "endpoint", &cdn.AFDEndpointArgs{
			EnabledState:      pulumi.String(cdn.EnabledStateEnabled),
			Location:          pulumi.String("global"),
			ProfileName:       profile.Name,
			ResourceGroupName: resourceGroup.Name,
		})
		if err != nil {
			return err
		}

		originGroup, err := cdn.NewAFDOriginGroup(ctx, "originGroup", &cdn.AFDOriginGroupArgs{
			LoadBalancingSettings: &cdn.LoadBalancingSettingsParametersArgs{
				SampleSize:                pulumi.Int(4),
				SuccessfulSamplesRequired: pulumi.Int(3),
			},
			ProfileName:       profile.Name,
			ResourceGroupName: resourceGroup.Name,
		})
		if err != nil {
			return err
		}

		origin, err := cdn.NewAFDOrigin(ctx, "origin", &cdn.AFDOriginArgs{
			HostName:          endpointOrigin,
			OriginGroupName:   originGroup.Name,
			OriginHostHeader:  endpointOrigin,
			Priority:          pulumi.Int(1),
			ProfileName:       profile.Name,
			ResourceGroupName: resourceGroup.Name,
			Weight:            pulumi.Int(1000),
		})
		if err != nil {
			return err
		}

		// The route depends on the origin, because the origin group must not be empty when the route is created.
		_, err = cdn.NewRoute(ctx, "route", &cdn.RouteArgs{
			// Without this setting, Front Door does not cache.
			CacheConfiguration: &cdn.AfdRouteCacheConfigurationArgs{
				QueryStringCachingBehavior: pulumi.String(cdn.AfdQueryStringCachingBehaviorIgnoreQueryString),
			},
			EndpointName:        endpoint.Name,
			ForwardingProtocol:  pulumi.String(cdn.ForwardingProtocolHttpsOnly),
			LinkToDefaultDomain: pulumi.String(cdn.LinkToDefaultDomainEnabled),
			OriginGroup: &cdn.ResourceReferenceArgs{
				Id: originGroup.ID(),
			},
			PatternsToMatch:    pulumi.StringArray{pulumi.String("/*")},
			ProfileName:        profile.Name,
			ResourceGroupName:  resourceGroup.Name,
			SupportedProtocols: pulumi.StringArray{pulumi.String(cdn.AFDEndpointProtocolsHttps)},
		}, pulumi.DependsOn([]pulumi.Resource{origin}))
		if err != nil {
			return err
		}

		// Enable static website support
		staticWebsite, err := storage.NewStorageAccountStaticWebsite(ctx, "staticWebsite", &storage.StorageAccountStaticWebsiteArgs{
			AccountName:       storageAccount.Name,
			ResourceGroupName: resourceGroup.Name,
			IndexDocument:     pulumi.String("index.html"),
			Error404Document:  pulumi.String("404.html"),
		})
		if err != nil {
			return err
		}

		// Upload the files
		_, err = storage.NewBlob(ctx, "index.html", &storage.BlobArgs{
			ResourceGroupName: resourceGroup.Name,
			AccountName:       storageAccount.Name,
			ContainerName:     staticWebsite.ContainerName,
			Source:            pulumi.NewFileAsset("./wwwroot/index.html"),
			ContentType:       pulumi.String("text/html"),
		})
		if err != nil {
			return err
		}
		_, err = storage.NewBlob(ctx, "404.html", &storage.BlobArgs{
			ResourceGroupName: resourceGroup.Name,
			AccountName:       storageAccount.Name,
			ContainerName:     staticWebsite.ContainerName,
			Source:            pulumi.NewFileAsset("./wwwroot/404.html"),
			ContentType:       pulumi.String("text/html"),
		})
		if err != nil {
			return err
		}

		// Web endpoint to the website
		ctx.Export("staticEndpoint", storageAccount.PrimaryEndpoints.Web())

		// CDN endpoint to the website.
		// Allow it some time after the deployment to get ready.
		ctx.Export("cdnEndpoint", endpoint.HostName.ApplyT(func(hostName string) string {
			return fmt.Sprintf("%v%v", "https://", hostName)
		}))

		return nil
	})
}
