// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as compute from "@pulumi/azure-native/compute";
import * as network from "@pulumi/azure-native/network";
import * as pulumi from "@pulumi/pulumi";
import * as resources from "@pulumi/azure-native/resources";

// Get the desired username and password for our VM.
const config = new pulumi.Config();
const username = config.require("username");
const password = config.requireSecret("password");
const vmSize = config.get("vmSize") || "Standard_B2ats_v2";

// All resources will share a resource group.
const resourceGroupName = new resources.ResourceGroup("server-rg").name;

// Create a network and subnet for all VMs.
const virtualNetwork = new network.VirtualNetwork("server-network", {
    resourceGroupName,
    addressSpace: { addressPrefixes: ["10.0.0.0/16"] },
    subnets: [{
        name: "default",
        addressPrefix: "10.0.1.0/24",
    }],
});

// Now allocate a public IP and assign it to our NIC.
const publicIp = new network.PublicIPAddress("server-ip", {
    resourceGroupName,
    sku: { name: network.PublicIPAddressSkuName.Standard },
    publicIPAllocationMethod: network.IPAllocationMethod.Static,
});

// A Standard public IP address is closed to inbound traffic, so open the port for HTTP.
const securityGroup = new network.NetworkSecurityGroup("server-nsg", {
    resourceGroupName,
    securityRules: [{
        name: "http",
        protocol: network.SecurityRuleProtocol.Tcp,
        sourcePortRange: "*",
        sourceAddressPrefix: "Internet",
        destinationPortRange: "80",
        destinationAddressPrefix: "*",
        access: network.SecurityRuleAccess.Allow,
        priority: 100,
        direction: network.SecurityRuleDirection.Inbound,
    }],
});

const networkInterface = new network.NetworkInterface("server-nic", {
    resourceGroupName,
    networkSecurityGroup: { id: securityGroup.id },
    ipConfigurations: [{
        name: "webserveripcfg",
        subnet: virtualNetwork.subnets.apply(subnet => subnet![0]),
        privateIPAllocationMethod: network.IPAllocationMethod.Dynamic,
        publicIPAddress: { id: publicIp.id },
    }],
});

const initScript = `#!/bin/bash\n
mkdir -p /srv/www && cd /srv/www
echo "Hello, World!" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &`;

// Now create the VM, using the resource group and NIC allocated above.
const vm = new compute.VirtualMachine("server-vm", {
    resourceGroupName,
    networkProfile: {
        networkInterfaces: [{ id: networkInterface.id }],
    },
    hardwareProfile: {
        vmSize,
    },
    osProfile: {
        computerName: "hostname",
        adminUsername: username,
        adminPassword: password,
        customData: Buffer.from(initScript).toString("base64"),
        linuxConfiguration: {
            disablePasswordAuthentication: false,
        },
    },
    storageProfile: {
        osDisk: {
            createOption: compute.DiskCreateOption.FromImage,
            name: "myosdisk1",
        },
        imageReference: {
            publisher: "canonical",
            offer: "ubuntu-24_04-lts",
            sku: "server-gen1", // Some older sizes support only images of generation 1.
            version: "latest",
        },
    },
});

// Export the public IP address of the VM.
export const ipAddress = publicIp.ipAddress;
