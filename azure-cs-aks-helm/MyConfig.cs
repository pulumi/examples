// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Tls;

/// <summary>
/// Configures the example. If the public key for connecting to the
/// cluster is not set with `pulumi config`, we generate a key pair.
/// </summary>
class MyConfig
{
    public string? K8SVersion { get; set; }
    public int NodeCount { get; set; }
    public string NodeSize { get; set; }
    public PrivateKey GeneratedKeyPair { get; set; }
    public string AdminUserName { get; set; }
    public Output<string> SshPublicKey { get; set; }

    public MyConfig()
    {
        var cfg = new Pulumi.Config();

        this.K8SVersion = cfg.Get("k8sVersion");
        this.NodeCount = cfg.GetInt32("nodeCount") ?? 2;
        this.NodeSize = cfg.Get("nodeSize") ?? "Standard_D2als_v7";

        this.GeneratedKeyPair = new PrivateKey("ssh-key", new PrivateKeyArgs
        {
            Algorithm = "RSA",
            RsaBits = 4096
        });

        this.AdminUserName = cfg.Get("adminUserName") ?? "testuser";

        var sshPubKey = cfg.Get("sshPublicKey");
        if (sshPubKey == null)
        {
            this.SshPublicKey = this.GeneratedKeyPair.PublicKeyOpenssh;
        }
        else
        {
            this.SshPublicKey = Output.Create(sshPubKey);
        }
    }
}
