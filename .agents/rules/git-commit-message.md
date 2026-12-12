---
trigger: always_on
---

# Git 提交、子模块与评审门禁规范

> **Scope (Globs)**: `["*"]`

## 1. 用户评审与提交门禁 (强制)

- **提交与修改解耦**：代码修改、静态检查、测试及日志排查完成后，**严禁未经用户明确授权私自执行 `git commit` 或 `git push`**。
- **汇报流程**：呈报变更文件列表、修改摘要与真实命令输出凭据，改动保留在本地工作区等待 Review；仅在用户明确指示提交或要求起草提交信息时，方可给出 Conventional Commits 并执行。日常答复不附带建议提交信息。

## 2. 提交格式与双远端推送

- **格式**：`<type>(<scope>): <中文描述>`（或 `<type>: <中文描述>`），严格简体中文、不超过 100 字符；Type：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `chore`。自动化格式化变更独立用 `style`/`chore`，不与 `feat`/`fix` 混交。
- **推送目标**：`origin` 已配置双 pushurl（GitHub + cnb.cool），执行 `git push origin <branch>` 后需确认两端均同步，任一端失败须修复后重推。

## 3. TAPD 关联门禁（业务提交）

- 每条业务提交须携带 `--story=<19位>` / `--bug=<19位>` / `--task=<19位>` 与 `--user=<TAPD昵称>`（默认取 `.env` 的 `TAPD_ACTOR`）；小修挂 `--story=1145169333001000108`。禁止页面短 ID。
- 豁免提交：`chore(submodule|deps|release): ...`、`Merge ...`、`Revert ...`、`revert: ...`。
- 提交/PR 前运行门禁并确保 `status: ok`：
  `python3 .agents/skills/cnb-pr-check/scripts/pr_tapd_check.py check-git --base origin/main --head HEAD`

## 4. Git Submodule 多仓提交流程

经用户确认提交后，按以下顺序执行：
1. 先进入发生改动的子模块（`tilo-backend-app`、`tilo-core-engine`、`frontend-v2`、`admin-frontend`、`prod-dev-ops`、`sdks/tilo-content-kit`）提交并推送。
2. 再回到主仓更新子模块指针：`git add <subrepo> && git commit -m "chore(submodule): 对齐子模块最新指针" && git push origin <branch>`。

## 5. 相关技能

- **`infra-git-auto-suite`**：变更分析、分桶原子提交与推送流水线。
- **`cnb-pr-check`**：Commit / PR 与 TAPD 工作项关联门禁检查。
