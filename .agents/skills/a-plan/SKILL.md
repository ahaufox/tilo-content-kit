---
name: "a-plan"
description: "实施方案规划工作流。先在 TAPD 认领需求，基于代码现状穿透核查，在本地专案目录生成单一精简的 plan.md 并执行前置静态审计，定稿后把方案要点回写 TAPD。适用场景：新功能设计、技术方案制定、从 spec 到 plan。关键词：方案规划/实施计划/plan/architecture plan。"
argument-hint: "19 位或 7 位需求/缺陷 ID、story-<7位> / bug-<7位> 目录，或规划指导"
compatibility: "需要 .specify/ 目录、plan_audit_guard.py 与 tapd-ops 技能（TAPD_TOKEN、TAPD_ACTOR）"
user-invocable: true
disable-model-invocation: false
---

# 实施方案规划 (`/a-plan`)

> **单子仓本地模式**：若当前仓库不存在 `.agents/skills/tapd-ops/scripts/workitem_ops.py`（单子仓独立/外协克隆），自动跳过 TAPD 认领、`spec-pull/push`、评论与状态流转，仅读写本地 `docs/00-待办/`，并在完成汇报中注明「未回写 TAPD，需在主仓补做」。

本技能只产出单一 `plan.md`（目标 ≤ 150 行），**不再单独生成** `research.md`、`data-model.md`、`quickstart.md` 或 `contracts/`。

需求正文与进度以 TAPD 为准，`plan.md` 存放专案技术实施细节（随 git 跟踪）；规则见 `.agents/rules/infra-tapd-integration-standards.md`、`.agents/rules/docs-and-delivery-standards.md`。

## 输入

```text
$ARGUMENTS
```

## 执行步骤

> **规划前分级路由**：① 未命中建单边界的小改动挂「日常小修」（`1145169333001000108`），不写 `plan.md`；② 常规单仓需求直走本流程；③ 跨 ≥2 仓或涉表结构/OpenAPI/SSE 协议变更，先走 `/grilling` 澄清取舍并在 `.agents/notes/proposed/` 留草案后再定稿 `plan.md`。

1. **定位工作项与本地专案目录**：
   - 输入是 19 位 / 7 位 ID：用 `workitem_ops.py id --value <ID>` 转为 19 位长 ID 与目录前缀（`story-<7位>` / `bug-<7位>`）。
   - 输入是目录：直接使用；未指定时运行 `.specify/scripts/bash/setup-plan.sh --json --all` 列出 `docs/00-7待办/` 下的平铺专案，结合上下文推断或向用户确认后，再显式传 `--feature <目录>`（参数含单引号时用 `'\''` 转义；`--feature` 会更新 `.specify/feature.json` 指针）。
   - 没有工作项：按 `infra-tapd-integration-standards.md §2` 判断。小改动不需要 plan，告知用户直接修改、提交挂「日常小修」需求；命中建单边界则先走 `/a-spec` 建单。
   - 目录不存在时用 `create-new-feature.sh --json --story <19位>`（缺陷用 `--bug <19位>`）创建，不再计算 NNN 编号。

2. **开始前认领（强制，先于任何本地写入）**：
   ```bash
   python3 .agents/skills/tapd-ops/scripts/workitem_ops.py claim --type story --id <19位> \
     --local-dir "<专案目录>" --dry-run
   python3 .agents/skills/tapd-ops/scripts/workitem_ops.py claim --type story --id <19位> \
     --local-dir "<专案目录>" --confirm --reason "开始方案规划"
   ```
   - `CLAIMED_BY_OTHER`：停止并告知用户「<昵称> 正在处理」。
   - 已由自己认领：脚本跳过写入，继续。
   - 缺陷把 `--type story` 换成 `--type bug`。

3. **加载上下文**：
   - 运行 `.specify/scripts/bash/setup-plan.sh --json --feature <专案目录>`。
   - 刷新需求快照后读取：`workitem_ops.py story spec-pull --id <19位> --out <专案目录>/spec.md`（需求正文以 TAPD 为准，本地 `spec.md` 只读）。
   - 检索 `.agents/notes/{implemented,rejected}/` 中与目标模块/技术路线相关的历史决策与否决理由，命中条目路径记入后续 `plan.md` 的 `related_notes` 字段（单子仓无此目录时跳过）。
   - 读取 `.specify/memory/constitution.md`（存在时，仅作约束检查，不在 `plan.md` 复述）。

