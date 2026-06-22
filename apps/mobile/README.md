# Meetagain Mobile

React Native Web + Vite 本地预览。首屏为信号列表，底部导航切换信号、消息、资料和隐私。

## 命令

```bash
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile check
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile test
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile dev
node ../../.tools/pnpm/bin/pnpm.cjs --filter @meetagain/mobile build
```

界面约束：

- 不展示实时位置。
- 信号详情可以展示每次历史相遇位置，但不能直接展示经纬度文本。
- “打开坐标”进入内置历史地图，只渲染已累积信号的历史点。
- 不展示行动轨迹或对方实时位置。
- 打招呼按钮必须受信号门槛控制。
- 未解锁会话不能发送消息；MVP 只支持 1-300 字文本聊天。
