/**
 * table-html-inject — 表格列宽 HTML 注入（不可信输入加固）
 *
 * 变更说明：
 *   - [2026-11-29] 从 `table-layout.ts` 拆分并加固：嵌套感知的表格扫描（注释/script/style 掩码、
 *     按偏移原位编辑），span 值域与逻辑列/行数设上限，rowspan=0 按行组语义展开，属性匹配加边界
 */
import { calculateTableColumnWidths, DEFAULT_TABLE_WIDTH_PX } from './table-layout';

// ── 不可信输入处理上限（详见 injectTableWidthsToHtml 的边界说明） ─────────────

/** 单单元格 colspan/rowspan 声明上限，超限按损坏值处理（fail-closed 回退为 1）。 */
const MAX_CELL_SPAN = 1000;
/** 单表逻辑列数上限：A4 版心物理上不可能排布超过该列数，超出部分不参与列宽计算。 */
const MAX_LOGICAL_COLS = 200;
/** 单表参与列宽计算的行数上限，超出部分跳过，防止超大表格拖垮布局算法。 */
const MAX_LOGICAL_ROWS = 2000;

interface ParsedTableCell {
  tag: string;
  attrs: string;
  /** attrs 字符串在原文中的起始偏移（`<td` 之后）。 */
  attrsStart: number;
  row: number;
  start: number;
  openEnd: number;
  contentEnd: number;
  col: number;
  colspan: number;
  rowspan: number;
}

interface ParsedTableRow {
  /** 所属行组 ID（thead/tbody/tfoot 各自独立，表级散行记为 -1）。 */
  group: number;
}

interface ParsedTable {
  start: number;
  openEnd: number;
  attrs: string;
  hasColwidth: boolean;
  hasColgroup: boolean;
  rows: ParsedTableRow[];
  cells: ParsedTableCell[];
  children: ParsedTable[];
  currentRow: ParsedTableRow | null;
  currentCell: ParsedTableCell | null;
  group: number;
}

interface TableGrid {
  rows: string[][];
  cells: ParsedTableCell[];
  width: number;
  /** span 声明非法/超限时的归一化编辑（写回 HTML，保持 DOM 与网格一致）。 */
  spanFixes: HtmlEdit[];
}

interface HtmlEdit {
  start: number;
  end: number;
  text: string;
}

interface SpanAttrMatch {
  /** 完整匹配片段（含前置空白），用于定位替换范围。 */
  text: string;
  /** 相对 attrs 的起点。 */
  index: number;
  /** 值之前的前缀（不含开引号），重写时统一补双引号。 */
  prefix: string;
  /** 纯数字时的解析值；非纯数字为 null。 */
  value: number | null;
}

/** 匹配表格结构标签；属性值内的 `>` 不会被误判为标签结束。 */
const TABLE_TAG_RE =
  /<(\/?)(table|thead|tbody|tfoot|tr|th|td|colgroup)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;

/** 把注释、script/style/textarea/title 区域替换为等长空白，保持字符偏移不变。 */
function maskOpaqueHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length))
    .replace(
      /<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>/gi,
      (m) => ' '.repeat(m.length)
    );
}

/**
 * 标记标签属性引号内的字符位置，避免把 `title="<table>..."` 这类属性值当成真实表格。
 * 只标记属性值内容，不标记标签本身，因此不会影响结构标签的识别。
 */
function markQuotedAttributeRanges(html: string): Uint8Array {
  const marked = new Uint8Array(html.length);
  let cursor = 0;

  while (cursor < html.length) {
    const lt = html.indexOf('<', cursor);
    if (lt < 0) break;
    cursor = lt + 1;

    // 注释/script 内容已被空白掩码；此处只处理可能的标签起始。
    if (cursor >= html.length || !/[A-Za-z/!]/.test(html[cursor])) continue;

    while (cursor < html.length && /[A-Za-z0-9:-]/.test(html[cursor])) cursor += 1;
    while (cursor < html.length && html[cursor] !== '>') {
      const quote = html[cursor];
      if (quote === '"' || quote === "'") {
        cursor += 1;
        const start = cursor;
        while (cursor < html.length && html[cursor] !== quote) cursor += 1;
        marked.fill(1, start, cursor);
        if (cursor < html.length) cursor += 1;
        continue;
      }
      cursor += 1;
    }
    if (cursor < html.length) cursor += 1;
  }

  return marked;
}

/** 属性名匹配（要求前置空白或串首，避免 `data-colspan` / `aria-colspan` 被误识别）。 */
function hasAttrValue(attrs: string, name: string): boolean {
  return new RegExp(`(?:^|\\s)${name}\\s*=`, 'i').test(attrs);
}

