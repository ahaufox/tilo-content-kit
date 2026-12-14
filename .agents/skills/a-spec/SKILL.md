---
name: "a-spec"
description: "功能规格(需求正文)创建/更新。需求正文以 TAPD 需求描述为准：先认领需求，再把背景、范围、场景与验收标准写入 TAPD，本地 spec.md 为只读快照。关键词：功能规格/Spec/需求文档/specification/user story/TAPD 需求描述。"
argument-hint: "19 位或 7 位需求 ID、story-<7位> 目录，或功能描述"
compatibility: "需要 .specify/ 目录与 tapd-ops 技能（TAPD_TOKEN、TAPD_ACTOR）"
user-invocable: true
disable-model-invocation: false
---

# 功能规格创建与更新 (`/a-spec`)

> **单子仓本地模式**：若当前仓库不存在 `.agents/skills/tapd-ops/scripts/workitem_ops.py`（单子仓独立/外协克隆），自动跳过 TAPD 认领、`spec-pull/push`、评论与状态流转，仅读写本地 `docs/00-待办/`，并在完成汇报中注明「未回写 TAPD，需在主仓补做」。

需求正文以 TAPD 需求描述（`description`）为准；本地 `spec.md` 只是从 TAPD 拉下来的只读快照，供 `/a-plan`、`/plan-review` 读取。规则见 `.agents/rules/infra-tapd-integration-standards.md`、`.agents/rules/docs-and-delivery-standards.md`。

## 输入

```text
$ARGUMENTS
```

若输入为空，提示用户提供需求 ID 或功能描述后再继续。

## 执行步骤

1. **识别需求与建单边界**：
   - 输入是 19 位 / 7 位 ID 或 `story-<7位>-…` 目录：转换为 19 位长 ID（`workitem_ops.py id --value <ID>`），`story get --id` 读取现状。
   - 输入是功能描述：按 `infra-tapd-integration-standards.md §2` 判断建单边界。
     - 都未命中（几行代码、几分钟可完成）：告知用户这是小改动，不建单、不写 spec，可直接修改，提交挂「日常小修」需求；结束本技能。
     - 命中任一项：先在 TAPD 按标题搜索有无同类需求（`story list --name <关键词>`）；没有则起草 story（标题 + 正文草稿 + 分类），`story add ... --dry-run` 给用户确认，确认后 `--confirm --reason "新建需求"` 并回读拿到 19 位 ID。

2. **开始前认领（强制，先于任何本地写入）**：
   ```bash
   python3 .agents/skills/tapd-ops/scripts/workitem_ops.py claim --type story --id <19位> \
     --local-dir "docs/00-7待办/story-<7位>-<主题>" --dry-run
   python3 .agents/skills/tapd-ops/scripts/workitem_ops.py claim --type story --id <19位> \
     --local-dir "docs/00-7待办/story-<7位>-<主题>" --confirm --reason "开始需求"
   ```
   - 返回 `CLAIMED_BY_OTHER`：停止，告知用户「<昵称> 正在处理」，不得覆盖处理人。
   - 返回 `ACTOR_NOT_MEMBER` / `MISSING_ACTOR`：提示用户在 `.env` 设置正确的 `TAPD_ACTOR`（TAPD 成员昵称）后重试。
   - 已由自己认领且为 `开发中`：脚本跳过写入，继续下一步。

3. **建立本地专案目录**：
   ```bash
   .specify/scripts/bash/create-new-feature.sh --json --story <19位> --short-name "<中文主题>"
   ```
   - 目录为主仓 `docs/00-7待办/story-<7位>-<中文主题>/`（平铺一层，随 git 跟踪）；脚本同时写 `.specify/feature.json` 指针。已存在则复用。
   - 只克隆了单个子仓、没有主仓时，脚本自动退回 `<subrepo>/docs/00-待办/`。

4. **现状先查（防臆造）与调研**：
   - 若需求涉及现有页面、组件、接口或数据表，先用 `read_file` / `grep` / `codegraph` 核查真实源码与 `sqls/数据库表关系说明.md`。
   - 交互文案、状态枚举、字段名、入口位置必须与现有实现对齐，严禁凭直觉脑补。
   - 如需了解技术选型、法律规范或竞品做法，优先调用 `deep-research` 技能。

5. **必要澄清（最多 3 问）**：
   - 对非核心细节按行业惯例做合理默认，记入「边界与假设」。
   - 仅当存在显著影响范围、权限或用户体验且无合理默认值的歧义时，向用户集中提出 **最多 3 个问题**（排序优先级：范围 > 安全/隐私 > 用户体验 > 技术细节；优先使用 `ask_question` 或简洁选项表，附推荐项），待确认后继续。

6. **撰写需求正文并写入 TAPD**：
   - 更新已有需求时，先拉取 TAPD 最新正文，避免覆盖他人在 TAPD 页面上的修改：
     ```bash
     python3 .agents/skills/tapd-ops/scripts/workitem_ops.py story spec-pull --id <19位> \
       --out "docs/00-7待办/story-<7位>-<主题>/spec.md"
     ```
   - 套用 `.specify/templates/spec-template.md` 写入本地 `spec.md`（目标 ≤ 80 行）：
     - 聚焦“做什么 / 为什么 / 怎么验”，避免堆砌实现细节；
     - 每个核心场景写清 Given-When-Then（至少含 1 个正常路径和 1 个异常路径）；
     - 不适用的章节直接删除，不保留空模板或 `N/A` 占位；
     - 使用标准 Markdown 分节（`##`、`-`、`1.`），不用 `【背景】` 这类伪标题。
   - 写入 TAPD（脚本按 Markdown → 富文本 HTML 转换，并剥离本地快照头部）：
     ```bash
     python3 .agents/skills/tapd-ops/scripts/workitem_ops.py story spec-push --id <19位> \
       --file "docs/00-7待办/story-<7位>-<主题>/spec.md" --dry-run
     python3 .agents/skills/tapd-ops/scripts/workitem_ops.py story spec-push --id <19位> \
       --file "docs/00-7待办/story-<7位>-<主题>/spec.md" --confirm --reason "回写需求正文"
     ```
   - 写入后再执行一次 `story spec-pull` 刷新本地快照（头部带「以 TAPD 为准」与拉取时间），并核对回读内容无 `&lt;h2&gt;` 二次转义。
   - 数据边界：正文只写工程元数据与抽象场景，严禁写入身份证号、手机号、当事人姓名、案件号、证据原文或客户名称；令牌只走环境变量。

7. **完成汇报**：
   - 输出需求 19 位 ID、认领结果、本地专案目录、核心范围/假设摘要（3-5 句以内），并提示下一步可运行 `/a-plan`。
   - 本地 `spec.md` 为 TAPD 需求描述的只读快照，随专案目录一起受 git 跟踪。
