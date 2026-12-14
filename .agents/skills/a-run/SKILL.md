---
name: "a-run"
description: "实施计划执行器。先在 TAPD 认领，按 tasks.md 依赖顺序执行编码实施、逐条核验验收清单(AC)、排查环境日志，在 TAPD 回写提测与验收并归档本地专案目录。关键词：实施执行/Tasks/任务执行/计划落地/编码实施/implement tasks/a-run。"
argument-hint: "可选的目标目录、任务过滤或实施指导"
compatibility: "需要 .specify/ 目录与 tasks.md"
user-invocable: true
disable-model-invocation: false
---

# 实施计划执行 (`/a-run`)

> **单子仓本地模式**：若当前仓库不存在 `.agents/skills/tapd-ops/scripts/workitem_ops.py`（单子仓独立/外协克隆），自动跳过 TAPD 认领、`spec-pull/push`、评论与状态流转，仅读写本地 `docs/00-待办/`，并在完成汇报中注明「未回写 TAPD，需在主仓补做」。

按 `tasks.md` 落地代码、核验 AC、检查环境日志，在 TAPD 回写提测与验收后归档专案目录。状态以 TAPD 为准（`.agents/rules/infra-tapd-integration-standards.md`），专案目录随 git 跟踪（`.agents/rules/docs-and-delivery-standards.md`）。

## 输入

```text
$ARGUMENTS
```

## 执行步骤

1. **定位专案与加载上下文**：
   - 运行 `.specify/scripts/bash/check-prerequisites.sh --json --require-tasks --include-tasks`（若 `$ARGUMENTS` 指定了专案或需防指针漂移，显式传 `--feature <目录>`；含单引号用 `'\''` 转义）。
   - 读取 `spec.md`（先 `workitem_ops.py story spec-pull` 刷新 TAPD 快照）、`plan.md`、`tasks.md`（以及存在时的 `.specify/memory/constitution.md`）。优先从 `plan.md` 顶部 YAML Frontmatter 读取 `tapd_id` / `tapd_type` / `cnb_issue` / `repos` / `related_notes` 透传至认领、提测回写与 `infra-git-auto-suite` 提交关键字；旧专案无 Frontmatter 时兼容从目录名和正文推断。若历史专案另有补充文档，按需兼读。
   - **开始前认领（强制，先于任何代码改动）**：目录名 `story-<7位>` / `bug-<7位>` 对应的工作项执行
     `workitem_ops.py claim --type story|bug --id <19位> --local-dir <专案目录> --dry-run` → `--confirm --reason "开始编码"`。
     返回 `CLAIMED_BY_OTHER` 时停止并告知用户；已由自己认领则脚本跳过写入。

2. **代码定位（CodeGraph 优先）**：
   - 若仓库根目录存在 `.codegraph/`：
     - 使用前先执行 `codegraph sync` 防索引陈旧；
     - **跨层链路 / 符号定位**：`codegraph explore "<符号名或问题>"`；
     - **全库调用点 / 影响面审计**：`codegraph node <函数/类/组件名>` 检查 callers。
   - 无 `.codegraph/` 时降级使用 `grep` / `find`。
   - 修改任何文件前必须先 `read_file` 读取最新真实源码，严禁直接盲信索引快照。

3. **按依赖顺序实施（TDD）**：
   - 依照 `tasks.md` 的「一、执行任务」顺序推进；标记 `[P]` 且修改不同文件的任务可并行，**影响同一文件的任务必须串行**。
   - **TDD 循环**：核心逻辑先执行测试任务确认失败（Red），再编写最小实现使测试通过（Green），随后按需重构（Refactor）。
   - **错误处理与实时标记**：每完成一项任务立即在 `tasks.md` 勾选 `- [x]`；非并行任务失败则暂停排查修通，并行任务 `[P]` 继续完成其余项并报告失败项。
   - 涉后端 DTO/API 变更时，同步运行 `tilo-backend-app/backend/generate_openapi.py` 更新契约。

