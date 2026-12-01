/**
 * streaming-syntax — 流式 Markdown 未闭合语法扫描与补全（纯函数，零依赖）
 *
 * 唯一算法源：同一个 scanner 同时驱动「补全」与「未闭合节点标记」，避免两套规则漂移。
 * 扫描基于字符偏移，不依赖 remark / react，可被 /content 与 /markdown 双入口复用。
 *
 * 补全策略（与 2026-11-30 升级决策一致）：
 *   - 成对标记（bold / italic / strike / inlineCode / codeFence）：尾部补闭合串；
 *   - 链接 / 图片：默认 escape —— 丢弃未闭合链接目标，只保留标签文本（纯文本），
 *     既避免半截可点击 URL，也避免 GFM 把残链目标自动识别成外链；
 *     `close` 仅作内部测试开关，不对外推荐；
 *   - 表格：只补未完成的**分隔行**，按表头列数重建，其他表格残缺交给上游 preprocess；
 *   - 自定义标签：仅白名单内的开标签补 `</tag>`，非白名单尖括号保持原样（react-markdown 已转义）。
 */

/** 未闭合片段种类，与 `incompleteMarkdownComponentMap` 的键一致。 */
export type IncompleteKind =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'inlineCode'
  | 'link'
  | 'image'
  | 'table'
  | 'codeFence'
  | 'customTag';

/**
 * 未闭合区间。
 *
 * - `start`：片段起点（含）；
 * - `end`：插入 / 替换位置（不含）；
 * - `marker`：起始标记（如 `**`、`[`、反引号串、`<think>`）；
 * - `close`：在 `end` 处追加的闭合串（有 `replacement` 时忽略）；
 * - `replacement`：存在时用其整体替换 `[start, end)`（链接转义、表格分隔行）。
 */
export interface IncompleteRange {
  kind: IncompleteKind;
  start: number;
  end: number;
  marker: string;
  close: string;
  replacement?: string;
}

export interface StreamingSyntaxOptions {
  /** 自定义标签白名单；默认空。 */
  customTags?: readonly string[];
  /** 链接 / 图片补全策略；默认 `escape`。`close` 仅供内部测试。 */
  linkMode?: 'escape' | 'close';
  /** 为 `false` 时 `completeIncompleteMarkdown` 恒等返回，便于终态比对。 */
  hasNextChunk?: boolean;
}

interface MarkdownLine {
  start: number;
  end: number;
  text: string;
}

interface ScanMasks {
  /** 1 = 围栏块内（含围栏行），其他标记扫描跳过。 */
  fence: Uint8Array;
  /** 1 = 行内代码内（含反引号），其他标记扫描跳过。 */
  code: Uint8Array;
  /** 1 = 缩进代码块（4 空格 / Tab 起始），其他标记扫描跳过。 */
  indented: Uint8Array;
  /** 1 = 被反斜杠转义的字符，不作为标记起点。 */
  escape: Uint8Array;
}

const FENCE_OPEN_RE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const SEPARATOR_RE = /^\|?[\s:|-]*-[\s:|-]*$/;
const THEMATIC_BREAK_RE = /^(?:-{3,}|\*{3,}|_{3,})\s*$/;
const LIST_ITEM_RE = /^([ \t]*)((?:[-*+]|\d+[.)])\s+)/;

function leadingIndent(text: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === ' ') width += 1;
    else if (ch === '\t') width += 4 - (width % 4);
    else break;
  }
  return width;
}

