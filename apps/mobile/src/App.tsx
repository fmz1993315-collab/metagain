import {
  ArrowLeft,
  BellOff,
  Camera,
  Check,
  ChevronRight,
  Heart,
  HeartHandshake,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  PauseCircle,
  Send,
  ShieldCheck,
  Signal,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X
} from "lucide-react";
import L, { type Map as LeafletMap, type Marker } from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, ChatThread, GreetingItem, MatchableUser, Preference, PrivacySetting, SignalDetail, SignalEncounter, SignalListItem } from "@meetagain/shared";
import {
  acceptGreeting as acceptGreetingRequest,
  addProfilePhoto,
  fetchChats,
  fetchGreetings,
  fetchMessages,
  fetchSignalDetail,
  loadMobileSession,
  sendChatMessage as sendChatMessageRequest,
  sendGreeting,
  updatePreference,
  updatePrivacy
} from "./api.js";
import {
  buildSignalDetail,
  buildChatMessages,
  buildChatThreads,
  buildGreetingList,
  formatSignalTime,
  getCurrentUser,
  summarizeSignals,
  type AppTab
} from "./view-model.js";
import "leaflet/dist/leaflet.css";

const tabs: Array<{ id: AppTab; label: string; icon: typeof Signal }> = [
  { id: "signals", label: "信号", icon: Heart },
  { id: "messages", label: "消息", icon: MessageCircle },
  { id: "profile", label: "资料", icon: UserRound },
  { id: "privacy", label: "隐私", icon: ShieldCheck }
];

const extraPhotoUrls = [
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=600&q=80",
  "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80",
  "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80",
  "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=600&q=80"
];

const placeMemories = [
  {
    label: "静安寺",
    when: "5 天前",
    imageUrl: "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=320&q=80"
  },
  {
    label: "咖啡馆",
    when: "2 天前",
    imageUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=320&q=80"
  },
  {
    label: "安福路",
    when: "昨天",
    imageUrl: "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=320&q=80"
  }
];

