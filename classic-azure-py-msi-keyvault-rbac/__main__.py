from pulumi_azure import core, storage, mssql, appservice, keyvault, authorization
from pulumi import export, Output, ResourceOptions, asset
import pulumi_random as random


def createFirewallRules(arg):
    ips = arg.split(",")
    for ip in ips:
        rule = mssql.FirewallRule(
            "FR%s" % ip,
            server_id=sql_server.id,
            start_ip_address=ip,
            end_ip_address=ip,
        )


resource_group = core.ResourceGroup("resourceGroup")

storage_account = storage.Account(
    "storage",
    resource_group_name=resource_group.name,
    account_replication_type="LRS",
    account_tier="Standard",
)

container = storage.Container(
    "files", storage_account_name=storage_account.name, container_access_type="private"
)

# The App Service is the admin of the SQL Server, so it is created first. Its connection string
# contains the names of the server and the database, so we choose them here. The name of a SQL Server
# has to be globally unique.
sql_server_name = random.RandomId("sqlserver-name", prefix="sqlserver", byte_length=4).hex
database_name = "sqldb"

connection_string = (
    Output.all(sql_server_name, database_name).apply(
        lambda args: f"Server=tcp:{args[0]}.database.windows.net;Database={args[1]};"
    )
    or "1111"
)

text_blob = storage.Blob(
    "text",
    storage_account_name=storage_account.name,
    storage_container_name=container.name,
    type="Block",
    source=asset.FileAsset("./README.md"),
)

app_service_plan = appservice.ServicePlan(
    "asp",
    resource_group_name=resource_group.name,
    os_type="Linux",
    sku_name="B1",
)

blob = storage.Blob(
    "zip",
    storage_account_name=storage_account.name,
    storage_container_name=container.name,
    type="Block",
    source=asset.FileArchive("./webapp/bin/Release/net8.0/publish"),
)

client_config = core.get_client_config()
tenant_id = client_config.tenant_id
current_principal = client_config.object_id

vault = keyvault.KeyVault(
    "vault",
    resource_group_name=resource_group.name,
    sku_name="standard",
    tenant_id=tenant_id,
)

# The current principal has to be granted permissions to Key Vault so that it can actually add and
# then remove secrets to/from the Key Vault.
current_policy = keyvault.AccessPolicy(
    "current-policy",
    key_vault_id=vault.id,
    tenant_id=tenant_id,
    object_id=current_principal,
    secret_permissions=["Delete", "Get", "List", "Purge", "Set"],
)

blob_sas = storage.get_account_blob_container_sas_output(
    connection_string=storage_account.primary_connection_string,
    start="2020-01-01",
    expiry="2030-01-01",
    container_name=container.name,
    permissions=storage.GetAccountBlobContainerSASPermissionsArgs(
        read=True, write=False, delete=False, list=False, add=False, create=False
    ),
)

signed_blob_url = Output.concat(
    "https://",
    storage_account.name,
    ".blob.core.windows.net/",
    container.name,
    "/",
    blob.name,
    blob_sas.sas,
)

secret = keyvault.Secret(
    "deployment-zip",
    key_vault_id=vault.id,
    value=signed_blob_url,
    opts=ResourceOptions(depends_on=[current_policy]),
)

secret_uri = Output.all(vault.vault_uri, secret.name, secret.version).apply(
    lambda args: f"{args[0]}secrets/{args[1]}/{args[2]}"
)

app = appservice.LinuxWebApp(
    "app",
    resource_group_name=resource_group.name,
    service_plan_id=app_service_plan.id,
    identity=appservice.LinuxWebAppIdentityArgs(
        type="SystemAssigned",
    ),
    site_config=appservice.LinuxWebAppSiteConfigArgs(
        # Start the application with the first request: by then it has access to the Key Vault
        always_on=False,
        application_stack=appservice.LinuxWebAppSiteConfigApplicationStackArgs(
            dotnet_version="8.0",
        ),
    ),
    app_settings={
        "WEBSITE_RUN_FROM_ZIP": secret_uri.apply(
            lambda args: "@Microsoft.KeyVault(SecretUri=" + args + ")"
        ),
        "StorageBlobUrl": text_blob.url,
    },
    connection_strings=[
        appservice.LinuxWebAppConnectionStringArgs(
            name="db",
            value=connection_string,
            type="SQLAzure",
        )
    ],
)

## Work around a preview issue https://github.com/pulumi/pulumi-azure/issues/192
principal_id = app.identity.apply(
    lambda id: id.principal_id or "11111111-1111-1111-1111-111111111111"
)

policy = keyvault.AccessPolicy(
    "app-policy",
    key_vault_id=vault.id,
    tenant_id=tenant_id,
    object_id=principal_id,
    secret_permissions=["Get"],
)

administrator_login_password = random.RandomPassword(
    "password",
    length=16,
    special=True,
).result

sql_server = mssql.Server(
    "sqlserver",
    name=sql_server_name,
    resource_group_name=resource_group.name,
    administrator_login_password=administrator_login_password,
    administrator_login="manualadmin",
    version="12.0",
    # Make the App Service the admin of the SQL Server (double check if you want a more fine-grained
    # security model in your real app)
    azuread_administrator=mssql.ServerAzureadAdministratorArgs(
        login_username="adadmin",
        object_id=principal_id,
        tenant_id=tenant_id,
    ),
)


database = mssql.Database(
    "sqldb",
    name=database_name,
    server_id=sql_server.id,
    sku_name="Basic",
)

blob_permission = authorization.Assignment(
    "readblob",
    principal_id=principal_id,
    role_definition_name="Storage Blob Data Reader",
    scope=Output.all(storage_account.id, container.name).apply(
        lambda args: f"{args[0]}/blobServices/default/containers/{args[1]}"
    ),
)

ips = app.outbound_ip_addresses.apply(createFirewallRules)

export("endpoint", app.default_hostname.apply(lambda endpoint: "https://" + endpoint))
export("app_id", app.id)
