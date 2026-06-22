import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryStore } from "./in-memory-store.js";
import { MeetagainService } from "./meetagain.service.js";

describe("MeetagainService", () => {
  it("registers a user and returns a bearer token-compatible session", () => {
    const service = new MeetagainService(new InMemoryStore());
    const session = service.register({ account: "new@example.com" });
    assert.equal(typeof session.token, "string");
    assert.equal(session.user.profile.nickname, "新用户");
  });

  it("keeps the default signal list compact while signal detail includes encounter locations", () => {
    const service = new MeetagainService(new InMemoryStore());
    const session = service.login({ account: "user-ada@meetagain.local" });
    const signals = service.listSignals(session.user.profile.id);
    assert.ok(signals.items.length >= 1);
    assert.equal(JSON.stringify(signals).includes("latitude"), false);
    assert.equal(JSON.stringify(signals).includes("longitude"), false);

    const detail = service.getSignal(session.user.profile.id, "user-lin");
    assert.ok(detail.encounters.length >= 1);
    assert.equal(detail.encounters[0]?.placeName, "静安寺地铁站 2 号口");
    assert.equal(typeof detail.encounters[0]?.meetingPoint.latitude, "number");
    assert.equal(typeof detail.encounters[0]?.meetingPoint.longitude, "number");
  });

  it("accumulates a signal after both users report a valid close encounter", () => {
    const service = new MeetagainService(new InMemoryStore());
    const adaSession = service.login({ account: "user-ada@meetagain.local" });
    const linSession = service.login({ account: "user-lin@meetagain.local" });

    service.recordLocation(adaSession.user.profile.id, {
      latitude: 31.230416,
      longitude: 121.473701,
      accuracyMeters: 8,
      occurredAt: "2026-06-17T12:00:00.000Z",
      dwellSeconds: 180,
      areaHash: "test-square",
      placeName: "人民广场换乘通道",
      addressHint: "上海市黄浦区人民广场站内"
    });
    const result = service.recordLocation(linSession.user.profile.id, {
      latitude: 31.230421,
      longitude: 121.473711,
      accuracyMeters: 8,
      occurredAt: "2026-06-17T12:00:00.000Z",
      dwellSeconds: 180,
      areaHash: "test-square",
      placeName: "人民广场换乘通道",
      addressHint: "上海市黄浦区人民广场站内"
    });

    assert.deepEqual(result.accumulated, [{ userId: adaSession.user.profile.id, signalCount: 11 }]);
    const detail = service.getSignal(adaSession.user.profile.id, linSession.user.profile.id);
    assert.equal(detail.encounters[0]?.placeName, "人民广场换乘通道");
    assert.equal(detail.encounters[0]?.distanceMeters, 1.1);
  });
});