4. **代码现状穿透核查（铁证原则，先查实情再写方案）**：
   - 使用 `codegraph` / `grep` / `read_file` 穿透核查源码，所有现状陈述必须附带真实相对路径与精确行号（如 `path/to/file.py:L15-30`），严禁凭空臆造。
   - 按以下 **六大防呆维度** 逐项自检（**写入 `plan.md` 时仅输出本次命中的真实维度，未涉及的维度零字输出，不强凑空表**）：
     1. **真实数据模型与存储映射**：涉读写或 DTO 对齐时，打开真实 ORM（`tilo-backend-app/backend/models/`）与 Alembic 核验真实列名（如 `original_filename` 而非 `filename`）、软删语义（`status == "deleted"` vs `is_deleted`）、naive CST 时间字段是否显式声明 `sa_type=DateTime(timezone=False)`；
     2. **既有构件复用对账**：全仓检索已有 Repository / Service / Hook / 公共 Schema，优先复用成熟封装，不重复造轮子；
     3. **调用拓扑与符号可达性**：全库 grep 目标符号调用点，区分活跃链路 / 休眠适配 / 过渡残留，清点多处同名变体或散落桩类的构造语义差异；
     4. **真实鉴权守卫、上下文与缓存链路**：核验端点真实守卫（如 `require_case_access`）与状态码（403 vs 404）、Zero-DB / 显式 `user_id` 传参、Redis 缓存键写路径是否有明确 delete/invalidate（禁止虚指“已有机制自动失效”）；
     5. **工程配置与文件职责水位**：核查 `mypy.ini` / `ruff.toml` 配置；拟改文件若职责已明显混杂（多域逻辑挤在同一文件、分支原地堆叠），说明抽离或拆分子组件的方向，不按物理行数阈值判定；
     6. **存量测试基线与夹具现实**：核查关联存量测试与 fixtures 构造（防止缺字段致新分支静默零覆盖），记录必跑冒烟回归。
   - 若存在重大未决设计方案或用户偏好冲突，先集中追问确认（一次一问或简洁选项表，附推荐项）再落笔。

5. **写入单一 `plan.md`**：
   - 套用 `.specify/templates/plan-template.md` 写入 `<专案目录>/plan.md`（目标 ≤ 150 行），先填全顶部 YAML Frontmatter（`tapd_id`、`tapd_type`、`cnb_issue`、`repos`、`related_notes`）供下游 `a-tasks`/`a-run`/`infra-git-auto-suite` 透传；第 2 节填拟改源码文件清单，不列物理行数与阈值；所有源码路径必须使用真实多仓路径（`tilo-backend-app/backend/{routers,services,repositories,models,schemas,tests}/`、`tilo-core-engine/{agents,workflows,contracts,tests}/`、`frontend-v2/src/{app,components,lib,hooks,types}/`、`admin-frontend/`、`prod-dev-ops/`），禁用占位路径。
   - 包含四节：`1. 方案概要`（含「涉及仓库」一行）、`2. 代码现状核查`（含拟改文件清单 + 命中事实）、`3. 实施设计`（涉表结构/DTO/API 契约直接在本节列表说明，不另开文件）、`4. 验证与风险`（精确可执行的测试命令、增量 lint/typecheck、环境日志检查路径：`tilo-backend-app/backend/logs/{env}_{port}/error.log`、`tilo-core-engine/logs/...`、`/var/log/nginx/error.log`、`docker logs law_db_dev` / `law_minio`、前端 Console 及后台 Task 日志）。

6. **前置静态审计（必须执行）**：
   ```bash
   python3 .agents/skills/plan-review/scripts/plan_audit_guard.py <专案目录或plan.md> --format=markdown
   ```
   - 核查两项：①「引用源码文件 > 0」且无断链；② 审计标注为「未定位」的引用路径逐条人工核对，确认是笔误还是文件确实缺失后再定稿。

7. **TAPD 依赖与方案定稿回写**：
   - 读取依赖：`workitem_ops.py story relations --id <19位story_id>`，把前后置需求与关系类型写入 `plan.md` 的依赖段；无依赖时显式写“无依赖”，不得留空让 DoR 无法判定。
   - 依赖变更必须先预览再写入（`story relation-add/remove ... --dry-run` → `--confirm --reason --creator <昵称>`），方向与类型以 `finish_to_start` 等线上枚举为准，禁止用父子需求字段冒充依赖。
   - 定稿后回写「方案定稿」节点评论（作者默认取 `TAPD_ACTOR`）。他人通常优先在 TAPD 看板查看方案摘要，评论需写清要点，不只写路径：
     ```bash
     python3 .agents/skills/tapd-ops/scripts/workitem_ops.py comment add \
       --entry-type stories --entry-id <19位story_id> \
       --description "## 【a-plan】方案定稿
     - 方案要点：<3-5 句>
     - 涉及仓库：<仓库列表>
     - 本地目录：<专案目录名>" \
       --dry-run
     # 确认后改为 --confirm --reason "方案定稿"
     ```
   - 写后回读校验；评论不得包含案件事实与当事人信息。

8. **完成汇报**：
   - 输出 TAPD ID、`plan.md` 路径、方案核心要点、`plan_audit_guard.py` 审计**命中问题**（无命中一句话收口，不列通过项），并提示下一步可运行 `/plan-review` 或 `/a-tasks`。
   - 专案目录（含 `plan.md`）随 git 跟踪，提请 Review 时可一并纳入待提交清单。
