---
name: infra-git-auto-suite
description: Git 自动化套件（提交→PR 全流程） / Git Automation Suite (commit→PR pipeline)。通过单条指令完成从代码变更分析、智能分组分桶、独立验证到原子提交的全过程。默认强制分组提交（分桶提交）、独立门禁验证、TAPD 关联前置校验、严禁跨领域大杂烩提交。适用场景：保持提交历史清晰可追溯、原子化代码审查、按架构领域智能拆分提交、多端协同高质量交付。关键词：Git自动化/Git提交/分组提交/分桶提交/PR创建/代码审查/选择性提交/智能分类/原子提交/git auto/commit automation/PR/git add/git commit/code review automation/smart commit。
---

# Git 自动化套件 (git-auto-suite)

AI 自主负责：**分析变更 → 智能分组分桶 → 决策独立验证 → 编写标准提交 → 原子执行**。`execute.py` 负责 Git/CLI 执行，内置跨领域防呆与 TAPD 关联前置校验。
载荷字段、领域速查表、冲突处理、子模块拓扑等长篇细则见 [references/payload-and-guardrails.md](references/payload-and-guardrails.md)，载荷契约见 [input.schema.json](input.schema.json)。

## 核心原则（强制）

### 0. 用户 Review 门禁
- **按需触发**：仅在用户明确要求提交/创建 PR 或显式调用本技能时执行，严禁常规开发结束时自动提交。
- **先呈现方案**：逐桶说明 ① 桶编号与拟定 Commit Message；② 划分依据；③ 文件清单（含删除/新增）；④ 独立验证命令。用户已明确授权「提交并推送」时，说明后可直接继续。
- **确定性优先、存疑后置**：先执行能明确判断且门禁通过的桶，存疑项汇总后在流程末尾统一咨询，不中途零散打断、不自行取舍。

### 0.1 提交前远端同步
- 提交前 `git pull --rebase --autostash`（`execute.py` 默认 `sync_before_commit: true`），避免陈旧基线导致分叉。
- 多仓顺序：**子仓先行**（拉取 → 验证 → 分桶提交 → 推送），再回主仓分桶提交，最后一个桶原子更新子模块指针，确保子模块新 HEAD 先于主仓 gitlink 落地。

### 0.2 TAPD 关联前置校验
- 每个业务桶的 `commit_message` 必须带 `--story=<19位> --user=<TAPD昵称>`（缺陷 `--bug=`、任务 `--task=`）；`--user` 取 `.env` 的 `TAPD_ACTOR`，不是本地账号。
- `execute.py` 在任何 git 操作前复用 `cnb-pr-check` 的 `check_commit_message` 校验，豁免 `chore(submodule|deps|release)`、`Merge`、`Revert`；`tapd_check: false` 可临时关闭，`cnb-pr-check` 缺失时自动跳过。
- 小改动挂「日常小修」需求 `1145169333001000108`。

### 1. 默认分组提交铁律
- 多领域、多模块、多职责变更必须拆成相互独立的桶，依次验证与提交；仅当全部变更本就局限于单一领域/职责时才形成单桶。
- 功能不完整、有已知缺口或含调试代码的文件留在原地，不进桶。

### 2. 跨领域混合禁令（红线）

| 禁令 | 正确做法 |
|---|---|
| 前后端混排 🚫 | 拆为 `backend` 桶与 `frontend` 桶 |
| `frontend-v2` 与 `admin-frontend` 混排 🚫 | 分别独立成桶 |
| 业务代码与 `docs/` 混排 🚫 | 业务提 `feat/fix`，文档独立提 `docs` |
| Alembic/模型与前端 UI 混排 🚫 | 数据库层先行，前端后行 |
| 重构/格式化与新功能混排 🚫 | `style`/`refactor` 单独先提 |
| `.agents/` 规则技能与业务代码混排 🚫 | 独立提 `chore(agent)` 或 `feat(skill)` |

领域体系：DB → 后端 → 用户端 → 管理后台 → 文档 → 基建与规则（依赖拓扑自底向上）。

## 精简流程

```bash
# 1. 预检（解释器 / venv / pytest）
python3 .agents/skills/infra-git-auto-suite/execute.py --preflight
# 2. 变更分析
git status --porcelain && git diff --stat
# 3. 组装 buckets JSON（含 verify_cmds 与带 TAPD 关键字的 commit_message）后执行
python3 .agents/skills/infra-git-auto-suite/execute.py --input /tmp/git_commit_plan.json
```

- 默认 `push: false`；向 `main`/`master`/`develop` 推送须同时 `push: true` 与 `push_to_protected: true`（等同记录用户明确授权）。
- 只执行普通 `git push`，严禁 `--force`；推送前核对所有 push url（GitHub + CNB 双远端）无分叉。
- 某桶验证失败只回滚该桶暂存，不影响已提交桶。
- 冲突默认**语义合并、保留双方改动**，禁用 `-X ours|theirs` 与强推；合并后重跑受影响桶验证。

## 完成后汇报

逐桶给出 Commit SHA、提交信息与验证结果；列出推送结果（含双远端）、跳过/存疑项与待确认事项。通过项不展开，只保留一行结论。

## 相关技能与规则

- `git-commit-message`（中文规范、双远端）、`global-standards`（严禁大杂烩提交）、`cnb-pr-check`（TAPD 关联门禁）、`code-review`（SSLM 提交前审查）、`testing-standards`（解释器路径与定向单测）。
