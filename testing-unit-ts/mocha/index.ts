// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

export const group = new aws.ec2.SecurityGroup("web-secgrp", {
    ingress: [
        // uncomment to fail a test:
        // { protocol: "tcp", fromPort: 22, toPort: 22, cidrBlocks: ["0.0.0.0/0"] },
        { protocol: "tcp", fromPort: 80, toPort: 80, cidrBlocks: ["0.0.0.0/0"] },
    ],
});

const isPreview = pulumi.runtime.isDryRun();
const amiId = isPreview ? Promise.resolve("ami-0deadbeefdeadbeef") : aws.ec2.getAmi({
    mostRecent: true,
    owners: ["099720109477"],
    filters: [{
        name: "name",
        values: ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"],
    }],
}).then(ami => ami.id);

export const server = new aws.ec2.Instance("web-server-www", {
    instanceType: "t3.micro",
    vpcSecurityGroupIds: [ group.id ], // reference the group object above
    ami: amiId,
    // comment to fail a test:
    tags: { Name: "www-server" },   // name tag
    // uncomment to fail a test:
    // userData: `#!/bin/bash\necho "Hello, World!" > index.html\nnohup python3 -m http.server 80 &`,
});

export const publicIp = server.publicIp;
export const publicHostName = server.publicDns;
