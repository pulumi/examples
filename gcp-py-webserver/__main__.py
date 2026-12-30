import pulumi
from pulumi import ResourceOptions
from pulumi_gcp import compute

compute_network = compute.Network(
    "network",
    auto_create_subnetworks=True,
)

compute_firewall = compute.Firewall(
    "firewall",
    network=compute_network.self_link,
    source_ranges=["0.0.0.0/0"],
    allows=[
        compute.FirewallAllowArgs(
            protocol="tcp",
            ports=["22", "80"],
        )
    ],
)

# A simple bash script that will run when the webserver is initalized
startup_script = """#!/bin/bash
mkdir -p /srv/www && cd /srv/www
echo "Hello, World!" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &"""

instance_addr = compute.address.Address("address")
compute_instance = compute.Instance(
    "instance",
    machine_type="f1-micro",
    metadata_startup_script=startup_script,
    boot_disk=compute.InstanceBootDiskArgs(
        initialize_params=compute.InstanceBootDiskInitializeParamsArgs(
            image="debian-cloud/debian-13"
        )
    ),
    network_interfaces=[
        compute.InstanceNetworkInterfaceArgs(
            network=compute_network.id,
            access_configs=[
                compute.InstanceNetworkInterfaceAccessConfigArgs(nat_ip=instance_addr.address)
            ],
        )
    ],
    service_account=compute.InstanceServiceAccountArgs(
        scopes=["https://www.googleapis.com/auth/cloud-platform"],
    ),
    # Only one machine at a time can have the static address: delete the old one first.
    opts=ResourceOptions(depends_on=[compute_firewall], delete_before_replace=True),
)

pulumi.export("instanceName", compute_instance.name)
pulumi.export("instanceIP", instance_addr.address)
