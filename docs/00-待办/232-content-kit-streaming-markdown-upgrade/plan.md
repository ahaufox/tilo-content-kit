# Implementation Plan: content-kit Mermaid 子入口

**专案目录**: `sdks/tilo-content-kit/docs/00-待办/232-content-kit-streaming-markdown-upgrade` | **日期**: 2026-11-30
**目标版本**: `0.6.7`（0.6.6 已发布，不再作为本计划目标；目录名沿用原 streaming 升级专案编号，实际主题为 Mermaid 子入口）
**范围**: 只处理 Mermaid 子入口；LaTeX、`escapeRawHtml`、`dompurifyConfig` 等其他能力不再考虑。

**当前进度（2026-12-01）**：任务 1–6 已落地并通过测试、类型、构建与 API 快照门禁；`0.6.7` 已发布到 CNB 制品库（tarball 含 `/mermaid` 子入口），frontend-v2 已升级并提交，admin-frontend 已升级并安装（改动待提交）。

## 1. 入口与边界

- 新增独立子入口 `@tilo-ui/content-kit/mermaid`，不进入主入口和 `/content` 的默认模块图。
- `mermaid` 作为可选依赖：宿主未安装或未使用该子入口时，主包体积和 SSR 行为不变。
- 子入口只负责「代码块/Mermaid 源码 → 图」，不接管 Markdown 解析；主入口仍按普通代码块渲染，宿主显式选择 Mermaid 渲染器。
- SSR 安全：子入口入口文件不静态引用 `mermaid`，渲染器在客户端动态 `import('mermaid')`。

## 2. 异步渲染

- 提供 `MermaidDiagram`（或等价渲染组件），props 至少包含：`code`、`theme?`、`onError?`、`className?`。
- 渲染前做轻量语法预检；流式场景下 `hasNextChunk !== false` 时先显示代码占位，避免每个 token 都触发 `mermaid.render`。
- 使用唯一渲染 id，异步 `mermaid.render(id, code)`；同一实例的新请求到来时取消/忽略旧结果，避免竞态覆盖。
- 渲染成功后替换为 SVG；组件卸载时清理临时 DOM 和排队任务。
- 可配置防抖/延迟渲染（默认仅在代码块闭合后渲染），具体默认值在实现时确定。

## 3. 错误兜底

- `mermaid.render` 抛错、返回空 SVG 或超时，都不阻断页面：回退为源码 `<pre><code>`，并展示简短错误提示。
- 错误态保留原始 Mermaid 源码，提供可选 `onError` 回调；不把异常抛到 React 渲染树。
- 流式过程中未闭合的 Mermaid 代码围栏按普通代码块处理，不提前报错。
- 错误提示文案和是否展示「重试」由宿主通过 props 覆盖；默认不让错误信息泄露内部堆栈。

## 4. 主题适配

- 默认从 `.tk-*` token 推导 Mermaid 主题：背景、文字、主色、边框、字体族。
- 传入 `theme: 'base'` + `themeVariables`，而不是硬编码 light/dark；暗色主题切换时重新渲染当前图。
- 监听容器 `data-theme` / `class` 变化或宿主显式传入 `theme`，两种方式都支持；优先使用显式 prop。
- 字体、圆角、连线颜色尽量映射 `--tk-font-family-body`、`--tk-radius-block`、`--tk-tertiary`；无法映射的 Mermaid 变量保留 Mermaid 默认值。
- 图内文字保持可读，不因容器 Dark 模式被反色；导出/打印时保留原主题。

## 5. 任务拆分

1. 新增 `src/mermaid/` 子入口和构建配置，确认 tsup 产物、类型声明、`package.json` exports 可独立导入。
2. 实现异步渲染器、竞态处理和卸载清理。
3. 实现错误兜底与源码回退。
4. 接入主题适配，补齐暗色/亮色样例。
5. Demo 增加一个 Mermaid 代码块示例，验证流式占位、闭合后渲染、错误块和主题切换。
6. 补测试：mock `mermaid` 的异步渲染、失败回退、竞态、主题变量、SSR 不静态加载。

## 6. 验收

- 主入口构建产物不包含 `mermaid`；只有导入 `/mermaid` 时才加载。
- 流式输出未闭合时不报错、不闪烁，闭合后只渲染一次。
- 错误源码可见、可复制，页面其他内容不受影响。
- 亮色/暗色切换后图表颜色跟随主题，文字对比度可读。
- `pnpm typecheck`、`pnpm build`、`pnpm api:check` 与相关测试通过。

## 7. 已定（2026-11-30 开工）

- **依赖方式**：`mermaid` 声明为 optional peer（`peerDependencies` + `peerDependenciesMeta.optional`），仓库内以 `devDependencies` 精确版本供测试/构建；不使用 `optionalDependencies`，避免未用 `/mermaid` 的宿主被安装 10MB+ 依赖。
- **防抖默认值**：默认 `debounceMs = 0`，只在代码块闭合（`hasNextChunk=false`）后渲染；真实 SSE 场景需要合并尾部分片时由宿主显式传 `debounceMs`，本期不拍脑袋开默认防抖。
- **导出 SVG/PNG**：本期不做。渲染结果只落到 DOM；后续若做，按独立 props/回调加，不改变当前组件契约。
