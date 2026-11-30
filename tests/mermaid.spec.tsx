// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';

const mermaidMock = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(async () => ({ diagramType: 'flowchart' })),
  render: vi.fn<
    (
      id: string,
      code: string,
    ) => Promise<{
      svg: string;
      bindFunctions?: (element: Element) => void;
    }>
  >(async () => ({
    svg: '<svg data-testid="mermaid-svg"><text>diagram</text></svg>',
  })),
  reset: vi.fn(),
}));

vi.mock('mermaid', () => ({ default: mermaidMock }));

import { MermaidDiagram } from '../src/mermaid';
import { resolveMermaidTheme } from '../src/mermaid/theme';
import {
  MermaidTimeoutError,
  resetMermaidEngineForTests,
  withMermaidTimeout,
} from '../src/mermaid/engine';

const DEFAULT_SVG = '<svg data-testid="mermaid-svg"><text>diagram</text></svg>';

beforeEach(() => {
  resetMermaidEngineForTests();
  mermaidMock.reset.mockClear();
  mermaidMock.initialize.mockClear();
  mermaidMock.parse.mockReset();
  mermaidMock.parse.mockResolvedValue({ diagramType: 'flowchart' });
  mermaidMock.render.mockReset();
  mermaidMock.render.mockResolvedValue({ svg: DEFAULT_SVG });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('/mermaid — 异步渲染', () => {
  it('静态源码渲染为 SVG，并调用 initialize/parse/render', async () => {
    const bindFunctions = vi.fn();
    mermaidMock.render.mockResolvedValueOnce({
      svg: '<svg data-testid="mermaid-svg"><text>OK</text></svg>',
      bindFunctions,
    });

    render(<MermaidDiagram code={'graph TD; A-->B'} testId="mermaid" />);

    expect(await screen.findByTestId('mermaid-svg')).toBeInTheDocument();
    const root = screen.getByTestId('mermaid');
    expect(root).toHaveAttribute('data-tk-mermaid-state', 'ready');
    expect(mermaidMock.parse).toHaveBeenCalledWith('graph TD; A-->B');
    expect(mermaidMock.render).toHaveBeenCalledTimes(1);

    const config = mermaidMock.initialize.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(config).toMatchObject({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      theme: 'base',
      htmlLabels: true,
    });
    expect(Array.isArray(mermaidMock.render.mock.calls)).toBe(true);
    expect(bindFunctions).toHaveBeenCalledWith(expect.any(Element));
  });

  it('流式未闭合只显示源码，代码块闭合后只渲染一次', async () => {
    const { container, rerender } = render(
      <MermaidDiagram code={'graph TD; A'} hasNextChunk testId="mermaid" />,
    );

    expect(screen.getByTestId('mermaid')).toHaveAttribute('data-tk-mermaid-state', 'streaming');
    expect(container.textContent).toContain('代码块尚未闭合');
    expect(mermaidMock.render).not.toHaveBeenCalled();

    rerender(<MermaidDiagram code={'graph TD; A'} hasNextChunk testId="mermaid" />);
    rerender(<MermaidDiagram code={'graph TD; A-->B'} hasNextChunk={false} testId="mermaid" />);

    expect(await screen.findByTestId('mermaid-svg')).toBeInTheDocument();
    expect(mermaidMock.render).toHaveBeenCalledTimes(1);
  });

  it('渲染失败回退源码并上报，不把异常抛进 React 树', async () => {
    const onError = vi.fn();
    mermaidMock.render.mockRejectedValueOnce(new Error('bad syntax at line 2'));

    render(
      <MermaidDiagram code={'graph TD\nA-->???'} onError={onError} testId="mermaid" />,
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Mermaid 渲染失败，已回退为源码');
    expect(screen.getByTestId('mermaid')).toHaveAttribute('data-tk-mermaid-state', 'error');
    expect(screen.getByTestId('mermaid').textContent).toContain('A-->???');

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    const error = onError.mock.calls[0][0];
    expect(error.reason).toBe('render');
    expect(error.detail).toBe('bad syntax at line 2');
    expect(error.code).toContain('A-->???');
  });

  it('parse 失败标记为 parse，不再调用 render', async () => {
    mermaidMock.parse.mockRejectedValueOnce(new Error('Parse error on line 1'));

    render(<MermaidDiagram code={'graph TD\nA-->B'} testId="mermaid" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Mermaid 语法解析失败');
    expect(mermaidMock.render).not.toHaveBeenCalled();
  });

  it('空源码直接回退，不加载 mermaid', async () => {
    render(<MermaidDiagram code={'   '} testId="mermaid" />);

    await waitFor(() =>
      expect(screen.getByTestId('mermaid')).toHaveAttribute('data-tk-mermaid-state', 'error'),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('图表源码为空');
    expect(mermaidMock.render).not.toHaveBeenCalled();
    expect(mermaidMock.initialize).not.toHaveBeenCalled();
  });

  it('自定义 errorFallback 的重试会重新渲染', async () => {
    mermaidMock.render
      .mockRejectedValueOnce(new Error('first failure'))
      .mockResolvedValueOnce({ svg: '<svg data-testid="retry-svg" />' });

    render(
      <MermaidDiagram
        code={'graph TD; A-->B'}
        errorFallback={({ retry, error }) => (
          <button type="button" onClick={retry}>
            {error.message}
          </button>
        )}
      />,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Mermaid 渲染失败，已回退为源码' }),
    );
    expect(await screen.findByTestId('retry-svg')).toBeInTheDocument();
    expect(mermaidMock.render).toHaveBeenCalledTimes(2);
  });
});

describe('/mermaid — 竞态与清理', () => {
  it('旧请求晚到不会覆盖新代码的渲染结果', async () => {
    const pending = new Map<string, (value: { svg: string }) => void>();
    mermaidMock.render.mockImplementation(
      (_id: string, code: string) =>
        new Promise((resolve) => {
          pending.set(code, resolve);
        }),
    );

    const { rerender } = render(<MermaidDiagram code="A" />);
    await waitFor(() => expect(pending.has('A')).toBe(true));

    rerender(<MermaidDiagram code="B" />);
    await act(async () => {
      pending.get('A')?.({ svg: '<svg data-testid="svg-a" />' });
      await Promise.resolve();
    });

    await waitFor(() => expect(pending.has('B')).toBe(true));
    expect(screen.queryByTestId('svg-a')).toBeNull();

    await act(async () => {
      pending.get('B')?.({ svg: '<svg data-testid="svg-b" />' });
      await Promise.resolve();
    });

    expect(await screen.findByTestId('svg-b')).toBeInTheDocument();
    expect(screen.queryByTestId('svg-a')).toBeNull();
  });

  it('卸载时清理临时 DOM，晚到结果不再触发状态更新', async () => {
    let renderId = '';
    let resolveRender: ((value: { svg: string }) => void) | undefined;

    mermaidMock.render.mockImplementation((id: string) => {
      renderId = id;
      const temp = document.createElement('div');
      temp.id = id;
      temp.setAttribute('data-tk-mermaid-temp', id);
      document.body.appendChild(temp);
      return new Promise((resolve) => {
        resolveRender = resolve;
      });
    });

    const { unmount } = render(<MermaidDiagram code={'graph TD; A-->B'} />);
    await waitFor(() => expect(renderId).not.toBe(''));
    expect(document.getElementById(renderId)).not.toBeNull();

    unmount();
    expect(document.getElementById(renderId)).toBeNull();

    await act(async () => {
      resolveRender?.({ svg: '<svg data-testid="late-svg" />' });
      await Promise.resolve();
    });
    expect(document.getElementById(renderId)).toBeNull();
    expect(screen.queryByTestId('late-svg')).toBeNull();
  });

  it('withMermaidTimeout 对长时间不返回的渲染抛超时', async () => {
    await expect(withMermaidTimeout(new Promise(() => {}), 20)).rejects.toBeInstanceOf(
      MermaidTimeoutError,
    );
  });
});

describe('/mermaid — 主题与 SSR', () => {
  it('auto 读取容器 token，显式 mode 使用兜底，variables 最后覆盖', () => {
    const host = document.createElement('div');
    host.style.setProperty('--tk-bg', '#101010');
    host.style.setProperty('--tk-text-main', '#eeeeee');
    host.style.setProperty('--tk-card', '#151515');
    host.style.setProperty('--tk-border', '#303030');
    host.style.setProperty('--tk-tertiary', '#58a6ff');
    document.body.appendChild(host);

    const auto = resolveMermaidTheme(host, 'auto');
    expect(auto.variables.background).toBe('#101010');
    expect(auto.variables.primaryTextColor).toBe('#eeeeee');
    expect(auto.variables.primaryColor).toBe('#151515');
    expect(auto.variables.lineColor).toBe('#58a6ff');

    const light = resolveMermaidTheme(host, 'light');
    expect(light.variables.background).toBe('#ffffff');

    const custom = resolveMermaidTheme(host, {
      mode: 'dark',
      variables: { background: '#abcdef', primaryTextColor: '#f0f0f0' },
    });
    expect(custom.mode).toBe('dark');
    expect(custom.variables.background).toBe('#abcdef');
    expect(custom.variables.primaryTextColor).toBe('#f0f0f0');

    document.body.removeChild(host);
  });

  it('initialize 收到显式 themeVariables', async () => {
    render(
      <MermaidDiagram
        code={'graph TD; A-->B'}
        theme={{ mode: 'dark', variables: { background: '#abcdef' } }}
      />,
    );

    expect(await screen.findByTestId('mermaid-svg')).toBeInTheDocument();
    const config = mermaidMock.initialize.mock.calls.at(-1)?.[0] as {
      themeVariables: Record<string, string>;
    };
    expect(config.themeVariables.background).toBe('#abcdef');
    expect(config.themeVariables.textColor).toBeTruthy();
  });

  it('SSR 只输出源码占位，不触发 mermaid 渲染', () => {
    const html = renderToString(<MermaidDiagram code={'graph TD; A-->B'} testId="mermaid" />);

    expect(html).toContain('data-tk-mermaid-state="rendering"');
    expect(html).toContain('language-mermaid');
    expect(html).toContain('graph TD; A--&gt;B');
    expect(mermaidMock.render).not.toHaveBeenCalled();
    expect(mermaidMock.initialize).not.toHaveBeenCalled();
  });
});
