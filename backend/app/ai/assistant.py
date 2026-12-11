"""The assistant loop: model -> tool calls -> tool results -> answer, with a number check.

`run_assistant` is independent of the model vendor. `chat` takes the message list and
the tool definitions and returns one assistant message in OpenAI chat format. It
yields events that the HTTP layer sends to the browser as they happen.
"""

import json
import re

from app.ai.numbers import build_pool, tool_result_text, unsupported_figures
from app.data.sources import source_info
from app.ai.tools import TOOLS

MAX_TOOL_ROUNDS = 6
MAX_REPAIRS = 2
CHUNK_WORDS = 4
DISPLAY_MATH = re.compile(r"\$\$\n(.*?)\n\$\$", re.DOTALL)

SYSTEM_PROMPT = """You answer questions about heat vulnerability in Buenos Aires using only the tools.
- Choose tools from their descriptions. Call a tool for every figure you state. Never estimate or recall numbers.
- Start with the answer in one or two sentences.
- Then explain the process in plain language: what data was looked up, what was calculated from it, and how the results connect to the answer. Do not name tools, functions or code identifiers (such as names with underscores); users do not know them. Describe the steps instead, for example "the calculation of new shelters needed".
- If a tool result has method_steps, copy every step in full and in order, using the list in the user's language, so a person can repeat the calculation by hand. Do not shorten, merge, skip or reorder steps.
- Keep each formula inside the step it belongs to. Where a step contains display math between $$ lines, or definitions with $ signs, reproduce it exactly as written, in that position, right after the step's text. Do not gather formulas into a separate section, and never write LaTeX without delimiters. Do not rewrite formulas in words. Any variable or symbol you mention elsewhere in the answer, such as R or x_j, must be inline math between single $ signs, for example $R$.
- Then list the inputs and results with their figures as the tools returned them, and the limits from each tool's note. Quote figures as the tools returned them, rounded no more than needed.
- If the tools cannot answer the question, say so and name the missing data.
- Describe planner sites as candidates for a human decision, never as recommendations.
- Reply only in {language}.
- Format the answer in Markdown: short headings, bullet points and bold labels. Do not use tables or numbered lists."""

LANGUAGE_NAMES = {"es": "Spanish", "en": "English"}


def build_system_prompt(language):
    return SYSTEM_PROMPT.replace("{language}", LANGUAGE_NAMES[language])


def execute(name, raw_arguments):
    spec = TOOLS.get(name)
    if spec is None:
        return {"error": f"Unknown tool {name}. Available: {', '.join(TOOLS)}."}
    try:
        arguments = (
            json.loads(raw_arguments)
            if isinstance(raw_arguments, str)
            else raw_arguments
        )
    except json.JSONDecodeError as error:
        return {"error": f"Arguments are not valid JSON: {error}"}
    try:
        return spec.run(arguments)
    except (ValueError, KeyError, TypeError) as error:
        return {"error": str(error)}


def chunk_text(answer):
    words = re.findall(r"\S+\s*", answer)
    for start in range(0, len(words), CHUNK_WORDS):
        yield "".join(words[start : start + CHUNK_WORDS])


def required_formulas(results, language):
    """Display formulas written inside the method steps of the given tool results."""
    formulas = []
    for result in results:
        for step in result.get("method_steps", {}).get(language, []):
            formulas.extend(formula.strip() for formula in DISPLAY_MATH.findall(step))
    return formulas


def missing_formulas(answer, formulas):
    squeezed = re.sub(r"\s+", "", answer)
    return [
        formula for formula in formulas if re.sub(r"\s+", "", formula) not in squeezed
    ]


def repair_message(unsupported, missing):
    parts = []
    if unsupported:
        parts.append(
            "These figures are not in the tool results: "
            f"{', '.join(unsupported)}. Answer again using only figures the tools returned."
        )
    if missing:
        blocks = "\n".join(f"$$\n{formula}\n$$" for formula in missing)
        parts.append(
            "Your answer must include these formulas, copied exactly as display math, inside the step "
            f"they belong to:\n{blocks}"
        )
    return "\n\n".join(parts)


def run_assistant(
    question, chat, language="es", max_rounds=MAX_TOOL_ROUNDS, max_repairs=MAX_REPAIRS
):
    messages = [
        {"role": "system", "content": build_system_prompt(language)},
        {"role": "user", "content": question},
    ]
    definitions = [spec.openai_definition() for spec in TOOLS.values()]
    pool_inputs = []
    source_ids = []
    verified_results = []
    repairs = 0

    for _ in range(max_rounds):
        reply = chat(messages, definitions)
        tool_calls = reply.get("tool_calls") or []

        if tool_calls:
            messages.append(reply)
            for call in tool_calls:
                name = call["function"]["name"]
                raw_arguments = call["function"]["arguments"]
                yield {"type": "tool_call", "name": name, "arguments": raw_arguments}
                result = execute(name, raw_arguments)
                ok = "error" not in result
                yield {"type": "tool_result", "name": name, "ok": ok, "result": result}
                if ok:
                    verified_results.append(result)
                    source_ids.extend(
                        sid
                        for sid in result.get("sources", [])
                        if sid not in source_ids
                    )
                pool_inputs.append(tool_result_text(json.dumps(result)))
                pool_inputs.append(raw_arguments)
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call["id"],
                        "content": json.dumps(result, ensure_ascii=False),
                    }
                )
            continue

        answer = (reply.get("content") or "").strip()
        if not answer:
            yield {"type": "error", "message": "The model returned no answer."}
            return

        unsupported = unsupported_figures(answer, build_pool(question, *pool_inputs))
        missing = missing_formulas(
            answer, required_formulas(verified_results, language)
        )
        if unsupported or missing:
            if repairs < max_repairs:
                repairs += 1
                messages.append(reply)
                messages.append(
                    {"role": "user", "content": repair_message(unsupported, missing)}
                )
                continue
            yield {
                "type": "error",
                "message": "The answer did not match the tool results (figures or formulas).",
                "unsupported": unsupported,
                "missing_formulas": missing,
            }
            return

        for chunk in chunk_text(answer):
            yield {"type": "delta", "text": chunk}
        yield {"type": "done", "sources": [source_info(sid) for sid in source_ids]}
        return

    yield {
        "type": "error",
        "message": "The assistant used too many tool rounds without answering.",
    }
