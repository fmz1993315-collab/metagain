# Meetagain

Meetagain 是一款极简缘分社交 App。它基于真实物理相遇累积“信号”，信号达到门槛后才允许打招呼。

开发前先阅读 [`context.md`](./context.md)。该文件是项目从 0 到 1 的产品、技术、隐私和工作步骤基准。

## 本地工具

当前机器没有全局 `npm` 和 Docker，项目已使用本地 `.tools/pnpm` 完成包管理器准备。命令示例：

```bash
node .tools/pnpm/bin/pnpm.cjs install
node .tools/pnpm/bin/pnpm.cjs check
node .tools/pnpm/bin/pnpm.cjs test
```

如果你的环境已有 `pnpm`，也可以直接运行：

```bash
pnpm install
pnpm check
pnpm test
```

## 目录

```text
apps/api       NestJS API 服务
apps/mobile    React Native Web 本地预览与移动端界面代码
packages/shared 共享类型、信号规则和测试
```

## 本地运行

```bash
node .tools/pnpm/bin/pnpm.cjs install
node .tools/pnpm/bin/pnpm.cjs dev
```

启动后访问：

- App: http://127.0.0.1:5173
- API: http://127.0.0.1:4000/health

如果只想查看静态界面，也可以先构建：

```bash
node .tools/pnpm/bin/pnpm.cjs build:mobile
```

然后打开 `apps/mobile/dist/index.html`。

数据库目标栈为 PostgreSQL + PostGIS，缓存目标栈为 Redis。若本机无 Docker/PostgreSQL/Redis，API 会先使用内存数据源完成本地业务流验证；数据库迁移 SQL 仍会作为权威结构设计维护。

## 检查

```bash
node .tools/pnpm/bin/pnpm.cjs check
node .tools/pnpm/bin/pnpm.cjs test
node .tools/pnpm/bin/pnpm.cjs review
node .tools/pnpm/bin/pnpm.cjs smoke:api
node .tools/pnpm/bin/pnpm.cjs smoke:mobile
node .tools/pnpm/bin/pnpm.cjs smoke:fullstack
node .tools/pnpm/bin/pnpm.cjs build:mobile
```

当前环境没有 Docker，因此数据库容器集成测试不能在本机执行。具备 Docker 的环境可以使用根目录 `docker-compose.yml` 启动 PostgreSQL/PostGIS、Redis 和 API。
