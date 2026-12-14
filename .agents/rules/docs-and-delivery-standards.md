---
trigger: model_decision
description: 多仓文档归属、本地开发专案归档、任务闭环验收标准及 Agent 配置维护边界。
globs: "docs/**/*, */docs/**/*, AGENTS.md, */AGENTS.md, .agents/**/*"
---

# 文档治理、闭环验收与 Agent 配置规范

> **Scope (Globs)**: `["docs/**/*", "*/docs/**/*", "AGENTS.md", "*/AGENTS.md", ".agents/**/*"]`

## 1. 多仓文档落位与开放仓安全

- **三问落位**：单仓内部实现 → `<subrepo>/docs/{architecture,operations}/`，长期决策（why）统一沉淀至主仓 `.agents/notes/`；跨 ≥2 仓协议/台账 → 提供方 `contracts/openapi-*.json` + 主仓 `docs/08-跨仓协同/` + 只读投影 `<subrepo>/docs/contracts-ref/`；全业务线共享规范/PRD → 主仓 `docs/` 或 `.agents/rules/`。
- **开发专案（随 git 跟踪）**：`docs/00-7待办/` 与子仓 `docs/00-待办/` 均纳入 git 跟踪（含过程文档与附件产物），平铺 `story-<7位>-主题/`；`spec.md` 为 TAPD 只读快照，完成后移至 `已完成/`（已跟踪目录用 `git mv`），需求状态以 TAPD 为准。
- **开放协作仓脱敏**：`tilo-backend-app`、`frontend-v2`、`admin-frontend`、`sdks/tilo-content-kit` 禁含 API Key、RFC1918 内网 IP、硬编码 `X-Internal-Token` 与私有 Prompt 路径（门禁 `docs_lint.py --check-sensitive`）。

## 2. 任务闭环验收与双向对齐

- **闭环准入**：代码完整 + 增量静检/测试（`collected > 0`）+ 环境日志无报错 + 无核心未完 TODO + 保留在工作区待用户 Review；无法闭环须分档标注 `[UI 完成]` / `[联调完成]` / `[闭环完成]` 或 `[Mock]`。
- **Spec-Plan-Code 双向对齐**：编写 `spec`/`plan` 前先探测真实源码基线，阈值、字段与按钮文案须由真实代码反推校准；替换/合并用例须做断言覆盖对账；改动范围收敛于任务清单。

## 3. Agent 配置与同步治理

- **SSOT 与只读镜像**：所有编辑只改各级 `AGENTS.md` 与 `.agents/` 源文件，禁止直改 `.codebuddy/`、`.kiro/`、`.lingma/`、`.opencode/`、`.trae/`、`.mimocode/`、`.gemini/` 镜像或 `<subrepo>/docs/contracts-ref/` 投影；同步走 `infra-rules-skills-sync`。
- **预算与扁平结构**：根 `AGENTS.md` ≤120 行、目录级 ≤70 行、`always_on` 总字节 ≤8 KB；`.agents/rules/` 与 `.agents/skills/` 保持扁平，禁止静默扩大代理工具权限或引入未审计的高危自动写入。

## 4. 相关技能

- **`infra-rules-skills-sync`** / **`work-session`** / **`docs-writer`** / **`notes-manager`**
