// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import {
  MarkdownContent,
  StreamingMarkdown,
  useMarkdownStream,
  useStreaming,
} from '../src/markdown';

describe('批次 1 — 渲染层接口', () => {
  it('complete 模式补全尾部粗体并渲染为 strong', () => {
    const { container } = render(<StreamingMarkdown content="这是**加粗" />);
    expect(screen.getByText('加粗').tagName).toBe('STRONG');
    expect(container.textContent).not.toContain('**');
  });

  it('未闭合链接后接段落时保留后续正文', () => {
    const { container } = render(
      <StreamingMarkdown content={'见[法条](https://exa\n\n后续段落'} />
    );
    expect(container.textContent).toContain('见法条');
    expect(container.textContent).toContain('后续段落');
    expect(container.textContent).not.toContain('](');
  });

  it('hasNextChunk=false 时与静态渲染 innerHTML 一致且无流式属性', () => {
    const src = '这是**加粗';
    const { container: staticBox } = render(<MarkdownContent content={src} />);
    const { container: streamBox } = render(
      <StreamingMarkdown content={src} hasNextChunk={false} />
    );
    expect(streamBox.querySelector('.tk-content')?.innerHTML).toBe(
      staticBox.querySelector('.tk-content')?.innerHTML
    );
    expect(streamBox.querySelector('[data-tk-incomplete]')).toBeNull();
    expect(streamBox.querySelector('[data-tk-streaming]')).toBeNull();
  });

  it('placeholder 模式给未闭合节点打标并分派骨架组件', () => {
    const Skeleton = ({ children }: { children?: React.ReactNode }) => (
      <em data-testid="bold-skeleton">{children}</em>
    );
    const { container } = render(
      <MarkdownContent
        content="**加粗"
        incompleteMarkdown="placeholder"
        incompleteMarkdownComponentMap={{ bold: Skeleton }}
      />
    );
    const marker = container.querySelector('[data-tk-incomplete="bold"]');
    expect(marker).toBeInTheDocument();
    expect(marker).toHaveAttribute('data-tk-marker', '**');
    expect(screen.getByTestId('bold-skeleton')).toHaveTextContent('加粗');
  });

  it('合法跨行引用块在 complete 与 placeholder 模式均正确渲染', () => {
    const { container: completeBox } = render(<StreamingMarkdown content={'> **a\n> b**'} />);
    expect(completeBox.querySelector('blockquote strong')).toHaveTextContent('a b');
    expect(completeBox.textContent).not.toContain('**');

    const { container } = render(
      <MarkdownContent content={'> **a\n> b**'} incompleteMarkdown="placeholder" />
    );
    expect(container.querySelector('[data-tk-incomplete]')).toBeNull();
    expect(container.querySelector('strong')).toHaveTextContent('a b');
  });

  it('paragraphTag / openLinksInNewTab 改写渲染结构', () => {
    const { container } = render(
      <MarkdownContent content={'段落\n\n[条款](https://example.com)'} paragraphTag="div" openLinksInNewTab={false} />
    );
    const root = container.querySelector('.tk-content') as HTMLElement;
    expect(root.querySelector('p')).toBeNull();
    expect(root.querySelector('div')?.textContent).toBe('段落');
    expect(root.querySelector('a')?.getAttribute('target')).toBeNull();
  });

  it('useMarkdownStream 下发 streamStatus 与 componentsProps', () => {
    const Probe = ({ children }: { children?: React.ReactNode }) => {
      const { streamStatus, componentsProps } = useMarkdownStream();
      return (
        <p data-status={streamStatus} data-tag={String(componentsProps.tag ?? '')}>
          {children}
        </p>
      );
    };
    const { container, rerender } = render(
      <MarkdownContent
        content="状态"
        hasNextChunk
        incompleteMarkdown="complete"
        componentsProps={{ tag: 'law' }}
        components={{ p: Probe }}
      />
    );
    const p = container.querySelector('p') as HTMLElement;
    expect(p.dataset.status).toBe('loading');
    expect(p.dataset.tag).toBe('law');

    // 纯静态用法（incompleteMarkdown='off'）不再误报 loading
    rerender(
      <MarkdownContent
        content="状态"
        hasNextChunk
        components={{ p: Probe }}
      />
    );
    expect((container.querySelector('p') as HTMLElement).dataset.status).toBe('done');
  });
});

describe('批次 3 — tail / 动画 / useStreaming', () => {
  it('默认光标保留既有 testid，自定义 tail 与 tail=false 生效', () => {
    const { rerender } = render(<StreamingMarkdown content="A" />);
    expect(screen.getByTestId('streaming-cursor')).toHaveTextContent('▍');

    rerender(<StreamingMarkdown content="A" tail={<b>TAIL</b>} />);
    expect(screen.getByTestId('streaming-cursor')).toHaveTextContent('TAIL');

    rerender(<StreamingMarkdown content="A" tail={false} />);
    expect(screen.queryByTestId('streaming-cursor')).toBeNull();
  });

  it('enableAnimation 只在 loading 态挂类名与 data-tk-streaming', () => {
    const { container, rerender } = render(<StreamingMarkdown content="A" enableAnimation />);
    expect(container.firstElementChild).toHaveClass('tk-stream--animated');
    expect(container.firstElementChild).toHaveAttribute('data-tk-streaming', 'loading');

    rerender(<StreamingMarkdown content="A" enableAnimation hasNextChunk={false} />);
    expect(container.firstElementChild).not.toHaveAttribute('data-tk-streaming');
  });

  it('useStreaming 在 enabled=false 时同步展示全文', () => {
    const { result } = renderHook(() => useStreaming('完整文本', { enabled: false }));
    expect(result.current.displayed).toBe('完整文本');
    expect(result.current.isPending).toBe(false);
  });

  it('useStreaming 按节奏输出并可 flush', () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useStreaming('甲乙丙', { intervalMs: 10 }));
      expect(result.current.displayed).toBe('');
      act(() => vi.advanceTimersByTime(10));
      expect(result.current.displayed).toBe('甲');
      act(() => result.current.flush());
      expect(result.current.displayed).toBe('甲乙丙');
      expect(result.current.isPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('useStreaming 按句子边界推进', () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() =>
        useStreaming('第一句。第二句。', { unit: 'sentence', intervalMs: 10 })
      );
      act(() => vi.advanceTimersByTime(10));
      expect(result.current.displayed).toBe('第一句。');
      act(() => vi.advanceTimersByTime(10));
      expect(result.current.displayed).toBe('第一句。第二句。');
    } finally {
      vi.useRealTimers();
    }
  });

  it('useStreaming 连续追加时持续推进，不被 source 变化重置', () => {
    vi.useFakeTimers();
    try {
      const { result, rerender } = renderHook(
        ({ text }: { text: string }) => useStreaming(text, { intervalMs: 16 }),
        { initialProps: { text: '' } }
      );
      let text = '';
      for (let i = 0; i < 10; i += 1) {
        text += 'a';
        act(() => {
          rerender({ text });
          vi.advanceTimersByTime(10);
        });
      }
      expect(result.current.displayed.length).toBeGreaterThan(0);
      act(() => vi.advanceTimersByTime(300));
      expect(result.current.displayed).toBe(text);
      expect(result.current.isPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
