// Made from https://github.com/scotch-io/node-todo
// Copyright (c) Scotch, MIT License: see LICENSE

import express from "express";
import mongoose from "mongoose";

const { MONGO_host, MONGO_port, MONGO_username, MONGO_password, MONGO_database, MONGO_options } = process.env;
await mongoose.connect(
    `mongodb://${MONGO_username}:${MONGO_password}@${MONGO_host}:${MONGO_port}/?${MONGO_options}`,
    { dbName: MONGO_database },
);

const Todo = mongoose.model("Todo", { text: { type: String, default: "" } });

const app = express();
app.use(express.json());

// Get all todos.
app.get("/api/todos", async (request, response) => {
    response.json(await Todo.find());
});

// Create a todo and send back all todos.
app.post("/api/todos", async (request, response) => {
    await Todo.create({ text: request.body.text });
    response.json(await Todo.find());
});

// Delete a todo and send back all other todos.
app.delete("/api/todos/:id", async (request, response) => {
    await Todo.deleteOne({ _id: request.params.id });
    response.json(await Todo.find());
});

// Send the page. Angular calls the API from there.
app.get("/", (request, response) => {
    response.sendFile("index.html", { root: import.meta.dirname });
});

app.listen(8080);