type Sheet = "filter" | "detail" | null;
type FullPage = "main" | "recent" | "map" | "chat";

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("signals");
  const [token, setToken] = useState<string | undefined>();
  const [currentUser, setCurrentUser] = useState<MatchableUser>(getCurrentUser());
  const [signals, setSignals] = useState<SignalListItem[]>([]);
  const [photos, setPhotos] = useState<string[]>([...getCurrentUser().profile.photoUrls, ...extraPhotoUrls.slice(0, 2)]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [page, setPage] = useState<FullPage>("main");
  const [selectedSignal, setSelectedSignal] = useState<SignalDetail | null>(null);
  const [greetings, setGreetings] = useState<GreetingItem[]>(buildGreetingList());
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(buildChatThreads());
  const [selectedThread, setSelectedThread] = useState<ChatThread | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [localMessagesByThread, setLocalMessagesByThread] = useState<Record<string, ChatMessage[]>>(() =>
    Object.fromEntries(buildChatThreads().map((thread) => [thread.id, buildChatMessages(thread.id)]))
  );
  const [chatDraft, setChatDraft] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    let alive = true;
    loadMobileSession().then((session) => {
      if (!alive) {
        return;
      }
      setToken(session.token);
      setCurrentUser(session.currentUser);
      setSignals(session.signals);
      setPhotos([...session.currentUser.profile.photoUrls, ...extraPhotoUrls.slice(0, 2)]);
      if (session.token) {
        Promise.all([fetchGreetings(session.token), fetchChats(session.token)])
          .then(([nextGreetings, nextThreads]) => {
            if (!alive) {
              return;
            }
            setGreetings(nextGreetings);
            setChatThreads(nextThreads);
          })
          .catch(() => {
            setGreetings(buildGreetingList());
            setChatThreads(buildChatThreads());
          });
      } else {
        setGreetings(buildGreetingList());
        setChatThreads(buildChatThreads());
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const visibleSignals = useMemo(
    () => signals.filter((item) => item.signalCount >= currentUser.preference.signalListMin),
    [signals, currentUser.preference.signalListMin]
  );
  const summary = summarizeSignals(visibleSignals, currentUser.preference.greetingMin);

  async function refreshMessages(nextToken = token) {
    if (!nextToken) {
      return;
    }
    const [nextGreetings, nextThreads] = await Promise.all([fetchGreetings(nextToken), fetchChats(nextToken)]);
    setGreetings(nextGreetings);
    setChatThreads(nextThreads);
  }

  async function openSignalDetail(item: SignalListItem) {
    setToast(`正在打开 ${item.user.nickname} 的相遇位置`);
    const detail = token
      ? await fetchSignalDetail(token, item.user.id)
      : buildSignalDetail(currentUser.profile.id, item.user.id);
    setSelectedSignal(detail);
    setSheet("detail");
    setToast(`${item.user.nickname} 有 ${detail.encounters.length} 条历史相遇位置`);
  }

  async function handleGreeting(item: SignalListItem) {
    if (!item.canGreet) {
      setToast(`还差 ${currentUser.preference.greetingMin - item.signalCount} 格信号才能打招呼`);
      return;
    }
    if (!token) {
      const existingThread = chatThreads.find((thread) => thread.user.id === item.user.id);
      if (existingThread) {
        setToast(`已和 ${item.user.nickname} 解锁会话`);
        return;
      }
      const incoming = greetings.find((greeting) => greeting.user.id === item.user.id && greeting.direction === "incoming" && greeting.canAccept);
      if (incoming) {
        await handleAcceptGreeting(incoming);
        return;
      }
      setGreetings((current) => [
        {
          id: `fixture-greeting-${item.user.id}-${Date.now()}`,
          direction: "outgoing",
          user: item.user,
          signalCount: item.signalCount,
          message: "我们好像经常遇见。",
          status: "pending",
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          canAccept: false
        },
        ...current.filter((greeting) => greeting.user.id !== item.user.id)
      ]);
      setToast("演示模式：已放入发出的打招呼");
      return;
    }
    try {
      await sendGreeting(token, item.user.id, "我们好像经常遇见。");
      await refreshMessages(token);
      setToast(`已向 ${item.user.nickname} 发送打招呼`);
    } catch {
      setToast("打招呼已发送过，等待对方回应");
    }
  }

  async function handleAcceptGreeting(greeting: GreetingItem) {
    if (!greeting.canAccept) {
      setToast("等待对方回应后才能解锁会话");
      return;
    }
    if (token) {
      const thread = await acceptGreetingRequest(token, greeting.id);
      await refreshMessages(token);
      await openChat(thread);
      setToast(`已和 ${greeting.user.nickname} 解锁会话`);
      return;
    }
    const thread: ChatThread = {
      id: `fixture-thread-${greeting.user.id}`,
      user: greeting.user,
      signalCount: greeting.signalCount,
      createdAt: new Date().toISOString(),
      lastMessageAt: greeting.createdAt,
      lastMessagePreview: greeting.message,
      unreadCount: 1
    };
    const initialMessages: ChatMessage[] = [
      {
        id: `fixture-message-${greeting.id}`,
        threadId: thread.id,
        senderId: greeting.user.id,
        receiverId: currentUser.profile.id,
        body: greeting.message,
        createdAt: greeting.createdAt
      }
    ];
    setGreetings((current) => current.filter((item) => item.id !== greeting.id));
    setChatThreads((current) => [thread, ...current.filter((item) => item.user.id !== greeting.user.id)]);
    setSelectedThread(thread);
    setLocalMessagesByThread((current) => ({ ...current, [thread.id]: initialMessages }));
    setChatMessages(initialMessages);
    setPage("chat");
    setToast(`已和 ${greeting.user.nickname} 解锁会话`);
  }

  async function openChat(thread: ChatThread) {
    setSelectedThread(thread);
    setPage("chat");
    setToast("");
    if (token) {
      setChatMessages(await fetchMessages(token, thread.id));
    } else {
      setChatMessages(localMessagesByThread[thread.id] ?? buildChatMessages(thread.id));
    }
  }

  async function handleSendChatMessage() {
    const body = chatDraft.trim();
    if (!selectedThread || body.length === 0) {
      return;
    }
    if (body.length > 300) {
      setToast("消息最多 300 字");
      return;
    }
    if (token) {
      const message = await sendChatMessageRequest(token, selectedThread.id, body);
      setChatMessages((current) => [...current, message]);
      await refreshMessages(token);
    } else {
      const message: ChatMessage = {
        id: `fixture-message-${Date.now()}`,
        threadId: selectedThread.id,
        senderId: currentUser.profile.id,
        receiverId: selectedThread.user.id,
        body,
        createdAt: new Date().toISOString()
      };
      setChatMessages((current) => [...current, message]);
      setChatThreads((current) =>
        current.map((thread) =>
          thread.id === selectedThread.id
            ? { ...thread, lastMessageAt: message.createdAt, lastMessagePreview: body, unreadCount: 0 }
            : thread
        )
      );
      setLocalMessagesByThread((current) => ({
        ...current,
        [selectedThread.id]: [...(current[selectedThread.id] ?? chatMessages), message]
      }));
    }
    setChatDraft("");
  }

  async function applyPreference(patch: Partial<Preference>) {
    const nextPreference = { ...currentUser.preference, ...patch };
    setCurrentUser({ ...currentUser, preference: nextPreference });
    if (token) {
      await updatePreference(token, patch);
    }
    setToast("信号筛选已更新");
  }

  async function applyPrivacy(patch: Partial<PrivacySetting>, label: string) {
    const nextPrivacy = { ...currentUser.privacy, ...patch };
    setCurrentUser({ ...currentUser, privacy: nextPrivacy });
    if (token) {
      await updatePrivacy(token, patch);
    }
    setToast(label);
  }

  async function addPhoto() {
    if (photos.length >= 10) {
      setToast("最多只能上传 10 张照片");
      return;
    }
    const url = extraPhotoUrls[photos.length % extraPhotoUrls.length]!;
    setPhotos([...photos, url]);
    if (token) {
      await addProfilePhoto(token, url);
    }
    setToast(`已添加第 ${photos.length + 1} 张照片`);
  }

  function closeSheet() {
    setSheet(null);
    setToast("");
  }

  function returnToMain() {
    setPage("main");
    setToast("");
  }

  return (
    <main className="app-shell">
      <section className={`phone-frame ${activeTab === "signals" ? "cinematic-mode" : ""}`} aria-label="Meetagain">
        {page === "recent" ? (
          <RecentSignalsPage
            signals={visibleSignals}
            greetingMin={currentUser.preference.greetingMin}
            onBack={returnToMain}
            onOpenDetail={openSignalDetail}
            onGreet={handleGreeting}
          />
        ) : page === "map" && selectedSignal ? (
          <EncounterMapPage
            detail={selectedSignal}
            onBack={() => {
              setPage("main");
              setSheet("detail");
            }}
          />
        ) : page === "chat" && selectedThread ? (
          <ChatThreadPage
            currentUserId={currentUser.profile.id}
            thread={selectedThread}
            messages={chatMessages}
            draft={chatDraft}
            onDraft={setChatDraft}
            onBack={() => setPage("main")}
            onSend={handleSendChatMessage}
          />
        ) : (
          <>
            <header className={`topbar ${activeTab === "signals" ? "signal-topbar" : ""}`}>
              <div>
                <p className="eyebrow">Meetagain</p>
                <h1>{activeTab === "signals" ? "信号列表" : activeTab === "messages" ? "消息" : activeTab === "profile" ? "我的资料" : "隐私设置"}</h1>
              </div>
              {activeTab !== "messages" ? (
                <button className="icon-button filter-button" aria-label="信号筛选" onClick={() => setSheet("filter")}>
                  {activeTab === "signals" ? <ShieldCheck size={19} /> : <SlidersHorizontal size={20} />}
                  {activeTab === "signals" ? <span>不会展示实时位置</span> : null}
                </button>
              ) : null}
            </header>

            {activeTab === "signals" ? (
              <SignalScreen
                signals={visibleSignals}
                summary={summary}
                greetingMin={currentUser.preference.greetingMin}
                onOpenRecent={() => setPage("recent")}
                onOpenDetail={openSignalDetail}
                onGreet={handleGreeting}
              />
            ) : null}
            {activeTab === "messages" ? (
              <MessagesScreen
                greetings={greetings}
                threads={chatThreads}
                onAccept={handleAcceptGreeting}
                onOpenThread={openChat}
              />
            ) : null}
            {activeTab === "profile" ? (
              <ProfileScreen
                user={currentUser}
                photos={photos}
                onAddPhoto={addPhoto}
                onEdit={(label) => setToast(`${label} 可在筛选或隐私中调整`)}
              />
            ) : null}
            {activeTab === "privacy" ? (
              <PrivacyScreen
                privacy={currentUser.privacy}
                greetingMin={currentUser.preference.greetingMin}
                onPrivacy={applyPrivacy}
                onOpenFilter={() => setSheet("filter")}
                onToast={setToast}
              />
            ) : null}

            {toast ? <p className="toast" role="status">{toast}</p> : null}

            <nav className="bottom-tabs" aria-label="主导航">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    className={`tab-button ${selected ? "selected" : ""}`}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setToast(`已切换到${tab.label}`);
                    }}
                    aria-pressed={selected}
                  >
                    <Icon size={20} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {sheet === "filter" ? (
              <FilterSheet
                preference={currentUser.preference}
                onApply={applyPreference}
                onClose={closeSheet}
              />
            ) : null}
            {sheet === "detail" && selectedSignal ? (
              <SignalDetailSheet
                detail={selectedSignal}
                onClose={closeSheet}
                onOpenMap={() => {
                  setSheet(null);
                  setPage("map");
                }}
                onGreet={() => handleGreeting({
                  user: selectedSignal.user,
                  signalCount: selectedSignal.signalCount,
                  canGreet: selectedSignal.canGreet,
                  ...(selectedSignal.lastSignalAt ? { lastSignalAt: selectedSignal.lastSignalAt } : {})
                })}
              />
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}

function SignalScreen(props: {
  signals: SignalListItem[];
  summary: ReturnType<typeof summarizeSignals>;
  greetingMin: number;
  onOpenRecent: () => void;
  onOpenDetail: (item: SignalListItem) => void;
  onGreet: (item: SignalListItem) => void;
}) {
  const leadingSignal = props.signals[0];
  const recentSignals = props.signals.slice(0, 2);

  return (
    <div className="screen-content signal-screen">
      {leadingSignal ? (
        <section className="featured-signal" aria-label="最强信号">
          <img className="featured-photo" alt={`${leadingSignal.user.nickname} 的照片`} src={leadingSignal.user.photoUrls[0]} />
          <div className="featured-layer">
            <div className="featured-panel">
              <div className="featured-copy">
                <h2>{leadingSignal.user.nickname}</h2>
                <div className="featured-signal-value" aria-label={`${leadingSignal.signalCount} 格信号`}>
                  <SignalGlyph />
                  <strong>{leadingSignal.signalCount}</strong>
                  <span>格信号</span>
                </div>
              </div>
              <button className={`greet-button hero-greet ${leadingSignal.canGreet ? "ready" : ""}`} onClick={() => props.onGreet(leadingSignal)}>
                <Heart size={22} />
                <span>{leadingSignal.canGreet ? "打招呼" : `还差 ${props.greetingMin - leadingSignal.signalCount} 格`}</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {leadingSignal ? (
        <HistoryMemoryStrip signal={leadingSignal} onOpenDetail={() => props.onOpenDetail(leadingSignal)} />
      ) : null}

      <section className="recent-preview" aria-label="信号排行">
        <button className="list-heading list-heading-button" onClick={props.onOpenRecent} aria-label="打开最近遇见列表">
          <span>最近遇见</span>
          <ChevronRight size={22} />
        </button>
        <div className="recent-preview-list">
          {recentSignals.map((item, index) => (
            <article className="recent-preview-row" key={item.user.id}>
              <button className="recent-person-button" onClick={() => props.onOpenDetail(item)} aria-label={`查看 ${item.user.nickname} 的历史相遇位置`}>
                <img className="avatar" alt={`${item.user.nickname} 的照片`} src={item.user.photoUrls[0]} />
                <span className="recent-preview-copy">
                  <strong>{item.user.nickname}</strong>
                  <span><SignalGlyph compact /> {item.signalCount} 格信号</span>
                </span>
              </button>
              <img className="place-thumb" alt={`${item.user.nickname} 最近相遇地点`} src={placeMemories[index % placeMemories.length]!.imageUrl} />
              <button className={`row-greet ${item.canGreet ? "ready" : ""}`} onClick={() => props.onGreet(item)} aria-label={`向 ${item.user.nickname} 打招呼`}>
                <Heart size={18} />
              </button>
              <ChevronRight className="row-chevron" size={20} />
            </article>
          ))}
        </div>
        <button className="more-button" onClick={props.onOpenRecent} aria-label="查看更多最近遇见">
          查看更多
          <ChevronRight size={16} />
        </button>
        <div className="signal-summary-line">
          {props.summary.visibleCount} 位信号 · {props.summary.greetingReadyCount} 位可打招呼
        </div>
      </section>
    </div>
  );
}

function HistoryMemoryStrip(props: { signal: SignalListItem; onOpenDetail: () => void }) {
  return (
    <section className="history-memory" aria-label="历史相遇位置">
      <button className="memory-heading" onClick={props.onOpenDetail} aria-label={`查看 ${props.signal.user.nickname} 的完整历史相遇位置`}>
        <span>历史相遇位置</span>
        <ChevronRight size={22} />
      </button>
      <div className="memory-track">
        {placeMemories.map((memory) => (
          <button className="memory-item" key={memory.label} onClick={props.onOpenDetail}>
            <img alt={memory.label} src={memory.imageUrl} />
            <strong>{memory.label}</strong>
            <span>{memory.when}</span>
            <i />
          </button>
        ))}
      </div>
    </section>
  );
}

function RecentSignalsPage(props: {
  signals: SignalListItem[];
  greetingMin: number;
  onBack: () => void;
  onOpenDetail: (item: SignalListItem) => void;
  onGreet: (item: SignalListItem) => void;
}) {
  return (
    <div className="full-page recent-page" aria-label="最近遇见列表">
      <header className="full-page-header">
        <button className="icon-button" aria-label="返回信号列表" onClick={props.onBack}>
          <ArrowLeft size={19} />
        </button>
        <div>
          <p className="section-kicker">完整列表</p>
          <h2>最近遇见</h2>
          <span>{props.greetingMin} 格后可打招呼</span>
        </div>
      </header>
      <div className="recent-list full-recent-list">
        {props.signals.map((item, index) => (
          <article className="recent-row" key={item.user.id}>
            <img className="recent-avatar" alt={`${item.user.nickname} 的照片`} src={item.user.photoUrls[0]} />
            <div className="recent-main">
              <div className="recent-title">
                <button className="text-button" onClick={() => props.onOpenDetail(item)}>
                  <h3>{item.user.nickname}</h3>
                  <p>#{index + 1} · 最近 {formatSignalTime(item.lastSignalAt)}</p>
                </button>
                <span>{item.signalCount} 格</span>
              </div>
              <SignalMeter count={item.signalCount} max={props.greetingMin} compact />
              <div className="recent-actions">
                <button className="signal-pill" onClick={() => props.onOpenDetail(item)} aria-label={`查看 ${item.user.nickname} 的历史相遇位置`}>
                  <Sparkles size={16} />
                  <span>历史相遇</span>
                </button>
                <button className={`greet-button ${item.canGreet ? "ready" : ""}`} onClick={() => props.onGreet(item)}>
                  <MessageCircle size={17} />
                  <span>{item.canGreet ? "打招呼" : `还差 ${props.greetingMin - item.signalCount} 格`}</span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function MessagesScreen(props: {
  greetings: GreetingItem[];
  threads: ChatThread[];
  onAccept: (greeting: GreetingItem) => void;
  onOpenThread: (thread: ChatThread) => void;
}) {
  return (
    <div className="screen-content messages-screen">
      <section className="message-section">
        <div className="message-section-heading">
          <div>
            <p className="section-kicker">待回应</p>
            <h2>打招呼</h2>
          </div>
          <span>{props.greetings.length}</span>
        </div>
        <div className="message-stack">
          {props.greetings.length === 0 ? (
            <p className="empty-note">暂时没有新的打招呼。</p>
          ) : props.greetings.map((greeting) => (
            <article className="greeting-card" key={greeting.id}>
              <img className="message-avatar" src={greeting.user.photoUrls[0]} alt={`${greeting.user.nickname} 的照片`} />
              <div>
                <div className="message-title-row">
                  <strong>{greeting.user.nickname}</strong>
                  <span>{greeting.direction === "incoming" ? "收到" : "已发出"}</span>
                </div>
                <p>{greeting.message}</p>
                <small>{greeting.signalCount} 格信号 · {formatSignalTime(greeting.createdAt)}</small>
              </div>
              <button className="small-action" onClick={() => props.onAccept(greeting)}>
                {greeting.canAccept ? "接受" : "等待"}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="message-section">
        <div className="message-section-heading">
          <div>
            <p className="section-kicker">已解锁</p>
            <h2>会话</h2>
          </div>
          <span>{props.threads.length}</span>
        </div>
        <div className="message-stack">
          {props.threads.length === 0 ? (
            <p className="empty-note">双方打招呼后，会话会出现在这里。</p>
          ) : props.threads.map((thread) => (
            <button className="thread-row" key={thread.id} onClick={() => props.onOpenThread(thread)}>
              <img className="message-avatar" src={thread.user.photoUrls[0]} alt={`${thread.user.nickname} 的照片`} />
              <span>
                <strong>{thread.user.nickname}</strong>
                <small>{thread.signalCount} 格信号 · {thread.lastMessagePreview}</small>
              </span>
              {thread.unreadCount > 0 ? <i>{thread.unreadCount}</i> : null}
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function EncounterMapPage(props: { detail: SignalDetail; onBack: () => void }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const mapNode = useRef<HTMLDivElement | null>(null);
  const map = useRef<LeafletMap | null>(null);
  const markers = useRef<Array<Marker>>([]);
  const encounters = props.detail.encounters;

  useEffect(() => {
    if (!mapNode.current || encounters.length === 0) {
      return;
    }
    const first = encounters[0]!;
    const nextMap = L.map(mapNode.current, {
      zoomControl: false,
      attributionControl: true
    }).setView([first.meetingPoint.latitude, first.meetingPoint.longitude], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap"
    }).addTo(nextMap);
    markers.current = encounters.map((encounter, index) => {
      const marker = L.marker([encounter.meetingPoint.latitude, encounter.meetingPoint.longitude], {
        icon: L.divIcon({
          className: `encounter-marker ${index === selectedIndex ? "selected" : ""}`,
          html: `<span>${index + 1}</span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15]
        })
      }).addTo(nextMap);
      marker.on("click", () => setSelectedIndex(index));
      marker.bindTooltip(encounter.placeName);
      return marker;
    });
    const bounds = L.latLngBounds(encounters.map((encounter) => [encounter.meetingPoint.latitude, encounter.meetingPoint.longitude]));
    nextMap.fitBounds(bounds.pad(0.24));
    map.current = nextMap;
    return () => {
      nextMap.remove();
      map.current = null;
      markers.current = [];
    };
  }, [props.detail.user.id, encounters]);

  useEffect(() => {
    markers.current.forEach((marker, index) => {
      marker.setIcon(L.divIcon({
        className: `encounter-marker ${index === selectedIndex ? "selected" : ""}`,
        html: `<span>${index + 1}</span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      }));
    });
    const selected = encounters[selectedIndex];
    if (selected && map.current) {
      map.current.setView([selected.meetingPoint.latitude, selected.meetingPoint.longitude], 14, { animate: true });
    }
  }, [selectedIndex, encounters]);

  return (
    <div className="full-page map-page" aria-label="历史相遇地图">
      <header className="full-page-header">
        <button className="icon-button" aria-label="返回历史相遇位置" onClick={props.onBack}>
          <ArrowLeft size={19} />
        </button>
        <div>
          <p className="section-kicker">历史相遇</p>
          <h2>{props.detail.user.nickname}</h2>
          <span>仅展示已累积信号的地点</span>
        </div>
      </header>
      <div className="map-canvas" ref={mapNode} />
      <div className="map-place-list">
        {encounters.map((encounter, index) => (
          <button
            key={encounter.id}
            className={index === selectedIndex ? "selected" : ""}
            onClick={() => setSelectedIndex(index)}
          >
            <strong>{encounter.placeName}</strong>
            <span>{encounter.addressHint} · {formatSignalTime(encounter.occurredAt)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatThreadPage(props: {
  currentUserId: string;
  thread: ChatThread;
  messages: ChatMessage[];
  draft: string;
  onDraft: (value: string) => void;
  onBack: () => void;
  onSend: () => void;
}) {
  return (
    <div className="full-page chat-page" aria-label={`${props.thread.user.nickname} 的会话`}>
      <header className="full-page-header chat-header">
        <button className="icon-button" aria-label="返回消息" onClick={props.onBack}>
          <ArrowLeft size={19} />
        </button>
        <img className="message-avatar" src={props.thread.user.photoUrls[0]} alt={`${props.thread.user.nickname} 的照片`} />
        <div>
          <p className="section-kicker">已解锁会话</p>
          <h2>{props.thread.user.nickname}</h2>
          <span>{props.thread.signalCount} 格信号 · 最近 {formatSignalTime(props.thread.lastMessageAt)}</span>
        </div>
      </header>
      <div className="chat-memory">
        <MapPin size={16} />
        <span>聊天已基于双方打招呼解锁，联系方式仍默认隐藏。</span>
      </div>
      <div className="chat-message-list">
        {props.messages.map((message) => {
          const mine = message.senderId === props.currentUserId;
          return (
            <article className={`chat-bubble ${mine ? "mine" : ""}`} key={message.id}>
              <p>{message.body}</p>
              <span>{formatSignalTime(message.createdAt)}</span>
            </article>
          );
        })}
      </div>
      <div className="chat-compose">
        <input
          aria-label="输入消息"
          value={props.draft}
          maxLength={300}
          placeholder="写一句轻一点的开场"
          onChange={(event) => props.onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              props.onSend();
            }
          }}
        />
        <button className="greet-button ready" onClick={props.onSend} aria-label="发送消息">
          <Send size={17} />
        </button>
      </div>
    </div>
  );
}

function SignalGlyph(props: { compact?: boolean }) {
  return (
    <span className={`signal-glyph ${props.compact ? "compact" : ""}`} aria-hidden="true">
      <Signal size={props.compact ? 18 : 32} strokeWidth={2.5} />
    </span>
  );
}

function SignalMeter(props: { count: number; max: number; compact?: boolean }) {
  const activeBars = Math.max(1, Math.min(10, Math.ceil((props.count / props.max) * 10)));
  return (
    <div className={`signal-meter ${props.compact ? "compact" : ""}`} aria-label={`${props.count} 格信号`}>
      {Array.from({ length: 10 }).map((_, index) => (
        <span key={index} className={index < activeBars ? "active" : ""} />
      ))}
    </div>
  );
}

function ProfileScreen(props: {
  user: MatchableUser;
  photos: string[];
  onAddPhoto: () => void;
  onEdit: (label: string) => void;
}) {
  return (
    <div className="screen-content profile-screen">
      <section className="profile-hero">
        <img className="profile-cover" alt={`${props.user.profile.nickname} 的主图`} src={props.photos[0]} />
        <div className="profile-identity">
          <div>
            <p className="section-kicker">个人主页</p>
            <h2>{props.user.profile.nickname}</h2>
            <span>{props.user.profile.city} · 资料完整度 82%</span>
          </div>
          <span className="verified-chip">
            <Check size={15} />
            已完善
          </span>
        </div>
      </section>

      <section className="photo-grid" aria-label="照片">
        {props.photos.slice(0, 10).map((url, index) => (
          <img key={`${url}-${index}`} src={url} alt={`个人照片 ${index + 1}`} />
        ))}
        <button className="photo-add" aria-label="添加照片" onClick={props.onAddPhoto}>
          <Camera size={22} />
          <span>{props.photos.length}/10</span>
        </button>
      </section>

      <section className="settings-group" aria-label="资料设置">
        <ProfileRow label="年龄范围" value={`${props.user.preference.ageRange.min}-${props.user.preference.ageRange.max}`} onClick={props.onEdit} />
        <ProfileRow label="信号展示" value={`${props.user.preference.signalListMin} 格以上`} onClick={props.onEdit} />
        <ProfileRow label="打招呼" value={`${props.user.preference.greetingMin} 格以上`} onClick={props.onEdit} />
        <ProfileRow label="联系方式" value="接受后可见" onClick={props.onEdit} />
      </section>
    </div>
  );
}

function ProfileRow(props: { label: string; value: string; onClick: (label: string) => void }) {
  return (
    <button className="profile-row" onClick={() => props.onClick(props.label)}>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <ChevronRight size={17} />
    </button>
  );
}

function PrivacyScreen(props: {
  privacy: PrivacySetting;
  greetingMin: number;
  onPrivacy: (patch: Partial<PrivacySetting>, label: string) => void;
  onOpenFilter: () => void;
  onToast: (message: string) => void;
}) {
  return (
    <div className="screen-content privacy-screen">
      <section className="privacy-summary" aria-label="安全状态">
        <ShieldCheck size={22} />
        <div>
          <strong>隐私保护已开启</strong>
          <span>联系方式默认隐藏，性取向仅参与匹配</span>
        </div>
      </section>

      <section className="privacy-stack" aria-label="隐私选项">
        <PrivacyItem
          icon={PauseCircle}
          title="暂停信号"
          value={props.privacy.signalPaused ? "已开启" : "关闭"}
          action="切换"
          active={props.privacy.signalPaused}
          onClick={() => props.onPrivacy({ signalPaused: !props.privacy.signalPaused }, props.privacy.signalPaused ? "已恢复信号累积" : "已暂停信号累积")}
        />
        <PrivacyItem
          icon={BellOff}
          title="隐身 24 小时"
          value={props.privacy.invisible ? "已开启" : "关闭"}
          action="切换"
          active={props.privacy.invisible}
          onClick={() => props.onPrivacy({ invisible: !props.privacy.invisible }, props.privacy.invisible ? "已关闭隐身" : "已开启隐身")}
        />
        <PrivacyItem
          icon={Lock}
          title="通讯录屏蔽"
          value="已启用哈希匹配"
          action="查看"
          onClick={() => props.onToast("通讯录屏蔽仅保存哈希，不保存明文联系人")}
        />
        <PrivacyItem
          icon={ShieldCheck}
          title="熟人不可见"
          value="手动屏蔽 0 人"
          action="管理"
          onClick={() => props.onToast("当前没有手动屏蔽用户")}
        />
        <PrivacyItem
          icon={HeartHandshake}
          title="打招呼门槛"
          value={`${props.greetingMin} 格以上`}
          action="调整"
          onClick={props.onOpenFilter}
        />
      </section>
    </div>
  );
}

function PrivacyItem(props: {
  icon: typeof ShieldCheck;
  title: string;
  value: string;
  action: string;
  active?: boolean;
  onClick: () => void;
}) {
  const Icon = props.icon;
  return (
    <article className="privacy-item">
      <span className="privacy-icon">
        <Icon size={18} />
      </span>
      <div>
        <h2>{props.title}</h2>
        <p>{props.value}</p>
      </div>
      <button className={`small-action ${props.active ? "active-toggle" : ""}`} onClick={props.onClick}>
        {props.action === "切换" ? (
          <span className="switch-track" aria-hidden="true">
            <span />
          </span>
        ) : null}
        <span>{props.action}</span>
      </button>
    </article>
  );
}

function FilterSheet(props: {
  preference: Preference;
  onApply: (patch: Partial<Preference>) => void;
  onClose: () => void;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-label="信号筛选面板">
      <section className="bottom-sheet">
        <header className="sheet-header">
          <div>
            <p className="section-kicker">偏好设置</p>
            <h2>信号筛选</h2>
          </div>
          <button className="icon-button" aria-label="关闭筛选" onClick={props.onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="choice-group">
          <p>列表展示门槛</p>
          <div className="segmented">
            {[3, 5, 10].map((value) => (
              <button
                key={value}
                className={props.preference.signalListMin === value ? "selected" : ""}
                onClick={() => props.onApply({ signalListMin: value })}
              >
                {value} 格
              </button>
            ))}
          </div>
        </div>
        <div className="choice-group">
          <p>打招呼门槛</p>
          <div className="segmented">
            {[10, 15, 20].map((value) => (
              <button
                key={value}
                className={props.preference.greetingMin === value ? "selected" : ""}
                onClick={() => props.onApply({ greetingMin: value })}
              >
                {value} 格
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function SignalDetailSheet(props: {
  detail: SignalDetail;
  onClose: () => void;
  onOpenMap: () => void;
  onGreet: () => void;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-label="历史相遇位置">
      <section className="bottom-sheet detail-sheet">
        <header className="sheet-header detail-header">
          <div className="detail-person">
            <img className="detail-avatar" alt={`${props.detail.user.nickname} 的照片`} src={props.detail.user.photoUrls[0]} />
            <div>
              <p className="section-kicker">历史相遇位置</p>
              <h2>{props.detail.user.nickname}</h2>
              <span>{props.detail.signalCount} 格信号 · {props.detail.encounters.length} 次历史相遇</span>
            </div>
          </div>
          <button className="icon-button" aria-label="关闭详情" onClick={props.onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="detail-actions">
          <button className={`greet-button ${props.detail.canGreet ? "ready" : ""}`} onClick={props.onGreet}>
            <MessageCircle size={17} />
            <span>{props.detail.canGreet ? "打招呼" : "信号不足"}</span>
          </button>
          <button
            className="small-action map-action"
            onClick={props.onOpenMap}
          >
            <Navigation size={16} />
            <span>打开坐标</span>
          </button>
        </div>
        <div className="encounter-list">
          {props.detail.encounters.map((encounter, index) => (
            <article className="encounter-card" key={encounter.id}>
              <div className="timeline-node">
                <span>{index + 1}</span>
              </div>
              <div className="encounter-content">
                <div className="encounter-title">
                  <MapPin size={18} />
                  <div>
                    <h3>{encounter.placeName}</h3>
                    <p>{formatSignalTime(encounter.occurredAt)} · 停留 {encounter.dwellMinutes} 分钟 · 相距 {encounter.distanceMeters} 米</p>
                  </div>
                </div>
                <p className="address">{encounter.addressHint}</p>
                <div className="location-readout">
                  <span>相遇点</span>
                  <strong>{readablePoint(encounter, "meeting")}</strong>
                  <span>我的点位</span>
                  <strong>{readablePoint(encounter, "mine")}</strong>
                  <span>对方点位</span>
                  <strong>{readablePoint(encounter, "theirs")}</strong>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function readablePoint(encounter: SignalEncounter, kind: "meeting" | "mine" | "theirs"): string {
  if (kind === "meeting") {
    return `${encounter.placeName} 附近的共同停留点`;
  }
  if (kind === "mine") {
    return `${encounter.addressHint}，与你的设备记录相符`;
  }
  return `同一地点范围内，仅展示历史相遇记录`;
}