function markIndentedLines(lines: MarkdownLine[], fence: Uint8Array, indented: Uint8Array): void {
  let canStartIndented = true;
  let prevWasIndented = false;
  let listIndentStack: number[] = [];

  for (const line of lines) {
    if (fence[line.start] === 1) {
      listIndentStack = [];
      canStartIndented = true;
      prevWasIndented = false;
      continue;
    }
    if (!line.text.trim()) {
      canStartIndented = true;
      prevWasIndented = false;
      continue;
    }

    const indent = leadingIndent(line.text);
    if (prevWasIndented && indent >= 4) {
      maskRange(indented, line.start, line.end);
      canStartIndented = true;
      continue;
    }
    prevWasIndented = false;

    while (listIndentStack.length > 0 && listIndentStack[listIndentStack.length - 1] > indent) {
      listIndentStack.pop();
    }

    const listMatch = LIST_ITEM_RE.exec(line.text);
    const activeTop = listIndentStack.length > 0 ? listIndentStack[listIndentStack.length - 1] : null;
    if (canStartIndented && activeTop !== null && indent >= activeTop + 4) {
      maskRange(indented, line.start, line.end);
      prevWasIndented = true;
      canStartIndented = true;
      continue;
    }

    if (listMatch) {
      const contentIndent = leadingIndent(listMatch[1] + listMatch[2]);
      listIndentStack.push(contentIndent);
      canStartIndented = false;
      continue;
    }

    if (canStartIndented && listIndentStack.length === 0 && indent >= 4) {
      maskRange(indented, line.start, line.end);
      prevWasIndented = true;
      canStartIndented = true;
      continue;
    }

    canStartIndented = false;
  }
}

function splitLines(src: string): MarkdownLine[] {
  const lines: MarkdownLine[] = [];
  let start = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] === '\n') {
      lines.push({ start, end: i, text: src.slice(start, i) });
      start = i + 1;
    }
  }
  lines.push({ start, end: src.length, text: src.slice(start) });
  return lines;
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\p{L}\p{N}]/u.test(ch);
}

/** 递归标记区间，保证后续扫描只看到「裸」文本。 */
function maskRange(mask: Uint8Array, from: number, to: number): void {
  for (let i = from; i < to && i < mask.length; i += 1) mask[i] = 1;
}

