# Meetagain API

NestJS API 服务。当前 MVP 默认使用内存数据源，方便在没有 Docker/PostgreSQL 的机器上验证完整业务流。

## 命令

```bash
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/api check
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/api test
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/api start
```

## 种子账号

- `user-ada@meetagain.local`
- `user-lin@meetagain.local`
- `user-mika@meetagain.local`
- `user-zoe@meetagain.local`

所有信号列表响应都不得包含经纬度、区域哈希或具体相遇地点。
历史相遇详情可返回坐标供地图组件使用，但 UI 不得直接渲染经纬度文本。
打招呼与轻聊天接口包含 `/greetings`、`/greetings/:id/accept`、`/chats`、`/chats/:id/messages`。
