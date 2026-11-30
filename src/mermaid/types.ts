/**
 * types — /mermaid 子入口对外契约
 *
 * 设计边界：本入口只负责「已闭合的 Mermaid 源码 → SVG」，不接管 Markdown
 * 解析，也不改变主入口的代码块渲染。宿主在 `/markdown` 的 code 组件里
 * 显式替换为 `MermaidDiagram` 即可；未使用本入口的宿主不会加载 mermaid。
 */
import type * as React from 'react';

/** 主题模式：auto 从容器 `--tk-*` token 推导；light/dark 使用内置兜底色板。 */
export type MermaidThemeMode = 'auto' | 'light' | 'dark';

/**
 * Mermaid themeVariables 的公开子集。
 *
 * 只列常用键；Mermaid 不同图类型还有更多变量，宿主可通过索引签名透传。
 * 值为字符串或数字，最终原样传给 `mermaid.initialize({ themeVariables })`。
 */
export interface MermaidThemeVariables {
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
export interface MermaidThemeConfig {
  mode?: MermaidThemeMode;
  variables?: MermaidThemeVariables;
}

export type MermaidTheme = MermaidThemeMode | MermaidThemeConfig;

/** 失败阶段；宿主可据此决定提示文案，默认兜底不展示内部堆栈。 */
export type MermaidErrorReason =
  | 'empty'
  | 'too-large'
  | 'parse'
  | 'render'
  | 'timeout'
  | 'missing-dependency'
  | 'aborted';

/** 对外错误对象：message 为可展示的短文案，detail 仅供宿主上报。 */
export interface MermaidRenderError {
  reason: MermaidErrorReason;
  message: string;
  /** 原始错误首行，已截断；默认兜底 UI 不展示，避免泄露内部堆栈。 */
  detail?: string;
  /** 触发错误的源码，便于宿主日志复现。 */
  code: string;
}

export interface MermaidErrorFallbackProps {
  code: string;
  error: MermaidRenderError;
  /** 重新渲染当前源码；宿主可在自定义兜底里放「重试」按钮。 */
  retry: () => void;
}

export interface MermaidDiagramProps {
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
  errorFallback?:
    | React.ReactNode
    | ((props: MermaidErrorFallbackProps) => React.ReactNode);
  /** 测试/埋点用 data-testid。 */
  testId?: string;
}
