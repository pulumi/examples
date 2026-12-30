#!/bin/bash
set -exu
# The script writes this file after it creates the user. MongoDB itself does not show whether the setup is complete.
FILE=/persistentVolume/initialized

if test -f "$FILE"; then
    echo "/persistentVolume already contains MongoDB, no need to initialize database."
else
    echo "The setup of /persistentVolume is not complete, and we need to initialize the MongoDB database."
    # Authentication is still off here, so only this container can reach the server until the user exists.
    mongod --fork --dbpath /persistentVolume/ --bind_ip 127.0.0.1 --logpath /persistentVolume/mongoLogs
    # mongosh reads the user name and the password from the environment. Thus, the log does not contain the password, and
    # the password can contain all characters.
    # If an earlier start stopped too early, parts of the data can be there already. Each command accepts this.
    mongosh "$DATABASE_NAME" --eval '
    db.choices.updateOne({ _id: 0 }, { $setOnInsert: { text: "Tabs", vote_count: 0 } }, { upsert: true })
    db.choices.updateOne({ _id: 1 }, { $setOnInsert: { text: "Spaces", vote_count: 0 } }, { upsert: true })
    if (!db.getUser(process.env.USER_NAME)) db.createUser(
        {
            user: process.env.USER_NAME,
            pwd: process.env.USER_PASSWORD,
            roles: [ { role: "readWrite", db: process.env.DATABASE_NAME } ]
        }
    )'
    mongod --dbpath /persistentVolume/ --shutdown
    touch "$FILE"
fi

mongod --auth --fork --dbpath /persistentVolume/ --bind_ip_all --logpath /persistentVolume/mongoLogs

while true; do
    sleep 3600
done
