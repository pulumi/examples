// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

const pulumi = require("@pulumi/pulumi");
const linode = require("@pulumi/linode");
const debian13 = "linode/debian13";

// (optional) create a simple web server using a startup script for the instance
const startupScript = `#!/bin/bash
mkdir -p /srv/www && cd /srv/www || exit 1
echo "Hello, World!" > index.html
nohup python3 -m http.server 80 >/dev/null 2>&1 &`;

const profile = pulumi.output(linode.getProfile({ async: true }));

const stackscript = new linode.StackScript("simple-server", {
  label: "simple-server",
  script: startupScript,
  description: "http.server example StackScript",
  images: [debian13],
});

const linodeInstance = new linode.Instance("instance", {
  type: "g6-nanode-1",
  stackscriptId: stackscript.id,
  image: debian13,
  region: "us-east",
  // Include all "LISH" registered SSH Keys
  authorizedKeys: profile.authorizedKeys,
  // Include all User configured SSH Keys
  authorizedUsers: [profile.username],
}, { dependsOn: [stackscript] });

exports.instanceLabel = linodeInstance.label;
exports.instanceIP = linodeInstance.ipv4s[0];
