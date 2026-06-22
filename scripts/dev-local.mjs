import { spawn } from "node:child_process";

const commands = [
  {
    name: "api",
    command: "node",
    args: [".tools/pnpm/bin/pnpm.cjs", "--filter", "@meetagain/api", "start"],
    env: {
      API_PORT: "4000",
      JWT_SECRET: "local-preview-secret"
    }
  },
  {
    name: "mobile",
    command: "node",
    args: [
      ".tools/pnpm/bin/pnpm.cjs",
      "--dir",
      "apps/mobile",
      "exec",
      "vite",
      "--host",
      "127.0.0.1",
      "--port",
      "5173"
    ],
    env: {
      VITE_API_URL: "http://127.0.0.1:4000"
    }
  }
];

const children = commands.map((entry) => {
  const child = spawn(entry.command, entry.args, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...entry.env
    },
    stdio: ["inherit", "pipe", "pipe"]
  });

  child.stdout.on("data", (chunk) => {
    process.stdout.write(prefix(entry.name, chunk));
  });
  child.stderr.on("data", (chunk) => {
    process.stderr.write(prefix(entry.name, chunk));
  });
  child.on("exit", (code) => {
    if (code && !shuttingDown) {
      console.error(`[${entry.name}] exited with code ${code}`);
      shutdown(code);
    }
  });

  return child;
});

let shuttingDown = false;

console.log("Meetagain dev servers starting...");
console.log("App: http://127.0.0.1:5173");
console.log("API: http://127.0.0.1:4000/health");
console.log("Press Ctrl+C to stop.");

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

function shutdown(code) {
  shuttingDown = true;
  for (const child of children) {
    child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(code), 200);
}

function prefix(name, chunk) {
  return chunk
    .toString()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => `[${name}] ${line}\n`)
    .join("");
}
