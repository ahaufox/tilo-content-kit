---
trigger: model_decision
description: 多仓文档体系分层归属、本地开发文档（不进 git、以 TAPD 为准）命名与归档、代码变更触发文档更新规范。
globs: "docs/**/*, */docs/**/*, AGENTS.md, */AGENTS.md, contracts/**/*"
---

# 多仓文档分层与研发协同联动规范 (Docs Linkage)

> **Scope (Globs)**: `["docs/**/*", "*/docs/**/*", "AGENTS.md", "*/AGENTS.md", "contracts/**/*"]`

本规范定义 `law_tech` 主仓与 5 个 Git Submodule 子仓（`tilo-backend-app`、`tilo-core-engine`、`frontend-v2`、`admin-frontend`、`prod-dev-ops`）在微服务架构拆分下的文档归属边界、本地开发文档与 TAPD 的关联方式以及代码变更联动要求。

---

## 1. 文档落位三问判定法

新建或迁移任何研发文档前，按顺序回答以下三个问题以确定物理存储路径：

1. **是否仅约束单一子仓内部实现？**
   - **是**：落入对应子仓 `<subrepo>/docs/{adr,architecture,operations}/`，不放入主仓 `docs/`（专案开发文档不在此列，见 §2）。
   - **否**：进入第 2 问。
2. **是否属于跨 ≥2 个仓库的服务接口、兼容基线、拓扑或联调协议？**
   - **是**：REST/Schema 结构以提供方子仓 `contracts/openapi-*.json` 为唯一事实来源；版本配套、演进台账、服务拓扑与跨仓 ADR 落入主仓 `docs/08-跨仓协同/`；消费方所需的只读参考副本由工具投影至 `<subrepo>/docs/contracts-ref/`。
   - **否**：进入第 3 问。
3. **是否属于全业务线共享的产品战略、PRD、法律领域研究、品牌设计或全栈通用工程准则？**
   - **是**：落入主仓 `docs/{01-版本记录,02-规划,03-技术/08-规范与契约,04-研究,05-知识资产,06-设计,07-市场}/` 或 `.agents/rules/`。

> **开放协作仓安全红线**：`tilo-backend-app`、`frontend-v2`、`admin-frontend` 为面向外部协作的开放子仓（`is_external_collab = true`），其文档与规则目录中不得写入真实 API Key、RFC1918 内网私有 IP、硬编码 `X-Internal-Token` 密钥或私有 Prompt 配方正文。
> **子仓自治记忆边界**：各子仓 `.agents/rules/memory-*.md` 为子仓本地自治的 Hermes 记忆载体，允许存在并在子仓内自行维护，但主仓不得向其分发（禁止进入 `rules_allowlist`）；其正文与子仓全部文档同等受脱敏扫描（`docs_lint.py --check-sensitive`）约束。

---

## 2. 本地开发文档（不进 git，以 TAPD 为准）

需求正文、需求完成情况与缺陷以 TAPD 为准（认领、建单边界与回写节点见 `infra-tapd-integration-standards.md §6`）。本地专案文档只承载开发细节，仅本机可见。

### 2.1 定位与 git 边界

- 本地专案目录存放 `spec.md`（TAPD 需求描述的只读快照）、`plan.md`、`tasks.md`、`plan-review.md` 等开发文档。
- 主仓 `docs/00-7待办/` 与各子仓 `docs/00-待办/` 整体列入 `.gitignore`，不提交、不推送。需要他人知晓的信息（开始、方案要点、提测、验收、阻塞）回写 TAPD，不通过 git 共享本地文档。
- 所有专案（包括只改单个子仓的）统一放在主仓 `docs/00-7待办/`，涉及哪些仓库写在 `plan.md`。仅在未挂载主仓的单子仓独立克隆环境下，退回 `<subrepo>/docs/00-待办/`，命名规则相同。

### 2.2 目录命名与结构

- 目录名为 `story-<7位>-<中文主题>` 或 `bug-<7位>-<中文主题>`。7 位是 19 位长 ID 去掉固定前缀 `114516933300` 后的后缀，转换由 `tapd-ops` 统一提供，前缀不符即报错。
- 本地文档头部、TAPD 评论与 commit 关键字一律写 19 位长 ID；7 位后缀只用于本地目录名。
- `docs/00-7待办/` 下平铺一层，不按技术域（`01-前端` / `02-backend` / `03-core-backend` / `04-混合`）或状态（`待处理`）分层；不再使用 NNN 三位编号与取号占位。
- 需求在 TAPD 流转为 `已实现`（缺陷为 `已修复`）后，用普通 `mv` 把目录移到同级 `已完成/`。本地位置与 TAPD 状态不一致时以 TAPD 为准。
- 未命中建单边界的小改动不建本地目录。

### 2.3 历史归档

- 2026-12-10 之前的 `已完成/` 历史目录原样保留在本机，不改名、不补建 TAPD；退出 git 跟踪前的版本可从 git 历史找回。
- 两份发版回归测试检查清单属于测试资产，存放在 `docs/01-版本记录/回归测试/`，继续随 git 跟踪。

---

## 3. 代码变更触发文档更新规则表

| 代码 / 工程变更动作 | 同步更新的文档或制品 | 门禁校验机制 |
| :--- | :--- | :--- |
| 新增/修改/废弃对外 HTTP 路由或请求响应 Schema | 重新导出子仓 `contracts/openapi-*.json`，更新 `@tilo/api-client` / `tilo-core-sdk`，并在 `docs/08-跨仓协同/interface-changelog.md` 追加记录 | `check_contract_compat.sh`、`release_gate_audit.sh` |
| 修改 `global_ctx` 字段或公共 SSE 事件协议 | 更新主仓 `global_ctx` 规范或 `tilo-core-engine/contracts/sse-events.md`，执行 `infra-rules-skills-sync/execute.py --sync-subrepos` 刷新 `contracts-ref/` | `docs_lint.py --check-projections` |
| 新增微服务、变更标准端口、调整环境变量或网关转发 | 更新 `docs/08-跨仓协同/service-topology.md` 及关联子仓 `docs/operations/` | PR 检查清单、`docs_lint.py` |
| 子仓内部新增核心模块分层或重大单仓技术选型 | 更新 `<subrepo>/docs/architecture/` 或新增 `<subrepo>/docs/adr/`，按需校准 `<subrepo>/AGENTS.md` | PR 检查清单、`docs_lint.py` |
| 完成需求或缺陷的开发验收 | TAPD 写验收评论并流转状态；本地专案目录 `mv` 至 `docs/00-7待办/已完成/`（本地，不进 git） | `infra-tapd-integration-standards.md §6` |
| 执行 `release_tag.sh` 多仓协同发版打标 | 更新 `docs/08-跨仓协同/compatibility-matrix.md` 与 `docs/01-版本记录/CHANGELOG.md` | `release_gate_audit.sh`、`release_tag.sh --analyze` |

---

## 4. 薄索引 `AGENTS.md` 与只读投影约束

1. **薄索引上限（`<= 120` 行）**：主仓与全部 5 个子仓根目录均维护一份 `AGENTS.md`，物理行数不超过 **120 行**，仅承载启动/验证命令速查、模块与 `docs/` 导航、核心契约入口及 Top 5 高频踩坑提示，长篇规则与架构说明下沉至 `.agents/rules/` 或 `docs/`。
2. **禁止直改投影与镜像**：`<subrepo>/docs/contracts-ref/` 下的只读协议投影副本及各编辑器镜像目录（`.cursor`、`.claude`、`.trae` 等）均由 `infra-rules-skills-sync` 单向生成，修改须回到主源后重新同步。
