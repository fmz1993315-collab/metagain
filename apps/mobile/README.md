# Meetagain Mobile

React Native Web + Vite 本地预览。首屏为信号列表，底部导航切换资料和隐私。

## 命令

```bash
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile check
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile test
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile dev
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile build
```

界面约束：

- 不展示实时位置。
- 信号详情可以展示每次历史相遇位置。
- 不展示行动轨迹或对方实时位置。
- 打招呼按钮必须受信号门槛控制。
