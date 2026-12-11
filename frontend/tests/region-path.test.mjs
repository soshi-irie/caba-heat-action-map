import assert from "node:assert/strict";
import test from "node:test";
import { regionPath } from "../app/utils/regionPath.ts";

test("profile paths keep radio codes intact, leading zeros included", () => {
  assert.equal(regionPath({ kind: "comuna", id: 8 }), "/region/comuna/8");
  assert.equal(regionPath({ kind: "radio", id: "020070101" }), "/region/radio/020070101");
});
