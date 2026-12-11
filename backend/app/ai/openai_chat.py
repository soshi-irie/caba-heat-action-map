"""OpenAI chat adapter. Converts one API response into an OpenAI-format assistant message."""

import os


def openai_chat(client, model=None):
    model = model or os.environ.get("ASSISTANT_MODEL", "gpt-4o")

    def chat(messages, tools):
        response = client.chat.completions.create(model=model, messages=messages, tools=tools)
        message = response.choices[0].message
        reply = {"role": "assistant", "content": message.content}
        if message.tool_calls:
            reply["tool_calls"] = [
                {
                    "id": call.id,
                    "type": "function",
                    "function": {"name": call.function.name, "arguments": call.function.arguments},
                }
                for call in message.tool_calls
            ]
        return reply

    return chat
