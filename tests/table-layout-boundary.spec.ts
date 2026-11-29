import { describe, expect, it } from 'vitest';

import { injectTableWidthsToHtml } from '../src/content/table-html-inject';
import { getCellColumnIndex } from '../src/tiptap/table/colwidth';

function parseHtml(html: string): HTMLDivElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

function ownColwidth(table: HTMLTableElement): number[] {
  const raw = table.getAttribute('colwidth');
  expect(raw).not.toBeNull();
  return JSON.parse(raw as string) as number[];
}

function ownCols(table: HTMLTableElement): Element[] {
  const colgroup = Array.from(table.children).find((el) => el.tagName === 'COLGROUP');
  return colgroup ? Array.from(colgroup.children) : [];
}

function cellColwidth(cell: Element): string[] {
  return (cell.getAttribute('colwidth') ?? '').split(',');
}

describe('injectTableWidthsToHtml 不可信 HTML 边界加固', () => {
  it('colspan 超上限归一化为 1，不进入十亿级循环', () => {
    const html = `<table><tr><td colspan="1000000000">A</td><td>B</td></tr></table>`;
    const started = performance.now();
    const output = injectTableWidthsToHtml(html, 600);
    expect(performance.now() - started).toBeLessThan(200);

    const table = parseHtml(output).querySelector('table') as HTMLTableElement;
    const widths = ownColwidth(table);
    expect(widths).toHaveLength(2);
    expect(table.querySelectorAll('td')).toHaveLength(2);
    expect(table.querySelectorAll('td')[0].getAttribute('colspan')).toBe('1');
    expect(cellColwidth(table.querySelectorAll('td')[0])).toEqual([String(widths[0])]);
  });

  it('colspan=0 / 负数 / 非数字均归一化为 1', () => {
    const html = `<table><tr><td colspan="0">A</td><td colspan="-3">B</td><td colspan="abc">C</td></tr></table>`;
    const table = parseHtml(injectTableWidthsToHtml(html, 600)).querySelector(
      'table'
    ) as HTMLTableElement;
    expect(ownColwidth(table)).toHaveLength(3);
    const cells = table.querySelectorAll('td');
    for (let i = 0; i < cells.length; i += 1) {
      expect(cells[i].getAttribute('colspan')).toBe('1');
      expect(cellColwidth(cells[i])).toHaveLength(1);
    }
  });

  it('rowspan=0 按 HTML 语义跨到所在行组末尾并写回展开值', () => {
    const html = `
      <table>
        <tbody>
          <tr><td rowspan="0">A</td><td>B</td></tr>
          <tr><td>C</td></tr>
        </tbody>
        <tbody>
          <tr><td>D</td><td>E</td></tr>
        </tbody>
      </table>`;
    const table = parseHtml(injectTableWidthsToHtml(html, 600)).querySelector(
      'table'
    ) as HTMLTableElement;
    const widths = ownColwidth(table);
    expect(widths).toHaveLength(2);

    const cells = table.querySelectorAll('td');
    expect(cells[0].getAttribute('rowspan')).toBe('2'); // 展开到第一个 tbody 末尾
    expect(cellColwidth(cells[1])).toEqual([String(widths[1])]); // B 在第 2 列
    expect(cellColwidth(cells[2])).toEqual([String(widths[1])]); // C 被 A 的 rowspan 挤到第 2 列
    expect(cellColwidth(cells[3])).toEqual([String(widths[0])]); // D 位于第二个 tbody，重新从第 1 列开始
  });

  it('data-colspan / aria-colspan 不被误识别为 colspan', () => {
    const html = `<table><tr><td data-colspan="3">A</td><td aria-colspan="2">B</td></tr></table>`;
    const table = parseHtml(injectTableWidthsToHtml(html, 600)).querySelector(
      'table'
    ) as HTMLTableElement;
    const widths = ownColwidth(table);
    expect(widths).toHaveLength(2);
    const cells = table.querySelectorAll('td');
    expect(cells[0].getAttribute('data-colspan')).toBe('3');
    expect(cells[0].hasAttribute('colspan')).toBe(false);
    expect(cellColwidth(cells[0])).toEqual([String(widths[0])]);
    expect(cellColwidth(cells[1])).toEqual([String(widths[1])]);
  });

  it('大写 TABLE/TR/TD 也参与列宽注入', () => {
    const html = `<TABLE><TR><TD>A</TD><TD>B</TD></TR></TABLE>`;
    const table = parseHtml(injectTableWidthsToHtml(html, 600)).querySelector(
      'table',
    ) as HTMLTableElement;
    expect(ownColwidth(table)).toHaveLength(2);
    expect(table.querySelectorAll('td')).toHaveLength(2);
  });

  it('显式 rowspan 不跨 tbody 行组，后续行组从首列重新开始', () => {
    const html = `
      <table>
        <tbody><tr><td rowspan="2">A</td><td>B</td></tr></tbody>
        <tbody><tr><td>C</td></tr></tbody>
      </table>`;
    const table = parseHtml(injectTableWidthsToHtml(html, 600)).querySelector(
      'table',
    ) as HTMLTableElement;
    const widths = ownColwidth(table);
    const cells = table.querySelectorAll('td');
    expect(cellColwidth(cells[2])).toEqual([String(widths[0])]);
  });

  it('属性值与 textarea 内的 <table> 不被改写', () => {
    const html = `
      <div title="<table><tr><td>x</td></tr></table>">T</div>
      <textarea><table><tr><td>y</td></tr></table></textarea>
      <table><tr><td>真实表格</td><td>B</td></tr></table>`;
    const output = injectTableWidthsToHtml(html, 600);

    expect(output).toContain('title="<table><tr><td>x</td></tr></table>"');
    expect(output).toContain('<textarea><table><tr><td>y</td></tr></table></textarea>');

    const container = parseHtml(output);
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelector('table')?.getAttribute('colwidth')).not.toBeNull();
  });

  it('嵌套表格各自独立注入，外层不被内层 </table> 截断', () => {
    const html = `
      <table>
        <tr>
          <td>外层A<table><tr><td>内1</td><td>内2</td><td>内3</td></tr></table></td>
          <td>外层B</td>
        </tr>
      </table>`;
    const output = injectTableWidthsToHtml(html, 640);
    expect(output.match(/<table\b/gi)).toHaveLength(2);
    expect(output.match(/<\/table>/gi)).toHaveLength(2);

    const container = parseHtml(output);
    const tables = Array.from(container.querySelectorAll('table')) as HTMLTableElement[];
    const outer = tables[0];
    const inner = tables[1];

    expect(ownColwidth(outer)).toHaveLength(2);
    expect(ownColwidth(inner)).toHaveLength(3);
    expect(ownCols(outer)).toHaveLength(2);
    expect(ownCols(inner)).toHaveLength(3);
    expect(outer.rows).toHaveLength(1);
    expect(outer.rows[0].cells).toHaveLength(2);

    for (const text of ['外层A', '内1', '内2', '内3', '外层B']) {
      expect(container.textContent).toContain(text);
    }
  });

  it('内层表格已有 colgroup 不会阻止外层表格注入 colgroup', () => {
    const html = `
      <table>
        <tr>
          <td>A<table><colgroup><col width="10" /></colgroup><tr><td>x</td><td>y</td></tr></table></td>
          <td>B</td>
        </tr>
      </table>`;
    const container = parseHtml(injectTableWidthsToHtml(html, 640));
    const tables = Array.from(container.querySelectorAll('table')) as HTMLTableElement[];
    expect(ownCols(tables[0])).toHaveLength(2);
  });

  it('注释与 script 内的 <table> 不参与解析', () => {
    const comment = '<!-- <table><tr><td>X</td></tr></table> -->';
    const html = `<table><tr><td>A</td></tr></table>${comment}`;
    const output = injectTableWidthsToHtml(html, 600);
    expect(output).toContain(comment);
    expect(parseHtml(output).querySelectorAll('table')).toHaveLength(1);
  });

  it('注入结果二次处理保持幂等', () => {
    const html = `
      <table>
        <thead><tr><th colspan="2">合并表头</th></tr></thead>
        <tbody><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></tbody>
      </table>`;
    const once = injectTableWidthsToHtml(html, 600);
    expect(injectTableWidthsToHtml(once, 600)).toBe(once);
  });

  it('DOM 列索引计算对超限 colspan 做钳制', () => {
    document.body.innerHTML = `<table><tr><td colspan="1000000000">A</td><td>B</td></tr></table>`;
    const cell = document.querySelectorAll('td')[1] as HTMLElement;
    const started = performance.now();
    const index = getCellColumnIndex(cell);
    expect(performance.now() - started).toBeLessThan(200);
    expect(index).toBe(-1); // 超过单表列数上限，交由调用方兜底
  });

  it('DOM 列索引按最近表格隔离嵌套表行', () => {
    document.body.innerHTML = `
      <table>
        <tr><td rowspan="2">A<table><tr><td>x</td><td>y</td></tr></table></td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>`;
    const innerCell = document.querySelectorAll('table')[1].rows[0].cells[0] as HTMLElement;
    expect(getCellColumnIndex(innerCell)).toBe(0);
  });

  it('缺闭合标签的损坏表格不抛错，文本不丢失', () => {
    const html = `<table><tr><td>A<td>B</table>`;
    const output = injectTableWidthsToHtml(html, 600);
    const table = parseHtml(output).querySelector('table') as HTMLTableElement;
    expect(ownColwidth(table)).toHaveLength(2);
    expect(table.textContent).toContain('A');
    expect(table.textContent).toContain('B');

    expect(() => injectTableWidthsToHtml('<table><tr><td>A', 600)).not.toThrow();
  });
});
