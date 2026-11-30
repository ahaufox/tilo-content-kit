/**
 * table-preprocessor — Markdown 表格防御性预处理共享工具
 *
 * 职责：
 *   - 规整大模型输出或用户粘贴时，表格行与行之间缺少换行符导致粘连的异常（如 '| |---|' 或 '||'）；
 *   - 规整表格前后与普通文本缺少空行隔离导致的 Markdown 解析退化，符合 CommonMark/GFM 规范；
 *   - 规范化表格单元格内变体换行标签（如 <br >、<br/>、&lt;br&gt;），便于后续 AST 解析器稳定消费；
 *   - 作为 assistant-ui (markdown-text) 与 ai-elements (x-markdown) 的共享底层工具，消除横向耦合。
 */

/**
 * 判断整行是否为 Markdown 表格行：以 `|` 开头和结尾，且中间至少有一个非管道字符。
 * 逐行做 O(n) 线性判定，避免 `(\|(?:\s*[^|\n]+\s*\|)+)` 嵌套重复量词回溯。
 */
function isTableRowLine(line: string): boolean {
  const trimmed = line.replace(/[ \t\r]+$/, '');
  if (trimmed.length < 3 || !trimmed.startsWith('|') || !trimmed.endsWith('|')) {
    return false;
  }
  return /[^|]/.test(trimmed.slice(1, -1));
}

/**
 * 防御性预处理函数：规整 Markdown 表格缺失换行符/粘连异常及单元格换行标签
 *
 * @param text 待处理的 Markdown 原文本
 * @returns 规整换行与空行后的 Markdown 文本
 */
export function preprocessMarkdownTable(text: string): string {
  if (!text || typeof text !== 'string') return text;
  // 快速短路：不含管道符的普通文本无需进入任何正则扫描
  if (!text.includes('|')) return text;
  let result = text;

  // 1. 修复粘连表格行：
  //    (a) 表头与分隔行粘连：如 '| col1 | col2 | | --- | --- |'
  //    (b) 分隔行与数据行粘连：如 '| --- | --- | | val1 | val2 |'
  //    (c) 连续无空格双管道符紧挨新单元格：如 '| a | b || c | d |'
  //    注意：绝不能将同一行内的多个空单元格（如 '|  |  |  |'）误伤为换行！
  // 1.a 表头行与分隔行粘连（分隔行特征：包含 [:-]{2,} 序列）
  result = result.replace(/\|\s*\|(?=\s*[-:]{2,}\s*\|)/g, '|\n|');
  // 1.b 分隔行与后续行粘连
  result = result.replace(/(?<=\|\s*[-:]{2,}\s*)\|\s*\|(?=\s*[^-\n|])/g, '|\n|');
  // 1.c 无空格紧挨的双竖线粘连（如 '|| a |' 或 '|| ---'）
  result = result.replace(/\|\|(?=\s*(?:[-:]{2,}|[^\s|\n]))/g, '|\n|');

  // 2/3. 确保表格首尾行与相邻普通文本之间有空行隔离（逐行扫描，消除嵌套重复量词）
  const lines = result.split('\n');
  const normalizedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prev = i > 0 ? lines[i - 1] : '';
    const next = i + 1 < lines.length ? lines[i + 1] : '';

    // 表格开头行之前是普通文本：补一个空行
    const prevTrimmed = prev.replace(/[ \t\r]+$/, '');
    if (
      isTableRowLine(line) &&
      prevTrimmed.length > 0 &&
      !isTableRowLine(prev) &&
      !prevTrimmed.endsWith('|')
    ) {
      normalizedLines.push('');
    }

    normalizedLines.push(line);

    // 表格结尾行之后紧跟普通文本：补一个空行
    if (
      isTableRowLine(line) &&
      next.trim().length > 0 &&
      !next.startsWith('|')
    ) {
      normalizedLines.push('');
    }
  }
  result = normalizedLines.join('\n');

  // 4. 规范化表格行内的各类变体换行标签（如 <br >、&lt;br&gt;、<br/> 等），规整为标准 <br>
  // 仅在包含管道符的表格行中执行替换，避免波及普通行或行外代码
  result = result.replace(/^(\|.+)$/gm, (line) => {
    // 保护行内代码块 `...`
    const inlineCodes: string[] = [];
    const masked = line.replace(/`[^`\n]+`/g, (m) => {
      inlineCodes.push(m);
      return `__TABLE_INLINE_CODE_${inlineCodes.length - 1}__`;
    });

    const normalized = masked
      .replace(/&lt;(?:\/|\s*)?br\s*\/?&gt;/gi, '<br>')
      .replace(/<(?:br(?:\s+[^>]*)?\/?>|\/\s*br>)/gi, '<br>');

    return normalized.replace(/__TABLE_INLINE_CODE_(\d+)__/g, (_, idx) => inlineCodes[Number(idx)] || '');
  });

  return result;
}
