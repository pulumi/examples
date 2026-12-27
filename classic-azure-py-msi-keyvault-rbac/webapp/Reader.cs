using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Azure.Core;
using Azure.Identity;
using Azure.Storage.Blobs;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using System.IO;

namespace webapp
{
    public class Reader
    {
        // In App Service, these are the credentials of the system-assigned managed identity
        private static readonly DefaultAzureCredential Credential = new DefaultAzureCredential();

        public Reader(IConfiguration configuration)
        {
            this.Configuration = configuration;
        }

        private IConfiguration Configuration { get; }

        public async Task<string> GetSqlUser()
        {
            var connectionString = Configuration.GetConnectionString("db");
            var token = await Credential.GetTokenAsync(
                new TokenRequestContext(new[] { "https://database.windows.net/.default" }));
            using (var conn = new SqlConnection(connectionString))
            {
                conn.AccessToken = token.Token;
                await conn.OpenAsync();
                
                using (var cmd = new SqlCommand("SELECT SUSER_SNAME()", conn))
                {
                    var result = await cmd.ExecuteScalarAsync();
                    return result as string;
                }
            }
        }

        public async Task<string> GetBlobText()
        {
            // Define the blob to read
            var url = Environment.GetEnvironmentVariable("StorageBlobUrl");
            var blob = new BlobClient(new Uri(url), Credential);
            // Read the text of the blob
            var download = await blob.DownloadContentAsync();
            return download.Value.Content.ToString();
        }
    }
}
