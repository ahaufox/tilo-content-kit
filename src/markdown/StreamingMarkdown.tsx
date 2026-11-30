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
import * as React from 'react';
import { MarkdownContent, type MarkdownContentProps } from './MarkdownContent';

export interface StreamingMarkdownProps extends MarkdownContentProps {
  /** @deprecated 0.6.6 起请用 `hasNextChunk`。 */
  isStreaming?: boolean;
  /** 尾部标记；默认 `▍`，传 false 关闭。 */
  tail?: React.ReactNode | false;
  /** 是否为加载态末块启用轻量动画；默认 false。 */
  enableAnimation?: boolean;
}

export function StreamingMarkdown({
  isStreaming,
  hasNextChunk,
  tail,
  enableAnimation = false,
  incompleteMarkdown = 'complete',
  ...rest
}: StreamingMarkdownProps) {
  const effectiveHasNextChunk = hasNextChunk ?? (isStreaming !== undefined ? isStreaming : true);
  return (
    <div
      data-streaming={effectiveHasNextChunk ? true : undefined}
      data-tk-streaming={effectiveHasNextChunk ? 'loading' : undefined}
      className={enableAnimation ? 'tk-stream tk-stream--animated' : 'tk-stream'}
    >
      <MarkdownContent
        {...rest}
        hasNextChunk={effectiveHasNextChunk}
        incompleteMarkdown={incompleteMarkdown}
      />
      {effectiveHasNextChunk && tail !== false ? (
        <span
          aria-hidden={tail === undefined ? true : undefined}
          data-testid="streaming-cursor"
          className={tail === undefined ? 'tk-cursor' : 'tk-cursor tk-cursor--custom'}
        >
          {tail === undefined ? '▍' : tail}
        </span>
      ) : null}
    </div>
  );
}

export default StreamingMarkdown;
