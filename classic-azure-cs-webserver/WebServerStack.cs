// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Azure.Compute;
using Pulumi.Azure.Compute.Inputs;
using Pulumi.Azure.Core;
using Pulumi.Azure.Network;
using Pulumi.Azure.Network.Inputs;

class WebServerStack : Stack
{
    public WebServerStack()
    {
        var vmSize = new Config().Get("vmSize") ?? "Standard_B2ats_v2";

        var resourceGroup = new ResourceGroup("server-rg");

        var network = new VirtualNetwork("server-network",
            new VirtualNetworkArgs
            {
                ResourceGroupName = resourceGroup.Name,
                AddressSpaces = { "10.0.0.0/16" },
                Subnets =
                {
                    new VirtualNetworkSubnetArgs {Name = "default", AddressPrefixes = {"10.0.1.0/24"}}
                }
            }
        );

        var publicIp = new PublicIp("server-ip",
            new PublicIpArgs
            {
                ResourceGroupName = resourceGroup.Name,
                AllocationMethod = "Static",
                Sku = "Standard",
            });

        var networkInterface = new NetworkInterface("server-nic",
            new NetworkInterfaceArgs
            {
                ResourceGroupName = resourceGroup.Name,
                IpConfigurations =
                {
                    new NetworkInterfaceIpConfigurationArgs
                    {
                        Name = "webserveripcfg",
                        SubnetId = network.Subnets.Apply(subnets => subnets[0].Id),
                        PrivateIpAddressAllocation = "Dynamic",
                        PublicIpAddressId = publicIp.Id
                    }
                }
            });

        // A Standard public IP lets nothing in unless a security group allows it.
        var securityGroup = new NetworkSecurityGroup("server-nsg",
            new NetworkSecurityGroupArgs
            {
                ResourceGroupName = resourceGroup.Name,
                SecurityRules =
                {
                    new NetworkSecurityGroupSecurityRuleArgs
                    {
                        Name = "http",
                        Priority = 100,
                        Direction = "Inbound",
                        Access = "Allow",
                        Protocol = "Tcp",
                        SourceAddressPrefix = "*",
                        SourcePortRange = "*",
                        DestinationAddressPrefix = "*",
                        DestinationPortRange = "80"
                    }
                }
            });

        var securityGroupAssociation = new NetworkInterfaceSecurityGroupAssociation("server-nic-nsg",
            new NetworkInterfaceSecurityGroupAssociationArgs
            {
                NetworkInterfaceId = networkInterface.Id,
                NetworkSecurityGroupId = securityGroup.Id
            });

        var vm = new VirtualMachine("server-vm",
            new VirtualMachineArgs
            {
                ResourceGroupName = resourceGroup.Name,
                NetworkInterfaceIds = { networkInterface.Id },
                VmSize = vmSize,
                DeleteDataDisksOnTermination = true,
                DeleteOsDiskOnTermination = true,
                OsProfile = new VirtualMachineOsProfileArgs
                {
                    ComputerName = "hostname",
                    AdminUsername = "testadmin",
                    AdminPassword = "Password1234!",
                    CustomData =
                        @"#!/bin/bash
mkdir -p /srv/www && cd /srv/www
echo ""Hello, World!"" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &"
                },
                OsProfileLinuxConfig = new VirtualMachineOsProfileLinuxConfigArgs
                {
                    DisablePasswordAuthentication = false
                },
                StorageOsDisk = new VirtualMachineStorageOsDiskArgs
                {
                    CreateOption = "FromImage",
                    Name = "myosdisk1"
                },
                StorageImageReference = new VirtualMachineStorageImageReferenceArgs
                {
                    Publisher = "canonical",
                    Offer = "ubuntu-24_04-lts",
                    Sku = "server-gen1",
                    Version = "latest"
                }
            }, new CustomResourceOptions
            {
                DeleteBeforeReplace = true,
                // Azure cannot change the network interface while it deletes the VM. So `pulumi destroy` deletes the VM first.
                DependsOn = { securityGroupAssociation }
            });


        // The public IP address is not allocated until the VM is running, so wait for that
        // resource to create, and then lookup the IP address again to report its public IP.
        this.IpAddress = Output
            .Tuple<string, string, string>(vm.Id, publicIp.Name, resourceGroup.Name)
            .Apply<string>(async t =>
            {
                (_, string name, string resourceGroupName) = t;
                var ip = await GetPublicIP.InvokeAsync(new GetPublicIPArgs
                { Name = name, ResourceGroupName = resourceGroupName });
                return ip.IpAddress;
            });
    }

    [Output] public Output<string> IpAddress { get; set; }
}
