/**
 * tiptap/table/colwidth — 列宽在 DOM 与 ProseMirror 文档模型之间的映射（内部模块）
 *
 * 宽度事实源：table.attrs.colwidth（整表数组）与 cell.attrs.colwidth（单列数组）。
 * 本模块只做解析/比较/展开，不含任何编辑器生命周期逻辑，便于单测与复用。
 */
import { Node as PMNode } from 'prosemirror-model';

/** 单单元格 colspan/rowspan 上限：DOM 来自不可信 HTML 时防止超大 span 拖垮列索引计算。 */
const MAX_TABLE_CELL_SPAN = 1000;
/** 列索引计算上限：超出该列数的表格不再做逐列推演，直接返回 -1 由调用方兜底。 */
const MAX_TABLE_COLS = 200;

/** 解析 span 属性值：非法值回退为 fallback，超上限按上限收敛。 */
function parseSpanValue(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(value) || value < 1) return fallback;
  return Math.min(value, MAX_TABLE_CELL_SPAN);
}

/** 比较两组列宽是否语义相等（长度不同也视为不等）。 */
export function colwidthEqual(
  a: (number | null)[] | null,
  b: (number | null)[] | null,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if ((a[i] ?? null) !== (b[i] ?? null)) return false;
  }
  return true;
}

/** 从 table 节点第一行的单元格读取 columnResizing 写入的 colwidth。 */
export function getTableColwidthFromCells(tableNode: PMNode): (number | null)[] | null {
  const firstRow = tableNode.firstChild;
  if (!firstRow || firstRow.type.name !== 'tableRow') return null;

  const colwidths: (number | null)[] = [];
  let hasAny = false;

  firstRow.forEach((cell) => {
    const colspan = typeof cell.attrs.colspan === 'number' ? cell.attrs.colspan : 1;
    const cw = cell.attrs.colwidth;
    for (let i = 0; i < colspan; i += 1) {
      const width = Array.isArray(cw) ? cw[i] : null;
      if (typeof width === 'number' && width > 0) {
        colwidths.push(width);
        hasAny = true;
      } else {
        colwidths.push(null);
      }
    }
  });

  return hasAny ? colwidths : null;
}

/** 把 table.attrs.colwidth 展开成与第一行单元格数量对齐的数组。 */
export function expandTableColwidth(
  tableNode: PMNode,
  tableColwidth: (number | null)[] | null,
): (number | null)[] | null {
  if (!tableColwidth?.length) return null;
  const firstRow = tableNode.firstChild;
  if (!firstRow || firstRow.type.name !== 'tableRow') return null;

  const result: (number | null)[] = [];
  firstRow.forEach((cell) => {
    const colspan = typeof cell.attrs.colspan === 'number' ? cell.attrs.colspan : 1;
    for (let i = 0; i < colspan; i += 1) {
      result.push(tableColwidth[result.length] ?? null);
    }
  });
  return result;
}

/** 从父 table 的 colwidth 属性解析整表列宽数组。 */
export function parseTableColwidthAttr(element: HTMLElement): (number | null)[] | null {
  const table = element.closest('table');
  if (!table) return null;
  const attrColwidth = table.getAttribute('colwidth');
  if (!attrColwidth) return null;
  try {
    const parsed = JSON.parse(attrColwidth);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // 非 JSON 时按逗号分割兼容
    return attrColwidth.split(',').map((w) => {
      const n = parseInt(w.trim(), 10);
      return Number.isNaN(n) ? null : n;
    });
  }
  return null;
}

/** 计算单元格在所在行中的列索引（考虑 colspan）。 */
export function getCellColumnIndex(element: HTMLElement): number {
  const row = element.parentElement as HTMLTableRowElement | null;
  const table = element.closest('table');
  if (!row || !table) return -1;

  // 逐行维护 rowspan 占位，避免上一行纵向合并导致当前行列索引偏移。
  const remaining: number[] = [];
  // 只统计最近 table 自己的行，嵌套表格的行不参与外层列索引推演。
  const rows = Array.from(table.querySelectorAll('tr')).filter((tr) => tr.closest('table') === table);
  for (const current of rows) {
    let col = 0;
    for (const cell of Array.from(current.children)) {
      if (!(cell instanceof HTMLElement)) continue;
      while (col < MAX_TABLE_COLS && (remaining[col] ?? 0) > 0) col += 1;
      if (col >= MAX_TABLE_COLS) return -1;
      if (current === row && cell === element) return col;
      const colspan = parseSpanValue(cell.getAttribute('colspan'), 1);
      const rowspan = parseSpanValue(cell.getAttribute('rowspan'), 1);
      for (let dc = 0; dc < colspan; dc += 1) {
        remaining[col + dc] = Math.max(remaining[col + dc] ?? 0, rowspan);
      }
      col += colspan;
    }
    for (let c = 0; c < remaining.length; c += 1) {
      if (remaining[c] > 0) remaining[c] -= 1;
    }
    if (current === row) break;
  }
  return -1;
}

/** 从父 table 属性或 colgroup 解析当前单元格的 colwidth。 */
export function parseCellColwidth(element: HTMLElement): number[] | null {
  // 自身显式 colwidth 属性优先级最高
  const ownColwidth = element.getAttribute('colwidth');
  if (ownColwidth) {
    const parsed = ownColwidth.split(',').map((w) => parseInt(w.trim(), 10));
    if (parsed.length > 0 && !Number.isNaN(parsed[0])) return parsed;
  }

  const table = element.closest('table');
  if (!table) return null;

  // 优先读取父 table 的 colwidth 属性
  const colspan = parseSpanValue(element.getAttribute('colspan'), 1);
  const colIndex = getCellColumnIndex(element);

  const tableColwidth = parseTableColwidthAttr(element);
  if (tableColwidth && colIndex >= 0) {
    const widths = tableColwidth
      .slice(colIndex, colIndex + colspan)
      .filter((w): w is number => typeof w === 'number' && w > 0);
    if (widths.length > 0) return widths;
  }

  // 兼容旧文档/外部粘贴：从 <colgroup>/<col> 解析
  const cols = Array.from(table.querySelectorAll('colgroup > col'));
  if (colIndex >= 0) {
    const widths: number[] = [];
    for (let i = 0; i < colspan; i += 1) {
      const colEl = cols[colIndex + i] as HTMLElement | undefined;
      const width = colEl?.getAttribute('width') || colEl?.style.width;
      const match = width?.match(/^(\d+(?:\.\d+)?)px$/);
      if (match) widths.push(parseInt(match[1], 10));
    }
    if (widths.length > 0) return widths;
  }

  return null;
}

/** 按跨列数从整表列宽数组中切出当前单元格的 colwidth。 */
export function sliceColwidthForSpan(
  tableColwidth: (number | null)[],
  colIndex: number,
  colspan: number,
): number[] | null {
  const widths = tableColwidth
    .slice(colIndex, colIndex + colspan)
    .filter((w): w is number => typeof w === 'number' && w > 0);
  return widths.length > 0 ? widths : null;
}
