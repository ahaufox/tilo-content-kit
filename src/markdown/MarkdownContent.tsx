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
import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import { scanIncompleteMarkdown } from '../internal/markdown/streaming-syntax';
import { remarkStreamingIncomplete } from '../internal/markdown/remark-streaming';
import {
  customTagHandler,
  remarkCustomTags,
} from '../internal/markdown/remark-custom-tags';
import { defaultRemarkPlugins } from './remarkPlugins';
import { defaultMarkdownComponents } from './components';
import { applyStreamingCompletion, preprocessMarkdown } from './preprocess';
import { MarkdownStreamContext, type MarkdownStreamState } from './stream-context';
import { defaultMarkdownClassName } from './theme';
import type {
  CustomTagComponents,
  DefaultStyleCategory,
  IncompleteMarkdownComponentMap,
  IncompleteMarkdownMode,
  MarkdownDebugOptions,
} from './types';

type MarkdownComponents = NonNullable<React.ComponentProps<typeof ReactMarkdown>['components']>;
type RemarkPluginList = NonNullable<React.ComponentProps<typeof ReactMarkdown>['remarkPlugins']>;
type RemarkRehypeOptions = NonNullable<
  React.ComponentProps<typeof ReactMarkdown>['remarkRehypeOptions']
>;

const EMPTY_COMPONENTS_PROPS: Readonly<Record<string, unknown>> = Object.freeze({});
const DEFAULT_STYLE_CATEGORIES: readonly DefaultStyleCategory[] = [
  'table',
  'ul',
  'ol',
  'pre',
  'blockquote',
];

/** 归一化关闭类别：true 关闭全部，数组只保留已知类别并按固定顺序输出。 */
function resolveDisabledStyles(
  value: boolean | readonly DefaultStyleCategory[] | undefined
): string | undefined {
  if (!value) return undefined;
  if (value === true) return DEFAULT_STYLE_CATEGORIES.join(' ');
  const requested = new Set<DefaultStyleCategory>(value);
  const ordered = DEFAULT_STYLE_CATEGORIES.filter((category) => requested.has(category));
  return ordered.length ? ordered.join(' ') : undefined;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export interface MarkdownContentProps {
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

export function MarkdownContent({
  content,
  className,
  components,
  remarkPlugins,
  preprocess,
  incompleteMarkdown = 'off',
  hasNextChunk = true,
  incompleteMarkdownComponentMap,
  componentsProps,
  customTagComponents,
  customTags,
  paragraphTag = 'p',
  openLinksInNewTab = true,
  disableDefaultStyles,
  debug,
}: MarkdownContentProps) {
  const renderCountRef = React.useRef(0);
  renderCountRef.current += 1;
  const renderStartRef = React.useRef(0);
  renderStartRef.current = nowMs();
  const remarkMsRef = React.useRef(0);

  const trimmed = (content ?? '').trim();
  const source = React.useMemo(() => {
    const started = nowMs();
    const base = preprocess ? preprocess(trimmed) : preprocessMarkdown(trimmed);
    const completed = applyStreamingCompletion(base, {
      incompleteMarkdown,
      hasNextChunk,
      customTags,
    });
    remarkMsRef.current = nowMs() - started;
    return completed;
  }, [trimmed, preprocess, incompleteMarkdown, hasNextChunk, customTags]);

  const ranges = React.useMemo(
    () =>
      incompleteMarkdown === 'placeholder' && hasNextChunk !== false
        ? scanIncompleteMarkdown(source, { customTags })
        : [],
    [incompleteMarkdown, hasNextChunk, source, customTags]
  );

  const mergedComponents = React.useMemo<MarkdownComponents>(() => {
    const base: MarkdownComponents = { ...defaultMarkdownComponents };
    if (paragraphTag === 'div') {
      base.p = ({ children, node: _node, ...rest }) => <div {...rest}>{children}</div>;
    }
    if (!openLinksInNewTab) {
      base.a = ({ children, href, node: _node, ...rest }) => <a href={href} {...rest}>{children}</a>;
    }
    return { ...base, ...components };
  }, [components, paragraphTag, openLinksInNewTab]);

  const effectiveRemarkPlugins = React.useMemo<RemarkPluginList>(() => {
    const list = [...(remarkPlugins ?? (defaultRemarkPlugins as RemarkPluginList))];
    if (customTags?.length) {
      list.push([remarkCustomTags, { customTags }] as RemarkPluginList[number]);
    }
    if (ranges.length) {
      list.push([remarkStreamingIncomplete, { ranges }] as RemarkPluginList[number]);
    }
    return list;
  }, [remarkPlugins, customTags, ranges]);

  const remarkRehypeOptions = React.useMemo<RemarkRehypeOptions | undefined>(() => {
    if (!customTags?.length) return undefined;
    return {
      handlers: { customTag: customTagHandler },
    } as unknown as RemarkRehypeOptions;
  }, [customTags]);

  const streamState = React.useMemo<MarkdownStreamState>(
    () => ({
      // 只有真正启用流式策略且还有后续分片时才标记 loading；
      // 纯静态 MarkdownContent（incompleteMarkdown='off'）默认返回 done。
      streamStatus: hasNextChunk && incompleteMarkdown !== 'off' ? 'loading' : 'done',
      hasNextChunk,
      incompleteMarkdown,
      componentsProps: componentsProps ?? EMPTY_COMPONENTS_PROPS,
      incompleteMarkdownComponentMap,
      customTagComponents,
    }),
    [hasNextChunk, incompleteMarkdown, componentsProps, incompleteMarkdownComponentMap, customTagComponents]
  );

  // tk-content 是随包样式的主题作用域；defaultMarkdownClassName 保留为宿主可选增强
  const rootClassName = ['tk-content', defaultMarkdownClassName, className].filter(Boolean).join(' ');
  const disabledStyleTokens = resolveDisabledStyles(disableDefaultStyles);

  // 只上报指标，不内置浮层；回调方自行决定是否渲染调试面板
  React.useEffect(() => {
    const onMetrics = debug?.onMetrics;
    if (!onMetrics) return;
    onMetrics({
      renderCount: renderCountRef.current,
      remarkMs: remarkMsRef.current,
      commitMs: nowMs() - renderStartRef.current,
    });
  });

  return (
    <MarkdownStreamContext.Provider value={streamState}>
      <div className={rootClassName} data-tk-styles={disabledStyleTokens}>
        <ReactMarkdown
          remarkPlugins={effectiveRemarkPlugins}
          remarkRehypeOptions={remarkRehypeOptions}
          components={mergedComponents}
        >
          {source}
        </ReactMarkdown>
      </div>
    </MarkdownStreamContext.Provider>
  );
}

export default MarkdownContent;
