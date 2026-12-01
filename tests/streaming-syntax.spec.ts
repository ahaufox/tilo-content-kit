import { describe, it, expect } from 'vitest';
import {
  completeIncompleteMarkdown,
  scanIncompleteMarkdown,
  type IncompleteKind,
} from '../src/content';

describe('scanIncompleteMarkdown — 未闭合区间识别', () => {
  it('完整语法不产生区间', () => {
    const src = '这是**加粗**、*斜体*、~~删除~~与`行内代码`，见[法条](https://example.com/law)。';
    expect(scanIncompleteMarkdown(src)).toEqual([]);
  });

  it('按种类标记尾部未闭合片段', () => {
    const cases: Array<[string, IncompleteKind]> = [
      ['**加粗', 'bold'],
      ['*斜体', 'italic'],
      ['_斜体', 'italic'],
      ['~~删除', 'strike'],
      ['`代码', 'inlineCode'],
      ['[链接](https://exa', 'link'],
      ['![图片](https://exa', 'image'],
      ['```js\nconst a = 1;', 'codeFence'],
    ];
    for (const [src, kind] of cases) {
      const ranges = scanIncompleteMarkdown(src);
      expect(ranges.some((r) => r.kind === kind), `${src} → ${kind}`).toBe(true);
    }
  });

  it('转义标记与代码围栏内的标记不误判', () => {
    expect(scanIncompleteMarkdown('\\*\\*非标记')).toEqual([]);
    expect(scanIncompleteMarkdown('`**代码`')).toEqual([]);
    expect(scanIncompleteMarkdown('```\n**加粗\n```')).toEqual([]);
  });

  it('非白名单尖标签保持原样，白名单标签才识别', () => {
    expect(scanIncompleteMarkdown('<甲方名称>')).toEqual([]);
    expect(scanIncompleteMarkdown('<think>推理', { customTags: ['think'] })).toEqual([
      expect.objectContaining({ kind: 'customTag' }),
    ]);
  });
});

describe('completeIncompleteMarkdown — 补全与转义', () => {
  it('hasNextChunk=false 时恒等返回', () => {
    const src = '**加粗';
    expect(completeIncompleteMarkdown(src, { hasNextChunk: false })).toBe(src);
  });

  it('成对标记补闭合', () => {
    expect(completeIncompleteMarkdown('**加粗')).toBe('**加粗**');
    expect(completeIncompleteMarkdown('*斜体')).toBe('*斜体*');
    expect(completeIncompleteMarkdown('_斜体')).toBe('_斜体_');
    expect(completeIncompleteMarkdown('~~删除')).toBe('~~删除~~');
    expect(completeIncompleteMarkdown('`代码')).toBe('`代码`');
  });

  it('只有裸起始标记时直接抹掉，不留下可见的 ** / ~~ / 反引号', () => {
    expect(completeIncompleteMarkdown('**')).toBe('');
    expect(completeIncompleteMarkdown('~~')).toBe('');
    expect(completeIncompleteMarkdown('`')).toBe('');
    // 单字符 * / _ 可能是正文符号，保留转义后的可见字符
    expect(completeIncompleteMarkdown('*')).toBe('\\*');
    expect(completeIncompleteMarkdown('_')).toBe('\\_');
  });

  it('链接与图片默认只保留标签文本，close 模式仅供测试', () => {
    expect(completeIncompleteMarkdown('[链接](https://exa')).toBe('链接');
    expect(completeIncompleteMarkdown('![图](https://exa')).toBe('图');
    expect(completeIncompleteMarkdown('[链接](https://exa', { linkMode: 'close' })).toBe(
      '[链接](https://exa)'
    );
  });

  it('表格只按表头列数重建未完成分隔行', () => {
    expect(completeIncompleteMarkdown('| 列1 | 列2 |\n|---')).toBe('| 列1 | 列2 |\n| --- | --- |');
    expect(completeIncompleteMarkdown('| A | B | C |\n| --- | ---')).toBe(
      '| A | B | C |\n| --- | --- | --- |'
    );
    // 完整分隔行不动
    const complete = '| 列1 | 列2 |\n|---|---|';
    expect(completeIncompleteMarkdown(complete)).toBe(complete);
  });

  it('代码围栏缺闭合时补围栏', () => {
    expect(completeIncompleteMarkdown('```js\nconst a = 1;')).toBe('```js\nconst a = 1;\n```');
  });

  it('自定义标签仅白名单补闭合', () => {
    expect(completeIncompleteMarkdown('<think>推理', { customTags: ['think'] })).toBe(
      '<think>推理</think>'
    );
    expect(completeIncompleteMarkdown('<甲方名称>')).toBe('<甲方名称>');
  });

  it('对完整文本恒等，补全幂等', () => {
    const src = '# 标题\n\n**加粗** 与 `代码`，见[法条](https://example.com/law)。';
    expect(completeIncompleteMarkdown(src)).toBe(src);
    const once = completeIncompleteMarkdown('前缀**加粗');
    expect(completeIncompleteMarkdown(once)).toBe(once);
  });
});