/**
 * 定位 span 属性：属性名要求前置空白或串首（避免 `data-colspan` / `aria-colspan` 误识别），
 * 返回值 token 的原文区间，供后续写回归一化值。
 */
function matchSpanAttr(attrs: string, name: 'colspan' | 'rowspan'): SpanAttrMatch | null {
  const match = attrs.match(
    new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>"']+))`, 'i')
  );
  if (!match) return null;
  const quotedValue = match[1] ?? match[2];
  const valueText = quotedValue ?? match[3] ?? '';
  const valueStart =
    valueText === '' ? match[0].length - 1 : match[0].lastIndexOf(valueText);
  const prefix = match[0].slice(0, quotedValue === undefined ? valueStart : valueStart - 1);
  const trimmed = valueText.trim();
  const numeric = /^\d+$/.test(trimmed);
  return {
    text: match[0],
    index: match.index ?? 0,
    prefix,
    value: numeric ? Number.parseInt(trimmed, 10) : null,
  };
}

/** 把非法/超限 span 声明写回为归一化数值，避免 DOM 侧渲染与网格推算不一致。 */
function pushSpanFix(fixes: HtmlEdit[], cell: ParsedTableCell, match: SpanAttrMatch, value: number): void {
  const start = cell.attrsStart + match.index;
  fixes.push({ start, end: start + match.text.length, text: `${match.prefix}"${value}"` });
}

/**
 * 深度感知地扫描 HTML，构建表格树（嵌套表格挂在父表的 children 上）。
 * 只扫描结构标签，不改写原文，后续注入按字符偏移原位编辑。
 */
function scanTableTree(html: string): ParsedTable[] {
  const roots: ParsedTable[] = [];
  const stack: ParsedTable[] = [];
  const masked = maskOpaqueHtml(html);
  const quotedAttributeRanges = markQuotedAttributeRanges(masked);
  let groupSeq = 0;

  const closeCell = (table: ParsedTable, endPos: number): void => {
    if (!table.currentCell) return;
    table.currentCell.contentEnd = endPos;
    table.currentCell = null;
  };

  const closeRow = (table: ParsedTable, endPos: number): void => {
    closeCell(table, endPos);
    table.currentRow = null;
  };

  const openRow = (table: ParsedTable, startPos: number): void => {
    closeRow(table, startPos);
    table.rows.push({ group: table.group });
    table.currentRow = table.rows[table.rows.length - 1];
  };

  const openCell = (
    table: ParsedTable,
    tag: string,
    attrs: string,
    startPos: number,
    endPos: number
  ): void => {
    if (!table.currentRow) return;
    closeCell(table, startPos);
    const cell: ParsedTableCell = {
      tag,
      attrs,
      attrsStart: startPos + 1 + tag.length,
      row: table.rows.length - 1,
      start: startPos,
      openEnd: endPos,
      contentEnd: endPos,
      col: -1,
      colspan: 1,
      rowspan: 1,
    };
    table.cells.push(cell);
    table.currentCell = cell;
  };

  TABLE_TAG_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TABLE_TAG_RE.exec(masked)) !== null) {
    // `<div title="<table>...">`、`<textarea>...` 内的伪标签不作为表格解析。
    if (quotedAttributeRanges[match.index]) continue;
    const closing = match[1] === '/';
    const name = match[2].toLowerCase();
    const attrs = match[3] ?? '';
    const start = match.index;
    const end = start + match[0].length;
    const current = stack.length > 0 ? stack[stack.length - 1] : null;

    if (name === 'table') {
      if (closing) {
        const table = stack.pop();
        if (table) closeRow(table, start);
        continue;
      }
      // `<table/>` 在 HTML 中不成立，忽略自闭合写法
      if (/\/\s*$/.test(attrs)) continue;
      const table: ParsedTable = {
        start,
        openEnd: end,
        attrs,
        hasColwidth: hasAttrValue(attrs, 'colwidth'),
        hasColgroup: false,
        rows: [],
        cells: [],
        children: [],
        currentRow: null,
        currentCell: null,
        group: -1,
      };
      if (current) current.children.push(table);
      else roots.push(table);
      stack.push(table);
      continue;
    }

    if (!current) continue;

    switch (name) {
      case 'thead':
      case 'tbody':
      case 'tfoot':
        if (closing) {
          current.group = -1;
        } else {
          groupSeq += 1;
          current.group = groupSeq;
        }
        break;
      case 'tr':
        if (closing) closeRow(current, start);
        else openRow(current, start);
        break;
      case 'th':
      case 'td':
        if (closing) closeCell(current, start);
        else openCell(current, name, attrs, start, end);
        break;
      case 'colgroup':
        if (!closing && !current.currentCell && !current.currentRow) current.hasColgroup = true;
        break;
    }
  }

  while (stack.length > 0) {
    const table = stack.pop() as ParsedTable;
    closeRow(table, html.length);
  }
  return roots;
}

