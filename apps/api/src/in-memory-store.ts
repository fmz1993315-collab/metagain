import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  canGreet,
  demoChatMessages,
  demoChatThreads,
  demoGreetings,
  demoSignalEncounters,
  demoSignalPairs,
  demoUsers,
  defaultSignalRules,
  shouldAccumulateSignal,
  type ChatMessage,
  type ChatThread,
  type EncounterPoint,
  type GreetingItem,
  type GreetingStatus,
  type LocationEvent,
  type MatchableUser,
  type Preference,
  type PrivacySetting,
  type PublicProfile,
  type SignalDetail,
  type SignalEncounter,
  type SignalListItem,
  type SignalPairState
} from "@meetagain/shared";

interface UserRecord {
  id: string;
  accountHash: string;
  status: "active" | "suspended" | "deleted";
  createdAt: string;
}

interface StoredPhoto {
  id: string;
  userId: string;
  url: string;
  sortOrder: number;
  isPrimary: boolean;
  reviewStatus: "pending" | "approved" | "rejected";
}

interface GreetingRecord {
  id: string;
  senderId: string;
  receiverId: string;
  message: string;
  status: GreetingStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt?: string;
  chatThreadId?: string;
}

interface ChatThreadRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  pairKey: string;
  createdAt: string;
}

interface ChatMessageRecord {
  id: string;
  threadId: string;
  senderId: string;
  receiverId: string;
  body: string;
  createdAt: string;
}

interface BlockRuleRecord {
  id: string;
  ownerId: string;
  blockedUserId?: string;
  contactHash?: string;
  blockType: "manual_user" | "contact_hash";
  createdAt: string;
}

interface ReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  reason: string;
  detail?: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  createdAt: string;
}

interface StoredSignalEncounter {
  id: string;
  pairKey: string;
  occurredAt: string;
  placeName: string;
  addressHint: string;
  meetingPoint: EncounterPoint;
  userLowPoint: EncounterPoint;
  userHighPoint: EncounterPoint;
  distanceMeters: number;
  dwellMinutes: number;
  signalAdded: number;
}

export interface AccumulatedSignal {
  userId: string;
  signalCount: number;
}

