/**
 * preprocess — /markdown 统一渲染器共享的 Markdown 预处理
 *
 * 只做与渲染安全相关的通用规整（表格缺失换行/粘连），不含任何业务语义。
 * 实现位于 src/internal/markdown/table-preprocessor，与 /content 共用同一份定义。
 *
 * 业务预处理（如 citation 事实出处角标）由宿主在调用处叠加，例如：
 *   preprocess: (text) => citationPreprocessor(preprocessMarkdownTable(text))
 */
import { completeIncompleteMarkdown } from '../internal/markdown/streaming-syntax';
import { preprocessMarkdownTable } from '../internal/markdown/table-preprocessor';
import type { IncompleteMarkdownMode } from './types';

export { preprocessMarkdownTable };

export interface MarkdownPreprocessOptions {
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
export function preprocessMarkdown(text: string, options: MarkdownPreprocessOptions = {}): string {
  const normalized = preprocessMarkdownTable(text);
  return applyStreamingCompletion(normalized, options);
}

/**
 * 对任意预处理结果套用流式补全；宿主自定义 preprocess 时由渲染器在之后调用。
 */
export function applyStreamingCompletion(text: string, options: MarkdownPreprocessOptions = {}): string {
  if (options.incompleteMarkdown !== 'complete') return text;
  return completeIncompleteMarkdown(text, {
    hasNextChunk: options.hasNextChunk,
    customTags: options.customTags,
  });
}
