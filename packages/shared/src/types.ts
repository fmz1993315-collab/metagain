export type Gender = "woman" | "man" | "non_binary";

export type SexualOrientation =
  | "straight"
  | "gay"
  | "lesbian"
  | "bisexual"
  | "queer";

export type GreetingStatus = "pending" | "accepted" | "ignored" | "blocked";

export interface AgeRange {
  min: number;
  max: number;
}

export interface PublicProfile {
  id: string;
  nickname: string;
  birthDate: string;
  gender: Gender;
  sexualOrientation: SexualOrientation;
  city: string;
  bio: string;
  photoUrls: string[];
}

export interface Preference {
  ageRange: AgeRange;
  interestedInGenders: Gender[];
  interestedInOrientations: SexualOrientation[];
  signalListMin: number;
  greetingMin: number;
}

export interface PrivacySetting {
  signalPaused: boolean;
  invisible: boolean;
  hideAge: boolean;
  hideOrientation: boolean;
  showContactAfterGreeting: boolean;
}

export interface MatchableUser {
  profile: PublicProfile;
  preference: Preference;
  privacy: PrivacySetting;
}

export interface LocationEvent {
  userId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  occurredAt: string;
  dwellSeconds: number;
  areaHash: string;
  placeName?: string;
  addressHint?: string;
  isHighFrequencyArea?: boolean;
}

export interface SignalPairState {
  count: number;
  lastAccumulatedAt?: string;
  lastAreaHash?: string;
  dailyCount: number;
  highFrequencyAreaLastAccumulatedAt?: string;
}

export interface SignalRules {
  distanceMeters: number;
  strictDistanceMeters: number;
  minDwellSeconds: number;
  maxAccuracyMeters: number;
  maxEventSkewSeconds: number;
  cooldownSeconds: number;
  areaSessionCooldownSeconds: number;
  highFrequencyCooldownSeconds: number;
  dailyPairLimit: number;
  minSignalListThreshold: number;
  defaultSignalListThreshold: number;
  minGreetingThreshold: number;
  defaultGreetingThreshold: number;
}

export interface SignalDecision {
  allowed: boolean;
  reasons: string[];
  distanceMeters: number;
}

export interface SignalListItem {
  user: PublicProfile;
  signalCount: number;
  canGreet: boolean;
  lastSignalAt?: string;
}

export interface EncounterPoint {
  latitude: number;
  longitude: number;
}

export interface SignalEncounter {
  id: string;
  pairKey: string;
  occurredAt: string;
  placeName: string;
  addressHint: string;
  meetingPoint: EncounterPoint;
  myPoint: EncounterPoint;
  theirPoint: EncounterPoint;
  distanceMeters: number;
  dwellMinutes: number;
  signalAdded: number;
}

export interface SignalDetail {
  user: PublicProfile;
  signalCount: number;
  canGreet: boolean;
  lastSignalAt?: string;
  encounters: SignalEncounter[];
}

export interface GreetingItem {
  id: string;
  direction: "incoming" | "outgoing";
  user: PublicProfile;
  signalCount: number;
  message: string;
  status: GreetingStatus;
  createdAt: string;
  expiresAt: string;
  canAccept: boolean;
  chatThreadId?: string;
}

export interface ChatThread {
  id: string;
  user: PublicProfile;
  signalCount: number;
  createdAt: string;
  lastMessageAt?: string;
  lastMessagePreview: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  receiverId: string;
  body: string;
  createdAt: string;
}
