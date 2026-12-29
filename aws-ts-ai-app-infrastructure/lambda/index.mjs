import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

export const handler = async (event) => {
    const body = event.body ? JSON.parse(event.body) : {};
    const prompt = body.prompt || "Say hello from Bedrock.";

    const payload = {
        anthropic_version: "bedrock-2023-05-31",
        // The model can think before it answers, and its thinking counts toward this limit.
        max_tokens: 4096,
        messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
    };

    const response = await client.send(new InvokeModelCommand({
        modelId: process.env.MODEL_ID,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(payload),
    }));

    const result = JSON.parse(new TextDecoder().decode(response.body));
    // The first block of the answer can be the model's thinking, which comes before the text.
    const answer = result.content?.find((block) => block.type === "text");
    return {
        statusCode: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: answer?.text ?? "" }),
    };
};
