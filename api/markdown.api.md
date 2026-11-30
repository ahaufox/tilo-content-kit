# API 快照：@tilo-ui/content-kit/markdown

> 自动生成，请勿手改。刷新：`pnpm api:update`。校验：`pnpm api:check`。

<!-- 类型摘要 sha256:3478f4084f4ba444 -->

## 运行时导出符号

- `CONTENT_KIT_VERSION`
- `MARKDOWN_PROSE_CLASSES`
- `MarkdownContent`
- `MarkdownStreamContext`
- `StreamingMarkdown`
- `applyStreamingCompletion`
- `defaultMarkdownClassName`
- `defaultMarkdownComponents`
- `defaultRemarkPlugins`
- `preprocessMarkdown`
- `preprocessMarkdownTable`
- `remarkGfm`
- `remarkHtmlBreaks`
- `remarkStreamingIncomplete`
- `useMarkdownStream`
- `useStreaming`

## 类型声明（归一化，含本地共享 chunk）

```ts
export { C as CONTENT_KIT_VERSION } from './version.js';
import remarkGfm from 'remark-gfm';
export { default as remarkGfm } from 'remark-gfm';
import { r as remarkHtmlBreaks, I as IncompleteKind, a as IncompleteRange } from './table-preprocessor.js';
export { p as preprocessMarkdownTable } from './table-preprocessor.js';
import * as React from 'react';
import React__default from 'react';
import ReactMarkdown, { Components } from 'react-markdown';

/**
 * remarkPlugins — /markdown 统一渲染器共享的 remark 插件组合
 *
 * 与宿主 assistant-ui / composite 渲染器保持一致：
 *   - remark-gfm：GFM 表格、删除线、任务列表、链接自动识别；
 *   - remarkHtmlBreaks：把大模型/复制粘贴残留的 HTML <br> 转为原生 break 节点，
 *     彻底解决裸 <br> 文本裸露问题。
 *
 * remarkHtmlBreaks 的实现位于 src/internal/markdown，与 /content 共用同一份定义。
 */

/**
 * 默认 remark 插件组合。宿主可整体替换或追加业务插件。
 */
declare const defaultRemarkPlugins: (typeof remarkHtmlBreaks | typeof remarkGfm)[];

/**
 * types — /markdown 渲染层对外契约类型（无运行时依赖）
 */

/** 流式未闭合语法的呈现策略。 */
type IncompleteMarkdownMode = 'off' | 'complete' | 'placeholder';
/** 占位模式下传给骨架组件的属性。 */
interface IncompleteComponentProps {
    kind: IncompleteKind;
    marker: string;
    children?: React__default.ReactNode;
}
/** 按未闭合种类映射的骨架组件。 */
type IncompleteMarkdownComponentMap = Partial<Record<IncompleteKind, React__default.ComponentType<IncompleteComponentProps>>>;
/**
 * 自定义标签组件：children 为标签内文，attributes 为移除事件、style 与危险 URL 后的字符串键值。
 *
 * 块级标签（独占段落或跨行）由 `div` 分派，行内标签由 `span` 分派；
 * 行内场景请返回行内元素（如 span），否则会触发 HTML 嵌套警告。
 */
interface CustomTagProps {
    name: string;
    attributes: Record<string, string>;
    children?: React__default.ReactNode;
}
/** 自定义标签组件表（批次 2 消费）。 */
type CustomTagComponents = Record<string, React__default.ComponentType<CustomTagProps>>;
/** 可关闭的默认样式类别（只覆盖高频块级元素）。 */
type DefaultStyleCategory = 'table' | 'ul' | 'ol' | 'pre' | 'blockquote';
/** 渲染指标（仅回调，不内置浮层；remarkMs 为预处理 + 补全耗时，不含 remark 解析承诺）。 */
interface MarkdownMetrics {
    /** 组件渲染次数（含宿主触发的重渲染）。 */
    renderCount: number;
    /** 预处理 + 未闭合补全耗时（毫秒）。 */
    remarkMs: number;
    /** 本次渲染开始到副作用提交的耗时（毫秒）。 */
    commitMs: number;
}
/** 调试回调配置。 */
interface MarkdownDebugOptions {
    onMetrics?: (metrics: MarkdownMetrics) => void;
}

interface MarkdownPreprocessOptions {
    incompleteMarkdown?: IncompleteMarkdownMode;
    hasNextChunk?: boolean;
    customTags?: readonly string[];
}
/**
 * 通用 Markdown 预处理：规整表格后按流式策略补全未闭合语法。
 *
 * 补全算法位于 src/internal/markdown/streaming-syntax，本文件只做选项转发，
 * 不内联任何解析规则。
 */
declare function preprocessMarkdown(text: string, options?: MarkdownPreprocessOptions): string;
/**
 * 对任意预处理结果套用流式补全；宿主自定义 preprocess 时由渲染器在之后调用。
 */
declare function applyStreamingCompletion(text: string, options?: MarkdownPreprocessOptions): string;

declare const defaultMarkdownComponents: Components;

/**
 * theme — /markdown 容器主题（0.6.0 起由随包 CSS 承担）
 *
 * 历史：早期用 @tailwindcss/typography 的 prose 工具类做排版，依赖宿主 Tailwind
 * 扫描本包产物（@source），样式正确性由一条不可见的编译期契约决定。
 * 方案 B 之后排版基线写进 `styles.css` 的 `.tk-content` 规则，全部走 `--tk-*`
 * 变量，因此这里不再输出任何 utility 类名。
 *
 * 兼容：两个符号保留导出，避免宿主 import 断裂；值已置空，宿主无需改动即可运行。
 */
/**
 * @deprecated 随包 CSS 已提供排版基线，本常量恒为空数组；1.0 移除。
 */
declare const MARKDOWN_PROSE_CLASSES: readonly string[];
/**
 * @deprecated 随包 CSS 已提供排版基线，本常量恒为空字符串；1.0 移除。
 */
declare const defaultMarkdownClassName = "";

/**
 * stream-context — /markdown 流式渲染上下文
 *
 * 以 Context 下发 streamStatus 与 componentsProps，让骨架组件 / 自定义标签组件
 * 自行取用宿主参数，避免 cloneElement 与自定义属性泄漏到 DOM。
 */

type StreamStatus = 'loading' | 'done';
interface MarkdownStreamState {
    streamStatus: StreamStatus;
    hasNextChunk: boolean;
    incompleteMarkdown: IncompleteMarkdownMode;
    /** 宿主透传给自定义组件的额外参数；组件内消费，不写入 DOM。 */
    componentsProps: Readonly<Record<string, unknown>>;
    incompleteMarkdownComponentMap?: IncompleteMarkdownComponentMap;
    customTagComponents?: CustomTagComponents;
}
declare const MarkdownStreamContext: React.Context<MarkdownStreamState>;
/** 读取当前流式渲染状态；非流式容器返回 `streamStatus: 'done'` 的稳定默认值。 */
declare function useMarkdownStream(): MarkdownStreamState;

/**
 * remark-streaming — 按 scanner 区间给 mdast 文本节点打未闭合标记
 *
 * 只在 `incompleteMarkdown='placeholder'` 时装配。把落在未闭合区间内的文本拆成
 * `incompleteSegment` 节点，经 remark-rehype 输出为
 * `span[data-tk-incomplete][data-tk-marker]`，由 `components.span` 分派骨架组件。
 *
 * 不引入 rehype-raw，不解析事件属性；非白名单标签不进入 AST。
 */

interface RemarkStreamingOptions {
    ranges: readonly IncompleteRange[];
}
/**
 * 构造 remark 插件：把未闭合区间映射为带 `data-tk-*` 属性的 span 节点。
 *
 * @param options 扫描得到的未闭合区间列表
 * @returns 可直接放入 `remarkPlugins` 数组的 remark 插件
 */
declare function remarkStreamingIncomplete(options: RemarkStreamingOptions): (tree: unknown) => void;

type StreamingUnit = 'char' | 'sentence';
interface UseStreamingOptions {
    unit?: StreamingUnit;
    intervalMs?: number;
    enabled?: boolean;
}
interface UseStreamingResult {
    displayed: string;
    isPending: boolean;
    flush: () => void;
}
/**
 * 将完整文本按节奏逐步显示。
 *
 * @param source 宿主持有的完整文本（流式累积值）
 * @param options 节奏参数
 * @returns displayed / isPending / flush
 */
declare function useStreaming(source: string, options?: UseStreamingOptions): UseStreamingResult;

/**
 * MarkdownContent — 静态 Markdown 渲染容器（零业务依赖）
 *
 * 以 react-markdown 为底座，统一装配 defaultRemarkPlugins / defaultMarkdownComponents /
 * preprocessMarkdown / 默认 prose 主题。宿主可逐项覆盖：
 *   - components：覆盖表格/代码/链接等元素映射（如注入 citation 锚点）；
 *   - remarkPlugins：追加业务 remark 插件；
 *   - preprocess：叠加业务预处理；
 *   - className：整体覆盖或追加容器主题类。
 *
 * 0.6.6 起新增 8 项可选流式 props + 2 项样式/调试开关：默认全部关闭，静态入口行为保持不变。
 * `incompleteMarkdown='complete'` 走 scanner 补全；`'placeholder'` 装配 remark 标记插件，
 * 由 `components.span` 分派 `incompleteMarkdownComponentMap` 中的骨架组件。
 * `customTags` 走 remark-custom-tags，白名单标签渲染为宿主组件；非白名单保持纯文本。
 *
 * 空内容交由宿主在调用处决定（如 EmptyState），本组件仅返回空容器。
 */

type MarkdownComponents = NonNullable<React.ComponentProps<typeof ReactMarkdown>['components']>;
type RemarkPluginList = NonNullable<React.ComponentProps<typeof ReactMarkdown>['remarkPlugins']>;
interface MarkdownContentProps {
    content: string;
    className?: string;
    components?: MarkdownComponents;
    remarkPlugins?: RemarkPluginList;
    preprocess?: (text: string) => string;
    /** 未闭合语法策略：off（默认，静态行为）/ complete（补全）/ placeholder（骨架标记）。 */
    incompleteMarkdown?: IncompleteMarkdownMode;
    /** 是否还有后续分块；false 时补全恒等、终态无流式属性。默认 true。 */
    hasNextChunk?: boolean;
    /** placeholder 模式下按未闭合种类映射的骨架组件。 */
    incompleteMarkdownComponentMap?: IncompleteMarkdownComponentMap;
    /** 宿主透传给自定义组件的额外参数；通过 Context 消费，不写入 DOM。 */
    componentsProps?: Record<string, unknown>;
    /** 自定义标签组件表（批次 2 的 remark 插件消费）。 */
    customTagComponents?: CustomTagComponents;
    /** 自定义标签白名单；默认空，非白名单尖括号保持纯文本。 */
    customTags?: string[];
    /** 段落标签；默认 p，可切为 div 以适应嵌套块级组件。 */
    paragraphTag?: 'p' | 'div';
    /** 生成的链接是否强制新页打开；默认 true。 */
    openLinksInNewTab?: boolean;
    /** 关闭部分默认样式：true 关闭全部类别，数组只关闭指定类别。 */
    disableDefaultStyles?: boolean | readonly DefaultStyleCategory[];
    /** 调试回调：只上报指标，不内置浮层。 */
    debug?: MarkdownDebugOptions;
}
declare function MarkdownContent({ content, className, components, remarkPlugins, preprocess, incompleteMarkdown, hasNextChunk, incompleteMarkdownComponentMap, componentsProps, customTagComponents, customTags, paragraphTag, openLinksInNewTab, disableDefaultStyles, debug, }: MarkdownContentProps): React.JSX.Element;

/**
 * StreamingMarkdown — 增量/流式 Markdown 渲染容器
 *
 * 与 MarkdownContent 共用同一套 remarkPlugins / components / preprocess / 主题，
 * 默认开启 `incompleteMarkdown='complete'` 以补全尾部未闭合语法。
 * `isStreaming` 保留兼容但标记 @deprecated，新调用方使用 `hasNextChunk`。
 *
 * tail 可替换为任意 ReactNode 或传 false 关闭；enableAnimation 仅对加载态末块生效，
 * 并遵循 `prefers-reduced-motion`。
 */

interface StreamingMarkdownProps extends MarkdownContentProps {
    /** @deprecated 0.6.6 起请用 `hasNextChunk`。 */
    isStreaming?: boolean;
    /** 尾部标记；默认 `▍`，传 false 关闭。 */
    tail?: React.ReactNode | false;
    /** 是否为加载态末块启用轻量动画；默认 false。 */
    enableAnimation?: boolean;
}
declare function StreamingMarkdown({ isStreaming, hasNextChunk, tail, enableAnimation, incompleteMarkdown, ...rest }: StreamingMarkdownProps): React.JSX.Element;

export { type CustomTagComponents, type CustomTagProps, type DefaultStyleCategory, type IncompleteComponentProps, type IncompleteMarkdownComponentMap, type IncompleteMarkdownMode, MARKDOWN_PROSE_CLASSES, MarkdownContent, type MarkdownContentProps, type MarkdownDebugOptions, type MarkdownMetrics, type MarkdownPreprocessOptions, MarkdownStreamContext, type MarkdownStreamState, type StreamStatus, StreamingMarkdown, type StreamingMarkdownProps, type StreamingUnit, type UseStreamingOptions, type UseStreamingResult, applyStreamingCompletion, defaultMarkdownClassName, defaultMarkdownComponents, defaultRemarkPlugins, preprocessMarkdown, remarkHtmlBreaks, remarkStreamingIncomplete, useMarkdownStream, useStreaming };
```
