const express = require("express");
const redis = require("redis");

const app = express();
const redisPort = process.env.REDIS_PORT;
const redisHost = process.env.REDIS_HOST;
const redisClient = redis.createClient({ url: `redis://${redisHost}:${redisPort}` });
const redisKey = "hits";

// Without this listener, a lost connection to Redis stops the app.
redisClient.on("error", (err) => console.error("Redis client error:", err));
redisClient.connect();

app.get("/", async (req, res, next) => {
    try {
        const redisData = await redisClient.get(redisKey);

        if(redisData) {
            console.log(redisData);
            const jsonData = JSON.parse(redisData);
            const currentVisits = jsonData.num;
            const data = {num: currentVisits + 1};
            await redisClient.set(redisKey, JSON.stringify(data));
            res.send(`I have been viewed ${currentVisits} times.`);
        } else {
            const data = {num: 1};
            await redisClient.set(redisKey, JSON.stringify(data));
            res.send(`I have been viewed ${data.num} time.`);
        }
    } catch (err) {
        next(err);
    }
});

app.listen(3000, () => {
    console.log("Node server started");
    console.log(`Redis Host: ${redisHost}`);
    console.log(`Redis Port: ${redisPort}`);
});
