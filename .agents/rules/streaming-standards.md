---
trigger: model_decision
description: 前后端 SSE 流式通信协议、断流结算、会话隔离与超时预算规范。
globs: "tilo-backend-app/backend/**/stream*.py, tilo-core-engine/**/stream*.py, frontend-v2/**/stream*.ts, frontend-v2/**/hooks/use*Stream*.ts"
---

# 流式处理前后端统一规范

> **Scope (Globs)**: `["tilo-backend-app/backend/**/stream*.py", "tilo-core-engine/**/stream*.py", "frontend-v2/**/stream*.ts", "frontend-v2/**/hooks/use*Stream*.ts"]`
> 底层事件枚举与协议 SSOT：[sse流式事件说明.md](../../tilo-backend-app/backend/schemas/streaming/sse流式事件说明.md)；超时 SSOT：[超时配置统一规范-Timeouts-SSOT.md](../../docs/03-技术/08-规范与契约/超时配置统一规范-Timeouts-SSOT.md)。

## 1. 协议与后端构造 (SSOT)

- **顶层鉴别键**：所有 SSE JSON 必须用 `"type"` 键标识事件类型（`chunk` / `stage_update` / `interrupt` / `done` / `error` / `init` / `status` / `agent_*`），禁用 `"event"` / `"eventType"`。
- **统一构造函数**：后端端点强制使用 `utils/streaming/stream_response.py` 的 `format_sse_event()` 与 `create_streaming_response()`（自动注入 `X-Accel-Buffering: no` 等五件套响应头），禁止内联拼字符串或裸建 `StreamingResponse`。
- **广播序列化**：向 Redis 广播 `done` 等事件前须完成 `model_dump()`；`thinking` 增量仅封顶 reasoning，工具状态由 `tool_result` 结算；物化若需先就绪则在 `done` 前内联 `await`。

## 2. 前端消费与防挂死状态机

- **统一解析与类型对齐**：通过 `sse-parser.ts` 的 `consumeSSEReadableStream()` / `connectSSE()` 消费；`frontend-v2/src/types/stream.ts` 的 `SSEEvent.type` 必须与后端保持同步；AI 文本/JSON 需宽容解析与伪影清理并记录异常原始文本。
- **断流结算与会话隔离**：外层 Promise 挂 `safeResolve` / `safeReject`（EOF/异常时强复位 `isStreaming: false`）；请求快照 `requestSessionId`，切换会话时丢弃旧流；用 `useRef` 同步加锁防连点；卸载/切换时调 `abortController.abort()`。
- **网关键名双轨与轨迹继承**：`format_sse_event` 会递归将 dict 键转为 `camelCase`，结构化卡片须用 `card.camelCase ?? card.snake_case` 归一化解构；`done` 持久化消息必须继承 `toolCalls` 与 `milestones`，验证须覆盖 In-Flight 与 Completed 双态。

## 3. 超时预算与轮询熔断

- 流式心跳与超时严禁写裸字面量，统一使用 `TIMEOUTS.stream.*`（门禁 `audit_timeout_literals.py`，不变量：`heartbeat <= engine_read / 2`、`sse_heartbeat < 60`）。
- 轮询 `useQuery` Hook 必须内置连续错误熔断（如 `>= 10`）与最长超时停表（如 15 分钟）；倒计时校验 `isValidTarget` 并清理定时器。

## 4. 相关技能

- **`tdd`** / **`workflow-ops`** / **`e2e-testing`**
