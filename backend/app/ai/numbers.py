"""Checks that every figure in an answer appears in the tool results.

Figures are read in Spanish or English notation ("5.430" and "5,430" are both
5430; "17,5" and "17.5" are both 17.5). An answer figure with d decimals is
supported when some figure from the tool results, rounded to d decimals, is equal.
Shares are also compared as percentages, so "90%" matches a target of 0.9.
"""

import json
import re

NUMBER_PATTERN = re.compile(r"(?<![\w.,])\d+(?:[.,]\d+)*")
LIST_MARKER = re.compile(r"^\s*\d+[.)]\s+", re.MULTILINE)
EXACT_INTEGER_LIMIT = 100


def parse_literal(text):
    """Return (value, decimals) for a numeric literal in Spanish or English notation."""
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", text):
        return float(text.replace(".", "")), 0
    if re.fullmatch(r"\d{1,3}(,\d{3})+", text):
        return float(text.replace(",", "")), 0
    normalised = text.replace(",", ".")
    decimals = len(normalised.split(".")[1]) if "." in normalised else 0
    return float(normalised), decimals


def figures(text):
    """All numeric literals in `text` as (value, decimals), in order of appearance."""
    return [parse_literal(match) for match in NUMBER_PATTERN.findall(text)]


def pool_from_json(value):
    """Every number in a JSON-like structure, plus its percentage form for values up to 1."""
    found = []
    if isinstance(value, bool):
        return found
    if isinstance(value, (int, float)):
        found.append(float(value))
    elif isinstance(value, str):
        found.extend(number for number, _ in figures(value))
    elif isinstance(value, dict):
        for item in value.values():
            found.extend(pool_from_json(item))
    elif isinstance(value, list):
        for item in value:
            found.extend(pool_from_json(item))
    return found


def build_pool(*texts_and_values):
    """Numbers allowed in an answer: from tool results, tool arguments and the question."""
    pool = []
    for item in texts_and_values:
        if isinstance(item, str):
            pool.extend(number for number, _ in figures(item))
        else:
            pool.extend(pool_from_json(item))
    return pool + [number * 100 for number in pool if abs(number) <= 1]


def is_supported(value, decimals, pool):
    if decimals == 0 and abs(value) < EXACT_INTEGER_LIMIT:
        # Small whole numbers must match exactly; rounding would let 2 match 2.4.
        return any(abs(candidate - value) < 1e-6 for candidate in pool)
    return any(round(candidate, decimals) == round(value, decimals) for candidate in pool)


def unsupported_figures(answer, pool):
    """Literal text of each figure in `answer` that no tool result supports.

    Numbered-list markers at the start of a line ("1. ", "2) ") are not figures.
    """
    body = LIST_MARKER.sub("", answer)
    return [
        match
        for match in NUMBER_PATTERN.findall(body)
        if not is_supported(*parse_literal(match), pool)
    ]


def tool_result_text(content):
    """Parse a tool message's JSON content so its numbers can enter the pool."""
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        return content
