// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { MarkdownContent } from '../src/markdown';
import type { CustomTagProps } from '../src/markdown';

function ThinkTag({ name, attributes, children }: CustomTagProps) {
  return (
    <section
      data-testid="think"
      data-tag-name={name}
      data-id={attributes['data-id'] ?? ''}
      data-role={attributes.role ?? ''}
    >
      {children}
    </section>
  );
}

/** 行内标签必须由宿主返回行内元素，否则会触发 p 内嵌块级元素的 HTML 警告。 */
function InlineThink({ name, attributes, children }: CustomTagProps) {
  return (
    <span
      data-testid="think-inline"
      data-tag-name={name}
      data-id={attributes['data-id'] ?? ''}
      data-role={attributes.role ?? ''}
    >
      {children}
    </span>
  );
}

describe('自定义标签 — remark 层渲染', () => {
  it('行内标签保留在段落内并交给宿主组件', () => {
    const { container } = render(
      <MarkdownContent
        content={'前文<think data-id="7" role="note">推理</think>后文'}
        customTags={['think']}
        customTagComponents={{ think: InlineThink }}
      />
    );
    const paragraph = container.querySelector('p');
    expect(paragraph).toHaveTextContent('前文推理后文');
    const tag = screen.getByTestId('think-inline');
    expect(tag).toHaveTextContent('推理');
    expect(tag).toHaveAttribute('data-tag-name', 'think');
    expect(tag).toHaveAttribute('data-id', '7');
    expect(tag).toHaveAttribute('data-role', 'note');
  });

  it('独占段落的标签提升为块级，不产生 div 嵌 p', () => {
    const { container } = render(
      <MarkdownContent
        content={'<think>推理</think>'}
        customTags={['think']}
        customTagComponents={{ think: ThinkTag }}
      />
    );
    expect(container.querySelector('p')).toBeNull();
    expect(screen.getByTestId('think')).toHaveTextContent('推理');
  });

  it('块级 HTML 标签跨行时保留换行', () => {
    const { container } = render(
      <MarkdownContent
        content={'<think>\n第一行\n第二行\n</think>'}
        customTags={['think']}
        customTagComponents={{ think: ThinkTag }}
      />
    );
    expect(container.querySelector('p')).toBeNull();
    const tag = screen.getByTestId('think');
    expect(tag).toHaveTextContent('第一行');
    expect(tag).toHaveTextContent('第二行');
    expect(tag.querySelectorAll('br').length).toBeGreaterThan(0);
  });

  it('块级开标签与闭标签分属不同节点时也能配对', () => {
    render(
      <MarkdownContent
        content={'<think>\n\n正文段落\n\n</think>'}
        customTags={['think']}
        customTagComponents={{ think: ThinkTag }}
      />
    );
    const tag = screen.getByTestId('think');
    expect(tag).toHaveTextContent('正文段落');
    expect(tag.closest('p')).toBeNull();
  });

  it('未闭合的白名单标签在 complete 模式补闭合后渲染为组件', () => {
    render(
      <MarkdownContent
        content={'<think>推理'}
        incompleteMarkdown="complete"
        customTags={['think']}
        customTagComponents={{ think: ThinkTag }}
      />
    );
    expect(screen.getByTestId('think')).toHaveTextContent('推理');
  });

  it('标题等行内容器中的标签不提升为块级', () => {
    render(
      <MarkdownContent
        content={'## 标题<think>推理</think>'}
        customTags={['think']}
        customTagComponents={{ think: InlineThink }}
      />
    );
    const tag = screen.getByTestId('think-inline');
    expect(tag.closest('h2')).not.toBeNull();
    expect(tag.closest('h2')).toHaveTextContent('标题推理');
  });

  it('非白名单标签保持纯文本，不进入 AST', () => {
    const { container } = render(
      <MarkdownContent
        content={'<甲方名称>'}
        customTags={['think']}
        customTagComponents={{ think: ThinkTag }}
      />
    );
    expect(container.textContent).toContain('<甲方名称>');
    expect(screen.queryByTestId('think')).toBeNull();
  });

  it('未注册组件时回退为带 data 属性的标签壳', () => {
    const { container } = render(
      <MarkdownContent content={'<think>推理</think>'} customTags={['think']} />
    );
    const shell = container.querySelector('[data-tk-tag="think"]');
    expect(shell).toBeInTheDocument();
    expect(shell).toHaveTextContent('推理');
    expect(shell?.tagName).toBe('DIV');
  });

  it('属性只保留字符串值并丢弃事件属性、限制长度', () => {
    let captured: Record<string, string> | undefined;
    const Probe = ({ attributes, children }: CustomTagProps) => {
      captured = attributes;
      return <div>{children}</div>;
    };
    render(
      <MarkdownContent
        content={`<think onclick="alert(1)" data-id="7" big="${'x'.repeat(2000)}">推理</think>`}
        customTags={['think']}
        customTagComponents={{ think: Probe }}
      />
    );
    expect(captured).toBeDefined();
    expect(captured?.onclick).toBeUndefined();
    expect(captured?.['data-id']).toBe('7');
    expect((captured?.big ?? '').length).toBe(1024);
  });

  it('危险 URL 与 style 属性被丢弃，安全 data 属性保留', () => {
    let captured: Record<string, string> | undefined;
    const Probe = ({ attributes, children }: CustomTagProps) => {
      captured = attributes;
      return <div>{children}</div>;
    };
    render(
      <MarkdownContent
        content={'<think href="javascript:alert(1)" style="color:red" src="java&#x73;cript:alert(1)" formaction="vbscript:msgbox(1)" data-id="7" data-url="https://example.com">推理</think>'}
        customTags={['think']}
        customTagComponents={{ think: Probe }}
      />
    );
    expect(captured?.href).toBeUndefined();
    expect(captured?.style).toBeUndefined();
    expect(captured?.src).toBeUndefined();
    expect(captured?.formaction).toBeUndefined();
    expect(captured?.['data-id']).toBe('7');
    expect(captured?.['data-url']).toBe('https://example.com');
  });

  it('customTags 为空时不解析任何标签', () => {
    const { container } = render(<MarkdownContent content={'<think>推理</think>'} />);
    expect(container.textContent).toContain('<think>推理</think>');
  });
});
