import { existsSync, readFileSync } from "node:fs";

const requiredFiles = [
  "context.md",
  "package.json",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  ".env.example",
  "README.md"
];

const requiredContextTerms = [
  "反复相遇",
  "隐私优先",
  "从 0 到 1 开发步骤",
  "PostgreSQL",
  "PostGIS",
  "10 米",
  "3 小时",
  "不展示实时位置",
  "每个输出物生成后必须检查"
];

for (const file of requiredFiles) {
  if (!existsSync(file)) {
    throw new Error(`Missing required file: ${file}`);
  }
}

const context = readFileSync("context.md", "utf8");
for (const term of requiredContextTerms) {
  if (!context.includes(term)) {
    throw new Error(`context.md missing required term: ${term}`);
  }
}

if (/TODO|TBD|待定|占位/.test(context)) {
  throw new Error("context.md contains unresolved placeholder text.");
}

console.log("Project review passed.");
