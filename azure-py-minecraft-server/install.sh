#!/bin/bash

# stop at the first error, so that the deployment fails too; after such a failure, the script can run again
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# wait for the first boot to complete, because it changes the package sources
cloud-init status --wait || true

# install prerequisites
sudo apt-get -q update
apt-get upgrade -y
apt-get install git build-essential curl jq -y

# find the newest release of the minecraft server
releases=$(curl -fsS https://piston-meta.mojang.com/mc/game/version_manifest_v2.json)
release_url=$(jq -r '.latest.release as $id | .versions[] | select(.id == $id) | .url' <<< "$releases")
release=$(curl -fsS "$release_url")

# install java, in the version that this release needs
java_version=$(jq -r '.javaVersion.majorVersion' <<< "$release")
apt-get install "openjdk-$java_version-jre-headless" -y

# create minecraft user
id minecraft &> /dev/null || useradd -r -m -U -d /opt/minecraft -s /bin/bash minecraft

# intall mcrcon
sudo -H -u minecraft mkdir -p /opt/minecraft/{backups,tools,server}
[ -d /opt/minecraft/tools/mcrcon ] || sudo -H -u minecraft git clone https://github.com/Tiiffi/mcrcon.git /opt/minecraft/tools/mcrcon
sudo -H -u minecraft gcc -std=gnu11 -pedantic  -Wextra -O2 -s -o /opt/minecraft/tools/mcrcon/mcrcon /opt/minecraft/tools/mcrcon/mcrcon.c

# install minecraft server, client and server versions must match
server_url=$(jq -r '.downloads.server.url' <<< "$release")
sudo -H -u minecraft curl -fsS "$server_url" -o /opt/minecraft/server/server.jar
sudo -H -u minecraft touch /opt/minecraft/server/eula.txt
sudo -H -u minecraft echo 'eula=true' >> /opt/minecraft/server/eula.txt

# configure server properties
sudo -H -u minecraft touch /opt/minecraft/server/server.properties
sudo -H -u minecraft printf 'rcon.port=25575\n' >> /opt/minecraft/server/server.properties
sudo -H -u minecraft printf 'rcon.password=strongpassword\n' >> /opt/minecraft/server/server.properties
sudo -H -u minecraft printf 'enable-rcon=true\n' >> /opt/minecraft/server/server.properties

# create a service
printf '[Unit]\nDescription=Minecraft Server\nAfter=network.target\n\n' > /etc/systemd/system/minecraft.service
printf '[Service]\nUser=minecraft\nNice=1\n' >> /etc/systemd/system/minecraft.service
printf 'SuccessExitStatus=0 1 143\nProtectHome=true\n' >> /etc/systemd/system/minecraft.service
printf 'ProtectSystem=full\nPrivateDevices=true\nNoNewPrivileges=true\n' >> /etc/systemd/system/minecraft.service
printf 'WorkingDirectory=/opt/minecraft/server\n'  >> /etc/systemd/system/minecraft.service
printf 'ExecStart=/usr/bin/java -Xmx2048M -Xms512M -XX:+UseG1GC -jar server.jar nogui\n\n' >> /etc/systemd/system/minecraft.service
printf 'ExecStop=/opt/minecraft/tools/mcrcon/mcrcon -H 127.0.0.1 -P 25575 -p strongpassword stop\n'  >> /etc/systemd/system/minecraft.service
printf '[Install]\nWantedBy=multi-user.target\n'  >> /etc/systemd/system/minecraft.service

# start the service
systemctl daemon-reload
systemctl start minecraft
systemctl enable minecraft
