import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoUsers } from "./fixtures.js";
import {
  canGreet,
  defaultSignalRules,
  distanceMeters,
  isMutualPreferenceMatch,
  shouldAccumulateSignal
} from "./signal.js";
import type { LocationEvent, SignalPairState } from "./types.js";

const now = new Date("2026-06-17T09:00:00.000Z");
const ada = demoUsers[0]!;
const lin = demoUsers[1]!;

const baseEventA: LocationEvent = {
  userId: ada.profile.id,
  latitude: 31.230416,
  longitude: 121.473701,
  accuracyMeters: 8,
  occurredAt: now.toISOString(),
  dwellSeconds: 180,
  areaHash: "shanghai-people-square"
};

const baseEventB: LocationEvent = {
  userId: lin.profile.id,
  latitude: 31.230421,
  longitude: 121.473711,
  accuracyMeters: 8,
  occurredAt: now.toISOString(),
  dwellSeconds: 180,
  areaHash: "shanghai-people-square"
};

const emptyPair: SignalPairState = {
  count: 0,
  dailyCount: 0
};

describe("signal rules", () => {
  it("calculates close range distance under the default 10 meter threshold", () => {
    assert.ok(distanceMeters(baseEventA, baseEventB) < defaultSignalRules.distanceMeters);
  });

  it("requires mutual preference match", () => {
    assert.equal(isMutualPreferenceMatch(ada, lin, now), true);
  });

  it("allows a valid encounter to accumulate one signal", () => {
    const decision = shouldAccumulateSignal({
      userA: ada,
      eventA: baseEventA,
      userB: lin,
      eventB: baseEventB,
      pair: emptyPair,
      blocked: false,
      now
    });

    assert.equal(decision.allowed, true);
    assert.deepEqual(decision.reasons, []);
  });

  it("blocks repeated accumulation during the three hour cooldown", () => {
    const decision = shouldAccumulateSignal({
      userA: ada,
      eventA: baseEventA,
      userB: lin,
      eventB: baseEventB,
      pair: {
        count: 1,
        dailyCount: 1,
        lastAccumulatedAt: "2026-06-17T08:00:00.000Z"
      },
      blocked: false,
      now
    });

    assert.equal(decision.allowed, false);
    assert.ok(decision.reasons.includes("cooldown"));
  });

  it("blocks long same-area repeated accumulation", () => {
    const decision = shouldAccumulateSignal({
      userA: ada,
      eventA: baseEventA,
      userB: lin,
      eventB: baseEventB,
      pair: {
        count: 1,
        dailyCount: 1,
        lastAccumulatedAt: "2026-06-17T08:45:00.000Z",
        lastAreaHash: "shanghai-people-square"
      },
      blocked: false,
      now
    });

    assert.equal(decision.allowed, false);
    assert.ok(decision.reasons.includes("same_area_session"));
  });

  it("requires enough signal before greeting", () => {
    assert.equal(canGreet(9, ada.preference), false);
    assert.equal(canGreet(10, ada.preference), true);
  });

  it("never accumulates when blocked or paused", () => {
    const decision = shouldAccumulateSignal({
      userA: { ...ada, privacy: { ...ada.privacy, signalPaused: true } },
      eventA: baseEventA,
      userB: lin,
      eventB: baseEventB,
      pair: emptyPair,
      blocked: true,
      now
    });

    assert.equal(decision.allowed, false);
    assert.ok(decision.reasons.includes("signal_paused"));
    assert.ok(decision.reasons.includes("blocked"));
  });
});

