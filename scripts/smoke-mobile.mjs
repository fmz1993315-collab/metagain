import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const port = 5300 + Math.floor(Math.random() * 500);
const baseUrl = `http://127.0.0.1:${port}`;
const outputDir = "output/playwright";

const server = spawn(
  "node",
  [".tools/pnpm/bin/pnpm.cjs", "--dir", "apps/mobile", "exec", "vite", "--host", "127.0.0.1", "--port", String(port)],
  {
    cwd: process.cwd(),
    env: { ...process.env, VITE_API_URL: "http://127.0.0.1:9" },
    stdio: ["ignore", "pipe", "pipe"]
  }
);

let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});

let browser;

try {
  await mkdir(outputDir, { recursive: true });
  await waitForServer(baseUrl);
  browser = await launchChrome();

  await verifyViewport({
    name: "mobile",
    viewport: { width: 390, height: 844 },
    screenshotPrefix: "mobile"
  });

  await verifyViewport({
    name: "compact",
    viewport: { width: 360, height: 780 },
    screenshotPrefix: "compact"
  });

  await verifyViewport({
    name: "desktop",
    viewport: { width: 1280, height: 900 },
    screenshotPrefix: "desktop"
  });

  console.log("Mobile browser smoke passed.");
} finally {
  await browser?.close().catch(() => {});
  server.kill("SIGTERM");
}

async function verifyViewport({ name, viewport, screenshotPrefix }) {
  const context = await browser.newContext({
    viewport,
    isMobile: viewport.width < 600,
    hasTouch: viewport.width < 600
  });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "networkidle" });

  await expectText(page, "信号列表");
  await expectText(page, "不会展示实时位置");
  await expectText(page, "历史相遇位置");
  await expectText(page, "打招呼");
  await waitForImages(page);
  await assertNoForbiddenRealtimeText(page);
  await assertNoHorizontalOverflow(page, name);
  await page.getByRole("button", { name: "信号筛选" }).click();
  await expectText(page, "列表展示门槛");
  await page.getByRole("button", { name: "关闭筛选" }).click();
  await page.getByRole("button", { name: "打开最近遇见列表" }).click();
  await expectText(page, "完整列表");
  await expectText(page, "Zoe");
  await page.getByRole("button", { name: "返回信号列表" }).click();
  await page.getByRole("button", { name: /查看 Lin 的历史相遇位置/ }).click();
  await expectText(page, "静安寺地铁站");
  await expectText(page, "相遇点");
  await page.getByRole("dialog", { name: "历史相遇位置" }).getByRole("button", { name: "打开坐标" }).click();
  await expectText(page, "仅展示已累积信号的地点");
  await expectText(page, "武康路咖啡店门口");
  await page.getByRole("button", { name: "返回历史相遇位置" }).click();
  await page.screenshot({ path: `${outputDir}/${screenshotPrefix}-detail.png`, fullPage: true });
  await page.getByRole("button", { name: "关闭详情" }).click();
  await page.screenshot({ path: `${outputDir}/${screenshotPrefix}-signals.png`, fullPage: true });

  await page.getByRole("button", { name: "消息" }).click();
  await expectText(page, "打招呼");
  await expectText(page, "已解锁");
  await page.getByRole("button", { name: "接受" }).click();
  await page.getByRole("button", { name: "返回消息" }).waitFor({ state: "visible" });
  await page.getByLabel("输入消息").fill("你好，很高兴认识你。");
  await page.getByRole("button", { name: "发送消息" }).click();
  await expectText(page, "你好，很高兴认识你。");
  await page.getByRole("button", { name: "返回消息" }).click();
  await assertNoHorizontalOverflow(page, `${name}:messages`);

  await page.getByRole("button", { name: "资料" }).click();
  await expectText(page, "我的资料");
  await expectText(page, "3/10");
  await waitForImages(page);
  await page.getByRole("button", { name: "添加照片" }).click();
  await expectText(page, "已添加第 4 张照片");
  await page.getByRole("button", { name: /年龄范围/ }).click();
  await expectText(page, "年龄范围 可在筛选或隐私中调整");
  await assertNoHorizontalOverflow(page, `${name}:profile`);
  await page.screenshot({ path: `${outputDir}/${screenshotPrefix}-profile.png`, fullPage: true });

  await page.getByRole("button", { name: "隐私" }).click();
  await expectText(page, "隐私设置");
  await expectText(page, "通讯录屏蔽");
  await expectText(page, "联系方式默认隐藏");
  await page.getByRole("button", { name: "切换" }).first().click();
  await expectText(page, "已暂停信号累积");
  await page.getByRole("button", { name: "查看" }).click();
  await expectText(page, "不保存明文联系人");
  await page.getByRole("button", { name: "调整" }).click();
  await expectText(page, "打招呼门槛");
  await page.getByRole("button", { name: "关闭筛选" }).click();
  await assertNoHorizontalOverflow(page, `${name}:privacy`);
  await page.screenshot({ path: `${outputDir}/${screenshotPrefix}-privacy.png`, fullPage: true });

  await context.close();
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

async function waitForServer(url) {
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
  throw new Error(`Mobile dev server did not start in time.\n${serverOutput}`);
}

async function expectText(page, text) {
  const locator = page.getByText(text, { exact: false }).first();
  await locator.waitFor({ state: "visible", timeout: 5_000 });
}

async function assertNoForbiddenRealtimeText(page) {
  const body = await page.locator("body").innerText();
  for (const term of ["areaHash", "latitude", "longitude", "附近的人", "实时追踪"]) {
    if (body.includes(term)) {
      throw new Error(`UI exposes forbidden realtime/map term: ${term}`);
    }
  }
}

async function waitForImages(page) {
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete && image.naturalWidth > 0)
  );
}

async function assertNoHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const overflowing = [...document.querySelectorAll("body *")]
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          className: String(node.getAttribute("class") ?? ""),
          text: String(node.textContent ?? "").slice(0, 60),
          left: rect.left,
          right: rect.right,
          width: rect.width
        };
      })
      .filter((item) => item.width > 0 && (item.left < -1 || item.right > viewportWidth + 1));
    return {
      viewportWidth,
      documentWidth: document.documentElement.scrollWidth,
      overflowing
    };
  });

  if (result.documentWidth > result.viewportWidth + 1 || result.overflowing.length > 0) {
    throw new Error(`Horizontal overflow in ${label}: ${JSON.stringify(result, null, 2)}`);
  }
}
