---
name: tdd
description: "TDD 驱动开发工作流 / Test-Driven Development Workflow (Red-Green-Refactor)。适用于每个编码任务。执行严格的 TDD 工作流：搜索与调研理解当前状态→澄清并确认需求→编写实施方案文档→验证 API/技术假设→测试驱动分步实现。适用场景：任何编码任务开始时（推荐默认加载）、修复 Bug 时确保有回归测试覆盖、新功能开发时遵循测试先行、重构时确保行为不改变。关键词：TDD/测试驱动开发/Red-Green-Refactor/单元测试/测试先行/增量开发/test-driven development/red-green-refactor/test-first/incremental dev/unit test。"
metadata:
  short-description: 默认开启的 TDD 工作流 + 需求纪律（纯文档/修 Bug 场景可跳过）。
---

# TDD 驱动开发工作流 (tdd)

本技能在涉及**核心致死路径与关键状态机契约**的开发与重构任务中调用（纯文档、常规 UI 排版及普通 Bug 排查免除繁琐单测）。完整范例、测试替身、属性/变异测试、BDD 模板与流程图按需读取：
- **深度指南与模板**：[tdd-deep-guide.md](references/tdd-deep-guide.md)
- **专项补充**：[mocking.md](mocking.md) | [refactoring.md](refactoring.md) | [tests.md](tests.md)

## 核心测试哲学：抓大放小

> 只测“主干契约”和“致死路径”，放弃防御性完美主义。

1. **聚焦高价值主干流**：核心状态机流转（工作流节点生命周期、意图路由派发、SSE 物化）、关键数据双轨落库（MinIO + 元数据）、前后端 OpenAPI 强契约与底层纯逻辑/适配器。
2. **禁止教条主义**：严禁在普通 UI 组件与样式层堆砌易碎单测，不删已有代码强补单测；非核心展示以静态检查（`typecheck`、`lint`）为准。
3. **增量精准执行**：日常开发仅运行关联的单个/专项测试，不频繁跑全量套件。

## 核心底线 (Non-negotiables)

1. **调查优先**：改动前先通过搜索/阅读映射代码库、日志与现状。
2. **确认后再改需求**：需求模糊先澄清；改动或解释需求前须获确认。
3. **复杂任务先出方案**：命中 [infra-tapd-integration-standards.md](../../rules/infra-tapd-integration-standards.md) 建单边界的，先在 TAPD 认领并写 `docs/00-7待办/story-<7位>-<主题>/plan.md`（可用 `/a-plan`）；小改动不建目录。
4. **验证技术假设**：依赖外部包或内部 API 前必须核对真实签名与行为。
5. **主干契约驱动**：修改致死路径须有关键状态机或落库结果断言护航。

## Red-Green-Refactor 主循环

```text
RED（写最小失败测试）→ 验证 RED（确因功能缺失失败）→ GREEN（写最简实现）→ 验证 GREEN（关联测试全过且无警告）→ REFACTOR（清理重复与命名）→ 验证 REFACTOR
```

- 验证命令示例（强制精准范围）：`python -m pytest tests/test_xxx.py::test_fn -v`
- 先写测试再写实现；看到测试立刻通过或因拼写报错，先修正测试再动手改业务代码。
- **决策/教训沉淀**：排查或架构决策用 `notes-manager` 写入 `.agents/notes/`，不再使用旧记忆规则。

## 完成前验证清单

- [ ] 每个新增核心函数/关键路径都有对应测试
- [ ] 实现前先运行确认过测试按预期原因失败（RED）
- [ ] 只写了让测试通过的最简代码并全部通过（GREEN + REFACTOR）
- [ ] 输出干净无警告，边界条件与错误路径已覆盖，未使用虚构/未验证配置

## 严格边界

- 遵循 **安全 > 质量 > 速度**；严禁未经确认删除核心业务规则或输出未经验证的配置。
- 复杂架构决策或遇到歧义时，先梳理清楚背景、方案取舍与影响范围后再执行。
