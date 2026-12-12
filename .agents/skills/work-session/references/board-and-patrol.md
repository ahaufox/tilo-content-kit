# work-session 三端看板与停滞巡检参考

> 入口见 [../SKILL.md](../SKILL.md)。本文件定义新会话启动时 CNB × TAPD × Notes 三端合一看板与停滞草案巡检用法。

## 1. 超期 proposed 草案巡检（14 天阈值）

```bash
python3 .agents/skills/work-session/scripts/notes_stale_check.py --days 14 --json
```

- 超期草案应由负责人拍板流转：落地则 `mv` 至 `implemented/` 并更新 `Status: implemented`；放弃则 `mv` 至 `rejected/` 并写清否决理由。

## 2. CNB 待处理工单增量拉取（可选，缺 Token 自动跳过）

```bash
python3 .agents/skills/cnb-ops/scripts/issue_ops/watch_ops.py --help
```

- 当环境变量或 `.env` 未配置 `CNB_TOKEN` 时，跳过 CNB 查询并在启动看板注明 `CNB: 未配置 CNB_TOKEN 已跳过`，不阻断 TAPD 与本地专案汇总。

## 3. 三端合并启动看板格式（严格 ≤10 行）

```text
- 进行中需求/缺陷：<TAPD 个人开发中/处理中 条数与重点 ID>
- 本地未归档差异：<TAPD 已实现但 docs/00-7待办/ 未移动目录；或 无>
- CNB 待处理工单：<未认领/开放 Issue 摘要；或 未配置 CNB_TOKEN 已跳过>
- 决策草案提醒：<proposed/ 超 14 天待拍板条目；或 无超期草案>
- 推荐下一步：<1 条最高优先级可执行动作>
```