function buildMasks(src: string, lines: MarkdownLine[]): { masks: ScanMasks; prefixRanges: IncompleteRange[] } {
  const fence = new Uint8Array(src.length);
  const code = new Uint8Array(src.length);
  const indented = new Uint8Array(src.length);
  const escape = new Uint8Array(src.length);
  const prefixRanges: IncompleteRange[] = [];

  let fenceChar = '';
  let fenceLen = 0;
  let fenceStart = -1;

  for (const line of lines) {
    if (!fenceChar) {
      const m = FENCE_OPEN_RE.exec(line.text);
      if (m) {
        fenceChar = m[2][0];
        fenceLen = m[2].length;
        fenceStart = line.start + m[1].length;
        maskRange(fence, line.start, line.end);
      }
      continue;
    }
    const trimmed = line.text.trim();
    const closeRe = new RegExp(`^\\s*${fenceChar === '~' ? '~' : '`'}{${fenceLen},}\\s*$`);
    if (closeRe.test(trimmed)) {
      maskRange(fence, line.start, line.end);
      fenceChar = '';
      fenceLen = 0;
      fenceStart = -1;
    } else {
      maskRange(fence, line.start, line.end);
    }
  }

  if (fenceChar) {
    const marker = fenceChar.repeat(fenceLen);
    prefixRanges.push({
      kind: 'codeFence',
      start: fenceStart,
      end: src.length,
      marker,
      close: `${src.endsWith('\n') ? '' : '\n'}${marker}`,
    });
  }

  // 缩进代码块：仅在文档首 / 空行后且不属于列表续行时标记，保留列表续行正文与缩进代码隔离。
  markIndentedLines(lines, fence, indented);

  // 反斜杠转义：被转义字符不参与标记判定（先于行内代码计算）。
  for (let i = 0; i < src.length - 1; i += 1) {
    if (src[i] === '\\' && !fence[i]) escape[i + 1] = 1;
  }

  // 行内代码：成对的反引号串予以屏蔽；尾部落单的串记为 incomplete。
  for (const line of lines) {
    if (fence[line.start] || indented[line.start]) continue;
    const runs: Array<{ start: number; end: number; len: number }> = [];
    let i = line.start;
    while (i < line.end) {
      if (src[i] !== '`' || escape[i]) {
        i += 1;
        continue;
      }
      const runStart = i;
      while (i < line.end && src[i] === '`') i += 1;
      runs.push({ start: runStart, end: i, len: i - runStart });
    }
    const used = new Set<number>();
    for (let a = 0; a < runs.length; a += 1) {
      if (used.has(a)) continue;
      const partner = runs.findIndex((r, b) => b > a && !used.has(b) && r.len === runs[a].len);
      if (partner >= 0) {
        used.add(a);
        used.add(partner);
        maskRange(code, runs[a].start, runs[partner].end);
      } else {
        const marker = '`'.repeat(runs[a].len);
        // 反引号本身贴在行尾且无内容：补闭合会造出 `` 这类新 opener，直接抹掉。
        const emptyTail = runs[a].end === line.end;
        prefixRanges.push({
          kind: 'inlineCode',
          start: runs[a].start,
          end: line.end,
          marker,
          close: emptyTail ? '' : marker,
          replacement: emptyTail ? '' : undefined,
        });
        maskRange(code, runs[a].start, line.end);
      }
    }
  }

  return { masks: { fence, code, indented, escape }, prefixRanges };
}

function isMasked(masks: ScanMasks, index: number): boolean {
  return (
    masks.fence[index] === 1 ||
    masks.code[index] === 1 ||
    masks.indented[index] === 1 ||
    masks.escape[index] === 1
  );
}

/** 行首是否开启新的块级容器：列表项、标题、引用、表格行、分隔线。 */
function startsBlockText(text: string): boolean {
  const trimmed = text.trimStart();
  if (!trimmed) return false;
  if (/^#{1,6}(?:\s|$)/.test(trimmed)) return true;
  if (/^>/.test(trimmed)) return true;
  if (/^(?:[-*+]|\d+[.)])\s+/.test(trimmed)) return true;
  if (/^\|/.test(trimmed)) return true;
  if (THEMATIC_BREAK_RE.test(trimmed)) return true;
  return false;
}

function startsBlock(line: MarkdownLine): boolean {
  return startsBlockText(line.text);
}

interface QuotePrefix {
  depth: number;
  content: string;
}

/** 剥离 CommonMark 引用前缀，返回引用深度与块内内容。 */
function parseQuotePrefix(text: string): QuotePrefix {
  let cursor = 0;
  let depth = 0;
  while (cursor < text.length) {
    let next = cursor;
    let spaces = 0;
    while (next < text.length && text[next] === ' ' && spaces < 3) {
      next += 1;
      spaces += 1;
    }
    if (text[next] !== '>') break;
    depth += 1;
    next += 1;
    if (text[next] === ' ' || text[next] === '\t') next += 1;
    cursor = next;
  }
  return { depth, content: depth > 0 ? text.slice(cursor) : text };
}

/** 扫描成对标记；段落（空行）重置，尾部落单者记为未闭合。 */
function scanPairedMarker(
  src: string,
  lines: MarkdownLine[],
  masks: ScanMasks,
  marker: string,
  kind: IncompleteKind
): IncompleteRange | null {
  let open: number | null = null;
  let quoteDepth = 0;
  const isUnderscore = marker === '_';
  const isSingleStar = marker === '*';

  for (const line of lines) {
    const fenced = masks.fence[line.start] === 1;
    const indented = masks.indented[line.start] === 1;
    const quote = parseQuotePrefix(line.text);
    const quoteChanged = quote.depth !== quoteDepth;
    const empty = !line.text.trim() || (quote.depth > 0 && !quote.content.trim());
    const contentTrimmed = (quote.depth > 0 ? quote.content : line.text).trimStart();
    const thematicBreak = THEMATIC_BREAK_RE.test(contentTrimmed);
    const blockStart = quote.depth > 0 ? startsBlockText(quote.content) : startsBlock(line);
    if (empty || fenced || indented || quoteChanged || thematicBreak || blockStart) {
      open = null;
    }
    quoteDepth = fenced || indented ? 0 : quote.depth;
    if (fenced || indented || empty || thematicBreak) continue;
    let i = line.start;
    while (i <= line.end - marker.length) {
      if (!src.startsWith(marker, i) || isMasked(masks, i)) {
        i += 1;
        continue;
      }
      // `*` 与 `**` 分行扫描，避免把粗体误判为斜体；`__` 不在本期支持范围。
      // 但奇偶匹配下的奇数长度 `*` 串（如 `***`）同时承担内层 italic 闭合与外层 bold 闭合。
      if (isSingleStar && (src[i - 1] === '*' || src[i + 1] === '*')) {
        let runEnd = i;
        while (runEnd < line.end && src[runEnd] === '*' && !isMasked(masks, runEnd)) {
          runEnd += 1;
        }
        if (
          open !== null &&
          (src[i - 1] !== '*' || isMasked(masks, i - 1)) &&
          runEnd - i >= 3 &&
          (runEnd - i) % 2 === 1
        ) {
          open = null;
          i = runEnd;
          continue;
        }
        i += 1;
        continue;
      }
      if (isUnderscore && (src[i - 1] === '_' || src[i + 1] === '_')) {
        i += 1;
        continue;
      }
      if (isUnderscore) {
        const prev = src[i - 1];
        const next = src[i + 1];
        if (isWordChar(prev) && isWordChar(next)) {
          i += 1;
          continue;
        }
      }
      if (open === null) open = i;
      else open = null;
      i += marker.length;
    }
  }
  if (open === null) return null;
  // 标记本身即尾部且尚无内容：多字符标记（** / ~~）补闭合会造出新的歧义 opener，
  // 直接抹掉；单字符 * / _ 可能是正文符号，保留可见（转义）以免改写语义。
  if (src.length === open + marker.length) {
    const replacement =
      marker.length > 1 ? '' : marker.replace(/./g, '\\$&');
    return { kind, start: open, end: src.length, marker, close: '', replacement };
  }
  // 粗体内还有落单的 * 时，直接补 ** 会让它在下一轮被当成新的 italic opener，
  // 造成 *** 越补越多。这类同字符嵌套统一在 `resolveNestedMarkerCollisions`
  // 中转义内层标记，避免在补全阶段生成不可再次解析的 *** 尾串。
  return { kind, start: open, end: src.length, marker, close: marker };
}

/** 把片段内的 `[` `]` `(` 转义为 Markdown 纯文本。 */
function escapeLinkSyntax(segment: string): string {
  return segment.replace(/([\[\]()])/g, '\\$1');
}

function scanLinks(src: string, masks: ScanMasks, opts: StreamingSyntaxOptions): IncompleteRange[] {
  const ranges: IncompleteRange[] = [];
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] !== '[' || isMasked(masks, i)) continue;
    const lineEnd = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
    const closeBracket = src.indexOf(']', i + 1);
    if (closeBracket === -1 || closeBracket >= lineEnd) continue;
    if (src[closeBracket + 1] !== '(') continue;
    if (isMasked(masks, closeBracket)) continue;
    const closeParen = src.indexOf(')', closeBracket + 2);
    if (closeParen !== -1 && closeParen < lineEnd) continue; // 完整链接
    // 只处理当前行上的残链：目标地址在空白 / 行尾结束，后续正文必须保留。
    // 旧实现把 end 固定为 src.length，链接后面换行再接正文时会把整段正文丢掉。
    const destStart = closeBracket + 2;
    let end = lineEnd;
    for (let j = destStart; j < lineEnd; j += 1) {
      if (/\s/.test(src[j])) {
        end = j;
        break;
      }
    }
    if (end <= i) continue;
    const segment = src.slice(i, end);
    const isImage = src[i - 1] === '!';
    // 未闭合链接/图片只保留标签文本：不暴露半截 URL，也不让 GFM 自动链接残链。
    const label = src.slice(i + 1, closeBracket);
    const replacement =
      opts.linkMode === 'close' ? `${segment})` : escapeLinkSyntax(label);
    ranges.push({
      kind: isImage ? 'image' : 'link',
      start: isImage ? i - 1 : i,
      end,
      marker: src.slice(i, closeBracket + 2),
      close: '',
      replacement,
    });
    i = Math.max(i, end - 1);
  }
  return ranges;
}

