/**
 * types — /markdown 渲染层对外契约类型（无运行时依赖）
 */
import type React from 'react';
import type { IncompleteKind } from '../internal/markdown/streaming-syntax';

/** 流式未闭合语法的呈现策略。 */
export type IncompleteMarkdownMode = 'off' | 'complete' | 'placeholder';

/** 占位模式下传给骨架组件的属性。 */
export interface IncompleteComponentProps {
  kind: IncompleteKind;
  marker: string;
  children?: React.ReactNode;
}

/** 按未闭合种类映射的骨架组件。 */
export type IncompleteMarkdownComponentMap = Partial<
  Record<IncompleteKind, React.ComponentType<IncompleteComponentProps>>
>;

/**
 * 自定义标签组件：children 为标签内文，attributes 为移除事件、style 与危险 URL 后的字符串键值。
 *
 * 块级标签（独占段落或跨行）由 `div` 分派，行内标签由 `span` 分派；
 * 行内场景请返回行内元素（如 span），否则会触发 HTML 嵌套警告。
 */
export interface CustomTagProps {
  name: string;
  attributes: Record<string, string>;
  children?: React.ReactNode;
}

/** 自定义标签组件表（批次 2 消费）。 */
export type CustomTagComponents = Record<string, React.ComponentType<CustomTagProps>>;

/** 可关闭的默认样式类别（只覆盖高频块级元素）。 */
export type DefaultStyleCategory = 'table' | 'ul' | 'ol' | 'pre' | 'blockquote';

/** 渲染指标（仅回调，不内置浮层；remarkMs 为预处理 + 补全耗时，不含 remark 解析承诺）。 */
export interface MarkdownMetrics {
  /** 组件渲染次数（含宿主触发的重渲染）。 */
  renderCount: number;
  /** 预处理 + 未闭合补全耗时（毫秒）。 */
  remarkMs: number;
  /** 本次渲染开始到副作用提交的耗时（毫秒）。 */
  commitMs: number;
}

/** 调试回调配置。 */
export interface MarkdownDebugOptions {
  onMetrics?: (metrics: MarkdownMetrics) => void;
}
