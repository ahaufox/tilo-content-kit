/**
 * remark-streaming — 按 scanner 区间给 mdast 文本节点打未闭合标记
 *
 * 只在 `incompleteMarkdown='placeholder'` 时装配。把落在未闭合区间内的文本拆成
 * `incompleteSegment` 节点，经 remark-rehype 输出为
 * `span[data-tk-incomplete][data-tk-marker]`，由 `components.span` 分派骨架组件。
 *
 * 不引入 rehype-raw，不解析事件属性；非白名单标签不进入 AST。
 */
import type { IncompleteRange } from './streaming-syntax';

interface MutableNode {
  type: string;
  value?: string;
  position?: { start: { offset?: number }; end: { offset?: number } };
  children?: MutableNode[];
  data?: Record<string, unknown>;
}

export interface RemarkStreamingOptions {
  ranges: readonly IncompleteRange[];
}

function splitTextNode(node: MutableNode, ranges: readonly IncompleteRange[]): MutableNode[] {
  const startOffset = node.position?.start.offset;
  const endOffset = node.position?.end.offset;
  const value = node.value ?? '';
  if (startOffset === undefined || endOffset === undefined || !value) return [node];

  const local = ranges
    .filter((range) => range.start >= startOffset && range.end <= endOffset && range.end > range.start)
    .map((range) => ({
      range,
      from: range.start - startOffset,
      to: range.end - startOffset,
    }))
    .sort((a, b) => a.from - b.from);
  if (!local.length) return [node];

  const parts: MutableNode[] = [];
  let cursor = 0;
  for (const { range, from, to } of local) {
    if (from < cursor || from >= value.length) continue;
    if (from > cursor) parts.push({ ...node, value: value.slice(cursor, from) });
    parts.push({
      type: 'incompleteSegment',
      data: {
        hName: 'span',
        hProperties: { 'data-tk-incomplete': range.kind, 'data-tk-marker': range.marker },
      },
      children: [{ type: 'text', value: value.slice(from, Math.min(to, value.length)) }],
    });
    cursor = Math.min(to, value.length);
  }
  if (cursor < value.length) parts.push({ ...node, value: value.slice(cursor) });
  return parts.length ? parts : [node];
}

/**
 * 构造 remark 插件：把未闭合区间映射为带 `data-tk-*` 属性的 span 节点。
 *
 * @param options 扫描得到的未闭合区间列表
 * @returns 可直接放入 `remarkPlugins` 数组的 remark 插件
 */
export function remarkStreamingIncomplete(options: RemarkStreamingOptions) {
  return (tree: unknown): void => {
    const visit = (node: MutableNode): void => {
      if (node.type === 'text') return;
      if (!node.children?.length) return;
      const next: MutableNode[] = [];
      for (const child of node.children) {
        if (child.type === 'text') next.push(...splitTextNode(child, options.ranges));
        else {
          visit(child);
          next.push(child);
        }
      }
      node.children = next;
    };
    if (tree && typeof tree === 'object') visit(tree as MutableNode);
  };
}
