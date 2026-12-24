import test from "node:test";
import assert from "node:assert/strict";
import { formatLastSeen } from "../src/lib/formatLastSeen.js";

test("handles missing and invalid timestamps", () => {
  assert.equal(formatLastSeen(null), "last seen recently");
  assert.equal(formatLastSeen("not-a-date"), "last seen recently");
});

test("formats recent timestamps", () => {
  assert.equal(formatLastSeen(new Date(Date.now() - 5_000)), "last seen just now");
  assert.equal(formatLastSeen(new Date(Date.now() - 30_000)), "last seen 30s ago");
});

test("formats minute and hour timestamps", () => {
  assert.equal(formatLastSeen(new Date(Date.now() - 60_000)), "last seen 1 min ago");
  assert.equal(formatLastSeen(new Date(Date.now() - 3_600_000)), "last seen 1 hour ago");
});
