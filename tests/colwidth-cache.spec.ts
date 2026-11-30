/**
 * colwidth 表格级列索引缓存回归：
 * - 一次构建 Map 后，逐单元格查询不再重复扫描整表；
 * - rowspan=0 与显式 rowspan 均按行组边界裁剪；
 * - 大表（500×8）全量查询仍在正常耗时内完成；
 * - 结构变化后缓存按指纹自动重建。
 */
import { describe, expect, it, vi } from 'vitest';

import {
  getCellColumnIndex,
  parseCellColwidth,
} from '../src/tiptap/table/colwidth';
import { buildLargeTableHtml } from '../demo/src/data/tableSamples';

function cells(): HTMLElement[] {
  return Array.from(document.querySelectorAll('td, th')) as HTMLElement[];
}

describe('table 级列索引 Map', () => {
  it('rowspan=0 按当前行组末尾展开，后续行不误占列', () => {
    document.body.innerHTML = `
      <table>
        <tbody>
          <tr><td rowspan="0">A</td><td>B</td></tr>
          <tr><td>C</td></tr>
        </tbody>
      </table>`;

    const [a, b, c] = cells();
    expect(getCellColumnIndex(a)).toBe(0);
    expect(getCellColumnIndex(b)).toBe(1);
    expect(getCellColumnIndex(c)).toBe(1);
  });

  it('显式 rowspan 不跨 tbody 行组', () => {
    document.body.innerHTML = `
      <table colwidth="[100,200]">
        <tbody><tr><td rowspan="2">A</td><td>B</td></tr></tbody>
        <tbody><tr><td>C</td></tr></tbody>
      </table>`;

    const [, , c] = cells();
    expect(getCellColumnIndex(c)).toBe(0);
    expect(parseCellColwidth(c)).toEqual([100]);
  });

  it('getCellColumnIndex 不再调用 table.querySelectorAll', () => {
    document.body.innerHTML = `<table><tr><td>A</td><td>B</td><td>C</td></tr></table>`;
    const table = document.querySelector('table') as HTMLTableElement;
    const spy = vi.spyOn(table, 'querySelectorAll');
    try {
      for (const cell of cells()) expect(getCellColumnIndex(cell)).toBeGreaterThanOrEqual(0);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('结构变化后按指纹重建缓存', () => {
    document.body.innerHTML = `<table><tr><td>A</td></tr></table>`;
    const table = document.querySelector('table') as HTMLTableElement;
    expect(getCellColumnIndex(cells()[0])).toBe(0);

    const row = document.createElement('tr');
    row.innerHTML = '<td>B</td><td>C</td>';
    table.appendChild(row);

    expect(getCellColumnIndex(cells()[2])).toBe(1);
  });

  it('500×8 大表全量查询完成且列索引正确', () => {
    document.body.innerHTML = buildLargeTableHtml(500, 8);
    const all = Array.from(document.querySelectorAll('tbody td')) as HTMLElement[];
    const started = performance.now();
    let sum = 0;
    for (const cell of all) sum += getCellColumnIndex(cell);
    const elapsed = performance.now() - started;

    expect(all).toHaveLength(500 * 8);
    expect(sum).toBe(500 * 28);
    expect(getCellColumnIndex(all[all.length - 1])).toBe(7);
    // 旧实现逐单元格扫描整表，在 jsdom 中约 9s；这里留足 CI 抖动余量。
    expect(elapsed).toBeLessThan(3000);
  });
});