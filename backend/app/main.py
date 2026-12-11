"""HTTP API. POST /assistant/ask streams server-sent events (one JSON object per event)."""

import json
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.ai.assistant import run_assistant
from app.ai.tools import TOOLS

# Reads backend/.env if present. Variables already set in the environment take precedence.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

app = FastAPI(title="Heat vulnerability assistant")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("ASSISTANT_CORS_ORIGIN", "http://localhost:3000")],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    language: Literal["es", "en"] = "es"


def build_chat():
    """Create the model client. Replaced in tests with a scripted fake."""
    from openai import OpenAI

    from app.ai.openai_chat import openai_chat

    return openai_chat(OpenAI())


def sse(event):
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/tools")
def list_tools():
    return [
        {"name": spec.name, "description": spec.description} for spec in TOOLS.values()
    ]


@app.post("/assistant/ask")
def ask(body: AskRequest):
    def stream():
        try:
            chat = build_chat()
        except Exception as error:
            yield sse({"type": "error", "message": f"Assistant unavailable: {error}"})
            return
        try:
            for event in run_assistant(body.question, chat, language=body.language):
                yield sse(event)
        except Exception as error:
            yield sse({"type": "error", "message": f"Assistant failed: {error}"})

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
    )
