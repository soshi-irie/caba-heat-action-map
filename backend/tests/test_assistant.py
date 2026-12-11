import json
import unittest

from app.ai.assistant import run_assistant


class ScriptedModel:
    """Returns replies in order. A reply may be a callable that reads the messages so far."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = 0

    def __call__(self, messages, tools):
        self.calls += 1
        reply = self.replies.pop(0)
        return reply(messages) if callable(reply) else reply


def tool_call(call_id, name, arguments):
    return {
        "role": "assistant",
        "content": None,
        "tool_calls": [
            {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}}
        ],
    }


def last_tool_result(messages):
    return json.loads(next(m["content"] for m in reversed(messages) if m["role"] == "tool"))


def formula_blocks(results):
    from app.ai.assistant import required_formulas

    return "".join(f"\n\n$$\n{formula}\n$$" for formula in required_formulas(results, "es"))


def with_formulas(text):
    """A reply that states `text` and then every formula from the tool results so far."""

    def reply(messages):
        results = [json.loads(m["content"]) for m in messages if m["role"] == "tool"]
        return {"role": "assistant", "content": text + formula_blocks(results)}

    return reply


def plan_answer(messages):
    result = last_tool_result(messages)
    return {
        "role": "assistant",
        "content": f"Comuna {result['comuna']} needs {result['new_sites_needed']} new sites."
        + formula_blocks([result]),
    }


def events_of(generator):
    return list(generator)


class RunAssistantTest(unittest.TestCase):
    def test_answer_missing_a_formula_is_repaired_with_it(self):
        from app.ai.assistant import required_formulas

        def without_formula(messages):
            return {"role": "assistant", "content": "Se necesitan 3 refugios."}

        def with_formulas(messages):
            formulas = required_formulas([last_tool_result(messages)], "es")
            blocks = "\n\n".join(f"$$\n{formula}\n$$" for formula in formulas)
            return {"role": "assistant", "content": f"Se necesitan 3 refugios.\n\n{blocks}"}

        model = ScriptedModel([
            tool_call("c1", "plan_new_sites", {"comuna": 1, "target_share": 0.9}),
            without_formula,
            with_formulas,
        ])
        events = events_of(run_assistant("Shelters for comuna 1 at 90%?", model, language="es"))
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(model.calls, 3)

    def test_system_prompt_names_the_requested_language(self):
        seen = []

        def capture(messages, tools):
            seen.append(messages[0]["content"])
            return {"role": "assistant", "content": "Done."}

        events_of(run_assistant("Hi", capture, language="en"))
        self.assertIn("Reply only in English", seen[0])
        self.assertNotIn("{language}", seen[0])

    def test_tool_call_then_verified_answer_streams_text_and_sources(self):
        model = ScriptedModel([tool_call("c1", "plan_new_sites", {"comuna": 9, "target_share": 0.9}), plan_answer])
        events = events_of(run_assistant("How many shelters does comuna 9 need for 90%?", model))

        self.assertEqual([e["type"] for e in events if e["type"] in ("tool_call", "tool_result")],
                         ["tool_call", "tool_result"])
        text = "".join(e["text"] for e in events if e["type"] == "delta")
        self.assertIn("Comuna 9 needs", text)
        done = events[-1]
        self.assertEqual(done["type"], "done")
        self.assertIn("planner", [source["id"] for source in done["sources"]])

    def test_unsupported_figure_triggers_one_repair_then_succeeds(self):
        def wrong(messages):
            return {"role": "assistant", "content": "Comuna 9 needs 4242 new sites."}

        model = ScriptedModel([
            tool_call("c1", "plan_new_sites", {"comuna": 9, "target_share": 0.9}),
            wrong,
            plan_answer,
        ])
        events = events_of(run_assistant("Shelters for comuna 9 at 90%?", model))
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(model.calls, 3)

    def test_repairs_run_out_and_the_answer_is_not_streamed(self):
        wrong = {"role": "assistant", "content": "There are 4242 people."}
        model = ScriptedModel([wrong, wrong, wrong])
        events = events_of(run_assistant("How many?", model))
        self.assertEqual(events[-1]["type"], "error")
        self.assertEqual(events[-1]["unsupported"], ["4242"])
        self.assertFalse(any(e["type"] == "delta" for e in events))

    def test_invalid_tool_arguments_are_reported_to_the_model(self):
        model = ScriptedModel([
            tool_call("c1", "plan_new_sites", {"comuna": 9, "target_share": 0.93}),
            {"role": "assistant", "content": "That target is not available."},
        ])
        events = events_of(run_assistant("Shelters at 93%?", model))
        self.assertEqual(events[1]["type"], "tool_result")
        self.assertEqual((events[1]["name"], events[1]["ok"]), ("plan_new_sites", False))
        self.assertEqual(events[-1]["type"], "done")

    def test_unknown_tool_name_is_an_error_result(self):
        model = ScriptedModel([
            tool_call("c1", "delete_everything", {}),
            {"role": "assistant", "content": "I cannot do that."},
        ])
        events = events_of(run_assistant("Do it", model))
        self.assertEqual(events[1]["ok"], False)

    def test_too_many_tool_rounds_ends_with_an_error(self):
        looping = tool_call("c", "get_tree_deficit", {"comuna": 1})
        events = events_of(run_assistant("Loop", ScriptedModel([looping] * 3), max_rounds=3))
        self.assertEqual(events[-1]["type"], "error")


if __name__ == "__main__":
    unittest.main()
