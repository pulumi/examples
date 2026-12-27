// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";
import * as config from "./config";
import * as pulumi from "@pulumi/pulumi";
import { createUserData, renderConfigFile } from "pcloudinit";

const webSg = new aws.ec2.SecurityGroup("webServerSecurityGroup", {
    description: "Enable HTTP and SSH access",
    egress: [
        { protocol: "-1", fromPort: 0, toPort: 0, cidrBlocks: [ "0.0.0.0/0" ] },
    ],
    ingress: [
        { protocol: "-1", fromPort: 0, toPort: 0, cidrBlocks: [ "0.0.0.0/0" ] },
    ],
});

const amiId = aws.ec2.getAmi({
    filters: [
        {
            name: "name",
            values: ["al2023-ami-2023.*-x86_64"],
        },
        {
            name: "virtualization-type",
            values: ["hvm"],
        },
    ],
    mostRecent: true,
    owners: ["137112412989"],
}, { async: true }).then(ami => ami.id);

const webServer = new aws.ec2.Instance("webServer", {
    ami: amiId,
    instanceType: config.instanceType,
    vpcSecurityGroupIds: [ webSg.id ],
    // The scripts in the user data only run on a new instance.
    userDataReplaceOnChange: true,
    userData: createUserData(
        [ "install_ruby", "install_mariadb", "configure_mariadb", "install_application" ],
        {
            "install_ruby": {
                packages: {
                    // The packages after ruby3.4 are for gems that have to be compiled.
                    yum: [ "ruby3.4", "ruby3.4-devel", "gcc", "make", "libyaml-devel" ],
                },
            },
            "install_mariadb": {
                packages: {
                    yum: [ "mariadb114-server", "mariadb-connector-c-devel" ],
                },
                files: {
                    "/tmp/setup.mysql": {
                        content: renderConfigFile("./files/setup.mysql", config),
                        mode: "000400",
                        owner: "root",
                        group: "root",
                    },
                },
                commands: {
                    "01_start_mariadb": {
                        command: "systemctl enable --now mariadb",
                    },
                },
            },
            "configure_mariadb": {
                commands: {
                    "01_set_mariadb_root_password": {
                        command: `mariadb-admin -u root password '${config.dbRootPassword}'`,
                        test: `$(mariadb ${config.dbName} -u root --password='${config.dbRootPassword}' >/dev/null 2>&1 </dev/null); (( $? != 0 ))`,
                    },
                    "02_create_database": {
                        command: `mariadb -u root --password='${config.dbRootPassword}' < /tmp/setup.mysql`,
                        test: `$(mariadb ${config.dbName} -u root --password='${config.dbRootPassword}' >/dev/null 2>&1 </dev/null); (( $? != 0 ))`,
                    },
                    "03_cleanup": {
                        command: "rm /tmp/setup.mysql",
                    },
                },
            },
            "install_application": {
                files: {
                    "/tmp/database.yml": {
                        content: renderConfigFile("./files/database.yml", config),
                        mode: "000400",
                        owner: "root",
                        group: "root",
                    },
                    "/tmp/install_application": {
                        content: renderConfigFile("./files/install_application", config),
                        mode: "000500",
                        owner: "root",
                        group: "root",
                    },
                    "/etc/systemd/system/rails.service": {
                        content: renderConfigFile("./files/rails.service", config),
                        mode: "000644",
                        owner: "root",
                        group: "root",
                    },
                },
                commands: {
                    "01_install_application": {
                        command: "/tmp/install_application > /var/log/install_application.log",
                    },
                    "02_start_application": {
                        command: "systemctl enable --now rails",
                    },
                    "03_cleanup": {
                        command: "rm /tmp/install_application",
                    },
                },
            },
        },
    ),
});

// Export the VM IP in case we want to SSH.
export const vmIP = webServer.publicIp;

// Export the URL for our newly created Rails application.
export const websiteURL = pulumi.interpolate `http://${webServer.publicDns}/notes`;
