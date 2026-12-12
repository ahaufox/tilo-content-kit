---
name: plan-review
description: "方案审查与核销整改二合一技能：审查模式（plan-review）前置运行静态审计与死链探测并输出「问题/证据/调整建议」三要素清单；整改模式（原 plan-update）核实报告问题真伪，未执行时修订 plan.md/tasks.md 或 TAPD 需求，已执行时直接修复代码与测试并同步核销报告。"
allowed-tools:
  - Read
  - Grep
  - Glob
  - Bash
  - AskUserQuestion
  - Write
  - Edit
---

# 方案审查与核销整改专家 (`plan-review`)

## 模式判定

- **模式 A：方案审查**（"方案审查"/"检查计划"/"二审对账"）→ 对 `docs/00-7待办/story-<7位>-…` 或指定 `plan.md`/`spec.md` 做前置审计与真实代码基线核查。
- **模式 B：核销整改**（"方案调整"/"计划更新"/"核实审查报告"/"整改方案"）→ 读取 `plan-review.md`，核实问题真伪后双轨推进并更新核销状态。

---

## 模式 A：方案审查（硬性篇幅约束）

1. **前置审计**：
   ```bash
   python3 .agents/skills/plan-review/scripts/plan_audit_guard.py <目标任务目录或plan.md> --format=markdown
   ```
2. **核真代码**：读取 `spec.md`/`plan.md`/`tasks.md`（优先解析 `plan.md` YAML Frontmatter 中的 `tapd_id`、`repos`、`related_notes`，兼容旧专案无 Frontmatter 写法），逐一核对未定位引用、组件/Hook/接口存在性与阈值口径，所有问题必须落到真实相对路径与行号。
3. **审查清单**（仅命中维度输出，未命中零字输出）：需求完整性、技术可行性（职责过载/重依赖）、实现逻辑（先用后初始化/异步竞态/级联扩散）、边界防御（SSE 断流/兜底纯净化/404 裸抛）、用户体验（暗黑模式/禁用技术黑话）、可操作性（清单/验证命令/日志检查）。
4. **输出格式**：
   - 对话回复严格 **≤25 行**：结论 + 最多 8 条问题（每条 ≤3 行，🟢 建议合并一行）+ `plan-review.md` 路径；
   - 落盘报告 `<任务目录>/plan-review.md` ≤80 行；
   - 二审对账只列 `❌ 未整改` / `⚠️ 部分解决` / `🆕 本次新增`，已闭环项一行计数。

---

## 模式 B：核销整改（原 `plan-update`）

1. **提取报告**：
   ```bash
   .venv/bin/python .agents/skills/plan-review/scripts/plan_review_helper.py parse <目标plan-review.md>
   ```
2. **基线核实**：逐条读取代码与文档真实行号，区分「属实待改 / 误报 / 已解决」。
3. **双轨处置**：
   - **未执行 / 规划疏漏**：修订 `plan.md` / `tasks.md`；需求正文有误则改 TAPD（`story spec-push`）再 `story spec-pull` 刷新本地 `spec.md`；
   - **已执行 / 代码缺陷**：直接修复源码、跑增量静检/测试与日志检查，并同步回写 `plan.md`/`tasks.md` 对齐实现。
4. **核销与门禁**：更新 `plan-review.md` 条目核销状态并呈报核实对账表；改动保留在工作区等待用户 Review，不私自提交。
