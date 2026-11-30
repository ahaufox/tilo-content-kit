# API 快照：@tilo-ui/content-kit/mermaid

> 自动生成，请勿手改。刷新：`pnpm api:update`。校验：`pnpm api:check`。

<!-- 类型摘要 sha256:d8e80f1eb26f7d7a -->

## 运行时导出符号

- `CONTENT_KIT_VERSION`
- `MermaidDiagram`
- `default`

## 类型声明（归一化，含本地共享 chunk）

```ts
import * as React from 'react';
export { C as CONTENT_KIT_VERSION } from './version.js';

/**
 * types — /mermaid 子入口对外契约
 *
 * 设计边界：本入口只负责「已闭合的 Mermaid 源码 → SVG」，不接管 Markdown
 * 解析，也不改变主入口的代码块渲染。宿主在 `/markdown` 的 code 组件里
 * 显式替换为 `MermaidDiagram` 即可；未使用本入口的宿主不会加载 mermaid。
 */

/** 主题模式：auto 从容器 `--tk-*` token 推导；light/dark 使用内置兜底色板。 */
type MermaidThemeMode = 'auto' | 'light' | 'dark';
/**
 * Mermaid themeVariables 的公开子集。
 *
 * 只列常用键；Mermaid 不同图类型还有更多变量，宿主可通过索引签名透传。
 * 值为字符串或数字，最终原样传给 `mermaid.initialize({ themeVariables })`。
 */
interface MermaidThemeVariables {
    background?: string;
    primaryColor?: string;
    primaryTextColor?: string;
    primaryBorderColor?: string;
    lineColor?: string;
    secondaryColor?: string;
    tertiaryColor?: string;
    textColor?: string;
    mainBkg?: string;
    nodeBorder?: string;
    clusterBkg?: string;
    clusterBorder?: string;
    defaultLinkColor?: string;
    titleColor?: string;
    edgeLabelBackground?: string;
    actorBkg?: string;
    actorBorder?: string;
    actorTextColor?: string;
    actorLineColor?: string;
    signalColor?: string;
    signalTextColor?: string;
    labelBoxBkgColor?: string;
    labelBoxBorderColor?: string;
    labelTextColor?: string;
    loopTextColor?: string;
    noteBkgColor?: string;
    noteBorderColor?: string;
    noteTextColor?: string;
    activationBkgColor?: string;
    activationBorderColor?: string;
    sequenceNumberColor?: string;
    fontFamily?: string;
    fontSize?: string | number;
    [key: string]: string | number | boolean | undefined;
}
/** 显式主题配置：mode 决定色板来源，variables 在最终结果上覆盖。 */
interface MermaidThemeConfig {
    mode?: MermaidThemeMode;
    variables?: MermaidThemeVariables;
}
type MermaidTheme = MermaidThemeMode | MermaidThemeConfig;
/** 失败阶段；宿主可据此决定提示文案，默认兜底不展示内部堆栈。 */
type MermaidErrorReason = 'empty' | 'too-large' | 'parse' | 'render' | 'timeout' | 'missing-dependency' | 'aborted';
/** 对外错误对象：message 为可展示的短文案，detail 仅供宿主上报。 */
interface MermaidRenderError {
    reason: MermaidErrorReason;
    message: string;
    /** 原始错误首行，已截断；默认兜底 UI 不展示，避免泄露内部堆栈。 */
    detail?: string;
    /** 触发错误的源码，便于宿主日志复现。 */
    code: string;
}
interface MermaidErrorFallbackProps {
    code: string;
    error: MermaidRenderError;
    /** 重新渲染当前源码；宿主可在自定义兜底里放「重试」按钮。 */
    retry: () => void;
}
interface MermaidDiagramProps {
    /** 已提取的 Mermaid 源码（不含 ```mermaid 围栏） */
    code: string;
    /**
     * 主题来源，默认 `auto`：从容器继承的 `--tk-*` token 推导；
     * 也支持显式 `light` / `dark` 或 `{ mode, variables }`。
     */
    theme?: MermaidTheme;
    /** 渲染失败或依赖缺失时回调；不会收到 React 渲染异常。 */
    onError?: (error: MermaidRenderError) => void;
    /** 追加到根节点的 class，便于宿主布局。 */
    className?: string;
    /**
     * 流式场景：为 true 时只展示源码占位，不解析、不渲染 Mermaid。
     * 静态场景默认 false。
     */
    hasNextChunk?: boolean;
    /** 代码稳定后的延迟渲染毫秒数；默认 0（代码块闭合即渲染）。 */
    debounceMs?: number;
    /** 单次渲染超时毫秒数；默认 15000，<=0 表示不设超时。 */
    timeoutMs?: number;
    /** 根节点无障碍标签，默认「Mermaid 图表」。 */
    ariaLabel?: string;
    /** 渲染中的自定义占位；不传时显示源码。 */
    loadingFallback?: React.ReactNode;
    /**
     * 自定义错误兜底：可替换文案、源码展示与重试按钮。
     * 传 null 可完全隐藏错误 UI；默认展示源码 + 通用错误文案。
     */
    errorFallback?: React.ReactNode | ((props: MermaidErrorFallbackProps) => React.ReactNode);
    /** 测试/埋点用 data-testid。 */
    testId?: string;
}

/**
 * MermaidDiagram — 已闭合 Mermaid 源码 → SVG 的安全异步渲染器
 *
 * 不在 render 阶段 import mermaid、不在解析前逐 token 调 render：
 * 流式场景由 `hasNextChunk` 控制，未闭合时只显示源码占位，代码块闭合后
 * 才进入串行渲染队列。渲染结果按实例序号取最新，旧请求晚到直接丢弃。
 */

declare function MermaidDiagram({ code, theme, onError, className, hasNextChunk, debounceMs, timeoutMs, ariaLabel, loadingFallback, errorFallback, testId, }: MermaidDiagramProps): React.JSX.Element;

export { MermaidDiagram, type MermaidDiagramProps, type MermaidErrorFallbackProps, type MermaidErrorReason, type MermaidRenderError, type MermaidTheme, type MermaidThemeConfig, type MermaidThemeMode, type MermaidThemeVariables, MermaidDiagram as default };
```
