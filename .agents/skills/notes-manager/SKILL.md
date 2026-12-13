---
name: notes-manager
description: "Agent 决策与工程教训沉淀技能（替代原 memory-manager）：负责将排查复盘中的架构决策、持久化陷阱与被淘汰方案按生命周期写入 .agents/notes/{proposed,implemented,rejected,archived}/，并确保符合 docs_lint.py 校验格式与 One Home Per Fact 边界。"
---

# 决策与工程教训沉淀 (`notes-manager`)

> **职责边界**：`.agents/notes/` 记录「为什么这么做、放弃了哪些替代方案、如何验证」；具体的代码硬红线放入对应目录的 `AGENTS.md` 或 `.agents/rules/`，日常工作流放入 `.agents/skills/`，避免在 notes 中重复维护操作手册。

## 1. 生命周期目录

- `.agents/notes/proposed/`：待拍板的设计草案；
- `.agents/notes/implemented/`：已落地的决策结论（用现时态描述）；
- `.agents/notes/rejected/`：被否决的方案与否决理由（避免日后重复踩坑）；
- `.agents/notes/archived/`：已过期或由新架构替代的历史归档（只读不改）。

## 2. 强制文件格式（受 `docs_lint.py` 门禁校验）

文件命名：`YYYY-MM-DD-<中文主题>.md`（日期前缀用于排序，主题必须中文；`Agent`、`SSE`、`API` 等专有名词可保留英文；`README.md` / `AGENTS.md` 例外），内容必须包含：

```markdown
# Agent Note: <简明中文或英文标题>

Date: YYYY-MM-DD
Status: proposed | implemented | rejected
TAPD: <可选: 19位工作项ID>
PR: <可选: org/repo#number>

## Problem

描述触发本次决策的问题、现场现象或上下文瓶颈。

## Alternatives considered

- **方案 A**：...（为何放弃）
- **方案 B（采用）**：...（核心取舍与验证方式）

## Consequences

- 决策生效后的约束、边界与后续动作。
- 识别信号：`<代码/配置特征>`、`<另一特征>`（**`rejected/` 必填**；其余目录可选，写了也不参与否决匹配）
```

*(注：移入 `archived/` 时保留原 `Status` 不改或设为 `implemented`/`rejected`，其余目录 `Status` 必须与所在目录名一致。)*

**`rejected/` 的识别信号行是硬门禁**：`## Consequences` 内必须有一行 `识别信号：…`，用反引号列出「看到什么代码/配置说明又走回已否决路线」（如 `` `MessagesState` ``、`` `pnpm link` ``）。该行是 `plan_audit_guard.py` 唯一机器读取的否决词表，也是 `docs_lint.py` 的 `AGENT_NOTE_REJECT_SIGNAL_MISSING` / `AGENT_NOTE_REJECT_SIGNAL_EMPTY` 校验对象——缺失或只写「无」「待补」会直接判定门禁失败；不要把合规替代方案写进这行，会让 `/a-plan` 告警失真。

## 3. 写入与校验流程

1. 先检索 `.agents/notes/` 与相关目录 `AGENTS.md`，确认是否已有同类记录。
2. 新建或迁移笔记，同步在需要追溯的规则/文档中用链接引用（不复制正文）。
3. 运行校验确认通过：
   ```bash
   python3 scripts/docs/docs_lint.py --scope main --check-agent-config
   ```
