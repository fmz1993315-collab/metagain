import type {
  ChatMessage,
  ChatThread,
  GreetingItem,
  MatchableUser,
  Preference,
  PrivacySetting,
  SignalDetail,
  SignalListItem
} from "@meetagain/shared";
import { buildSignalList, getCurrentUser } from "./view-model.js";

declare global {
  interface Window {
    __MEETAGAIN_DATA_SOURCE?: "api" | "fixture";
  }
}

export interface MobileSession {
  token?: string;
  currentUser: MatchableUser;
  signals: SignalListItem[];
  source: "api" | "fixture";
}

export async function loadMobileSession(apiUrl = defaultApiUrl()): Promise<MobileSession> {
  try {
    const login = await postJson<{
      token: string;
      user: {
        profile: MatchableUser["profile"];
        preference: MatchableUser["preference"];
        privacy: MatchableUser["privacy"];
      };
    }>(`${apiUrl}/auth/login`, { account: "user-ada@meetagain.local" });

    const signals = await getJson<{ items: SignalListItem[] }>(`${apiUrl}/signals`, login.token);
    const session = {
      currentUser: {
        profile: login.user.profile,
        preference: login.user.preference,
        privacy: login.user.privacy
      },
      signals: signals.items,
      token: login.token,
      source: "api" as const
    };
    window.__MEETAGAIN_DATA_SOURCE = session.source;
    return session;
  } catch {
    const session = {
      currentUser: getCurrentUser(),
      signals: buildSignalList(),
      source: "fixture" as const
    };
    window.__MEETAGAIN_DATA_SOURCE = session.source;
    return session;
  }
}

export async function fetchSignalDetail(token: string, userId: string, apiUrl = defaultApiUrl()): Promise<SignalDetail> {
  return getJson<SignalDetail>(`${apiUrl}/signals/${userId}`, token);
}

export async function sendGreeting(token: string, receiverId: string, message: string, apiUrl = defaultApiUrl()) {
  return postJson(`${apiUrl}/greetings`, { receiverId, message }, token);
}

export async function fetchGreetings(token: string, apiUrl = defaultApiUrl()): Promise<GreetingItem[]> {
  const response = await getJson<{ items: GreetingItem[] }>(`${apiUrl}/greetings`, token);
  return response.items;
}

export async function acceptGreeting(token: string, greetingId: string, apiUrl = defaultApiUrl()): Promise<ChatThread> {
  return postJson<ChatThread>(`${apiUrl}/greetings/${greetingId}/accept`, {}, token);
}

export async function fetchChats(token: string, apiUrl = defaultApiUrl()): Promise<ChatThread[]> {
  const response = await getJson<{ items: ChatThread[] }>(`${apiUrl}/chats`, token);
  return response.items;
}

export async function fetchMessages(token: string, threadId: string, apiUrl = defaultApiUrl()): Promise<ChatMessage[]> {
  const response = await getJson<{ items: ChatMessage[] }>(`${apiUrl}/chats/${threadId}/messages`, token);
  return response.items;
}

export async function sendChatMessage(token: string, threadId: string, body: string, apiUrl = defaultApiUrl()): Promise<ChatMessage> {
  return postJson<ChatMessage>(`${apiUrl}/chats/${threadId}/messages`, { body }, token);
}

export async function addProfilePhoto(token: string, url: string, apiUrl = defaultApiUrl()) {
  return postJson<{ url: string }>(`${apiUrl}/me/photos`, { url }, token);
}

export async function updatePreference(token: string, patch: Partial<Preference>, apiUrl = defaultApiUrl()) {
  return patchJson<Preference>(`${apiUrl}/me/preferences`, patch, token);
}

export async function updatePrivacy(token: string, patch: Partial<PrivacySetting>, apiUrl = defaultApiUrl()) {
  return patchJson<PrivacySetting>(`${apiUrl}/me/privacy`, patch, token);
}

function defaultApiUrl(): string {
  return import.meta.env.VITE_API_URL || "http://127.0.0.1:4000";
}

async function postJson<T>(url: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  });
  return parseResponse<T>(response);
}

async function patchJson<T>(url: string, body: unknown, token: string): Promise<T> {
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body)
  });
  return parseResponse<T>(response);
}

async function getJson<T>(url: string, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${token}`
    }
  });
  return parseResponse<T>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as T;
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return payload;
}
