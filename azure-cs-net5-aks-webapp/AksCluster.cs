using System;
using System.Text;
using System.Threading.Tasks;
using Pulumi;
using Pulumi.AzureAD;
using Pulumi.AzureNative.ContainerService;
using Pulumi.AzureNative.ContainerService.Inputs;
using Pulumi.Tls;

record AksClusterArgs
{
    public string? VmSize { get; init; }
    public int? VmCount { get; init; }
    public string? KubernetesVersion { get; init; }
}

class AksCluster : ComponentResource
{
    public AksCluster(string name, AksClusterArgs? args = default) : base("example:my:AksCluster", name)
    {
        var adApp = new Application("aks", new ApplicationArgs{ DisplayName = "aks" }, new() { Parent = this });
        var adSp = new ServicePrincipal("aksSp", new()
        {
            ClientId = adApp.ClientId,
        }, new() { Parent = this });

        // Create the Service Principal Password
        var adSpPassword = new ServicePrincipalPassword("aksSpPassword", new()
        {
            ServicePrincipalId = adSp.Id,
            EndDate = "2099-01-01T00:00:00Z"
        }, new() { Parent = this });

        // Generate an SSH key
        var sshKey = new PrivateKey("ssh-key", new PrivateKeyArgs
        {
            Algorithm = "RSA",
            RsaBits = 4096
        }, new() { Parent = this });

        var cluster = new ManagedCluster("managedCluster", new()
        {
            ResourceGroupName = ResourceGroup.Name,
            AgentPoolProfiles =
            {
                new ManagedClusterAgentPoolProfileArgs
                {
                    Count = args?.VmCount ?? 3,
                    MaxPods = 110,
                    Mode = "System",
                    Name = "agentpool",
                    OsDiskSizeGB = 30,
                    OsType = "Linux",
                    Type = "VirtualMachineScaleSets",
                    VmSize = args?.VmSize ?? "Standard_D2als_v7",
                }
            },
            DnsPrefix = "demoapppulumiaks",
            EnableRBAC = true,
            Identity = new ManagedClusterIdentityArgs { Type = ResourceIdentityType.SystemAssigned },
            KubernetesVersion = args?.KubernetesVersion!,
            LinuxProfile = new ContainerServiceLinuxProfileArgs
            {
                AdminUsername = "testuser",
                Ssh = new ContainerServiceSshConfigurationArgs
                {
                    PublicKeys =
                    {
                        new ContainerServiceSshPublicKeyArgs
                        {
                            KeyData = sshKey.PublicKeyOpenssh,
                        }
                    }
                }
            },
            NodeResourceGroup = "MC_demoapppulumiaks",
            ServicePrincipalProfile = new ManagedClusterServicePrincipalProfileArgs
            {
                ClientId = adApp.ClientId,
                Secret = adSpPassword.Value
            }
        }, new() { Parent = this });

        // Export the KubeConfig and SP
        this.KubeConfig = GetKubeConfig(ResourceGroup.Name, cluster.Name);
        this.PrincipalId = cluster.IdentityProfile.Apply(p => p!["kubeletidentity"].ObjectId!);
    }

    [Output]
    public Output<string> KubeConfig { get; set; }
    [Output]
    public Output<string> PrincipalId { get; set; }

    private static Output<string> GetKubeConfig(Output<string> resourceGroupName, Output<string> clusterName)
        => ListManagedClusterUserCredentials.Invoke(new ListManagedClusterUserCredentialsInvokeArgs
        {
            ResourceGroupName = resourceGroupName,
            ResourceName = clusterName
        }).Apply(credentials => {
            var encoded = credentials.Kubeconfigs[0].Value;
            var data = Convert.FromBase64String(encoded);
            return Encoding.UTF8.GetString(data);
        });
}
