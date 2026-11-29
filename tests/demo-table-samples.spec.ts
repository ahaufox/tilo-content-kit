/**
 * demo 表格样例回归：确保 demo 中展示的合并单元格样例持续覆盖
 * colspan / rowspan / 多 tbody 行组，而不是退回普通小表。
 */
import { describe, expect, it } from 'vitest';

import { injectTableWidthsToHtml } from '../src/content/table-html-inject';
import { MERGED_TABLE_HTML } from '../demo/src/data/tableSamples';

describe('demo 合并单元格样例', () => {
  it('注入列宽后保留 colspan/rowspan，并按 3 列生成 colwidth', () => {
    const container = document.createElement('div');
    container.innerHTML = injectTableWidthsToHtml(MERGED_TABLE_HTML, 600);

    const table = container.querySelector('table') as HTMLTableElement;
    const widths = JSON.parse(table.getAttribute('colwidth') ?? '[]') as number[];
    expect(widths).toHaveLength(3);
    expect(table.querySelector('thead th')?.getAttribute('colspan')).toBe('2');
    expect(table.querySelector('tbody td')?.getAttribute('rowspan')).toBe('2');

    // 第一个 tbody 的第二行应被 rowspan 占位，后续单元格从第 2 列开始。
    const secondRow = table.querySelectorAll('tbody')[0].rows[1];
    expect(secondRow.cells[0].getAttribute('colwidth')).toBe(String(widths[1]));
  });
});