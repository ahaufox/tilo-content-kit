# @tilo-ui/content-kit — Agent 速查

> 公开开源 SDK（MIT）。仓库内规则以本文件与 `README.md` 为准；不得写入内部路径、凭据或客户数据。

## 边界

- 本包只负责内容渲染、转换、Tiptap、Yjs、Markdown 与 Mermaid，不依赖业务后端与内部私有包。
- 导出面由 `package.json` 的 `exports` 定义；新增或删除导出必须同步 `api:update` 与 CHANGELOG。
- 版本与 CHANGELOG 版本段落由主仓发布门禁校验；不要手改 `dist/`。

## 常用命令

```bash
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm api:check   # 导出面/API 报告校验
```

## 导航与约定

- 源码目录边界、公开 `exports` 映射与 `internal/` 隔离约束见 [src/AGENTS.md](src/AGENTS.md)。
- 纯 ESM；新增依赖先确认浏览器与服务端双端兼容。
- 组件样式使用包内 token/CSS 变量，不引入宿主应用样式。
- 公开 API 变更必须更新 `CHANGELOG.md` 对应版本段落，并执行 `pnpm api:update`。
- 测试使用 Vitest；新增行为补最小回归用例。