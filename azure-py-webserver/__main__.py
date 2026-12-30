# Copyright 2016-2020, Pulumi Corporation.  All rights reserved.

import base64
from pulumi import Config, Output, export
import pulumi_azure_native.compute as compute
import pulumi_azure_native.network as network
import pulumi_azure_native.resources as resources

config = Config()
username = config.require("username")
password = config.require("password")
vm_size = config.get("vmSize") or "Standard_B2ats_v2"

resource_group = resources.ResourceGroup("server")

net = network.VirtualNetwork(
    "server-network",
    resource_group_name=resource_group.name,
    address_space=network.AddressSpaceArgs(
        address_prefixes=["10.0.0.0/16"],
    ),
    subnets=[
        network.SubnetArgs(
            name="default",
            address_prefix="10.0.1.0/24",
        )
    ],
)

public_ip = network.PublicIPAddress(
    "server-ip",
    resource_group_name=resource_group.name,
    sku=network.PublicIPAddressSkuArgs(
        name=network.PublicIPAddressSkuName.STANDARD,
    ),
    public_ip_allocation_method=network.IPAllocationMethod.STATIC,
)

# A Standard public IP address is closed to inbound traffic, so open the port for HTTP.
security_group = network.NetworkSecurityGroup(
    "server-nsg",
    resource_group_name=resource_group.name,
    security_rules=[
        network.SecurityRuleArgs(
            name="http",
            protocol=network.SecurityRuleProtocol.TCP,
            source_port_range="*",
            source_address_prefix="Internet",
            destination_port_range="80",
            destination_address_prefix="*",
            access=network.SecurityRuleAccess.ALLOW,
            priority=100,
            direction=network.SecurityRuleDirection.INBOUND,
        )
    ],
)

network_iface = network.NetworkInterface(
    "server-nic",
    resource_group_name=resource_group.name,
    network_security_group=network.NetworkSecurityGroupArgs(id=security_group.id),
    ip_configurations=[
        network.NetworkInterfaceIPConfigurationArgs(
            name="webserveripcfg",
            subnet=network.SubnetArgs(id=net.subnets[0].id),
            private_ip_allocation_method=network.IPAllocationMethod.DYNAMIC,
            public_ip_address=network.PublicIPAddressArgs(id=public_ip.id),
        )
    ],
)

init_script = """#!/bin/bash

mkdir -p /srv/www && cd /srv/www
echo "Hello, World!" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &"""

vm = compute.VirtualMachine(
    "server-vm",
    resource_group_name=resource_group.name,
    network_profile=compute.NetworkProfileArgs(
        network_interfaces=[
            compute.NetworkInterfaceReferenceArgs(id=network_iface.id),
        ],
    ),
    hardware_profile=compute.HardwareProfileArgs(
        vm_size=vm_size,
    ),
    os_profile=compute.OSProfileArgs(
        computer_name="hostname",
        admin_username=username,
        admin_password=password,
        custom_data=base64.b64encode(init_script.encode("ascii")).decode("ascii"),
        linux_configuration=compute.LinuxConfigurationArgs(
            disable_password_authentication=False,
        ),
    ),
    storage_profile=compute.StorageProfileArgs(
        os_disk=compute.OSDiskArgs(
            create_option=compute.DiskCreateOptionTypes.FROM_IMAGE,
            name="myosdisk1",
        ),
        image_reference=compute.ImageReferenceArgs(
            publisher="canonical",
            offer="ubuntu-24_04-lts",
            sku="server-gen1",  # Some older sizes support only images of generation 1.
            version="latest",
        ),
    ),
)

export("public_ip", public_ip.ip_address)
