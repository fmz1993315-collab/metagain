import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { defaultSignalRules, type LocationEvent, type Preference, type PrivacySetting, type PublicProfile } from "@meetagain/shared";
import { InMemoryStore } from "./in-memory-store.js";

@Injectable()
export class MeetagainService {
  constructor(@Inject(InMemoryStore) private readonly store: InMemoryStore) {}

  health() {
    return this.store.health();
  }

  register(body: Record<string, unknown>) {
    const account = requiredString(body.account, "account");
    return this.store.register(account, body.profile as Partial<PublicProfile> | undefined);
  }

  login(body: Record<string, unknown>) {
    const account = requiredString(body.account, "account");
    return this.store.login(account);
  }

  getMe(userId: string) {
    return this.store.getMe(userId);
  }

  updateProfile(userId: string, body: Record<string, unknown>) {
    return this.store.updateProfile(userId, body as Partial<PublicProfile>);
  }

  addPhoto(userId: string, body: Record<string, unknown>) {
    const url = requiredString(body.url, "url");
    return this.store.addPhoto(userId, url);
  }

  updatePreference(userId: string, body: Record<string, unknown>) {
    const patch = body as Partial<Preference>;
    if (patch.signalListMin !== undefined && patch.signalListMin < defaultSignalRules.minSignalListThreshold) {
      throw new BadRequestException("signalListMin cannot be lower than 3.");
    }
    if (patch.greetingMin !== undefined && patch.greetingMin < defaultSignalRules.minGreetingThreshold) {
      throw new BadRequestException("greetingMin cannot be lower than 5.");
    }
    return this.store.updatePreference(userId, patch);
  }

  updatePrivacy(userId: string, body: Record<string, unknown>) {
    return this.store.updatePrivacy(userId, body as Partial<PrivacySetting>);
  }

  recordLocation(userId: string, body: Record<string, unknown>) {
    const now = new Date().toISOString();
    const latitude = requiredNumber(body.latitude, "latitude");
    const longitude = requiredNumber(body.longitude, "longitude");
    const event: Omit<LocationEvent, "userId"> = {
      latitude,
      longitude,
      accuracyMeters: numberOr(body.accuracyMeters, 10),
      occurredAt: typeof body.occurredAt === "string" ? body.occurredAt : now,
      dwellSeconds: numberOr(body.dwellSeconds, defaultSignalRules.minDwellSeconds),
      areaHash: typeof body.areaHash === "string" ? body.areaHash : approximateAreaHash(latitude, longitude),
      ...(typeof body.placeName === "string" ? { placeName: body.placeName } : {}),
      ...(typeof body.addressHint === "string" ? { addressHint: body.addressHint } : {}),
      isHighFrequencyArea: body.isHighFrequencyArea === true
    };
    return {
      accumulated: this.store.recordLocation(userId, event)
    };
  }

  listSignals(userId: string) {
    return {
      items: this.store.listSignals(userId)
    };
  }

  getSignal(userId: string, otherUserId: string) {
    return this.store.getSignal(userId, otherUserId);
  }

  getSignalEncounters(userId: string, otherUserId: string) {
    return {
      items: this.store.getSignalEncounters(userId, otherUserId)
    };
  }

  createGreeting(userId: string, body: Record<string, unknown>) {
    return this.store.createGreeting(
      userId,
      requiredString(body.receiverId, "receiverId"),
      requiredString(body.message, "message")
    );
  }

  listGreetings(userId: string) {
    return {
      items: this.store.listGreetings(userId)
    };
  }

  acceptGreeting(userId: string, greetingId: string) {
    return this.store.acceptGreeting(userId, greetingId);
  }

  listChats(userId: string) {
    return {
      items: this.store.listChatThreads(userId)
    };
  }

  listChatMessages(userId: string, threadId: string) {
    return {
      items: this.store.listChatMessages(userId, threadId)
    };
  }

  sendChatMessage(userId: string, threadId: string, body: Record<string, unknown>) {
    const message = requiredString(body.body, "body");
    if (message.length > 300) {
      throw new BadRequestException("body cannot be longer than 300 characters.");
    }
    return this.store.sendChatMessage(userId, threadId, message);
  }

  createBlock(userId: string, body: Record<string, unknown>) {
    const blockedUserId = typeof body.blockedUserId === "string" ? body.blockedUserId : undefined;
    const contactHash = typeof body.contactHash === "string" ? body.contactHash : undefined;
    if (!blockedUserId && !contactHash) {
      throw new BadRequestException("blockedUserId or contactHash is required.");
    }
    return this.store.createBlock(userId, {
      ...(blockedUserId ? { blockedUserId } : {}),
      ...(contactHash ? { contactHash } : {})
    });
  }

  createReport(userId: string, body: Record<string, unknown>) {
    return this.store.createReport(userId, {
      reportedUserId: requiredString(body.reportedUserId, "reportedUserId"),
      reason: requiredString(body.reason, "reason"),
      ...(typeof body.detail === "string" ? { detail: body.detail } : {})
    });
  }

  requireUserId(authorization: string | undefined) {
    return this.store.requireUserId(authorization);
  }
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new BadRequestException(`${field} is required.`);
  }
  return value.trim();
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new BadRequestException(`${field} must be a finite number.`);
  }
  return value;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function approximateAreaHash(latitude: number, longitude: number): string {
  return `${latitude.toFixed(3)}:${longitude.toFixed(3)}`;
}
