// Adapted from https://github.com/Azure-Samples/KeyVault-Rotation-SQLPassword-Csharp
// Copyright (c) Microsoft Corporation. Licensed under the MIT License, see the file LICENSE.

using System.Data;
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

        // Connect before the change. This needs the password that the server has now.
        var settings = new SqlConnectionStringBuilder
        {
            DataSource = $"{server}.database.windows.net",
            UserID = login,
            // Without this, the client can use a connection again that logged in with an old password.
            Pooling = false,
        };
        await using var connection = new SqlConnection();
        var current = secret.Value;
        if (!await LogsIn(connection, current))
        {
            // An earlier run stored a new password, but the server did not get it, and that run could not find this out.
            // Then an older version of the secret has the password of the server.
            var versions = vault.GetPropertiesOfSecretVersionsAsync(secret.Name).OrderByDescending(version => version.CreatedOn);
            await foreach (var version in versions)
            {
                current = (await vault.GetSecretAsync(secret.Name, version.Version)).Value.Value;
                if (await LogsIn(connection, current)) break;
            }

            if (connection.State != ConnectionState.Open)
            {
                throw new InvalidOperationException($"No version of the secret {secret.Name} has the password of {login}");
            }
        }

        // Store the new password before the change. If the function stops between the two steps, no password is lost.
        var newPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(60));
        await vault.SetSecretAsync(NewVersion(newPassword, DateTimeOffset.UtcNow.AddDays(validityPeriodDays)));

        try
        {
            // ALTER LOGIN does not accept parameters. The new password has only characters of Base64.
            await using var command = new SqlCommand($"ALTER LOGIN [{login}] WITH PASSWORD = '{newPassword}'", connection);
            await command.ExecuteNonQueryAsync();
        }
        catch
        {
            // The connection can also break after the change, before the answer of the server. Then the new password works.
            // If this login cannot tell, for example because the server is not reachable, it ends with an error. Then the
            // new version stays, and the next run finds the password of the server.
            await using var check = new SqlConnection();
            if (!await LogsIn(check, newPassword))
            {
                // The web app reads the latest version, so that version must have the password of the server again.
                await vault.SetSecretAsync(NewVersion(current, secret.Properties.ExpiresOn));
                throw;
            }
        }

        log.LogInformation("Changed the password of {Login} on {Server}", login, server);

        KeyVaultSecret NewVersion(string password, DateTimeOffset? expiresOn)
        {
            var version = new KeyVaultSecret(secret.Name, password);
            version.Properties.ExpiresOn = expiresOn;
            foreach (var (name, value) in secret.Properties.Tags)
            {
                version.Properties.Tags.Add(name, value);
            }
            return version;
        }

        // False means that the server does not accept the password (error 18456). All other problems are errors.
        async Task<bool> LogsIn(SqlConnection target, string password)
        {
            settings.Password = password;
            target.ConnectionString = settings.ConnectionString;
            try
            {
                await target.OpenAsync();
                return true;
            }
            catch (SqlException e) when (e.Number == 18456)
            {
                return false;
            }
        }
    }
}
