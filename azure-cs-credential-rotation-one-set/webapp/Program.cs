// Adapted from https://github.com/Azure-Samples/KeyVault-Rotation-SQLPassword-Csharp-WebApp
// Copyright (c) Microsoft Corporation. Licensed under the MIT License, see the file LICENSE.

using Azure.Identity;
using Azure.Security.KeyVault.Secrets;
using Microsoft.Data.SqlClient;

const int maxRetries = 5;

var app = WebApplication.CreateBuilder(args).Build();
var vault = new SecretClient(new Uri($"https://{app.Configuration["KeyVaultName"]}.vault.azure.net"), new DefaultAzureCredential());
KeyVaultSecret? cachedSecret = null;

app.MapGet("/", async () =>
{
    var secret = cachedSecret ??= await vault.GetSecretAsync(app.Configuration["SecretName"]);
    var connected = await CanConnect(secret);
    var retries = 0;
    for (; !connected && retries < maxRetries; retries++)
    {
        // The password is not valid now, thus get the new one.
        await Task.Delay(500);
        secret = cachedSecret = await vault.GetSecretAsync(app.Configuration["SecretName"]);
        connected = await CanConnect(secret);
    }

    return Results.Content($"""
        <!DOCTYPE html>
        <title>Credential rotation</title>
        <p>User: <code>{secret.Properties.Tags["CredentialId"]}</code></p>
        <p>Version of the secret: <code>{secret.Properties.Version}</code></p>
        <p>Created on: <code>{secret.Properties.CreatedOn:u}</code></p>
        <p>Database connected: <code>{connected}</code></p>
        <p>Number of retries: <code>{retries}</code></p>
        """, "text/html");
});

app.Run();

async Task<bool> CanConnect(KeyVaultSecret secret)
{
    try
    {
        await using var connection = new SqlConnection(new SqlConnectionStringBuilder
        {
            DataSource = app.Configuration["DataSource"],
            UserID = secret.Properties.Tags["CredentialId"],
            Password = secret.Value,
            Pooling = false,
        }.ConnectionString);
        await connection.OpenAsync();
        return true;
    }
    catch (SqlException)
    {
        return false;
    }
}