/** 按行组与 span 构建单表（不含嵌套表）的逻辑网格。 */
function buildTableGrid(table: ParsedTable, html: string): TableGrid {
  const rowLimit = Math.min(table.rows.length, MAX_LOGICAL_ROWS);
  const remaining: number[] = [];
  const rows: string[][] = [];
  const spanFixes: HtmlEdit[] = [];
  let width = 0;
  let cursor = 0;

  const groupLastRow = new Map<number, number>();
  for (let r = 0; r < rowLimit; r += 1) {
    groupLastRow.set(table.rows[r].group, r);
  }

  for (let r = 0; r < table.rows.length; r += 1) {
    const rowCells: ParsedTableCell[] = [];
    while (cursor < table.cells.length && table.cells[cursor].row === r) {
      rowCells.push(table.cells[cursor]);
      cursor += 1;
    }

    if (r >= rowLimit) {
      continue;
    }

    const rowOut: string[] = [];
    let col = 0;
    for (const cell of rowCells) {
      const colspanMatch = matchSpanAttr(cell.attrs, 'colspan');
      const rowspanMatch = matchSpanAttr(cell.attrs, 'rowspan');
      const declaredColspan =
        colspanMatch &&
        colspanMatch.value !== null &&
        colspanMatch.value >= 1 &&
        colspanMatch.value <= MAX_CELL_SPAN
          ? colspanMatch.value
          : null;
      const declaredRowspan =
        rowspanMatch &&
        rowspanMatch.value !== null &&
        rowspanMatch.value >= 0 &&
        rowspanMatch.value <= MAX_CELL_SPAN
          ? rowspanMatch.value
          : null;

      while (col < MAX_LOGICAL_COLS && (remaining[col] ?? 0) > 0) col += 1;
      if (col >= MAX_LOGICAL_COLS) {
        // 超出逻辑列上限的单元格不参与列宽计算，但仍要归一化损坏的 span 声明
        if (colspanMatch && declaredColspan === null) pushSpanFix(spanFixes, cell, colspanMatch, 1);
        if (rowspanMatch && (declaredRowspan === null || declaredRowspan === 0)) {
          pushSpanFix(spanFixes, cell, rowspanMatch, 1);
        }
        continue;
      }

      let colspan = declaredColspan ?? 1;
      if (col + colspan > MAX_LOGICAL_COLS) colspan = MAX_LOGICAL_COLS - col;
      if (colspanMatch && declaredColspan !== colspan) {
        pushSpanFix(spanFixes, cell, colspanMatch, colspan);
      }

      let rowspan = declaredRowspan ?? 1;
      const lastRowInGroup = groupLastRow.get(table.rows[r].group) ?? rowLimit - 1;
      if (rowspan === 0) {
        rowspan = lastRowInGroup - r + 1;
      }
      // rowspan 不能跨行组：显式值与 rowspan=0 都必须裁剪到当前行组末尾。
      rowspan = Math.min(
        Math.max(rowspan, 1),
        MAX_CELL_SPAN,
        lastRowInGroup - r + 1,
      );
      if (rowspanMatch && (declaredRowspan === null || declaredRowspan === 0)) {
        pushSpanFix(spanFixes, cell, rowspanMatch, rowspan);
      }

      cell.col = col;
      cell.colspan = colspan;
      cell.rowspan = rowspan;

      for (let dc = 0; dc < colspan; dc += 1) {
        remaining[col + dc] = Math.max(remaining[col + dc] ?? 0, rowspan);
      }
      rowOut[col] = html
        .slice(cell.openEnd, cell.contentEnd)
        .replace(/<[^>]+>/g, '')
        .trim();
      col += colspan;
      width = Math.max(width, col);
    }

    rows.push(rowOut);
    for (let c = 0; c < remaining.length; c += 1) {
      if (remaining[c] > 0) remaining[c] -= 1;
    }
  }

  width = Math.min(width, MAX_LOGICAL_COLS);
  for (const row of rows) {
    for (let c = 0; c < width; c += 1) {
      if (row[c] === undefined) row[c] = '';
    }
  }
  return { rows, cells: table.cells, width, spanFixes };
}

/** 计算开放标签内属性插入位置（`<table ...>` 的 `>` 之前；自闭合时在 `/` 之前）。 */
function attrInsertPosition(html: string, openEnd: number): number {
  let pos = openEnd - 1;
  if (pos > 0 && html[pos - 1] === '/') pos -= 1;
  return pos;
}

