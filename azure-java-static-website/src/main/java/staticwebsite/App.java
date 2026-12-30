package staticwebsite;

import com.pulumi.Context;
import com.pulumi.Pulumi;
import com.pulumi.asset.FileAsset;
import com.pulumi.azurenative.cdn.AFDEndpoint;
import com.pulumi.azurenative.cdn.AFDEndpointArgs;
import com.pulumi.azurenative.cdn.AFDOrigin;
import com.pulumi.azurenative.cdn.AFDOriginArgs;
import com.pulumi.azurenative.cdn.AFDOriginGroup;
import com.pulumi.azurenative.cdn.AFDOriginGroupArgs;
import com.pulumi.azurenative.cdn.Profile;
import com.pulumi.azurenative.cdn.ProfileArgs;
import com.pulumi.azurenative.cdn.Route;
import com.pulumi.azurenative.cdn.RouteArgs;
import com.pulumi.azurenative.cdn.enums.AFDEndpointProtocols;
import com.pulumi.azurenative.cdn.enums.AfdQueryStringCachingBehavior;
import com.pulumi.azurenative.cdn.enums.EnabledState;
import com.pulumi.azurenative.cdn.enums.ForwardingProtocol;
import com.pulumi.azurenative.cdn.enums.LinkToDefaultDomain;
import com.pulumi.azurenative.cdn.inputs.AfdRouteCacheConfigurationArgs;
import com.pulumi.azurenative.cdn.inputs.LoadBalancingSettingsParametersArgs;
import com.pulumi.azurenative.cdn.inputs.ResourceReferenceArgs;
import com.pulumi.azurenative.resources.ResourceGroup;
import com.pulumi.azurenative.storage.Blob;
import com.pulumi.azurenative.storage.BlobArgs;
import com.pulumi.azurenative.storage.StorageAccount;
import com.pulumi.azurenative.storage.StorageAccountArgs;
import com.pulumi.azurenative.storage.StorageAccountStaticWebsite;
import com.pulumi.azurenative.storage.StorageAccountStaticWebsiteArgs;
import com.pulumi.azurenative.storage.enums.Kind;
import com.pulumi.azurenative.storage.enums.SkuName;
import com.pulumi.azurenative.storage.inputs.SkuArgs;
import com.pulumi.azurenative.storage.outputs.EndpointsResponse;
import com.pulumi.core.Either;
import com.pulumi.core.Output;
import com.pulumi.resources.CustomResourceOptions;

public class App {
    public static void main(String[] args) {
        Pulumi.run(App::stack);
    }

    private static void stack(Context ctx) {
        var resourceGroup = new ResourceGroup("resourceGroup");

        var storageAccount = new StorageAccount("storageaccount",
                StorageAccountArgs.builder().kind(Kind.StorageV2)
                        .resourceGroupName(resourceGroup.name())
                        .sku(SkuArgs.builder()
                                .name(SkuName.Standard_LRS)
                                .build()).build());

        var staticWebsite = new StorageAccountStaticWebsite("staticWebsite",
                StorageAccountStaticWebsiteArgs.builder().accountName(storageAccount.name())
                        .resourceGroupName(resourceGroup.name())
                        .indexDocument("index.html")
                        .error404Document("404.html").build());

        var indexHtml = new Blob("index.html",
                BlobArgs.builder().accountName(storageAccount.name())
                        .resourceGroupName(resourceGroup.name())
                        .containerName(staticWebsite.containerName())
                        .source(new FileAsset("./wwwroot/index.html"))
                        .contentType("text/html").build());

        var notFoundHtml = new Blob("404.html",
                BlobArgs.builder().accountName(storageAccount.name())
                        .resourceGroupName(resourceGroup.name())
                        .containerName(staticWebsite.containerName())
                        .source(new FileAsset("./wwwroot/404.html"))
                        .contentType("text/html").build());

        // Web endpoint to the website.
        ctx.export("staticEndpoint", storageAccount.primaryEndpoints()
                .applyValue(EndpointsResponse::web));

        // (Optional) Add a CDN in front of the storage account.
        var profile = new Profile("profile",
                ProfileArgs.builder().resourceGroupName(resourceGroup.name())
                        .location("global")
                        .sku(com.pulumi.azurenative.cdn.inputs.SkuArgs.builder()
                                .name(com.pulumi.azurenative.cdn.enums.SkuName.Standard_AzureFrontDoor)
                                .build()).build());

        var endpointOrigin = storageAccount.primaryEndpoints()
                .applyValue(pe -> pe.web().replace("https://", "").replace("/", ""));

        var endpoint = new AFDEndpoint("endpoint",
                AFDEndpointArgs.builder().enabledState(EnabledState.Enabled)
                        .location("global")
                        .profileName(profile.name())
                        .resourceGroupName(resourceGroup.name()).build());

        var originGroup = new AFDOriginGroup("originGroup",
                AFDOriginGroupArgs.builder()
                        .loadBalancingSettings(LoadBalancingSettingsParametersArgs.builder()
                                .sampleSize(4)
                                .successfulSamplesRequired(3)
                                .build())
                        .profileName(profile.name())
                        .resourceGroupName(resourceGroup.name()).build());

        var origin = new AFDOrigin("origin",
                AFDOriginArgs.builder().hostName(endpointOrigin)
                        .originGroupName(originGroup.name())
                        .originHostHeader(endpointOrigin)
                        .priority(1)
                        .profileName(profile.name())
                        .resourceGroupName(resourceGroup.name())
                        .weight(1000).build());

        var route = new Route("route",
                RouteArgs.builder()
                        // Without this setting, Front Door does not cache.
                        .cacheConfiguration(AfdRouteCacheConfigurationArgs.builder()
                                .queryStringCachingBehavior(AfdQueryStringCachingBehavior.IgnoreQueryString)
                                .build())
                        .endpointName(endpoint.name())
                        .forwardingProtocol(ForwardingProtocol.HttpsOnly)
                        .linkToDefaultDomain(LinkToDefaultDomain.Enabled)
                        .originGroup(ResourceReferenceArgs.builder()
                                .id(originGroup.id())
                                .build())
                        .patternsToMatch("/*")
                        .profileName(profile.name())
                        .resourceGroupName(resourceGroup.name())
                        .supportedProtocols(Either.ofRight(AFDEndpointProtocols.Https)).build(),
                CustomResourceOptions.builder()
                        // The origin group must not be empty when the route is created.
                        .dependsOn(origin).build());

        // CDN endpoint to the website.
        // Allow it some time after the deployment to get ready.
        ctx.export("cdnEndpoint", Output.format("https://%s", endpoint.hostName()));
    }
}
