import { describe, expect, it } from 'vitest';
import { ensureHtml } from '../src/convert';

describe('ensureHtml — 单换行多段文档防塌陷', () => {
  it('2~3 行短文本仍保留段内 <br> 软换行', () => {
    expect(ensureHtml('第一行\n第二行')).toBe('<p>第一行<br>第二行</p>');
    expect(ensureHtml('第一行\n第二行\n第三行')).toBe('<p>第一行<br>第二行<br>第三行</p>');
  });

  it('4 行及以上纯单换行文本按独立段落拆分，列表保持紧凑', () => {
    const raw = [
      '民事起诉状',
      '原告：张三，男，汉族',
      '被告：李四，男，汉族',
      '诉讼请求：',
      '1. 判令偿还本金；',
      '2. 判令承担诉讼费。',
      '事实与理由：',
      '双方签订借款合同。',
    ].join('\n');

    const html = ensureHtml(raw);
    expect(html).toContain('<h1>民事起诉状</h1>');
    expect(html).toContain('<p>原告：张三，男，汉族</p>');
    expect(html).toContain('<p>被告：李四，男，汉族</p>');
    expect(html).toContain('<ol>');
    expect(html).not.toMatch(/^<(?:p|h1)>民事起诉状<br>/);
  });

  it('代码块内部单换行保持原样不被插空行', () => {
    const raw = ['说明：', '```ts', 'const a = 1;', 'const b = 2;', '```', '结束。'].join('\n');
    const html = ensureHtml(raw);
    expect(html).toContain('<pre>');
    expect(html).toContain('const a = 1;\nconst b = 2;');
  });
});
