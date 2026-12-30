import pulumi
from pulumi_aws import ec2

group = ec2.SecurityGroup(
    "web-secgrp",
    ingress=[
        # Uncomment to fail a test:
        # {"protocol": "tcp", "from_port": 22, "to_port": 22, "cidr_blocks": ["0.0.0.0/0"]},
        {
            "protocol": "tcp",
            "from_port": 80,
            "to_port": 80,
            "cidr_blocks": ["0.0.0.0/0"],
        },
    ],
)

user_data = '#!/bin/bash\necho "Hello, World!" > index.html\nnohup python3 -m http.server 80 >/dev/null 2>&1 &'

ami_id = ec2.get_ami(
    most_recent=True,
    owners=["099720109477"],
    filters=[
        ec2.GetAmiFilterArgs(
            name="name",
            values=["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"],
        )
    ],
).id

server = ec2.Instance(
    "web-server-www",
    instance_type="t3.micro",
    vpc_security_group_ids=[group.id],
    # Comment out to fail a test:
    tags={"Name": "webserver"},
    # Uncomment to fail a test:
    # user_data=user_data,
    ami=ami_id,
)

pulumi.export("group", group)
pulumi.export("server", server)
pulumi.export("publicIp", server.public_ip)
pulumi.export("publicHostName", server.public_dns)
