import { readFileSync } from "node:fs";

const app = readFileSync("apps/mobile/src/App.tsx", "utf8");
const css = readFileSync("apps/mobile/src/styles.css", "utf8");

const requiredAppTerms = [
  "信号列表",
  "我的资料",
  "隐私设置",
  "历史相遇位置",
  "不会展示实时位置",
  "打招呼门槛",
  "联系方式默认隐藏",
  "信号筛选"
];

for (const term of requiredAppTerms) {
  if (!app.includes(term)) {
    throw new Error(`Mobile UI missing required term: ${term}`);
  }
}

if (app.includes("附近的人")) {
  throw new Error("Mobile UI should not expose map or nearby-people positioning.");
}

if (!css.includes("@media (max-width: 520px)") || !css.includes("@media (max-width: 360px)")) {
  throw new Error("Mobile CSS is missing compact viewport safeguards.");
}

if (/border-radius:\s*(?:9|[1-9]\d)px/.test(css)) {
  throw new Error("Cards and controls should keep border radius at 8px or less.");
}

const semanticTokens = ["--signal:", "--greeting:", "--privacy:", "--ink:"].filter((token) => css.includes(token)).length;
if (semanticTokens < 4) {
  throw new Error("Mobile palette should use semantic functional colors, not one dominant hue.");
}

console.log("Mobile review passed.");