@Injectable()
export class InMemoryStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly accountIndex = new Map<string, string>();
  private readonly profiles = new Map<string, PublicProfile>();
  private readonly preferences = new Map<string, Preference>();
  private readonly privacies = new Map<string, PrivacySetting>();
  private readonly photos = new Map<string, StoredPhoto[]>();
  private readonly locations = new Map<string, LocationEvent>();
  private readonly signalPairs = new Map<string, SignalPairState>();
  private readonly signalEncounters = new Map<string, StoredSignalEncounter[]>();
  private readonly greetings = new Map<string, GreetingRecord>();
  private readonly chatThreads = new Map<string, ChatThreadRecord>();
  private readonly chatThreadByPair = new Map<string, string>();
  private readonly chatMessages = new Map<string, ChatMessageRecord[]>();
  private readonly blocks = new Map<string, BlockRuleRecord>();
  private readonly reports = new Map<string, ReportRecord>();
  private readonly jwtSecret = process.env.JWT_SECRET ?? "meetagain-local-dev-secret";

  constructor() {
    this.seed();
  }

  health() {
    return {
      ok: true,
      service: "meetagain-api",
      storage: "memory",
      time: new Date().toISOString()
    };
  }

  register(account: string, profile?: Partial<PublicProfile>) {
    const accountHash = this.hash(account);
    const existingId = this.accountIndex.get(accountHash);
    if (existingId) {
      return this.session(existingId);
    }

    const id = `user-${randomUUID()}`;
    const now = new Date().toISOString();
    this.users.set(id, {
      id,
      accountHash,
      status: "active",
      createdAt: now
    });
    this.accountIndex.set(accountHash, id);
    this.profiles.set(id, {
      id,
      nickname: profile?.nickname ?? "新用户",
      birthDate: profile?.birthDate ?? "1998-01-01",
      gender: profile?.gender ?? "woman",
      sexualOrientation: profile?.sexualOrientation ?? "bisexual",
      city: profile?.city ?? "Shanghai",
      bio: profile?.bio ?? "",
      photoUrls: profile?.photoUrls ?? []
    });
    this.preferences.set(id, {
      ageRange: { min: 24, max: 36 },
      interestedInGenders: ["man", "woman", "non_binary"],
      interestedInOrientations: ["straight", "bisexual", "queer"],
      signalListMin: defaultSignalRules.defaultSignalListThreshold,
      greetingMin: defaultSignalRules.defaultGreetingThreshold
    });
    this.privacies.set(id, {
      signalPaused: false,
      invisible: false,
      hideAge: false,
      hideOrientation: true,
      showContactAfterGreeting: false
    });
    this.photos.set(id, []);
    return this.session(id);
  }

  login(account: string) {
    const id = this.accountIndex.get(this.hash(account));
    if (!id) {
      throw new UnauthorizedException("Account is not registered.");
    }
    return this.session(id);
  }

  requireUserId(authorization: string | undefined): string {
    const token = authorization?.replace(/^Bearer\s+/i, "");
    if (!token) {
      throw new UnauthorizedException("Missing bearer token.");
    }
    const userId = this.verifyToken(token);
    if (!this.users.has(userId)) {
      throw new UnauthorizedException("Unknown user.");
    }
    return userId;
  }

  getMe(userId: string) {
    return {
      user: this.users.get(userId),
      profile: this.requireProfile(userId),
      preference: this.requirePreference(userId),
      privacy: this.requirePrivacy(userId),
      photos: this.photos.get(userId) ?? []
    };
  }

  updateProfile(userId: string, patch: Partial<PublicProfile>) {
    const current = this.requireProfile(userId);
    const next = {
      ...current,
      ...patch,
      id: userId,
      photoUrls: patch.photoUrls ?? current.photoUrls
    };
    this.profiles.set(userId, next);
    return next;
  }

  addPhoto(userId: string, url: string) {
    const list = this.photos.get(userId) ?? [];
    if (list.length >= 10) {
      throw new Error("A profile can have at most 10 photos.");
    }
    const photo: StoredPhoto = {
      id: randomUUID(),
      userId,
      url,
      sortOrder: list.length + 1,
      isPrimary: list.length === 0,
      reviewStatus: "approved"
    };
    this.photos.set(userId, [...list, photo]);
    this.syncProfilePhotos(userId);
    return photo;
  }

  updatePreference(userId: string, patch: Partial<Preference>) {
    const current = this.requirePreference(userId);
    const next = {
      ...current,
      ...patch,
      signalListMin: Math.max(
        patch.signalListMin ?? current.signalListMin,
        defaultSignalRules.minSignalListThreshold
      ),
      greetingMin: Math.max(
        patch.greetingMin ?? current.greetingMin,
        defaultSignalRules.minGreetingThreshold
      )
    };
    this.preferences.set(userId, next);
    return next;
  }

  updatePrivacy(userId: string, patch: Partial<PrivacySetting>) {
    const current = this.requirePrivacy(userId);
    const next = { ...current, ...patch };
    this.privacies.set(userId, next);
    return next;
  }

  recordLocation(userId: string, event: Omit<LocationEvent, "userId">): AccumulatedSignal[] {
    const fullEvent: LocationEvent = {
      ...event,
      userId
    };
    this.locations.set(userId, fullEvent);

    const accumulated: AccumulatedSignal[] = [];
    const currentUser = this.requireMatchableUser(userId);
    for (const [otherUserId, otherEvent] of this.locations.entries()) {
      if (otherUserId === userId) {
        continue;
      }
      const otherUser = this.requireMatchableUser(otherUserId);
      const key = pairKey(userId, otherUserId);
      const pair = this.signalPairs.get(key) ?? { count: 0, dailyCount: 0 };
      const decision = shouldAccumulateSignal({
        userA: currentUser,
        eventA: fullEvent,
        userB: otherUser,
        eventB: otherEvent,
        pair,
        blocked: this.isBlocked(userId, otherUserId),
        now: new Date(event.occurredAt)
      });

      if (!decision.allowed) {
        continue;
      }

      const nextPair = this.incrementPair(pair, fullEvent);
      this.signalPairs.set(key, nextPair);
      this.addEncounter(key, userId, fullEvent, otherUserId, otherEvent, decision.distanceMeters);
      accumulated.push({
        userId: otherUserId,
        signalCount: nextPair.count
      });
    }

    return accumulated;
  }

  listSignals(userId: string): SignalListItem[] {
    const preference = this.requirePreference(userId);
    const rows: SignalListItem[] = [];
    for (const [key, pair] of this.signalPairs.entries()) {
      const ids = key.split(":");
      const otherUserId = ids[0] === userId ? ids[1] : ids[1] === userId ? ids[0] : undefined;
      if (!otherUserId || pair.count < preference.signalListMin || this.isBlocked(userId, otherUserId)) {
        continue;
      }
      rows.push({
        user: this.requireProfile(otherUserId),
        signalCount: pair.count,
        canGreet: canGreet(pair.count, preference),
        ...(pair.lastAccumulatedAt ? { lastSignalAt: pair.lastAccumulatedAt } : {})
      });
    }

    return rows.sort((a, b) => {
      if (b.signalCount !== a.signalCount) {
        return b.signalCount - a.signalCount;
      }
      return (b.lastSignalAt ?? "").localeCompare(a.lastSignalAt ?? "");
    });
  }

  getSignal(userId: string, otherUserId: string): SignalDetail {
    const pair = this.signalPairs.get(pairKey(userId, otherUserId));
    return {
      user: this.requireProfile(otherUserId),
      signalCount: pair?.count ?? 0,
      canGreet: canGreet(pair?.count ?? 0, this.requirePreference(userId)),
      ...(pair?.lastAccumulatedAt ? { lastSignalAt: pair.lastAccumulatedAt } : {}),
      encounters: this.getSignalEncounters(userId, otherUserId)
    };
  }

  getSignalEncounters(userId: string, otherUserId: string): SignalEncounter[] {
    const key = pairKey(userId, otherUserId);
    const stored = this.signalEncounters.get(key) ?? [];
    const [lowUserId, highUserId] = sortedPair(userId, otherUserId);
    return stored
      .slice()
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((encounter) => {
        const viewerIsLow = userId === lowUserId;
        return {
          id: encounter.id,
          pairKey: encounter.pairKey,
          occurredAt: encounter.occurredAt,
          placeName: encounter.placeName,
          addressHint: encounter.addressHint,
          meetingPoint: encounter.meetingPoint,
          myPoint: viewerIsLow ? encounter.userLowPoint : encounter.userHighPoint,
          theirPoint: viewerIsLow ? encounter.userHighPoint : encounter.userLowPoint,
          distanceMeters: encounter.distanceMeters,
          dwellMinutes: encounter.dwellMinutes,
          signalAdded: encounter.signalAdded
        };
      });
  }

  createGreeting(senderId: string, receiverId: string, message: string) {
    const pair = this.signalPairs.get(pairKey(senderId, receiverId));
    const signalCount = pair?.count ?? 0;
    const senderPreference = this.requirePreference(senderId);
    const receiverPreference = this.requirePreference(receiverId);
    const threshold = Math.max(senderPreference.greetingMin, receiverPreference.greetingMin);
    if (signalCount < threshold) {
      throw new Error(`Greeting requires at least ${threshold} signals.`);
    }
    if (this.isBlocked(senderId, receiverId)) {
      throw new Error("Users are blocked.");
    }
    const existingThread = this.findChatThread(senderId, receiverId);
    if (existingThread) {
      const now = new Date().toISOString();
      return {
        id: randomUUID(),
        senderId,
        receiverId,
        message: message.slice(0, 120),
        status: "accepted" as const,
        createdAt: now,
        expiresAt: now,
        respondedAt: now,
        chatThreadId: existingThread.id
      };
    }

    const oppositePending = Array.from(this.greetings.values()).find(
      (greeting) =>
        greeting.senderId === receiverId &&
        greeting.receiverId === senderId &&
        greeting.status === "pending"
    );
    if (oppositePending) {
      const thread = this.ensureChatThread(senderId, receiverId);
      const now = new Date().toISOString();
      const acceptedOpposite = {
        ...oppositePending,
        status: "accepted" as const,
        respondedAt: now,
        chatThreadId: thread.id
      };
      this.greetings.set(oppositePending.id, acceptedOpposite);
      const greeting: GreetingRecord = {
        id: randomUUID(),
        senderId,
        receiverId,
        message: message.slice(0, 120),
        status: "accepted",
        createdAt: now,
        expiresAt: now,
        respondedAt: now,
        chatThreadId: thread.id
      };
      this.greetings.set(greeting.id, greeting);
      this.createChatMessage(thread.id, oppositePending.senderId, oppositePending.receiverId, oppositePending.message);
      this.createChatMessage(thread.id, senderId, receiverId, message);
      return greeting;
    }

    const existingPending = Array.from(this.greetings.values()).find(
      (greeting) =>
        greeting.senderId === senderId &&
        greeting.receiverId === receiverId &&
        greeting.status === "pending"
    );
    if (existingPending) {
      return existingPending;
    }

    const now = new Date();
    const greeting: GreetingRecord = {
      id: randomUUID(),
      senderId,
      receiverId,
      message: message.slice(0, 120),
      status: "pending",
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
    };
    this.greetings.set(greeting.id, greeting);
    return greeting;
  }

  listGreetings(userId: string): GreetingItem[] {
    return Array.from(this.greetings.values())
      .filter((greeting) => greeting.status === "pending" && (greeting.senderId === userId || greeting.receiverId === userId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((greeting) => {
        const otherUserId = greeting.senderId === userId ? greeting.receiverId : greeting.senderId;
        const pair = this.signalPairs.get(pairKey(userId, otherUserId));
        return {
          id: greeting.id,
          direction: greeting.receiverId === userId ? "incoming" : "outgoing",
          user: this.requireProfile(otherUserId),
          signalCount: pair?.count ?? 0,
          message: greeting.message,
          status: greeting.status,
          createdAt: greeting.createdAt,
          expiresAt: greeting.expiresAt,
          canAccept: greeting.receiverId === userId,
          ...(greeting.chatThreadId ? { chatThreadId: greeting.chatThreadId } : {})
        };
      });
  }

  acceptGreeting(userId: string, greetingId: string): ChatThread {
    const greeting = this.greetings.get(greetingId);
    if (!greeting || greeting.receiverId !== userId) {
      throw new Error("Greeting not found.");
    }
    if (greeting.status === "accepted" && greeting.chatThreadId) {
      return this.toChatThread(this.requireChatMembership(userId, greeting.chatThreadId), userId);
    }
    if (greeting.status !== "pending") {
      throw new Error("Greeting is no longer pending.");
    }
    const thread = this.ensureChatThread(greeting.senderId, greeting.receiverId);
    const next = {
      ...greeting,
      status: "accepted" as const,
      respondedAt: new Date().toISOString(),
      chatThreadId: thread.id
    };
    this.greetings.set(greetingId, next);
    this.createChatMessage(thread.id, greeting.senderId, greeting.receiverId, greeting.message);
    return this.toChatThread(thread, userId);
  }

  listChatThreads(userId: string): ChatThread[] {
    return Array.from(this.chatThreads.values())
      .filter((thread) => thread.userLowId === userId || thread.userHighId === userId)
      .map((thread) => this.toChatThread(thread, userId))
      .sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
  }

  listChatMessages(userId: string, threadId: string): ChatMessage[] {
    this.requireChatMembership(userId, threadId);
    return (this.chatMessages.get(threadId) ?? [])
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((message) => ({ ...message }));
  }

  sendChatMessage(userId: string, threadId: string, body: string): ChatMessage {
    const thread = this.requireChatMembership(userId, threadId);
    const receiverId = thread.userLowId === userId ? thread.userHighId : thread.userLowId;
    const message = this.createChatMessage(threadId, userId, receiverId, body);
    return { ...message };
  }

  createBlock(ownerId: string, input: { blockedUserId?: string; contactHash?: string }) {
    const blockType = input.blockedUserId ? "manual_user" : "contact_hash";
    const block: BlockRuleRecord = {
      id: randomUUID(),
      ownerId,
      blockType,
      createdAt: new Date().toISOString(),
      ...(input.blockedUserId ? { blockedUserId: input.blockedUserId } : {}),
      ...(input.contactHash ? { contactHash: input.contactHash } : {})
    };
    this.blocks.set(block.id, block);
    return block;
  }

  createReport(reporterId: string, input: { reportedUserId: string; reason: string; detail?: string }) {
    const report: ReportRecord = {
      id: randomUUID(),
      reporterId,
      reportedUserId: input.reportedUserId,
      reason: input.reason,
      ...(input.detail ? { detail: input.detail } : {}),
      status: "open",
      createdAt: new Date().toISOString()
    };
    this.reports.set(report.id, report);
    return report;
  }

  private seed() {
    for (const user of demoUsers) {
      const account = `${user.profile.id}@meetagain.local`;
      const accountHash = this.hash(account);
      this.users.set(user.profile.id, {
        id: user.profile.id,
        accountHash,
        status: "active",
        createdAt: "2026-06-17T00:00:00.000Z"
      });
      this.accountIndex.set(accountHash, user.profile.id);
      this.profiles.set(user.profile.id, user.profile);
      this.preferences.set(user.profile.id, user.preference);
      this.privacies.set(user.profile.id, user.privacy);
      this.photos.set(
        user.profile.id,
        user.profile.photoUrls.map((url, index) => ({
          id: randomUUID(),
          userId: user.profile.id,
          url,
          sortOrder: index + 1,
          isPrimary: index === 0,
          reviewStatus: "approved"
        }))
      );
    }
    for (const [key, pair] of Object.entries(demoSignalPairs)) {
      this.signalPairs.set(key, pair);
    }
    for (const [key, encounters] of Object.entries(demoSignalEncounters)) {
      this.signalEncounters.set(
        key,
        encounters.map((encounter) => ({
          id: encounter.id,
          pairKey: key,
          occurredAt: encounter.occurredAt,
          placeName: encounter.placeName,
          addressHint: encounter.addressHint,
          meetingPoint: encounter.meetingPoint,
          userLowPoint: encounter.myPoint,
          userHighPoint: encounter.theirPoint,
          distanceMeters: encounter.distanceMeters,
          dwellMinutes: encounter.dwellMinutes,
          signalAdded: encounter.signalAdded
        }))
      );
    }
    for (const thread of demoChatThreads) {
      const otherUser = demoUsers.find((user) => user.profile.id === thread.user.id);
      if (!otherUser) {
        continue;
      }
      const key = pairKey("user-ada", otherUser.profile.id);
      const [userLowId, userHighId] = sortedPair("user-ada", otherUser.profile.id);
      const record: ChatThreadRecord = {
        id: thread.id,
        userLowId,
        userHighId,
        pairKey: key,
        createdAt: thread.createdAt
      };
      this.chatThreads.set(record.id, record);
      this.chatThreadByPair.set(key, record.id);
    }
    for (const [threadId, messages] of Object.entries(demoChatMessages)) {
      this.chatMessages.set(
        threadId,
        messages.map((message) => ({ ...message }))
      );
    }
    for (const greeting of demoGreetings) {
      const senderId = greeting.direction === "incoming" ? greeting.user.id : "user-ada";
      const receiverId = greeting.direction === "incoming" ? "user-ada" : greeting.user.id;
      this.greetings.set(greeting.id, {
        id: greeting.id,
        senderId,
        receiverId,
        message: greeting.message,
        status: greeting.status,
        createdAt: greeting.createdAt,
        expiresAt: greeting.expiresAt,
        ...(greeting.chatThreadId ? { chatThreadId: greeting.chatThreadId } : {})
      });
    }
  }

  private session(userId: string) {
    return {
      token: this.createToken(userId),
      user: this.getMe(userId)
    };
  }

  private requireProfile(userId: string): PublicProfile {
    const profile = this.profiles.get(userId);
    if (!profile) {
      throw new Error(`Profile not found: ${userId}`);
    }
    return profile;
  }

  private requirePreference(userId: string): Preference {
    const preference = this.preferences.get(userId);
    if (!preference) {
      throw new Error(`Preference not found: ${userId}`);
    }
    return preference;
  }

  private requirePrivacy(userId: string): PrivacySetting {
    const privacy = this.privacies.get(userId);
    if (!privacy) {
      throw new Error(`Privacy setting not found: ${userId}`);
    }
    return privacy;
  }

  private requireMatchableUser(userId: string): MatchableUser {
    return {
      profile: this.requireProfile(userId),
      preference: this.requirePreference(userId),
      privacy: this.requirePrivacy(userId)
    };
  }

  private syncProfilePhotos(userId: string) {
    const profile = this.requireProfile(userId);
    const photoUrls = (this.photos.get(userId) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((photo) => photo.url);
    this.profiles.set(userId, { ...profile, photoUrls });
  }

  private incrementPair(pair: SignalPairState, event: LocationEvent): SignalPairState {
    const occurred = new Date(event.occurredAt);
    const lastDate = pair.lastAccumulatedAt ? new Date(pair.lastAccumulatedAt).toISOString().slice(0, 10) : undefined;
    const currentDate = occurred.toISOString().slice(0, 10);
    const dailyCount = lastDate === currentDate ? pair.dailyCount + 1 : 1;
    return {
      count: pair.count + 1,
      dailyCount,
      lastAccumulatedAt: event.occurredAt,
      lastAreaHash: event.areaHash,
      ...(event.isHighFrequencyArea ? { highFrequencyAreaLastAccumulatedAt: event.occurredAt } : {})
    };
  }

  private addEncounter(
    key: string,
    userId: string,
    event: LocationEvent,
    otherUserId: string,
    otherEvent: LocationEvent,
    distanceMeters: number
  ) {
    const [lowUserId] = sortedPair(userId, otherUserId);
    const userPoint = toPoint(event);
    const otherPoint = toPoint(otherEvent);
    const encounter: StoredSignalEncounter = {
      id: `encounter-${randomUUID()}`,
      pairKey: key,
      occurredAt: event.occurredAt,
      placeName: event.placeName ?? otherEvent.placeName ?? readableArea(event.areaHash),
      addressHint: event.addressHint ?? otherEvent.addressHint ?? "历史相遇位置",
      meetingPoint: midpoint(userPoint, otherPoint),
      userLowPoint: userId === lowUserId ? userPoint : otherPoint,
      userHighPoint: userId === lowUserId ? otherPoint : userPoint,
      distanceMeters,
      dwellMinutes: Math.max(1, Math.round(Math.min(event.dwellSeconds, otherEvent.dwellSeconds) / 60)),
      signalAdded: 1
    };
    this.signalEncounters.set(key, [encounter, ...(this.signalEncounters.get(key) ?? [])]);
  }

  private findChatThread(a: string, b: string): ChatThreadRecord | undefined {
    const threadId = this.chatThreadByPair.get(pairKey(a, b));
    return threadId ? this.chatThreads.get(threadId) : undefined;
  }

  private ensureChatThread(a: string, b: string): ChatThreadRecord {
    const existing = this.findChatThread(a, b);
    if (existing) {
      return existing;
    }
    const key = pairKey(a, b);
    const [userLowId, userHighId] = sortedPair(a, b);
    const thread: ChatThreadRecord = {
      id: `thread-${randomUUID()}`,
      userLowId,
      userHighId,
      pairKey: key,
      createdAt: new Date().toISOString()
    };
    this.chatThreads.set(thread.id, thread);
    this.chatThreadByPair.set(key, thread.id);
    this.chatMessages.set(thread.id, []);
    return thread;
  }

  private toChatThread(thread: ChatThreadRecord, viewerId: string): ChatThread {
    const otherUserId = thread.userLowId === viewerId ? thread.userHighId : thread.userLowId;
    const messages = (this.chatMessages.get(thread.id) ?? []).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const lastMessage = messages[messages.length - 1];
    const pair = this.signalPairs.get(thread.pairKey);
    return {
      id: thread.id,
      user: this.requireProfile(otherUserId),
      signalCount: pair?.count ?? 0,
      createdAt: thread.createdAt,
      ...(lastMessage ? { lastMessageAt: lastMessage.createdAt } : {}),
      lastMessagePreview: lastMessage?.body ?? "会话已解锁，可以开始聊天",
      unreadCount: messages.filter((message) => message.receiverId === viewerId).length
    };
  }

  private requireChatMembership(userId: string, threadId: string): ChatThreadRecord {
    const thread = this.chatThreads.get(threadId);
    if (!thread || (thread.userLowId !== userId && thread.userHighId !== userId)) {
      throw new Error("Chat thread not found.");
    }
    return thread;
  }

  private createChatMessage(threadId: string, senderId: string, receiverId: string, body: string): ChatMessageRecord {
    const message: ChatMessageRecord = {
      id: `message-${randomUUID()}`,
      threadId,
      senderId,
      receiverId,
      body: body.trim().slice(0, 300),
      createdAt: new Date().toISOString()
    };
    this.chatMessages.set(threadId, [...(this.chatMessages.get(threadId) ?? []), message]);
    return message;
  }

  private isBlocked(a: string, b: string): boolean {
    for (const block of this.blocks.values()) {
      if (
        (block.ownerId === a && block.blockedUserId === b) ||
        (block.ownerId === b && block.blockedUserId === a)
      ) {
        return true;
      }
    }
    return false;
  }

  private hash(value: string): string {
    return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
  }

  private createToken(userId: string): string {
    const header = encode({ alg: "HS256", typ: "JWT" });
    const payload = encode({
      sub: userId,
      iat: Math.floor(Date.now() / 1000)
    });
    const signature = createHmac("sha256", this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    return `${header}.${payload}.${signature}`;
  }

  private verifyToken(token: string): string {
    const [header, payload, signature] = token.split(".");
    if (!header || !payload || !signature) {
      throw new UnauthorizedException("Malformed token.");
    }
    const expected = createHmac("sha256", this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    if (!safeEqual(signature, expected)) {
      throw new UnauthorizedException("Invalid token.");
    }
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: string };
    if (!parsed.sub) {
      throw new UnauthorizedException("Token is missing subject.");
    }
    return parsed.sub;
  }
}

function pairKey(a: string, b: string): string {
  return sortedPair(a, b).join(":");
}

function sortedPair(a: string, b: string): [string, string] {
  return [a, b].sort() as [string, string];
}

function toPoint(event: LocationEvent): EncounterPoint {
  return {
    latitude: event.latitude,
    longitude: event.longitude
  };
}

function midpoint(a: EncounterPoint, b: EncounterPoint): EncounterPoint {
  return {
    latitude: Number(((a.latitude + b.latitude) / 2).toFixed(6)),
    longitude: Number(((a.longitude + b.longitude) / 2).toFixed(6))
  };
}

function readableArea(areaHash: string): string {
  return areaHash
    .split(/[-_:]/)
    .filter(Boolean)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
