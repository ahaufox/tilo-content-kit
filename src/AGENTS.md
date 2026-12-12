# sdks/tilo-content-kit/src — SDK 源码约束

> 公开开源包 `@tilo-ui/content-kit`（MIT）源码；不得写入任何内部路径、凭据或客户数据。根索引见 [../AGENTS.md](../AGENTS.md)。

## 目录与公开导出边界

| 导出子路径（`package.json` `exports`） | 源码入口目录 | 说明 |
|---|---|---|
| `./content` / `./convert` / `./legal` | `content/`、`convert/`、`legal/` | 内容清洗分类、格式转换、法律文书结构规范化 |
| `./theme` / `./markdown` / `./mermaid` | `theme/`、`markdown/`、`mermaid/` | 模板主题 Token、Markdown 静态/流式渲染、Mermaid 图表 |
| `./tiptap` / `./editor` / `./collab` | `tiptap/`、`compat/editor.ts`、`collab/` | Tiptap 扩展、`RichEditor` 与 Yjs 协同适配 |
| `./styles.css` | `styles/` | 包内独立样式（禁止引入宿主应用样式） |
| **私有不导出** | `internal/` | 仅内部共享实现，禁止加入公开 `exports` |

## 局部红线与验证

1. **Tiptap / ESM 兼容**：`@tiptap/*`（`>=3.30.2 <4`）与 `react` 属于 `peerDependencies`；保持纯 ESM 浏览器/SSR 双端兼容。
2. **导出与版本门禁**：增删公开 API 必须同步执行 `pnpm api:update` 并更新 `../CHANGELOG.md`；不要手工编辑 `dist/`。
3. **发布前验证**：在 `sdks/tilo-content-kit/` 执行 `pnpm build && pnpm test && pnpm typecheck && pnpm api:check`。
