---
name: work-session
description: "研发工作会话全周期管理（整合 start-work / task-handover / todo-management）：会话启动 TAPD 状态对账与服务探活、本地 docs/00-7待办/ 归档审计、代码 TODO/Issue 汇总、结构化任务交接及基于 Git 提交的日报生成。"
---

# 研发工作会话全周期管理 (`work-session`)

> **单子仓本地模式**：若当前仓库不存在 `.agents/skills/tapd-ops/scripts/workitem_ops.py`（单子仓独立/外协克隆），自动跳过 TAPD 认领、`spec-pull/push`、评论与状态流转，仅读写本地 `docs/00-待办/`，并在完成汇报中注明「未回写 TAPD，需在主仓补做」。

## 模式路由

- **模式 A：启动工作 (`start-work`)** — 新会话或询问"下一步做什么"时执行；
- **模式 B：待办对账与归档 (`todo-audit`)** — 核对 `docs/00-7待办/` 与 TAPD 状态，汇总 TODO/Issue 并归档已完成目录；
- **模式 C：任务交接与日报 (`handover`)** — 总结本轮工作形成交接记录，或从 Git 提交生成日报。

---

## 模式 A：启动工作（≤10 行启动报告）

1. **本地与 TAPD 对账**（用户未指定具体目录时）：
   ```bash
   python3 .agents/skills/tapd-ops/scripts/workitem_ops.py local-status --dir docs/00-7待办
   ```
   标出「TAPD 已实现/已修复但本地未归档」「处理人不是自己」两类差异（只读不自动移动）。
2. **读取个人认领、CNB 工单与超期草案**（汇总为 ≤10 行启动看板，格式见 [references/board-and-patrol.md](./references/board-and-patrol.md)）：
   ```bash
   tapd-cli story list workspaceid=45169333 v_status=开发中 with_v_status=1 owner=<TAPD_ACTOR> limit=20
   tapd-cli bug list workspaceid=45169333 status=in_progress current_owner=<TAPD_ACTOR> limit=20
   python3 .agents/skills/work-session/scripts/notes_stale_check.py --days 14
   ```
   若已配置 `CNB_TOKEN`，可按 `references/board-and-patrol.md` 增量拉取未认领 CNB Issue（缺 Token 自动跳过并注明）。结合 `docs/02-规划/` 与未完成 `tasks.md` 输出三端合一启动看板（当前阶段 / 最高优先级 / 阻塞项 / 超期草案提醒 / 推荐行动）；需要运行调试时再探活端口（macOS `9xxx` / Linux `8xxx`）。

## 模式 B：待办对账、归档与 TODO 汇总

1. **只读核查**：`workitem_ops.py local-status --dir docs/00-7待办`；对照 `code-review` 与测试确认无残留核心 `TODO`/假绿灯，且 TAPD 验收评论齐全。
2. **本地归档**：TAPD 已 `已实现` / `已修复` 的专案用普通 `mv` 移至 `docs/00-7待办/已完成/`（本地目录不进 git，禁止 `git mv`）。
3. **代码 TODO 与 Notes 草案巡检**：扫描 `TODO:` / `FIXME:`（跳过 `node_modules`、`.git`、`.venv`）及未完成 `tasks.md`；同时运行 `notes_stale_check.py --days 14` 提示超 14 天未流转的 `.agents/notes/proposed/` 草案拍板（转 `implemented/` 或 `rejected/`）。

## 模式 C：结构化交接与日报

- **交接模式**：梳理「当前目标 / 已完成事项 / 修改文件清单（按文档/前端/后端/测试/配置分组）/ 关键决策 / 待完成 & 待验证 checklist / 已验证命令与结果 / 风险与下一步」，写入当前专案目录（非 `YYYY-MM-DD` 命名）；需他人接手或有阻塞时同步在 TAPD 写评论。
- **日报模式**：`git log --since="<date> 00:00:00" --until="<date> 23:59:59" --stat` 提取真实变更并按业务模块归类输出进度摘要。
