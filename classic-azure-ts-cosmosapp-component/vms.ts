// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as azure from "@pulumi/azure";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";
import { CosmosApp, GlobalContext, RegionalContext } from "./cosmosApp";
import { readFileSync } from "fs";

// Read a list of target locations from the config file:
// Expecting a comma-separated list, e.g., "westus,eastus,westeurope"
const locations = new pulumi.Config().require("locations").split(",");

const resourceGroup = new azure.core.ResourceGroup("cosmosvms-rg", {
    location: locations[0],
});

function buildVMScaleSetApp({ cosmosAccount, database, container, opts }: GlobalContext) {
    const file = readFileSync("./vm/vmCustomData.yaml").toString();

    return ({ location }: RegionalContext) => {
        const domainName = new random.RandomString(`pipdns${location}`, { length: 10, special: false, upper: false, numeric: false }).result;

        const publicIp = new azure.network.PublicIp(`pip-${location}`, {
            resourceGroupName: resourceGroup.name,
            location,
            allocationMethod: "Static",
            domainNameLabel: domainName,
        }, opts);

        const loadBalancer = new azure.lb.LoadBalancer(`lb-${location}`, {
            resourceGroupName: resourceGroup.name,
            location,
            frontendIpConfigurations: [{
                name: "PublicIPAddress",
                publicIpAddressId: publicIp.id,
            }],
        }, opts);

        const bpepool = new azure.lb.BackendAddressPool(`bap-${location}`, {
            loadbalancerId: loadBalancer.id,
        }, opts);

        const probe = new azure.lb.Probe(`ssh-probe-${location}`.substring(0, 16), {
            loadbalancerId: loadBalancer.id,
            port: 80,
        }, opts);

        const rule = new azure.lb.Rule(`rl-${location}`, {
            backendAddressPoolIds: [bpepool.id],
            backendPort: 80,
            frontendIpConfigurationName: "PublicIPAddress",
            frontendPort: 80,
            loadbalancerId: loadBalancer.id,
            probeId: probe.id,
            protocol: "Tcp",
        }, opts);

        const vnet = new azure.network.VirtualNetwork(`vnet-${location}`, {
            resourceGroupName: resourceGroup.name,
            location,
            addressSpaces: ["10.0.0.0/16"],
        }, opts);

        const subnet = new azure.network.Subnet(`subnet-${location}`, {
            resourceGroupName: resourceGroup.name,
            addressPrefixes: ["10.0.2.0/24"],
            virtualNetworkName: vnet.name,
        }, opts);

        // A Standard load balancer lets nothing through to the machines unless a security group allows it
        const securityGroup = new azure.network.NetworkSecurityGroup(`nsg-${location}`, {
            resourceGroupName: resourceGroup.name,
            location,
            securityRules: [{
                name: "http",
                priority: 100,
                direction: "Inbound",
                access: "Allow",
                protocol: "Tcp",
                sourceAddressPrefix: "*",
                sourcePortRange: "*",
                destinationAddressPrefix: "*",
                destinationPortRange: "80",
            }],
        }, opts);

        const customData = pulumi.all([cosmosAccount.endpoint, cosmosAccount.primaryKey, database.name, container.name])
            .apply(([endpoint, key, databaseName, collectionName]) => {
                const s = file.replace("${ENDPOINT}", endpoint)
                    .replace("${MASTER_KEY}", key)
                    .replace("${DATABASE}", databaseName)
                    .replace("${COLLECTION}", collectionName)
                    .replace("${LOCATION}", location);
                return Buffer.from(s).toString("base64");
            });

        const adminPassword = new random.RandomPassword(`pwd-${location}`, {
            length: 20,
            minLower: 1,
            minNumeric: 1,
            minSpecial: 1,
            minUpper: 1,
        }).result;

        // The machines install packages at their first start. They reach the Internet through the load balancer rule.
        const scaleSet = new azure.compute.LinuxVirtualMachineScaleSet(`vs-${location}`, {
            resourceGroupName: resourceGroup.name,
            location,
            networkInterfaces: [{
                ipConfigurations: [{
                    loadBalancerBackendAddressPoolIds: [bpepool.id],
                    name: "IPConfiguration",
                    primary: true,
                    subnetId: subnet.id,
                }],
                name: "networkprofile",
                networkSecurityGroupId: securityGroup.id,
                primary: true,
            }],
            adminUsername: "neo",
            adminPassword,
            disablePasswordAuthentication: false,
            computerNamePrefix: "lab",
            customData,
            sku: "Standard_B2ats_v2",
            instances: 1,
            dataDisks: [{
                storageAccountType: "Standard_LRS",
                caching: "ReadWrite",
                createOption: "Empty",
                diskSizeGb: 10,
                lun: 0,
            }],
            sourceImageReference: {
                offer: "ubuntu-24_04-lts",
                publisher: "Canonical",
                sku: "server-gen1",
                version: "latest",
            },
            osDisk: {
                caching: "ReadWrite",
                storageAccountType: "Standard_LRS",
            },
            upgradeMode: "Automatic",
        }, {
            dependsOn: [rule],
            // The autoscale setting changes the number of machines.
            ignoreChanges: ["instances"],
            ...opts,
        });

        const autoscale = new azure.monitoring.AutoscaleSetting(`as-${location}`, {
            resourceGroupName: resourceGroup.name,
            notification: {
                email: {
                    customEmails: ["admin@contoso.com"],
                },
            },
            profiles: [{
                capacity: {
                    default: 1,
                    maximum: 10,
                    minimum: 1,
                },
                name: "defaultProfile",
                rules: [
                    {
                        metricTrigger: {
                            metricName: "Percentage CPU",
                            metricResourceId: scaleSet.id,
                            operator: "GreaterThan",
                            statistic: "Average",
                            threshold: 75,
                            timeAggregation: "Average",
                            timeGrain: "PT1M",
                            timeWindow: "PT5M",
                        },
                        scaleAction: {
                            cooldown: "PT1M",
                            direction: "Increase",
                            type: "ChangeCount",
                            value: 1,
                        },
                    },
                    {
                        metricTrigger: {
                            metricName: "Percentage CPU",
                            metricResourceId: scaleSet.id,
                            operator: "LessThan",
                            statistic: "Average",
                            threshold: 25,
                            timeAggregation: "Average",
                            timeGrain: "PT1M",
                            timeWindow: "PT5M",
                        },
                        scaleAction: {
                            cooldown: "PT1M",
                            direction: "Decrease",
                            type: "ChangeCount",
                            value: 1,
                        },
                    },
                ],
            }],
            targetResourceId: scaleSet.id,
        }, opts);

        return {
            id: publicIp.id,
        };
    };
}

export const vmss = new CosmosApp("vms", {
    resourceGroup,
    locations,
    databaseName: "pricedb",
    containerName: "prices",
    factory: buildVMScaleSetApp,
});
