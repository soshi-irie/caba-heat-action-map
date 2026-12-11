import assert from "node:assert/strict";
import test from "node:test";
import { groupToolLog } from "../app/assistant/toolLog.ts";

test("repeated calls to one tool become one group with a count", () => {
  const log = [
    { name: "plan_new_sites", ok: true },
    { name: "plan_new_sites", ok: true },
    { name: "get_unmet_need", ok: true },
  ];
  assert.deepEqual(groupToolLog(log), [
    { name: "plan_new_sites", count: 2, failed: 0, arguments: [], results: [] },
    { name: "get_unmet_need", count: 1, failed: 0, arguments: [], results: [] },
  ]);
});

test("failed calls are counted separately and first-seen order is kept", () => {
  const log = [
    { name: "plan_new_sites", ok: false },
    { name: "get_tree_deficit", ok: true },
    { name: "plan_new_sites", ok: true },
  ];
  assert.deepEqual(groupToolLog(log), [
    { name: "plan_new_sites", count: 2, failed: 1, arguments: [], results: [] },
    { name: "get_tree_deficit", count: 1, failed: 0, arguments: [], results: [] },
  ]);
});

test("each group keeps the arguments and raw results of its calls, in order", () => {
  const log = [
    { name: "get_tree_deficit", ok: true, arguments: '{"comuna": 1}', result: { comuna: 1 } },
    { name: "get_tree_deficit", ok: true, arguments: '{"comuna": 2}', result: { comuna: 2 } },
  ];
  const [group] = groupToolLog(log);
  assert.deepEqual(group.arguments, ['{"comuna": 1}', '{"comuna": 2}']);
  assert.deepEqual(group.results, [{ comuna: 1 }, { comuna: 2 }]);
});

