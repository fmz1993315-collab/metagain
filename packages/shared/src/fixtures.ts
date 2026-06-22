import type { MatchableUser, SignalEncounter, SignalPairState } from "./types.js";

export const demoUsers: MatchableUser[] = [
  {
    profile: {
      id: "user-ada",
      nickname: "Ada",
      birthDate: "1996-04-12",
      gender: "woman",
      sexualOrientation: "bisexual",
      city: "Shanghai",
      bio: "喜欢咖啡、书店和安静的周末。",
      photoUrls: [
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=600&q=80"
      ]
    },
    preference: {
      ageRange: { min: 24, max: 36 },
      interestedInGenders: ["man", "woman", "non_binary"],
      interestedInOrientations: ["straight", "bisexual", "queer"],
      signalListMin: 5,
      greetingMin: 10
    },
    privacy: {
      signalPaused: false,
      invisible: false,
      hideAge: false,
      hideOrientation: true,
      showContactAfterGreeting: false
    }
  },
  {
    profile: {
      id: "user-lin",
      nickname: "Lin",
      birthDate: "1994-11-02",
      gender: "man",
      sexualOrientation: "straight",
      city: "Shanghai",
      bio: "通勤路上总会遇见熟悉的陌生人。",
      photoUrls: [
        "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80"
      ]
    },
    preference: {
      ageRange: { min: 23, max: 34 },
      interestedInGenders: ["woman"],
      interestedInOrientations: ["straight", "bisexual"],
      signalListMin: 5,
      greetingMin: 10
    },
    privacy: {
      signalPaused: false,
      invisible: false,
      hideAge: false,
      hideOrientation: true,
      showContactAfterGreeting: false
    }
  },
  {
    profile: {
      id: "user-mika",
      nickname: "Mika",
      birthDate: "1998-07-20",
      gender: "non_binary",
      sexualOrientation: "queer",
      city: "Shanghai",
      bio: "健身房、展览和夜跑。",
      photoUrls: [
        "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=600&q=80"
      ]
    },
    preference: {
      ageRange: { min: 25, max: 38 },
      interestedInGenders: ["woman", "man", "non_binary"],
      interestedInOrientations: ["bisexual", "queer"],
      signalListMin: 5,
      greetingMin: 10
    },
    privacy: {
      signalPaused: false,
      invisible: false,
      hideAge: true,
      hideOrientation: true,
      showContactAfterGreeting: false
    }
  }
];

export const demoSignalPairs: Record<string, SignalPairState> = {
  "user-ada:user-lin": {
    count: 10,
    lastAccumulatedAt: "2026-06-17T06:00:00.000Z",
    lastAreaHash: "shanghai-jingan-cafe",
    dailyCount: 1
  },
  "user-ada:user-mika": {
    count: 5,
    lastAccumulatedAt: "2026-06-16T12:00:00.000Z",
    lastAreaHash: "shanghai-gym",
    dailyCount: 0
  }
};

export const demoSignalEncounters: Record<string, SignalEncounter[]> = {
  "user-ada:user-lin": [
    {
      id: "encounter-ada-lin-001",
      pairKey: "user-ada:user-lin",
      occurredAt: "2026-06-17T06:00:00.000Z",
      placeName: "静安寺地铁站 2 号口",
      addressHint: "上海市静安区南京西路附近",
      meetingPoint: { latitude: 31.22312, longitude: 121.44594 },
      myPoint: { latitude: 31.22311, longitude: 121.44592 },
      theirPoint: { latitude: 31.22313, longitude: 121.44596 },
      distanceMeters: 4.1,
      dwellMinutes: 3,
      signalAdded: 1
    },
    {
      id: "encounter-ada-lin-002",
      pairKey: "user-ada:user-lin",
      occurredAt: "2026-06-15T01:18:00.000Z",
      placeName: "武康路咖啡店门口",
      addressHint: "上海市徐汇区武康路沿线",
      meetingPoint: { latitude: 31.20931, longitude: 121.43872 },
      myPoint: { latitude: 31.20929, longitude: 121.4387 },
      theirPoint: { latitude: 31.20933, longitude: 121.43874 },
      distanceMeters: 6.4,
      dwellMinutes: 5,
      signalAdded: 1
    },
    {
      id: "encounter-ada-lin-003",
      pairKey: "user-ada:user-lin",
      occurredAt: "2026-06-10T10:42:00.000Z",
      placeName: "人民广场换乘通道",
      addressHint: "上海市黄浦区人民广场站内",
      meetingPoint: { latitude: 31.23042, longitude: 121.47371 },
      myPoint: { latitude: 31.230416, longitude: 121.473701 },
      theirPoint: { latitude: 31.230421, longitude: 121.473711 },
      distanceMeters: 1.1,
      dwellMinutes: 2,
      signalAdded: 1
    }
  ],
  "user-ada:user-mika": [
    {
      id: "encounter-ada-mika-001",
      pairKey: "user-ada:user-mika",
      occurredAt: "2026-06-16T12:00:00.000Z",
      placeName: "新天地健身房入口",
      addressHint: "上海市黄浦区太仓路附近",
      meetingPoint: { latitude: 31.21987, longitude: 121.47548 },
      myPoint: { latitude: 31.21986, longitude: 121.47546 },
      theirPoint: { latitude: 31.21988, longitude: 121.4755 },
      distanceMeters: 4.5,
      dwellMinutes: 4,
      signalAdded: 1
    },
    {
      id: "encounter-ada-mika-002",
      pairKey: "user-ada:user-mika",
      occurredAt: "2026-06-11T11:30:00.000Z",
      placeName: "当代艺术馆出口",
      addressHint: "上海市黄浦区南京西路附近",
      meetingPoint: { latitude: 31.23207, longitude: 121.47089 },
      myPoint: { latitude: 31.23205, longitude: 121.47088 },
      theirPoint: { latitude: 31.23209, longitude: 121.4709 },
      distanceMeters: 4.8,
      dwellMinutes: 3,
      signalAdded: 1
    }
  ]
};
