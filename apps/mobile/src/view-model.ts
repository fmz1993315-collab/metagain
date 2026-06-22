import {
  canGreet,
  demoChatMessages,
  demoChatThreads,
  demoGreetings,
  demoSignalEncounters,
  demoSignalPairs,
  demoUsers,
  type ChatMessage,
  type ChatThread,
  type GreetingItem,
  type MatchableUser,
  type SignalDetail,
  type SignalListItem
} from "@meetagain/shared";

export type AppTab = "signals" | "messages" | "profile" | "privacy";

export interface SignalSummary {
  strongCount: number;
  greetingReadyCount: number;
  visibleCount: number;
}

export function getCurrentUser(): MatchableUser {
  return demoUsers[0]!;
}

export function buildSignalList(userId = getCurrentUser().profile.id): SignalListItem[] {
  const current = demoUsers.find((user) => user.profile.id === userId) ?? getCurrentUser();
  return Object.entries(demoSignalPairs)
    .map(([key, pair]) => {
      const ids = key.split(":");
      const otherId = ids[0] === userId ? ids[1] : ids[1] === userId ? ids[0] : undefined;
      const other = demoUsers.find((user) => user.profile.id === otherId);
      if (!other || pair.count < current.preference.signalListMin) {
        return undefined;
      }
      return {
        user: other.profile,
        signalCount: pair.count,
        canGreet: canGreet(pair.count, current.preference),
        ...(pair.lastAccumulatedAt ? { lastSignalAt: pair.lastAccumulatedAt } : {})
      } satisfies SignalListItem;
    })
    .filter((item): item is SignalListItem => Boolean(item))
    .sort((a, b) => {
      if (b.signalCount !== a.signalCount) {
        return b.signalCount - a.signalCount;
      }
      return (b.lastSignalAt ?? "").localeCompare(a.lastSignalAt ?? "");
    });
}

export function buildSignalDetail(userId: string, otherUserId: string): SignalDetail {
  const current = demoUsers.find((user) => user.profile.id === userId) ?? getCurrentUser();
  const other = demoUsers.find((user) => user.profile.id === otherUserId) ?? demoUsers[1]!;
  const key = [userId, otherUserId].sort().join(":");
  const pair = demoSignalPairs[key] ?? { count: 0, dailyCount: 0 };
  return {
    user: other.profile,
    signalCount: pair.count,
    canGreet: canGreet(pair.count, current.preference),
    ...(pair.lastAccumulatedAt ? { lastSignalAt: pair.lastAccumulatedAt } : {}),
    encounters: demoSignalEncounters[key] ?? []
  };
}

export function summarizeSignals(items: SignalListItem[], greetingMin = getCurrentUser().preference.greetingMin): SignalSummary {
  return {
    strongCount: items.filter((item) => item.signalCount >= 5).length,
    greetingReadyCount: items.filter((item) => item.signalCount >= greetingMin).length,
    visibleCount: items.length
  };
}

export function buildGreetingList(): GreetingItem[] {
  return demoGreetings.map((greeting) => ({ ...greeting }));
}

export function buildChatThreads(): ChatThread[] {
  return demoChatThreads.map((thread) => ({ ...thread }));
}

export function buildChatMessages(threadId: string): ChatMessage[] {
  return (demoChatMessages[threadId] ?? []).map((message) => ({ ...message }));
}

export function formatSignalTime(value: string | undefined): string {
  if (!value) {
    return "尚未记录";
  }
  const date = new Date(value);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}
