from pulumi import asset, Input, Output, ComponentResource, ResourceOptions
from pulumi_azure import core, compute, network


class WebServerArgs:
    def __init__(
        self,
        resource_group: core.ResourceGroup,
        subnet: network.Subnet,
        username: Input[str],
        password: Input[str],
    ):
        self.resource_group = resource_group
        self.subnet = subnet
        self.username = username
        self.password = password


class WebServer(ComponentResource):
    def __init__(self, name: str, args: WebServerArgs, opts: ResourceOptions = None):
        super().__init__("custom:app:WebServer", name, {}, opts)

        child_opts = ResourceOptions(parent=self)

        public_ip = network.PublicIp(
            "server-ip",
            resource_group_name=args.resource_group.name,
            location=args.resource_group.location,
            allocation_method="Static",
            opts=child_opts,
        )

        network_iface = network.NetworkInterface(
            "server-nic",
            resource_group_name=args.resource_group.name,
            location=args.resource_group.location,
            ip_configurations=[
                network.NetworkInterfaceIpConfigurationArgs(
                    name="webserveripcfg",
                    subnet_id=args.subnet.id,
                    private_ip_address_allocation="Dynamic",
                    public_ip_address_id=public_ip.id,
                )
            ],
            opts=child_opts,
        )

        # A Standard public IP lets nothing in unless a security group allows it.
        security_group = network.NetworkSecurityGroup(
            "server-nsg",
            resource_group_name=args.resource_group.name,
            location=args.resource_group.location,
            security_rules=[
                network.NetworkSecurityGroupSecurityRuleArgs(
                    name="http",
                    priority=100,
                    direction="Inbound",
                    access="Allow",
                    protocol="Tcp",
                    source_address_prefix="*",
                    source_port_range="*",
                    destination_address_prefix="*",
                    destination_port_range="80",
                )
            ],
            opts=child_opts,
        )

        security_group_association = network.NetworkInterfaceSecurityGroupAssociation(
            "server-nic-nsg",
            network_interface_id=network_iface.id,
            network_security_group_id=security_group.id,
            opts=child_opts,
        )

        userdata = """#!/bin/bash
        mkdir -p /srv/www && cd /srv/www
        echo "Hello, World!" > index.html
        nohup python3 -m http.server 80 >/dev/null 2>&1 &"""

        compute.VirtualMachine(
            "server-vm",
            resource_group_name=args.resource_group.name,
            location=args.resource_group.location,
            network_interface_ids=[network_iface.id],
            vm_size="Standard_B2ats_v2",
            delete_data_disks_on_termination=True,
            delete_os_disk_on_termination=True,
            os_profile=compute.VirtualMachineOsProfileArgs(
                computer_name="hostname",
                admin_username=args.username,
                admin_password=args.password,
                custom_data=userdata,
            ),
            os_profile_linux_config=compute.VirtualMachineOsProfileLinuxConfigArgs(
                disable_password_authentication=False,
            ),
            storage_os_disk=compute.VirtualMachineStorageOsDiskArgs(
                create_option="FromImage",
                name="myosdisk1",
            ),
            storage_image_reference=compute.VirtualMachineStorageImageReferenceArgs(
                publisher="canonical",
                offer="ubuntu-24_04-lts",
                sku="server-gen1",
                version="latest",
            ),
            # Azure cannot change the network interface while it deletes the VM. So `pulumi destroy` deletes the VM first.
            opts=ResourceOptions(
                parent=self, depends_on=[security_group_association], delete_before_replace=True
            ),
        )

        self.public_ip_addr = public_ip.ip_address

        self.register_outputs({})
