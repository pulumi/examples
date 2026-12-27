from fastapi import FastAPI
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

app = FastAPI(
    title="LangChain Server",
    version="1.0",
    description="Spin up a simple api server using Langchain's Runnable interfaces",
)

model = ChatOpenAI(model="gpt-6-luna")


class Question(BaseModel):
    input: str


@app.get("/", status_code=200)
async def return_ok():
    return {"status": "ok"}


@app.post("/openai/invoke")
async def invoke(question: Question):
    answer = await model.ainvoke(question.input)
    return {"output": answer.text}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
