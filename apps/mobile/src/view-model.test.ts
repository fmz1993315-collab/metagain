import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSignalList, formatSignalTime, summarizeSignals } from "./view-model.js";

describe("mobile view model", () => {
  it("shows only users above the current signal list threshold", () => {
    const items = buildSignalList("user-ada");
    assert.equal(items.length, 2);
    assert.ok(items.every((item) => item.signalCount >= 5));
  });

  it("sorts signal list by strongest signal first", () => {
    const items = buildSignalList("user-ada");
    assert.equal(items[0]?.user.id, "user-lin");
    assert.equal(items[0]?.signalCount, 10);
  });

  it("summarizes visible and greeting-ready counts", () => {
    const summary = summarizeSignals(buildSignalList("user-ada"), 10);
    assert.deepEqual(summary, {
      strongCount: 2,
      greetingReadyCount: 1,
      visibleCount: 2
    });
  });

  it("formats signal dates without exposing exact time or place", () => {
    assert.equal(formatSignalTime("2026-06-17T06:00:00.000Z"), "6月17日");
  });
});
