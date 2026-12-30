import pulumi
from pulumi_gcp import compute

#
# network and firewall for both virtual machines
#
network = compute.Network("poc")

firewall = compute.Firewall(
    "poc",
    network=network.self_link,
    source_ranges=["0.0.0.0/0"],
    allows=[
        compute.FirewallAllowArgs(protocol="tcp", ports=["22"]),
        compute.FirewallAllowArgs(protocol="tcp", ports=["80"]),
    ],
)

#
# virtual machine running nginx via a [startup script](https://cloud.google.com/compute/docs/startupscript)
#
script = """#!/bin/bash
apt -y update
apt -y install nginx
"""

instance_addr = compute.address.Address("poc")
instance = compute.Instance(
    "poc",
    machine_type="e2-micro",
    boot_disk=compute.InstanceBootDiskArgs(
        initialize_params=compute.InstanceBootDiskInitializeParamsArgs(
            image="ubuntu-os-cloud/ubuntu-2404-lts-amd64"
        ),
    ),
    network_interfaces=[
        compute.InstanceNetworkInterfaceArgs(
            network=network.id,
            access_configs=[
                compute.InstanceNetworkInterfaceAccessConfigArgs(nat_ip=instance_addr.address)
            ],
        )
    ],
    metadata_startup_script=script,
    # Only one machine at a time can have the static address: delete the old one first.
    opts=pulumi.ResourceOptions(delete_before_replace=True),
)

pulumi.export("instance_name", instance.name)
pulumi.export("instance_external_ip", instance_addr.address)

#
# virtual machine with Google's [Container-Optimized OS](https://cloud.google.com/container-optimized-os/docs) running nginx as a Docker container
#
container_instance_addr = compute.address.Address("poc-container-instance")
# The script runs at each boot: it starts the container, or creates it at the first boot.
container_startup_script = """#!/bin/bash
docker start nginx || docker run --detach --name nginx --restart always --publish 80:80 nginx
"""

container_instance = compute.Instance(
    "poc-container-instance",
    machine_type="e2-micro",
    boot_disk=compute.InstanceBootDiskArgs(
        initialize_params=compute.InstanceBootDiskInitializeParamsArgs(
            image="cos-cloud/cos-133-lts",
        )
    ),
    metadata_startup_script=container_startup_script,
    network_interfaces=[
        compute.InstanceNetworkInterfaceArgs(
            network=network.id,
            access_configs=[
                compute.InstanceNetworkInterfaceAccessConfigArgs(
                    nat_ip=container_instance_addr.address
                )
            ],
        )
    ],
    service_account=compute.InstanceServiceAccountArgs(
        email="default",
        scopes=[
            "https://www.googleapis.com/auth/devstorage.read_only",
            "https://www.googleapis.com/auth/logging.write",
            "https://www.googleapis.com/auth/monitoring.write",
            "https://www.googleapis.com/auth/service.management.readonly",
            "https://www.googleapis.com/auth/servicecontrol",
            "https://www.googleapis.com/auth/trace.append",
        ],
    ),
    # Only one machine at a time can have the static address: delete the old one first.
    opts=pulumi.ResourceOptions(delete_before_replace=True),
)

pulumi.export("container_instance_name", container_instance.name)
pulumi.export("container_instance_external_ip", container_instance_addr.address)
