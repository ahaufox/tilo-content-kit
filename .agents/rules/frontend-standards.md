---
trigger: model_decision
description: React & Next.js 前端工程开发、状态管理、类型契约、协同编辑器与依赖兼容性规范。
globs: "frontend-v2/src/**/*, admin-frontend/src/**/*, sdks/tilo-content-kit/src/**/*, frontend-v2/package.json, admin-frontend/package.json"
---

# 前端工程开发与协同编辑规范

> **Scope (Globs)**: `["frontend-v2/src/**/*", "admin-frontend/src/**/*", "sdks/tilo-content-kit/src/**/*", "frontend-v2/package.json", "admin-frontend/package.json"]`
> Tiptap/Yjs 协同 Portal 与 ESM 依赖详述见 [前端架构与协同编辑器规范.md](../../docs/03-技术/08-规范与契约/前端架构与协同编辑器规范.md)。

## 1. 分层解耦与组件审计

- **依赖流向**：`types/` ← `lib/normalize/` ← `lib/queries/` ← `lib/store/` ← `hooks/` ← `components/` ← `app/`；禁止 `lib/` 或 `components/` 反向导入 `app/` 私有代码；UI 组件禁直发 API 请求。
- **Props 跨调用点审计**：增改共享组件 Props 须 `rg -n "<ComponentName" src/` 核查全部实例；已声明且传参的 Props 必须在组件内真实消费（禁“弃婴 Props”）。
- **Zustand 与并发**：Slice 仅留同步状态与 action，异步逻辑下沉独立 Hook；DOM Ref 禁入 Store；消费使用细粒度 selector；组件内禁止裸建原生 Promise（用 `useSuspenseQuery`）；`useAuiState` selector 禁止每次返回新对象字面量（防 React Error #185）。
- **日志**：统一使用 `src/lib/logger.ts`，禁止原生 `console.*`；`logger.error` 仅用于不可预期异常。

## 2. API 类型契约与 Fetch 适配器红线

- **唯一契约源**：所有 API 类型直接从 `@tilo/api-client` 导入，严禁手写接口 interface 或 `record.a ?? record.a_b` 双重兼容；字段映射收敛在 `lib/normalize/`。
- **下载与上传**：二进制下载传 `{ format: 'blob' }` 并直接用 `res.data`（禁 `responseType: 'blob'`）；`FormData` 上传统一经 `HttpClient.request(..., type: ContentType.FormData)` 走 `custom-fetch-adapter`，禁手动设 root `Content-Type` 或直调 `api.instance.post`。
- **响应与按钮态**：区分 `AxiosResponse<T>` 与 `unwrapResponse<T>`；按钮加载态文案（如 `打包中`）须与 `spec` 一致且单测锁定文本与 `disabled`。

## 3. 交互兜底、协同编辑与依赖兼容

- **UI 兜底**：列表须提供空态兜底；`ActionButton` 内禁嵌 `<button>`；受控路由判断对 `pathname` 去尾斜杠；面板展开/Tab 切换禁直接绑 `router.push`；多组渲染去重 key 使用 `${groupId}_${itemId}` 或对象引用 `Set`。
- **文案与样式 Token**：文案先检索 `src/lib/i18n/text-constants/` 再增，遵循 `design.md` 去技术化展示命名；派生 Tailwind 类须先在 `globals.css` 的 `@theme inline` 注册。
- **协同与依赖**：编辑器工具栏通过 React `createPortal` 隔离在 A4 正文容器外，流式起草期暂停 `useDocumentDraftSync` 防抖落库；客户端禁止引入 `rehype-raw`（改用 `remarkGfm` 或 `@streamdown/*`），纯 ESM 包视情加入 `transpilePackages` 或 `dynamic(..., { ssr: false })`。

## 4. 相关技能

- **`frontend-react19-concurrent-patterns`** / **`e2e-testing`** / **`frontend-ui-design`**
