import { describe, expect, it } from 'vitest';
import { ensureHtml } from '../src/convert';
import {
  isLegalSectionSubheading,
  isLegalSubSectionHeading,
  normalizeLegalMarkdown,
} from '../src/legal';

describe('isLegalSubSectionHeading & normalizeLegalMarkdown 三级小标题防误伤', () => {
  it('合法的公文三级小标题应精准识别并提升为三级标题', () => {
    expect(isLegalSubSectionHeading('（一）借款事实证据')).toBe(true);
    expect(isLegalSubSectionHeading('（二）还款逾期经过')).toBe(true);
    expect(isLegalSubSectionHeading('(一) 程序性抗辩要点')).toBe(true);

    const input = '（一）借款事实证据\n正文描述...\n\n（二）还款逾期经过\n详细事实...';
    const output = normalizeLegalMarkdown(input);
    expect(output).toContain('### （一）借款事实证据');
    expect(output).toContain('### （二）还款逾期经过');
  });

  it('长段落事实陈述（末尾带句号、含标点或超长）严禁被误提升为三级标题', () => {
    const longFact =
      '（一）2025年1月25日13时31分37秒，原告通过本人微信号（ZKMZ898）向被告微信号（bobo820724）微信转账人民币3,000元（大写：叁仟圆整），被告于同日13时31分43秒确认收款，交易状态为“已收款”，转账单号为1000050001202501251722084235184。';
    expect(isLegalSubSectionHeading(longFact)).toBe(false);

    const output = normalizeLegalMarkdown(longFact);
    expect(output).not.toContain('### （一）');
    expect(output).toBe(longFact);
  });

  it('末尾含断句标点（逗号、句号、分号）的句子严禁被提升', () => {
    expect(isLegalSubSectionHeading('（一）原告已依约履行借款交付义务。')).toBe(false);
    expect(isLegalSubSectionHeading('（二）被告未按约定归还本息，')).toBe(false);
  });

  it('存量转义下划线能够无损自愈为留白填空横线', () => {
    const dirty = '原告联系电话：\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_。';
    const cured = normalizeLegalMarkdown(dirty);
    expect(cured).toBe('原告联系电话：__________。');
  });

  it('扩展的诉讼/仲裁/公文小节标题应支持带/不带冒号与加粗包装识别', () => {
    for (const sample of [
      '诉讼请求',
      '诉讼请求：',
      '**答辩请求**',
      '仲裁请求：',
      '事实和理由',
      '查明事实：',
      '本院认为',
      '仲裁庭意见：',
      '上诉请求',
      '再审请求',
    ]) {
      expect(isLegalSectionSubheading(sample)).toBe(true);
    }
    expect(isLegalSectionSubheading('原告：张三，男')).toBe(false);
    expect(isLegalSectionSubheading('诉讼请求如下，请法院支持。')).toBe(false);
  });

  it('ensureHtml 自动将起首独立文书名提升为 h1，并居中加粗顶层法律小节标题', () => {
    const raw = [
      '<div align="center">**民事起诉状**</div>',
      '',
      '原告：张三，男。',
      '',
      '## 答辩请求：',
      '',
      '1. 驳回全部诉讼请求。',
      '',
      '**事实和理由：**',
      '',
      '双方不存在借款合意。',
      '',
      '| 序号 | 名称 |',
      '| --- | --- |',
      '| 1 | 诉讼请求 |',
    ].join('\n');

    const html = ensureHtml(raw);
    expect(html).toContain('<h1>民事起诉状</h1>');
    expect(html).toMatch(/<h2[^>]*style="[^"]*text-align:\s*center[^"]*"[^>]*>答辩请求：<\/h2>/);
    expect(html).toMatch(/<p[^>]*style="[^"]*text-align:\s*center[^"]*"[^>]*><strong>事实和理由：<\/strong><\/p>/);
    // 表格单元格内部文本不得被提升居中
    expect(html).toMatch(/<td[^>]*>诉讼请求<\/td>/);
    expect(html).not.toMatch(/<td[^>]*text-align:\s*center[^>]*>[\s\S]*诉讼请求/);
  });

  it('文首为 <p style="text-align: center"><strong>民事上诉状</strong></p> 且无 h1 时也应提升为 h1', () => {
    const html = ensureHtml('<p style="text-align: center"><strong>民事上诉状</strong></p><p>上诉人：李四</p>');
    expect(html).toContain('<h1>民事上诉状</h1>');
  });
});