function parseSeparatorCells(row: string): string[] {
  return row
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isValidSeparatorCell(cell: string): boolean {
  return /^:?-{1,}:?$/.test(cell);
}

function scanTableSeparator(lines: MarkdownLine[], masks: ScanMasks): IncompleteRange | null {
  for (let li = lines.length - 1; li >= 1; li -= 1) {
    const line = lines[li];
    if (isMasked(masks, line.start)) continue;
    const trimmed = line.text.trim();
    if (!trimmed.startsWith('|')) continue;
    if (!SEPARATOR_RE.test(trimmed) || !trimmed.includes('-')) continue;
    // 表头与分隔行必须相邻；跨空行不是合法表格。
    const headerLine = lines[li - 1];
    if (!headerLine.text.trim() || isMasked(masks, headerLine.start)) continue;
    const header = headerLine.text.trim();
    if (!header.includes('|')) continue;
    const cellCount = parseSeparatorCells(header).length;
    if (cellCount < 1) continue;
    const cells = parseSeparatorCells(trimmed);
    // 已经是与表头同列数、且每个 cell 合法的完整分隔行：不要改写。
    // 这样 `|---|---`、`| --- | ---` 等合法无尾竖线写法不会被误判为残缺。
    if (cells.length === cellCount && cells.every(isValidSeparatorCell)) continue;
    const built = `| ${Array.from({ length: cellCount }, (_, index) => {
      const cell = cells[index];
      return cell && isValidSeparatorCell(cell) ? cell : '---';
    }).join(' | ')} |`;
    return {
      kind: 'table',
      start: line.start + (line.text.length - line.text.trimStart().length),
      end: line.end,
      marker: trimmed,
      close: '',
      replacement: built,
    };
  }
  return null;
}

function scanCustomTags(src: string, masks: ScanMasks, customTags: readonly string[]): IncompleteRange[] {
  if (!customTags.length) return [];
  const whitelist = new Set(customTags.map((tag) => tag.toLowerCase()));
  const tagRe = /<([A-Za-z][\w-]*)([^<>]*)>?/g;
  const ranges: IncompleteRange[] = [];
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(src)) !== null) {
    const start = match.index;
    if (isMasked(masks, start)) continue;
    const name = match[1];
    if (!whitelist.has(name.toLowerCase())) continue;
    const hasCloseBracket = match[0].endsWith('>');
    const closeTag = `</${name}>`;
    if (src.slice(tagRe.lastIndex).toLowerCase().includes(closeTag.toLowerCase())) continue;
    ranges.push({
      kind: 'customTag',
      start,
      end: src.length,
      marker: hasCloseBracket ? match[0] : `<${name}`,
      close: `${hasCloseBracket ? '' : '>'}${closeTag}`,
    });
    break;
  }
  return ranges;
}