/** 插入属性前的分隔符：前一个字符已是空白时不再补空格。 */
function attrSeparator(html: string, pos: number): string {
  if (pos <= 0) return '';
  return /\s/.test(html[pos - 1]) ? '' : ' ';
}

/** 收集单表（含嵌套子表）的注入编辑，全部基于原始字符偏移。 */
function collectTableWidthEdits(
  table: ParsedTable,
  html: string,
  totalWidthPx: number,
  edits: HtmlEdit[]
): void {
  const grid = buildTableGrid(table, html);
  for (const fix of grid.spanFixes) edits.push(fix);

  if (!table.hasColwidth && grid.rows.length > 0) {
    const colwidths = calculateTableColumnWidths(grid.rows, totalWidthPx);
    if (colwidths && colwidths.length > 0) {
      const tablePos = attrInsertPosition(html, table.openEnd);
      edits.push({
        start: tablePos,
        end: tablePos,
        text: `${attrSeparator(html, tablePos)}colwidth='${JSON.stringify(colwidths)}'`,
      });

      if (!table.hasColgroup) {
        const colgroupHtml = `<colgroup>${colwidths
          .map((w) => `<col style="width: ${w}px;" width="${w}" colwidth="${w}" />`)
          .join('')}</colgroup>`;
        edits.push({ start: table.openEnd, end: table.openEnd, text: colgroupHtml });
      }

      for (const cell of grid.cells) {
        if (cell.col < 0 || cell.colspan < 1) continue;
        if (hasAttrValue(cell.attrs, 'colwidth')) continue;
        const widths = colwidths
          .slice(cell.col, cell.col + cell.colspan)
          .filter((w): w is number => typeof w === 'number' && w > 0);
        if (widths.length === 0) continue;
        const styleWidth = widths.reduce((sum, w) => sum + w, 0);
        const styleAttr = cell.tag.toLowerCase() === 'th' ? ` style="width: ${styleWidth}px;"` : '';
        const pos = attrInsertPosition(html, cell.openEnd);
        edits.push({
          start: pos,
          end: pos,
          text: `${attrSeparator(html, pos)}colwidth="${widths.join(',')}"${styleAttr}`,
        });
      }
    }
  }

  for (const child of table.children) {
    collectTableWidthEdits(child, html, totalWidthPx, edits);
  }
}

/** 按原始偏移升序拼接，避免逐条字符串替换的 O(n²) 复制。 */
function applyHtmlEdits(html: string, edits: HtmlEdit[]): string {
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  let cursor = 0;
  let out = '';
  for (const edit of sorted) {
    if (edit.start < cursor) continue;
    out += html.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return out + html.slice(cursor);
}

/**
 * 遍历 HTML 字符串中的 <table> 标签，为未显式设置 colwidth 的表格注入智能计算的列宽与 <colgroup>
 *
 * 职责边界：仅做 HTML 结构扫描与列宽/span 声明注入；宽度分配算法本体见 `table-layout.ts`。
 *
 * 输入视为不可信（用户上传 / 模型生成的 HTML），解析层设以下硬边界：
 *   - 单元格 span 上限 MAX_CELL_SPAN，非法值（负数 / 0 / 非数字 / 超限）colspan 按 1 处理；
 *   - `rowspan="0"` 按 HTML 语义展开到所在行组（thead/tbody/tfoot）末尾；
 *   - 单表逻辑列数上限 MAX_LOGICAL_COLS、参与列宽计算的行数上限 MAX_LOGICAL_ROWS，超限部分不参与计算；
 *   - 嵌套表格按 DOM 层级独立处理：外层网格只统计外层自己的行/单元格，内层表格各自注入；
 *   - 表级已存在 colwidth 属性时整表保持原样（视为调用方/旧版已写入的显式列宽，不重算）。
 *
 * @param html - 待处理的 HTML 字符串
 * @param totalWidthPx - 表格总宽度（默认 A4 版心 553px）
 * @returns 注入列宽属性后的 HTML 字符串
 */
export function injectTableWidthsToHtml(
  html: string,
  totalWidthPx: number = DEFAULT_TABLE_WIDTH_PX
): string {
  if (!html || !/<table\b/i.test(html)) return html;

  const tables = scanTableTree(html);
  if (tables.length === 0) return html;

  const edits: HtmlEdit[] = [];
  for (const table of tables) {
    collectTableWidthEdits(table, html, totalWidthPx, edits);
  }
  if (edits.length === 0) return html;

  return applyHtmlEdits(html, edits);
}
