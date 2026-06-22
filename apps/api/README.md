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

所有信号列表响应都不得包含经纬度、区域哈希或具体相遇地点。

