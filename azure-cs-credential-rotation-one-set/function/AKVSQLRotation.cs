// Adapted from https://github.com/Azure-Samples/KeyVault-Rotation-SQLPassword-Csharp
// Copyright (c) Microsoft Corporation. Licensed under the MIT License, see the file LICENSE.

using System.Security.Cryptography;
using Azure.Identity;
using Azure.Messaging.EventGrid;
using Azure.Security.KeyVault.Secrets;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

public class AKVSQLRotation(ILogger<AKVSQLRotation> log)
{
    [Function("AKVSQLRotation")]
    public async Task Run([EventGridTrigger] EventGridEvent secretNearExpiry)
    {
        // The topic is the resource ID of the Key Vault, and the subject is the name of the secret.
        var vaultName = secretNearExpiry.Topic.Split('/').Last();
        var vault = new SecretClient(new Uri($"https://{vaultName}.vault.azure.net"), new DefaultAzureCredential());
        KeyVaultSecret secret = await vault.GetSecretAsync(secretNearExpiry.Subject);

        // The tags of the secret say which login of which SQL Server it belongs to.
        var login = secret.Properties.Tags["CredentialId"];
        var server = secret.Properties.Tags["ProviderAddress"].Split('/').Last();
        var validityPeriodDays = int.Parse(secret.Properties.Tags["ValidityPeriodDays"]);

        // Connect before the change, to make sure that the current password works.
        await using var connection = new SqlConnection(new SqlConnectionStringBuilder
        {
            DataSource = $"{server}.database.windows.net",
            UserID = login,
            Password = secret.Value,
        }.ConnectionString);
        await connection.OpenAsync();

        // Store the new password first. If the next step fails, the previous version of the secret still has the password that works.
        var newPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(60));
        var newSecret = new KeyVaultSecret(secret.Name, newPassword);
        newSecret.Properties.ExpiresOn = DateTimeOffset.UtcNow.AddDays(validityPeriodDays);
        foreach (var (name, value) in secret.Properties.Tags)
        {
            newSecret.Properties.Tags.Add(name, value);
        }
        await vault.SetSecretAsync(newSecret);

        // ALTER LOGIN does not accept parameters. The new password has only characters of Base64.
        await using var command = new SqlCommand($"ALTER LOGIN [{login}] WITH PASSWORD = '{newPassword}'", connection);
        await command.ExecuteNonQueryAsync();

        log.LogInformation("Changed the password of {Login} on {Server}", login, server);
    }
}
