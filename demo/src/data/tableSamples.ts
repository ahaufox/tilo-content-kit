/**
 * tableSamples — demo 站与回归测试共用的表格样例
 *
 * 两种样例分别覆盖：
 *   1. `MERGED_TABLE_HTML`：colspan / rowspan / 多个 tbody 行组；
 *   2. `buildLargeTableHtml`：大表列索引，避免演示样例长期停留在 4×4 小表。
 *
 * 纯数据模块，不依赖 React 或 SDK，方便 demo 与 vitest 同时引用。
 */

/** 带合并表头、跨行单元格与多行组的表格样例。 */
export const MERGED_TABLE_HTML = `<table>
  <thead>
    <tr><th colspan="2">核对事项</th><th>负责人</th></tr>
  </thead>
  <tbody>
    <tr><td rowspan="2">证据材料</td><td>借款合同</td><td>李工</td></tr>
    <tr><td>转账记录</td><td>王小明</td></tr>
  </tbody>
  <tbody>
    <tr><td>补充说明</td><td>庭审笔录</td><td>李工</td></tr>
  </tbody>
</table>`;

/** 生成指定行列的普通表格，供大表性能回归与 demo 手动验证使用。 */
export function buildLargeTableHtml(rowCount = 120, colCount = 8): string {
  const header = Array.from({ length: colCount }, (_, c) => `<th>列 ${c + 1}</th>`).join('');
  const body = Array.from({ length: rowCount }, (_, r) => {
    const cells = Array.from(
      { length: colCount },
      (_, c) => `<td>${r + 1}-${c + 1}</td>`,
    ).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
}