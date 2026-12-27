// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Azure.AppInsights;
using Pulumi.Azure.AppService;
using Pulumi.Azure.AppService.Inputs;
using Pulumi.Azure.Bot;
using Pulumi.Azure.Core;
using Pulumi.AzureAD;
using Pulumi.Random;
using Cognitive = Pulumi.Azure.Cognitive;
using Storage = Pulumi.Azure.Storage;

class BotStack : Stack
{
    public BotStack()
    {
        var config = new Pulumi.Config();
        var botName = config.Require("botName");

        var resourceGroup = new ResourceGroup("botservice-rg");

        var storageAccount = new Storage.Account("sa", new Storage.AccountArgs
        {
            ResourceGroupName = resourceGroup.Name,
            AccountReplicationType = "LRS",
            AccountTier = "Standard"
        });

        var appServicePlan = new ServicePlan("asp", new ServicePlanArgs
        {
            ResourceGroupName = resourceGroup.Name,
            OsType = "Linux",
            SkuName = "B1",
        });

        var container = new Storage.Container("zips", new Storage.ContainerArgs
        {
            StorageAccountId = storageAccount.Id,
            ContainerAccessType = "private",
        });

        var blob = new Storage.Blob("zip", new Storage.BlobArgs
        {
            StorageContainerId = container.Id,
            Type = "Block",
            Source = new FileArchive("bot/publish")
        });

        var codeBlobUrl = Storage.SharedAccessSignature.SignedBlobReadUrl(blob, storageAccount);

        var appInsights = new Insights("ai", new InsightsArgs
        {
            ApplicationType = "web",
            ResourceGroupName = resourceGroup.Name
        });

        var appInsightApiKey = new ApiKey("ai", new ApiKeyArgs
        {
            ApplicationInsightsId = appInsights.Id,
            ReadPermissions = "api",
        });

        var clu = new Cognitive.Account("cs", new Cognitive.AccountArgs
        {
            Kind = "AIServices", // includes conversational language understanding (CLU), the successor of LUIS
            ResourceGroupName = resourceGroup.Name,
            SkuName = "S0"
        });

        // Azure no longer creates multi-tenant bots, so the bot belongs to the tenant that it is deployed to.
        var tenantId = Pulumi.AzureAD.GetClientConfig.Invoke().Apply(c => c.TenantId);

        var msa = new Application("msapp", new ApplicationArgs
        {
            DisplayName = "msapp"
        });

        // Without a service principal, the bot does not get tokens from this tenant.
        new ServicePrincipal("msapp", new ServicePrincipalArgs
        {
            ClientId = msa.ClientId,
        });

        var msaSecret = new ApplicationPassword("msasecret", new Pulumi.AzureAD.ApplicationPasswordArgs
        {
            ApplicationId = msa.Id,
        });

        var app = new LinuxWebApp("app", new LinuxWebAppArgs
        {
            ResourceGroupName = resourceGroup.Name,
            ServicePlanId = appServicePlan.Id,
            AppSettings =
            {
                {"WEBSITE_RUN_FROM_PACKAGE", codeBlobUrl},
                {"MicrosoftAppType", "SingleTenant"},
                {"MicrosoftAppTenantId", tenantId},
                {"MicrosoftAppId", msa.ClientId},
                {"MicrosoftAppPassword", msaSecret.Value},
                {"CluAPIKey", clu.PrimaryAccessKey},
                {"CluAPIHostName", clu.Endpoint.Apply(endpoint => new System.Uri(endpoint).Host)},
            },
            HttpsOnly = true,
            SiteConfig = new LinuxWebAppSiteConfigArgs
            {
                ApplicationStack = new LinuxWebAppSiteConfigApplicationStackArgs
                {
                    DotnetVersion = "10.0",
                },
            },
        });

        var bot = new ServiceAzureBot(botName, new ServiceAzureBotArgs
        {
            DisplayName = botName,
            MicrosoftAppType = "SingleTenant",
            MicrosoftAppTenantId = tenantId,
            MicrosoftAppId = msa.ClientId,
            ResourceGroupName = resourceGroup.Name,
            Sku = "F0",
            Location = "global",
            Endpoint = Output.Format($"https://{app.DefaultHostname}/api/messages"),
            DeveloperAppInsightsApiKey = appInsightApiKey.Key,
            DeveloperAppInsightsApplicationId = appInsights.AppId,
            DeveloperAppInsightsKey = appInsights.InstrumentationKey
        });

        this.BotEndpoint = bot.Endpoint;
        this.MicrosoftAppId = msa.ClientId;
        this.MicrosoftAppPassword = msaSecret.Value;
    }

    [Output] public Output<string?> BotEndpoint { get; set; }

    [Output] public Output<string> MicrosoftAppId { get; set; }

    [Output] public Output<string> MicrosoftAppPassword { get; set; }
}
