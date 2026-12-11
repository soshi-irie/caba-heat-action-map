import assert from "node:assert/strict";
import test from "node:test";
import { parseSseEvents } from "../app/assistant/sse.ts";

test("parses each complete event and returns the unfinished tail", () => {
  const buffer =
    'data: {"type": "delta", "text": "Hola "}\n\n' +
    'data: {"type": "tool_call", "name": "plan_new_sites", "arguments": "{}"}\n\n' +
    'data: {"type": "del';
  const { events, rest } = parseSseEvents(buffer);
  assert.deepEqual(events, [
    { type: "delta", text: "Hola " },
    { type: "tool_call", name: "plan_new_sites", arguments: "{}" },
  ]);
  assert.equal(rest, 'data: {"type": "del');
});

test("a tail completed in the next chunk is parsed once", () => {
  const first = parseSseEvents('data: {"type": "delta", "text": "a"}\n\ndata: {"type": "de');
  const second = parseSseEvents(first.rest + 'lta", "text": "b"}\n\n');
  assert.deepEqual(second.events, [{ type: "delta", text: "b" }]);
});

test("ignores lines that are not data fields", () => {
  const { events } = parseSseEvents(': keep-alive\n\nevent: x\ndata: {"type": "error", "message": "m"}\n\n');
  assert.deepEqual(events, [{ type: "error", message: "m" }]);
});
