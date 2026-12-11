import asyncio
import json
import unittest

from fastapi.testclient import TestClient

from app import main
from app.mcp_server import mcp
from app.ai.tools import TOOLS
from tests.test_assistant import ScriptedModel, tool_call, with_formulas


def read_events(response):
    return [json.loads(line[len("data: "):]) for line in response.text.splitlines() if line.startswith("data: ")]


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        self.original_build_chat = main.build_chat

    def tearDown(self):
        main.build_chat = self.original_build_chat

    def test_ask_streams_events_as_server_sent_events(self):
        model = ScriptedModel([
            tool_call("c1", "get_tree_deficit", {"comuna": 9}),
            with_formulas("The street-tree figures are in the tool result."),
        ])
        main.build_chat = lambda: model
        response = self.client.post("/assistant/ask", json={"question": "Trees in comuna 9?"})

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        events = read_events(response)
        self.assertEqual(events[0]["type"], "tool_call")
        self.assertEqual(events[-1]["type"], "done")

    def test_missing_model_client_is_reported_as_an_error_event(self):
        def unavailable():
            raise RuntimeError("OPENAI_API_KEY is not set")

        main.build_chat = unavailable
        events = read_events(self.client.post("/assistant/ask", json={"question": "Hi"}))
        self.assertEqual(events, [{"type": "error", "message": "Assistant unavailable: OPENAI_API_KEY is not set"}])

    def test_empty_question_is_rejected(self):
        self.assertEqual(self.client.post("/assistant/ask", json={"question": ""}).status_code, 422)


class McpTest(unittest.TestCase):
    def test_every_tool_is_registered_with_flat_arguments(self):
        tools = {tool.name: tool for tool in asyncio.run(mcp.list_tools())}
        self.assertEqual(set(tools), set(TOOLS))
        self.assertEqual(set(tools["plan_new_sites"].inputSchema["properties"]), {"comuna", "target_share"})

    def test_a_tool_call_over_mcp_returns_the_same_data(self):
        content = asyncio.run(mcp.call_tool("get_tree_deficit", {"comuna": 9}))
        returned = json.loads(content[0].text)
        expected = TOOLS["get_tree_deficit"].run({"comuna": 9})
        self.assertEqual(returned["comuna"], expected["comuna"])
        self.assertEqual(returned["deficit"], expected["deficit"])


if __name__ == "__main__":
    unittest.main()