describe('阻断回归 — 流式边界', () => {
  it('未闭合链接不在尾部时保留后续正文', () => {
    const src = '见[法条](https://exa\n\n后续段落';
    const out = completeIncompleteMarkdown(src);
    expect(out).toContain('见法条');
    expect(out).toContain('后续段落');
    expect(out).not.toContain('](');
  });

  it('同一行残链后的正文也不丢', () => {
    const out = completeIncompleteMarkdown('见[法条](https://exa 后续');
    expect(out).toBe('见法条 后续');
  });

  it('代码围栏内的表格分隔行不被改写', () => {
    const src = '```\n|---\n```';
    expect(completeIncompleteMarkdown(src)).toBe(src);
    expect(scanIncompleteMarkdown(src).some((range) => range.kind === 'table')).toBe(false);
  });

  it('缩进代码内的表格行不被改写', () => {
    const src = '    | A | B |\n    |---';
    expect(completeIncompleteMarkdown(src)).toBe(src);
  });

  it('列表 / 标题 / 引用 / 表格行之间不跨块配对', () => {
    const cases = [
      '- **a\n- **b**',
      '# **a\n# **b**',
      '> **a\n>\n> **b**',
      '| **a |\n| **b** |',
    ];
    for (const src of cases) {
      expect(completeIncompleteMarkdown(src), src).toBe(src);
    }
  });

  it('同一引用块内允许跨行配对，合法引用内容不被改写', () => {
    const cases = ['> **a\n> b**', '> *a\n> b*', '> ~~a\n> b~~'];
    for (const src of cases) {
      expect(completeIncompleteMarkdown(src), src).toBe(src);
      expect(scanIncompleteMarkdown(src), src).toEqual([]);
    }
    const unclosed = completeIncompleteMarkdown('> **a\n> b');
    expect(unclosed).toBe('> **a\n> b**');
    expect(completeIncompleteMarkdown(unclosed)).toBe(unclosed);

    const quoteBoundaries = [
      '> **a\n>> **b**',
      '>> **a\n> **b**',
      '> **a\n> # **b**',
      '> **a\n> - **b**',
      '***',
      '> ***',
    ];
    for (const src of quoteBoundaries) {
      expect(completeIncompleteMarkdown(src), src).toBe(src);
    }
  });

  it('列表续行按正文补全，嵌套子列表不跨项配对，独立缩进代码跳过', () => {
    expect(completeIncompleteMarkdown('- **a\n    b')).toBe('- **a\n    b**');
    const complete = '- **a\n    b**';
    expect(completeIncompleteMarkdown(complete)).toBe(complete);
    const nested = '- **a\n    - **b**';
    expect(completeIncompleteMarkdown(nested)).toBe(nested);

    const indentedAfterFence = '```\ncode\n```\n    | A | B |\n    |---';
    expect(completeIncompleteMarkdown(indentedAfterFence)).toBe(indentedAfterFence);
    const indentedInList = '- item\n\n      | A | B |\n      |---';
    expect(completeIncompleteMarkdown(indentedInList)).toBe(indentedInList);
  });

  it('嵌套未闭合标记按 LIFO 闭合且补全幂等', () => {
    const cases = [
      '~~a *b',
      '*a **b',
      '**a `b',
      '**a _b',
      '**a ~~b',
      '**a *b*',
      '**a *b _c',
      '*a **b ~~c',
      '~~删除~',
      '~~a **b~',
      '*a ****',
    ];
    for (const src of cases) {
      const once = completeIncompleteMarkdown(src);
      expect(completeIncompleteMarkdown(once), `${src} → ${once}`).toBe(once);
      expect(scanIncompleteMarkdown(once), `${src} → ${once}`).toEqual([]);
    }
    const nestedLink = completeIncompleteMarkdown('**a *b [链接](https://exa');
    expect(nestedLink).not.toContain('https://exa');
    expect(completeIncompleteMarkdown(nestedLink)).toBe(nestedLink);
    expect(scanIncompleteMarkdown(nestedLink)).toEqual([]);
  });

  it('完整分隔行不重建，残缺分隔行保留已有对齐', () => {
    const completeNoTrailing = '| A | B |\n|---|---\n| 1 | 2 |';
    const completeWithTrailing = '| A | B |\n| --- | ---\n| 1 | 2 |';
    expect(completeIncompleteMarkdown(completeNoTrailing)).toBe(completeNoTrailing);
    expect(completeIncompleteMarkdown(completeWithTrailing)).toBe(completeWithTrailing);
    expect(completeIncompleteMarkdown('| A | B |\n|:--')).toBe('| A | B |\n| :-- | --- |');
  });

  it('粗体内落单 * 补全后幂等，不反复追加 ***', () => {
    const once = completeIncompleteMarkdown('**a *b');
    expect(once).toBe('**a \\*b**');
    expect(completeIncompleteMarkdown(once)).toBe(once);
  });
});

describe('逐前缀幂等 — 样例文档任意切片', () => {
  const SAMPLE = [
    '# 标题',
    '',
    '这是**加粗**与*斜体*以及~~删除~~的文本，含`行内代码`。',
    '',
    '| 当事人 | 金额 |',
    '| --- | --- |',
    '| 甲方 | 100元 |',
    '',
    '参考[法条](https://example.com/law)说明。',
    '',
    '```js',
    'const a = 1;',
    '```',
  ].join('\n');

  it('每个前缀补全后均无未闭合区间', () => {
    for (let i = 0; i <= SAMPLE.length; i += 1) {
      const prefix = SAMPLE.slice(0, i);
      const completed = completeIncompleteMarkdown(prefix);
      expect(
        scanIncompleteMarkdown(completed),
        `prefix[${i}] ${JSON.stringify(prefix)} → ${JSON.stringify(completed)}`
      ).toEqual([]);
    }
  });

  it('终态切片不含裸标记残渣', () => {
    for (const prefix of ['**加粗', '`代码', '~~删除', '[文字](https://exa']) {
      const completed = completeIncompleteMarkdown(prefix);
      expect(completed).not.toMatch(/\*\*(?!\*)[^*]+$/);
      expect(completed).not.toMatch(/~~(?<!~)[^~]+$/);
      if (prefix.startsWith('[')) expect(completed).not.toContain('](');
      else if (prefix.startsWith('`')) expect(completed.endsWith('`')).toBe(true);
    }
  });
});
