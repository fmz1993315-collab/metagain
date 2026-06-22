import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const apiPort = 6100 + Math.floor(Math.random() * 300);
const mobilePort = 6500 + Math.floor(Math.random() * 300);
const apiUrl = `http://127.0.0.1:${apiPort}`;
const mobileUrl = `http://127.0.0.1:${mobilePort}`;
const outputDir = "output/playwright";

const api = spawn("node", [".tools/pnpm/bin/pnpm.cjs", "--filter", "@meetagain/api", "start"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    API_PORT: String(apiPort),
    JWT_SECRET: "fullstack-smoke-secret"
  },
  stdio: ["ignore", "pipe", "pipe"]
});

const mobile = spawn(
  "node",
  [".tools/pnpm/bin/pnpm.cjs", "--dir", "apps/mobile", "exec", "vite", "--host", "127.0.0.1", "--port", String(mobilePort)],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      VITE_API_URL: apiUrl
    },
    stdio: ["ignore", "pipe", "pipe"]
  }
);

let apiOutput = "";
let mobileOutput = "";
api.stdout.on("data", (chunk) => {
  apiOutput += chunk.toString();
});
api.stderr.on("data", (chunk) => {
  apiOutput += chunk.toString();
});
mobile.stdout.on("data", (chunk) => {
  mobileOutput += chunk.toString();
});
mobile.stderr.on("data", (chunk) => {
  mobileOutput += chunk.toString();
});

let browser;

try {
  await mkdir(outputDir, { recursive: true });
  await waitFor(`${apiUrl}/health`, () => apiOutput, "API");
  await waitFor(mobileUrl, () => mobileOutput, "Mobile");

  browser = await launchChrome();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  await page.goto(mobileUrl, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__MEETAGAIN_DATA_SOURCE === "api");
  await page.getByText("信号列表").waitFor({ state: "visible" });
  await page.getByRole("heading", { name: "Lin" }).waitFor({ state: "visible" });
  await page.getByText("10 格信号").first().waitFor({ state: "visible" });
  await page.getByText("不会展示实时位置").waitFor({ state: "visible" });

  const bodyText = await page.locator("body").innerText();
  for (const forbidden of ["latitude", "longitude", "areaHash", "附近的人", "实时追踪"]) {
    if (bodyText.includes(forbidden)) {
      throw new Error(`Fullstack UI exposes forbidden term: ${forbidden}`);
    }
  }

  await page.getByRole("button", { name: "信号筛选" }).click();
  await page.getByText("列表展示门槛").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "10 格" }).first().click();
  await page.getByText("信号筛选已更新").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "关闭筛选" }).click();
  await page.getByRole("button", { name: "打开最近遇见列表" }).click();
  await page.getByText("完整列表").waitFor({ state: "visible" });
  await page.getByText("Zoe").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "返回信号列表" }).click();

  await page.getByRole("button", { name: "打招呼" }).first().click();
  await page.getByText(/已向 Lin 发送打招呼|打招呼已发送过|已和 Lin 解锁会话/).waitFor({ state: "visible" });

  await page.getByRole("button", { name: /查看 Lin 的历史相遇位置/ }).click();
  await page.getByText("历史相遇位置").waitFor({ state: "visible" });
  await page.getByText("静安寺地铁站 2 号口").first().waitFor({ state: "visible" });
  await page.getByText("相遇点").first().waitFor({ state: "visible" });
  await page.getByRole("dialog", { name: "历史相遇位置" }).getByRole("button", { name: "打开坐标" }).click();
  await page.getByText("仅展示已累积信号的地点").waitFor({ state: "visible" });
  await page.getByText("武康路咖啡店门口").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "返回历史相遇位置" }).click();
  await page.screenshot({ path: `${outputDir}/fullstack-mobile-detail.png`, fullPage: true });
  await page.getByRole("dialog", { name: "历史相遇位置" }).getByRole("button", { name: "打招呼" }).click();
  await page.getByText(/已向 Lin 发送打招呼|打招呼已发送过|已和 Lin 解锁会话/).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "关闭详情" }).click();

  await page.getByRole("button", { name: "消息" }).click();
  await page.getByText("会话").waitFor({ state: "visible" });
  await page.getByText("Lin").waitFor({ state: "visible" });
  await page.getByRole("button", { name: /Lin/ }).click();
  await page.getByLabel("输入消息").fill("很高兴正式认识你。");
  await page.getByRole("button", { name: "发送消息" }).click();
  await page.getByText("很高兴正式认识你。").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "返回消息" }).click();

  await page.getByRole("button", { name: "资料" }).click();
  await page.getByText("我的资料").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "添加照片" }).click();
  await page.getByText("已添加第 4 张照片").waitFor({ state: "visible" });
  await page.getByRole("button", { name: /联系方式/ }).click();
  await page.getByText("联系方式 可在筛选或隐私中调整").waitFor({ state: "visible" });

  await page.getByRole("button", { name: "隐私" }).click();
  await page.getByText("隐私设置").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "切换" }).first().click();
  await page.getByText("已暂停信号累积").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "切换" }).nth(1).click();
  await page.getByText("已开启隐身").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "查看" }).click();
  await page.getByText("不保存明文联系人").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "管理" }).click();
  await page.getByText("当前没有手动屏蔽用户").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "调整" }).click();
  await page.getByRole("dialog", { name: "信号筛选面板" }).getByText("打招呼门槛").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "关闭筛选" }).click();

  await page.screenshot({ path: `${outputDir}/fullstack-mobile-signals.png`, fullPage: true });
  await context.close();
  console.log("Fullstack smoke passed.");
} finally {
  await browser?.close().catch(() => {});
  api.kill("SIGTERM");
  mobile.kill("SIGTERM");
}

async function launchChrome() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return chromium.launch({
      executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true
    });
  }
}

async function waitFor(url, getOutput, label) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw new Error(`${label} did not start in time.\n${getOutput()}`);
}
