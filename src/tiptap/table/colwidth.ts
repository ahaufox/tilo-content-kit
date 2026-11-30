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
/** 单表参与列索引计算的行数上限，超出部分按 -1 兜底，避免超大表格构建巨型 Map。 */
const MAX_TABLE_ROWS = 2000;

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

/**
 * 计算表格的结构指纹。
 * 只读取 O(1) 的结构字段；列宽拖拽不会改变结构，命中缓存。
 * 行列增删会改变行数/首尾行单元格数，从而自动重建。
 */
function tableStructureStamp(table: HTMLTableElement): string {
  const rows = table.rows;
  const first = rows[0];
  const last = rows[rows.length - 1];
  return [
    rows.length,
    table.tHead?.rows.length ?? 0,
    table.tBodies.length,
    table.tFoot?.rows.length ?? 0,
    first?.children.length ?? 0,
    last?.children.length ?? 0,
  ].join('|');
}

/**
 * 一次性构建整表的单元格 → 逻辑列索引映射。
 * 行组（thead/tbody/tfoot）独立维护 rowspan 占位，rowspan=0 展开到行组末尾，
 * 显式 rowspan 也按 HTML 规范裁剪到行组边界。
 */
function buildTableColumnIndexMap(table: HTMLTableElement): Map<HTMLElement, number> {
  const map = new Map<HTMLElement, number>();
  const rows = Array.from(table.rows).slice(0, MAX_TABLE_ROWS);
  let start = 0;

  while (start < rows.length) {
    const groupParent = rows[start].parentElement;
    let end = start;
    while (end + 1 < rows.length && rows[end + 1].parentElement === groupParent) {
      end += 1;
    }

    // 行组之间 rowspan 不能互相穿透，每个行组重新维护占位。
    const remaining: number[] = [];
    for (let r = start; r <= end; r += 1) {
      const row = rows[r];
      let col = 0;

      for (const cell of Array.from(row.children)) {
        if (!(cell instanceof HTMLElement)) continue;
        const tag = cell.tagName;
        if (tag !== 'TD' && tag !== 'TH') continue;

        while (col < MAX_TABLE_COLS && (remaining[col] ?? 0) > 0) col += 1;
        if (col >= MAX_TABLE_COLS) {
          map.set(cell, -1);
          continue;
        }

        map.set(cell, col);
        const colspan = parseSpanValue(cell.getAttribute('colspan'), 1);
        const rawRowspan = cell.getAttribute('rowspan');
        const declaredRowspan =
          rawRowspan !== null && rawRowspan.trim() === '0'
            ? end - r + 1
            : parseSpanValue(rawRowspan, 1);
        const rowspan = Math.min(declaredRowspan, end - r + 1);

        for (let dc = 0; dc < colspan; dc += 1) {
          if (col + dc >= MAX_TABLE_COLS) break;
          remaining[col + dc] = Math.max(remaining[col + dc] ?? 0, rowspan);
        }
        col += colspan;
      }

      for (let c = 0; c < remaining.length; c += 1) {
        if (remaining[c] > 0) remaining[c] -= 1;
      }
    }

    start = end + 1;
  }

  return map;
}

const tableColumnIndexCache = new WeakMap<
  HTMLTableElement,
  { stamp: string; map: Map<HTMLElement, number> }
>();

/** 主动失效指定表格的列索引缓存（DOM 结构被外部改动后调用）。 */
export function invalidateTableColumnIndexCache(table: HTMLTableElement): void {
  tableColumnIndexCache.delete(table);
}

/** 获取整表列索引映射；同一张表按结构指纹复用。 */
function getTableColumnIndexMap(table: HTMLTableElement): Map<HTMLElement, number> {
  const stamp = tableStructureStamp(table);
  const cached = tableColumnIndexCache.get(table);
  if (cached && cached.stamp === stamp) return cached.map;

  const map = buildTableColumnIndexMap(table);
  tableColumnIndexCache.set(table, { stamp, map });
  return map;
}

/** 计算单元格在所在行中的列索引（考虑 rowspan 占位与 colspan）。 */
export function getCellColumnIndex(element: HTMLElement): number {
  const table = element.closest('table') as HTMLTableElement | null;
  if (!table) return -1;
  return getTableColumnIndexMap(table).get(element) ?? -1;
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

  // 兼容旧文档/外部粘贴：从 <colgroup>/<col> 解析（排除嵌套表格的 colgroup）
  const cols = Array.from(table.querySelectorAll('colgroup > col')).filter(
    (col) => col.closest('table') === table,
  );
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
