// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import * as React from 'react';
import { MarkdownContent, StreamingMarkdown } from '../src/markdown';

const SAMPLE = [
  '# 标题',
  '',
  '这是**加粗**与*斜体*以及~~删除~~和`行内代码`的混合。',
  '',
  '| 当事人 | 金额 |',
  '| --- | --- |',
  '| 甲方<br>乙方 | 100元 |',
  '',
  '参考[法条](https://example.com/law)说明。',
  '',
  '```js',
  'const a = 1;',
  '```',
].join('\n');

describe('验收口径 2 — 整篇样例逐前缀渲染', () => {
  it('每个前缀的可见文本不残留未闭合语法', () => {
    for (let index = 0; index <= SAMPLE.length; index += 1) {
      const prefix = SAMPLE.slice(0, index);
      const { container, unmount } = render(
        <StreamingMarkdown content={prefix} />
      );
      const content = container.querySelector('.tk-content') as HTMLElement | null;
      // 代码块内允许出现用户正在输入的反引号；只检查正文层是否残留 Markdown 标记
      const prose = content?.cloneNode(true) as HTMLElement | undefined;
      prose?.querySelectorAll('pre').forEach((node) => node.remove());
      const text = prose?.textContent ?? '';
      const message = `prefix[${index}] ${JSON.stringify(prefix)} → ${JSON.stringify(text)}`;
      expect(text, message).not.toContain('**');
      expect(text, message).not.toContain('~~');
      expect(text, message).not.toContain('`');
      expect(text, message).not.toContain('](');
      expect(text, message).not.toContain('<br>');
      for (const anchor of Array.from(container.querySelectorAll('a'))) {
        expect(anchor.getAttribute('href'), message).toBe('https://example.com/law');
      }
      // complete 模式不应残留占位标记
      expect(container.querySelector('[data-tk-incomplete]'), message).toBeNull();
      unmount();
    }
  });
});

describe('验收口径 1/3 — placeholder 偏移与标签边界', () => {
  it('placeholder 标记只覆盖未闭合片段，不串入前文', () => {
    const { container } = render(
      <MarkdownContent
        content={'第一段**加粗**\n\n第二段**未闭合'}
        incompleteMarkdown="placeholder"
      />
    );
    expect(container.querySelector('strong')?.textContent).toBe('加粗');
    const markers = container.querySelectorAll('[data-tk-incomplete="bold"]');
    expect(markers.length).toBe(1);
    expect(markers[0]).toHaveTextContent('**未闭合');
    expect(markers[0].textContent).not.toContain('第一段');
  });

  it('placeholder 在同一段落内按绝对偏移切分文本节点', () => {
    const { container } = render(
      <MarkdownContent
        content={'前缀**加粗'}
        incompleteMarkdown="placeholder"
      />
    );
    const marker = container.querySelector('[data-tk-incomplete="bold"]');
    expect(marker?.textContent).toBe('**加粗');
    expect(container.querySelector('.tk-content')?.textContent).toBe('前缀**加粗');
  });

  it('白名单标签渲染为组件，非白名单保持纯文本', () => {
    const Think = ({ children }: { children?: React.ReactNode }) => (
      <aside data-testid="think">{children}</aside>
    );
    const { container } = render(
      <MarkdownContent
        content={'<think>推理</think>\n\n<甲方名称>'}
        customTags={['think']}
        customTagComponents={{ think: Think }}
      />
    );
    expect(container.querySelector('[data-testid="think"]')?.textContent).toBe('推理');
    expect(container.textContent).toContain('<甲方名称>');
  });
});