/** 同类标记嵌套且闭合串首字符相同时，仅转义内层开标记，避免吞噬更内层片段或生成 `***` 尾串。 */
function resolveNestedMarkerCollisions(ranges: IncompleteRange[]): IncompleteRange[] {
  return ranges.map((range) => {
    if (range.replacement !== undefined || !range.close) return range;
    const outer = ranges.find(
      (candidate) =>
        candidate !== range &&
        candidate.replacement === undefined &&
        candidate.end === range.end &&
        candidate.start < range.start &&
        candidate.marker[0] === range.marker[0] &&
        candidate.close[0] === range.close[0]
    );
    if (!outer) return range;
    return {
      ...range,
      end: range.start + range.marker.length,
      close: '',
      replacement: range.marker.replace(/./g, '\\$&'),
    };
  });
}

/** 去重整合同类区间；保留真正嵌套的区间，供补全时按 LIFO 闭合。 */
function dedupeRanges(ranges: IncompleteRange[]): IncompleteRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: IncompleteRange[] = [];
  for (const range of sorted) {
    const duplicate = kept.some(
      (prev) =>
        prev.start === range.start &&
        prev.end === range.end &&
        prev.kind === range.kind &&
        prev.marker === range.marker &&
        prev.close === range.close &&
        prev.replacement === range.replacement
    );
    if (duplicate) continue;
    // replacement 会整体覆盖内部文本，内部闭合区间不能再单独插入。
    const coveredByReplacement = kept.some(
      (prev) =>
        prev.replacement !== undefined && range.start >= prev.start && range.end <= prev.end
    );
    if (!coveredByReplacement) kept.push(range);
  }
  return kept;
}

