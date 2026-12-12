---
trigger: model_decision
description: TDD 单测、Live LLM 稳定性门禁及 Playwright Web/Electron E2E 测试规范。
globs: "**/tests/**/*, **/*test*.py, **/*test*.ts, **/*test*.tsx, frontend-v2/playwright.config.ts, frontend-v2/electron/**/*"
---

# 测试与质量保障规范 (TDD + Live LLM + E2E)

> **Scope (Globs)**: `["**/tests/**/*", "**/*test*.py", "**/*test*.ts", "**/*test*.tsx", "frontend-v2/playwright.config.ts", "frontend-v2/electron/**/*"]`
> 实机走查 E4（`omni_device_use` / `cua_repl` / `general_computer_use`）操作指南见 [desktop-cua-guide.md](../skills/e2e-testing/references/desktop-cua-guide.md)。

## 1. 测试策略与环境 SSOT

- **抓大放小**：不堆砌易碎 UI 组件单测；聚焦核心状态机、支付/落库、主干 API 契约与四专项（`workflow-execution` / `chat` / `intent-routing` / `tool-execution`）。
- **Python 环境 SSOT**：统一用根目录 `.venv/`（业务后端在 `tilo-backend-app/backend/` 跑 `../../.venv/bin/pytest`，核心引擎在 `tilo-core-engine/` 跑 `../.venv/bin/pytest`）；同名测试包加 `--import-mode=importlib`；禁用裸 `# type: ignore`（须带错误码且仅限边界 Mock）。
- **TAPD 测试管理已停用**：`tcases` / `test_plans` 端点已停用（`TEST_MANAGEMENT_DISABLED`），不在规则或技能中恢复用例/测试计划同步。

## 2. 防伪绿灯与 Mock 隔离红线

- **真实收集数与双态覆盖**：`pytest -k` 必须核验 `collected > 0`；控制开关参数（如 `fallback_to_template`）须覆盖 `True/False` 双态；注册中心降级逻辑须 Mock `AgentRegistry.get -> None` 独立验证；配置异常（如 `RecipeNotFoundError`）须断言原样抛出。
- **模型契约与实例断言**：契约测试消费真实 Pydantic / ORM 实例，禁 `SimpleNamespace` 假对象；多渲染实例使用特征值（`docId`、`data-testid`）精准断言；Mock 流每次返回新 `ReadableStream`；`patch` 原始定义模块；测试替身 Props 继承 `Pick<Props, ...>`；后台任务测试收尾 cancel + `aclose()`。

## 3. Live LLM 三次稳定性门禁 (强制)

涉及大模型返回内容、Prompt 配方、Agent 推理、文书生成与结构化提取的测试：
- 必须调用真实大模型（`LIVE_LLM_PROVIDER` / `LIVE_LLM_MODEL`），禁静态 Mock 验收；
- 单项测试至少运行 **3 次**，验证 XML/JSON 100% 闭合、无内部元指令泄漏、核心法律结论收敛且无截断/500，验收凭据附 3 次真实运行摘要。

## 4. Playwright E2E 与 Electron 分层红线

- **双环工作流**：先用 MCP / CDP（`:9222`）实时探测 DOM 与可访问性树再写 spec；失败按 `Run-Fix` 闭环排查并通过 `record-run.py` 留痕；优先 `getByRole`/`getByText`/`getByTestId` 与事件驱动等待，禁硬编码 `waitForTimeout()`。
- **双轨与 Live 铁律**：`mock`（`*.spec.ts`）禁用真实网络；`live`（`*.live.spec.ts`）使用独立建案并 `afterAll` 清理，启用 `enableCheapModelFlag()`，校验实质内容特征；SSE 断言顶层 `"type"` 键并走 `connectSSE`。
- **Electron 真实测试（E1–E4）**：必须出现 `_electron.launch` 启动编译产物 `electron/dist/main.js`（或 E3 打包二进制）并注入独立 `--user-data-dir`，断言 `window.tiloDesktop` 与真实 IPC；桌面业务走真实后端，禁止 `page.route` Mock 业务 API。

## 5. 相关技能

- **`tdd`** / **`e2e-testing`** / **`case-e2e-demo`**
