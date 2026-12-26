// A TODO list in MongoDB. GET / returns all TODOs, POST / first adds the text in the body.

import { createServer } from "node:http";
import { MongoClient } from "mongodb";

const { MONGO_host, MONGO_port, MONGO_username, MONGO_password, MONGO_database, MONGO_options } = process.env;
const client = new MongoClient(
    `mongodb://${MONGO_username}:${MONGO_password}@${MONGO_host}:${MONGO_port}/?${MONGO_options}`,
);
await client.connect();
const todos = client.db(MONGO_database).collection("todos");

createServer(async (request, response) => {
    try {
        if (request.method === "POST") {
            let text = "";
            for await (const chunk of request.setEncoding("utf8")) {
                text += chunk;
            }
            await todos.insertOne({ text });
        }
        const all = await todos.find().toArray();
        response.end(JSON.stringify(all.map(todo => todo.text)) + "\n");
    } catch (error) {
        console.error(error);
        response.writeHead(500).end();
    }
}).listen(8080);
