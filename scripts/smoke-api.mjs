import { spawn } from "node:child_process";

const port = 4100 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
const child = spawn("node", [".tools/pnpm/bin/pnpm.cjs", "--filter", "@meetagain/api", "start"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    API_PORT: String(port),
    JWT_SECRET: "smoke-secret"
  },
  stdio: ["ignore", "pipe", "pipe"]
});

let output = "";
child.stdout.on("data", (chunk) => {
  output += chunk.toString();
});
child.stderr.on("data", (chunk) => {
  output += chunk.toString();
});

try {
  await waitForServer(baseUrl);
  const health = await request("GET", "/health");
  assert(health.ok === true, "health check should be ok");

  const ada = await request("POST", "/auth/login", { account: "user-ada@meetagain.local" });
  const lin = await request("POST", "/auth/login", { account: "user-lin@meetagain.local" });

  await request(
    "POST",
    "/location/events",
    {
      latitude: 31.230416,
      longitude: 121.473701,
      accuracyMeters: 8,
      occurredAt: "2026-06-17T13:00:00.000Z",
      dwellSeconds: 180,
      areaHash: "smoke-square"
    },
    ada.token
  );
  const locationResult = await request(
    "POST",
    "/location/events",
    {
      latitude: 31.230421,
      longitude: 121.473711,
      accuracyMeters: 8,
      occurredAt: "2026-06-17T13:00:00.000Z",
      dwellSeconds: 180,
      areaHash: "smoke-square"
    },
    lin.token
  );
  assert(locationResult.accumulated?.[0]?.signalCount === 11, "close encounter should accumulate the next signal");

  const signals = await request("GET", "/signals", undefined, ada.token);
  assert(signals.items.length >= 1, "signals list should include seeded/accumulated users");
  const serializedSignals = JSON.stringify(signals);
  assert(!serializedSignals.includes("latitude"), "signals must not expose latitude");
  assert(!serializedSignals.includes("longitude"), "signals must not expose longitude");
  assert(!serializedSignals.includes("areaHash"), "signals must not expose area hash");

  const detail = await request("GET", "/signals/user-lin", undefined, ada.token);
  assert(detail.encounters?.length >= 1, "signal detail should include encounter history");
  assert(typeof detail.encounters[0].meetingPoint.latitude === "number", "encounter should include latitude");
  assert(typeof detail.encounters[0].meetingPoint.longitude === "number", "encounter should include longitude");

  const encounters = await request("GET", "/signals/user-lin/encounters", undefined, ada.token);
  assert(encounters.items?.length >= 1, "encounter endpoint should include history");

  const greetings = await request("GET", "/greetings", undefined, ada.token);
  const incoming = greetings.items.find((item) => item.direction === "incoming" && item.user.id === "user-lin");
  assert(incoming?.canAccept === true, "seeded incoming greeting should be acceptable");

  const thread = await request("POST", `/greetings/${incoming.id}/accept`, undefined, ada.token);
  assert(thread.user.id === "user-lin", "accepting a greeting should unlock a chat thread");

  const chats = await request("GET", "/chats", undefined, ada.token);
  assert(chats.items.some((item) => item.id === thread.id), "chat list should include accepted thread");

  const message = await request("POST", `/chats/${thread.id}/messages`, { body: "很高兴正式认识你。" }, ada.token);
  assert(message.body === "很高兴正式认识你。", "chat message should be stored");

  const messages = await request("GET", `/chats/${thread.id}/messages`, undefined, ada.token);
  assert(messages.items.some((item) => item.body === "很高兴正式认识你。"), "message list should include sent message");

  console.log("API smoke passed.");
} finally {
  child.kill("SIGTERM");
}

async function waitForServer(url) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) {
        return;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw new Error(`API did not start in time.\n${output}`);
}

async function request(method, path, body, token) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${JSON.stringify(payload)}\n${output}`);
  }
  return payload;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