4. **质量门禁、日志排查与 AC 核验**：
   - **增量静态检查**：仅对本次变更文件执行对应工程的 `ruff check` + `mypy` 或 `pnpm lint` + `pnpm typecheck`。
   - **测试复跑**：逐字复跑 `plan.md` 与 `tasks.md` 中的测试命令，核实 `collected > 0, passed > 0`（严禁把空收集当作通过）；涉及大模型返回内容的任务，须执行至少 3 次 Live LLM 真实测试验证稳定收敛。
   - **环境日志排查（强制）**：检查 `tilo-backend-app/backend/logs/{env}_{port}/error.log`（或 `tilo-core-engine/logs/...`）、`/var/log/nginx/error.log`、`docker logs law_db_dev` / `law_minio` 与前端控制台，确认无新增未捕获异常、Traceback 或 500/502 报错。
   - **逐条核验 AC**：对照 `tasks.md` 中的「二、验收清单 (AC)」逐项验证并勾选 `- [x]`；若实现相对原方案有调整，反向同步更新 `spec.md` / `plan.md`，保持文档与代码一致。

5. **TAPD 节点回写（只在关键节点写，不逐项任务写）**：
   - 写状态前先 `status-map` + `transition-map`；评论作者与 `--user` 默认取 `TAPD_ACTOR`；每次写入后 `get` 回读，并回显 `.tapd/audit/<workspace>/<YYYY-MM>.jsonl` 路径；`INVALID_TRANSITION` 不得绕过。
   - **阻塞**：遇到需要他人处理或外部阻断时，立即写评论说明原因与需要谁处理。
   - **提测**：全部任务完成后写提测评论（任务完成 N/N、关联提交、验证命令与结果摘要），流转 `测试中`：
     ```bash
     workitem_ops.py comment add --entry-type stories --entry-id <story_id> \
       --description "## 【a-run】提测
     - 任务：N/N 完成
     - 关联提交：<hash 列表或待提交>
     - 验证：<命令与结果摘要>" --dry-run   # 确认后 --confirm --reason "提测"
     workitem_ops.py story update --id <story_id> --status "测试中" --confirm --reason "提测"
     ```
   - **验收**：逐条 AC 核验后写验收评论（每条一行「通过/不通过 + 依据」），全部通过流转 `已实现`；未通过流转 `测试不通过`，再回到 `开发中` 修复：
     ```bash
     workitem_ops.py story update --id <story_id> --status "已实现" --confirm --reason "验收通过"
     workitem_ops.py story update --id <story_id> --status "测试不通过" --confirm --reason "验收失败: <原因>"
     workitem_ops.py story update --id <story_id> --status "开发中" --confirm --reason "进入修复"
     ```
   - **缺陷**：修完流转 `已修复待测试`，评论写根因、修复提交与验证结果并填 `fixer`；由非修复人验证后置 `已修复`。修复提交带 `--bug=<19位> --user=<昵称>`。
   - **任务落库（按需，非默认）**：`tasks.md` 只留本地，不镜像为 TAPD 任务、不逐项写评论。仅当同一需求多人并行拆工，或某子项需独立排期/独立工时时，才按里程碑建少量任务（建议 3–5 条）：`task add --name "[T1.x] ..." --story-id <story_id> --owner <昵称> --dry-run` → `--confirm --reason`；一项任务只建一条并挂到对应需求，不得出现无归属任务。

6. **专案归档**：
   - TAPD 已流转为 `已实现`（缺陷为 `已修复`）后，将专案目录移到同级 `已完成/`，不做物理删除；已跟踪目录使用 `git mv`（尚未入库的目录用 `mv`）：
     - 主仓：`git mv "docs/00-7待办/<专案目录>" "docs/00-7待办/已完成/<专案目录>"`
     - 单子仓独立克隆：`git mv "<subrepo>/docs/00-待办/<专案目录>" "<subrepo>/docs/00-待办/已完成/<专案目录>"`
   - TAPD 尚未流转（如等待他人验收）时保留原位，本地位置与 TAPD 不一致时以 TAPD 为准。
   - 清空 `.specify/feature.json`：
     ```bash
     jq -cn '{"feature_directory":""}' > .specify/feature.json 2>/dev/null || printf '{"feature_directory":""}\n' > .specify/feature.json
     ```
   - 若 `.specify/extensions/agent-context/scripts/bash/update-agent-context.sh` 存在，执行它刷新上下文指针。

7. **完成汇报与 Review 门禁**：
   - 依据 `.specify/extensions.yml` 提示可选后置动作（如 `code-review`、`codegraph sync`）。
   - 向用户呈报：变更文件清单、静态检查与测试的**失败项**（含用例数；全通过只写一行结论）、日志检查只列异常、TAPD 回写与状态（含审计路径）及本地归档路径。
   - **所有变更保留在本地工作区等待用户 Review，严禁未经用户明确确认私自执行 `git commit` 或 `git push`。**
