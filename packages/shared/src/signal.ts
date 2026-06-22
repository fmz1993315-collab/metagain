import type {
  LocationEvent,
  MatchableUser,
  Preference,
  PublicProfile,
  SignalDecision,
  SignalPairState,
  SignalRules
} from "./types.js";

export const defaultSignalRules: SignalRules = {
  distanceMeters: 10,
  strictDistanceMeters: 5,
  minDwellSeconds: 120,
  maxAccuracyMeters: 30,
  maxEventSkewSeconds: 300,
  cooldownSeconds: 3 * 60 * 60,
  areaSessionCooldownSeconds: 30 * 60,
  highFrequencyCooldownSeconds: 7 * 24 * 60 * 60,
  dailyPairLimit: 2,
  minSignalListThreshold: 3,
  defaultSignalListThreshold: 5,
  minGreetingThreshold: 5,
  defaultGreetingThreshold: 10
};

const earthRadiusMeters = 6_371_000;

export function calculateAge(birthDate: string, now = new Date()): number {
  const birth = new Date(`${birthDate}T00:00:00.000Z`);
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - birth.getUTCMonth();
  const dayDelta = now.getUTCDate() - birth.getUTCDate();
  if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
    age -= 1;
  }
  return age;
}

export function distanceMeters(
  a: Pick<LocationEvent, "latitude" | "longitude">,
  b: Pick<LocationEvent, "latitude" | "longitude">
): number {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLon = toRadians(b.longitude - a.longitude);
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function isPreferenceMatch(
  viewerPreference: Preference,
  candidateProfile: PublicProfile,
  now = new Date()
): boolean {
  const candidateAge = calculateAge(candidateProfile.birthDate, now);
  return (
    candidateAge >= viewerPreference.ageRange.min &&
    candidateAge <= viewerPreference.ageRange.max &&
    viewerPreference.interestedInGenders.includes(candidateProfile.gender) &&
    viewerPreference.interestedInOrientations.includes(candidateProfile.sexualOrientation) &&
    viewerPreference.signalListMin >= defaultSignalRules.minSignalListThreshold &&
    viewerPreference.greetingMin >= defaultSignalRules.minGreetingThreshold
  );
}

export function isMutualPreferenceMatch(a: MatchableUser, b: MatchableUser, now = new Date()): boolean {
  return (
    isPreferenceMatch(a.preference, b.profile, now) &&
    isPreferenceMatch(b.preference, a.profile, now)
  );
}

export function canGreet(signalCount: number, preference: Preference): boolean {
  const threshold = Math.max(preference.greetingMin, defaultSignalRules.minGreetingThreshold);
  return signalCount >= threshold;
}

export function shouldAccumulateSignal(input: {
  userA: MatchableUser;
  eventA: LocationEvent;
  userB: MatchableUser;
  eventB: LocationEvent;
  pair: SignalPairState;
  blocked: boolean;
  now?: Date;
  rules?: SignalRules;
}): SignalDecision {
  const rules = input.rules ?? defaultSignalRules;
  const now = input.now ?? new Date();
  const reasons: string[] = [];
  const meters = distanceMeters(input.eventA, input.eventB);

  if (input.userA.privacy.signalPaused || input.userB.privacy.signalPaused) {
    reasons.push("signal_paused");
  }
  if (input.userA.privacy.invisible || input.userB.privacy.invisible) {
    reasons.push("invisible");
  }
  if (input.blocked) {
    reasons.push("blocked");
  }
  if (!isMutualPreferenceMatch(input.userA, input.userB, now)) {
    reasons.push("preference_mismatch");
  }
  if (input.eventA.accuracyMeters > rules.maxAccuracyMeters || input.eventB.accuracyMeters > rules.maxAccuracyMeters) {
    reasons.push("low_location_accuracy");
  }
  if (input.eventA.dwellSeconds < rules.minDwellSeconds || input.eventB.dwellSeconds < rules.minDwellSeconds) {
    reasons.push("dwell_too_short");
  }
  if (Math.abs(secondsBetween(input.eventA.occurredAt, input.eventB.occurredAt)) > rules.maxEventSkewSeconds) {
    reasons.push("event_time_skew");
  }
  if (meters > rules.distanceMeters) {
    reasons.push("too_far");
  }
  if (input.pair.dailyCount >= rules.dailyPairLimit) {
    reasons.push("daily_pair_limit");
  }
  if (isWithin(input.pair.lastAccumulatedAt, now, rules.cooldownSeconds)) {
    reasons.push("cooldown");
  }
  if (
    input.pair.lastAreaHash &&
    input.pair.lastAreaHash === input.eventA.areaHash &&
    input.pair.lastAreaHash === input.eventB.areaHash &&
    isWithin(input.pair.lastAccumulatedAt, now, rules.areaSessionCooldownSeconds)
  ) {
    reasons.push("same_area_session");
  }
  if (
    (input.eventA.isHighFrequencyArea || input.eventB.isHighFrequencyArea) &&
    isWithin(input.pair.highFrequencyAreaLastAccumulatedAt, now, rules.highFrequencyCooldownSeconds)
  ) {
    reasons.push("high_frequency_area_limit");
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    distanceMeters: Math.round(meters * 100) / 100
  };
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function secondsBetween(a: string, b: string): number {
  return (new Date(a).getTime() - new Date(b).getTime()) / 1000;
}

function isWithin(value: string | undefined, now: Date, seconds: number): boolean {
  if (!value) {
    return false;
  }
  return (now.getTime() - new Date(value).getTime()) / 1000 < seconds;
}

