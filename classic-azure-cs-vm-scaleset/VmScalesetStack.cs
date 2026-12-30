// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

using Pulumi;
using Pulumi.Azure.Compute;
using Pulumi.Azure.Compute.Inputs;
using Pulumi.Azure.Core;
using Pulumi.Azure.Network;
using Pulumi.Azure.Network.Inputs;
using Pulumi.Azure.Lb;
using Pulumi.Azure.Lb.Outputs;
using Pulumi.Azure.Lb.Inputs;
using System.Collections.Generic;
using Pulumi.Azure.Monitoring;
using Pulumi.Azure.Monitoring.Inputs;

class VmScalesetStack : Stack
{
    public VmScalesetStack()
    {
        var applicationPort = 80;
        var resourceGroup = new ResourceGroup("vmss-rg");

        var network = new VirtualNetwork("vnet",
            new VirtualNetworkArgs
            {
                ResourceGroupName = resourceGroup.Name,
                AddressSpaces = { "10.0.0.0/16" }
            }
        );

        var subnet = new Subnet("subnet",
            new SubnetArgs
            {
                ResourceGroupName = resourceGroup.Name,
                Name = "default",
                AddressPrefixes = "10.0.1.0/24",
                VirtualNetworkName = network.Name
            });

        var publicIp = new PublicIp("public-ip",
            new PublicIpArgs
            {
                ResourceGroupName = resourceGroup.Name,
                AllocationMethod = "Static",
                Sku = "Standard",
            });

        var lb = new LoadBalancer("lb",
            new LoadBalancerArgs
            {
                ResourceGroupName = resourceGroup.Name,
                FrontendIpConfigurations = new List<LoadBalancerFrontendIpConfigurationArgs>
                {
                    new LoadBalancerFrontendIpConfigurationArgs
                    {
                        Name = "PublicIPAddress",
                        PublicIpAddressId = publicIp.Id
                    }
                }
            });

        var bpePool = new BackendAddressPool("bpepool",
            new BackendAddressPoolArgs
            {
                LoadbalancerId = lb.Id,
            });

        var sshProbe = new Probe("ssh-probe",
            new ProbeArgs
            {
                LoadbalancerId = lb.Id,
                Port = applicationPort,
            });

        var natRule = new Rule("lbnatrule-http",
            new RuleArgs
            {
                BackendAddressPoolIds = { bpePool.Id },
                BackendPort = applicationPort,
                FrontendIpConfigurationName = "PublicIPAddress",
                FrontendPort = applicationPort,
                LoadbalancerId = lb.Id,
                ProbeId = sshProbe.Id,
                Protocol = "Tcp",
            });

        // A Standard load balancer lets nothing through to the machines unless a security group allows it.
        var securityGroup = new NetworkSecurityGroup("nsg",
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
                        DestinationPortRange = applicationPort.ToString(),
                    }
                }
            });

        var scaleSet = new LinuxVirtualMachineScaleSet("vmscaleset",
            new LinuxVirtualMachineScaleSetArgs
            {
                ResourceGroupName = resourceGroup.Name,
                NetworkInterfaces = new[]
                {
                    new LinuxVirtualMachineScaleSetNetworkInterfaceArgs
                    {
                        IpConfigurations = new [] {
                            new LinuxVirtualMachineScaleSetNetworkInterfaceIpConfigurationArgs {
                                LoadBalancerBackendAddressPoolIds = {bpePool.Id},
                                Name = "IPConfiguration",
                                Primary = true,
                                SubnetId = subnet.Id,
                            }
                        },
                        Name = "networkprofile",
                        NetworkSecurityGroupId = securityGroup.Id,
                        Primary = true
                    },
                },
                AdminUsername = "testadmin",
                AdminPassword = "Password1234!",
                ComputerNamePrefix = "vmlab",
                CustomData = System.Convert.ToBase64String(
                    System.Text.Encoding.UTF8.GetBytes(@"#!/bin/bash
mkdir -p /srv/www && cd /srv/www
echo ""Hello, World by $HOSTNAME!"" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &")),
                DisablePasswordAuthentication = false,
                Sku = "Standard_B2ats_v2",
                Instances = 2,
                OsDisk = new LinuxVirtualMachineScaleSetOsDiskArgs
                {
                    Caching = "ReadWrite",
                    StorageAccountType = "Standard_LRS",
                },
                DataDisks = new[]
                {
                    new LinuxVirtualMachineScaleSetDataDiskArgs
                    {
                        StorageAccountType = "Standard_LRS",
                        Caching = "ReadWrite",
                        CreateOption = "Empty",
                        DiskSizeGb = 10,
                        Lun = 0
                    },
                },
                SourceImageReference = new LinuxVirtualMachineScaleSetSourceImageReferenceArgs
                {
                    Offer = "ubuntu-24_04-lts",
                    Publisher = "Canonical",
                    Sku = "server-gen1",
                    Version = "latest",
                },
                UpgradeMode = "Manual",
            }, new CustomResourceOptions
            {
                DeleteBeforeReplace = true,
                DependsOn = bpePool,
                // The autoscale setting changes the number of machines.
                IgnoreChanges = { "instances" },
            });

        var autoscale = new AutoscaleSetting("vmss-autoscale",
            new AutoscaleSettingArgs
            {
                ResourceGroupName = resourceGroup.Name,
                Notification = new AutoscaleSettingNotificationArgs
                {
                    Email = new AutoscaleSettingNotificationEmailArgs
                    {
                        CustomEmails = new string[] { "admin@contoso.com" },
                    },
                },
                Profiles = new AutoscaleSettingProfileArgs[] {
                    new AutoscaleSettingProfileArgs {
                        Capacity = new AutoscaleSettingProfileCapacityArgs
                        {
                            Default = 2,
                            Maximum = 10,
                            Minimum = 2,
                        },
                        Name = "defaultProfile",
                        Rules = new AutoscaleSettingProfileRuleArgs[] {
                            new AutoscaleSettingProfileRuleArgs
                            {
                                MetricTrigger = new AutoscaleSettingProfileRuleMetricTriggerArgs
                                {
                                    MetricName = "Percentage CPU",
                                    MetricResourceId = scaleSet.Id,
                                    Operator = "GreaterThan",
                                    Statistic = "Average",
                                    Threshold = 75,
                                    TimeAggregation = "Average",
                                    TimeGrain = "PT1M",
                                    TimeWindow = "PT5M",
                                },
                                ScaleAction = new AutoscaleSettingProfileRuleScaleActionArgs
                                {
                                    Cooldown = "PT1M",
                                    Direction = "Increase",
                                    Type = "ChangeCount",
                                    Value = 1,
                                },
                            },
                            new AutoscaleSettingProfileRuleArgs
                            {
                                MetricTrigger = new AutoscaleSettingProfileRuleMetricTriggerArgs
                                {
                                    MetricName = "Percentage CPU",
                                    MetricResourceId = scaleSet.Id,
                                    Operator = "LessThan",
                                    Statistic = "Average",
                                    Threshold = 25,
                                    TimeAggregation = "Average",
                                    TimeGrain = "PT1M",
                                    TimeWindow = "PT5M",
                                },
                                ScaleAction = new AutoscaleSettingProfileRuleScaleActionArgs
                                {
                                    Cooldown = "PT1M",
                                    Direction = "Decrease",
                                    Type = "ChangeCount",
                                    Value = 1,
                                },

                            }
                        }
                    }
                },
                TargetResourceId = scaleSet.Id
            });



        // The public IP address is not allocated until the VM is running, so wait for that
        // resource to create, and then lookup the IP address again to report its public IP.
        this.IpAddress = Output
            .Tuple<string, string, string>(scaleSet.Id, publicIp.Name, resourceGroup.Name)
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