/**
 * 扫描源文本中的未闭合 Markdown 片段。
 *
 * @param src 待扫描文本
 * @param opts 扫描选项（自定义标签白名单、链接策略）
 * @returns 按起点升序排列的区间列表；嵌套区间在补全阶段按 LIFO 处理
 */
export function scanIncompleteMarkdown(src: string, opts: StreamingSyntaxOptions = {}): IncompleteRange[] {
  if (!src || typeof src !== 'string') return [];
  const lines = splitLines(src);
  const { masks, prefixRanges } = buildMasks(src, lines);
  const ranges: IncompleteRange[] = [...prefixRanges];

  const bold = scanPairedMarker(src, lines, masks, '**', 'bold');
  const strike = scanPairedMarker(src, lines, masks, '~~', 'strike');
  const starItalic = scanPairedMarker(src, lines, masks, '*', 'italic');
  const underscoreItalic = scanPairedMarker(src, lines, masks, '_', 'italic');
  for (const range of [bold, strike, starItalic, underscoreItalic]) {
    if (range) ranges.push(range);
  }

  ranges.push(...scanLinks(src, masks, opts));
  const table = scanTableSeparator(lines, masks);
  if (table) ranges.push(table);
  ranges.push(...scanCustomTags(src, masks, opts.customTags ?? []));

  return dedupeRanges(resolveNestedMarkerCollisions(ranges));
}

/**
 * 补全流式文本尾部未闭合的 Markdown 语法。
 *
 * `hasNextChunk === false` 时恒等返回，便于终态与静态渲染做 `innerHTML` 比对。
 *
 * @param src 待补全文本
 * @param opts 扫描 / 补全选项
 * @returns 补全后的文本（幂等：对结果再次调用返回同一字符串）
 */
export function completeIncompleteMarkdown(src: string, opts: StreamingSyntaxOptions = {}): string {
  if (opts.hasNextChunk === false || !src || typeof src !== 'string') return src;
  const ranges = scanIncompleteMarkdown(src, opts);
  if (!ranges.length) return src;

  const byEnd = new Map<number, IncompleteRange[]>();
  for (const range of ranges) {
    const group = byEnd.get(range.end);
    if (group) group.push(range);
    else byEnd.set(range.end, [range]);
  }

  const endOffsets = [...byEnd.keys()].sort((a, b) => b - a);
  let out = src;
  for (const end of endOffsets) {
    const group = byEnd.get(end)!;
    // 同终点内按 start 降序：最内层先落位，外层按开标签倒序（LIFO）闭合。
    group.sort((a, b) => b.start - a.start);

    let prefix = out.slice(0, end);
    const suffix = out.slice(end);
    let tail = '';

    for (const range of group) {
      if (range.replacement !== undefined) {
        prefix = prefix.slice(0, range.start) + range.replacement;
        continue;
      }
      if (range.kind === 'strike' && range.close === '~~') {
        const combined = prefix + tail;
        if (combined.endsWith('~') && !combined.endsWith('~~')) {
          tail += '~';
          continue;
        }
      }
      tail += range.close;
    }

    out = prefix + tail + suffix;
  }
  return out;
}
