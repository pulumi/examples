const express = require("express");
const app = express();
const cors = require("cors");
const connection = require("./db");

app.use(cors());
app.use(express.json());

connection.once("open", function() {
  console.log("Connection opened to database!");
});

const Choice = require("./model");

app.get("/voting", async (request, response) => {
  console.log("Get all request");
  try {
    response.json(await Choice.find());
  } catch (error) {
    console.log(error);
    response.status(500).send("Failed to get the choices");
  }
});

app.post("/voting/:id", async (request, response) => {
  const { id } = request.params;
  console.log("Casting vote for: " + id);

  try {
    const result = await Choice.findById(id);
    if (!result) {
      response.status(404).send("Choice not found");
    } else {
      result.vote_count = result.vote_count + 1;
      await result.save();
      response.json("Vote successfully cast");
    }
  } catch (error) {
    response.status(400).send("Failed to cast vote");
  }
});

app.listen(5000, async () => {
  console.log("server has started on port 5000");
});
