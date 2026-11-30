// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import * as React from 'react';
import { MarkdownContent, StreamingMarkdown } from '../src/markdown';
import { readSourceStyles } from './helpers/read-source-styles';

const TABLE_SAMPLE = '| 列1 | 列2 |\n| --- | --- |\n| A | B |';

describe('disableDefaultStyles — 样式开关', () => {
  it('默认不写 data-tk-styles', () => {
    const { container } = render(<MarkdownContent content={TABLE_SAMPLE} />);
    expect(container.querySelector('.tk-content')).not.toHaveAttribute('data-tk-styles');
  });

  it('true 关闭全部五类', () => {
    const { container } = render(
      <MarkdownContent content={TABLE_SAMPLE} disableDefaultStyles />
    );
    expect(container.querySelector('.tk-content')).toHaveAttribute(
      'data-tk-styles',
      'table ul ol pre blockquote'
    );
  });

  it('数组只关闭指定类别并按固定顺序输出', () => {
    const { container } = render(
      <MarkdownContent
        content={TABLE_SAMPLE}
        disableDefaultStyles={['pre', 'table']}
      />
    );
    expect(container.querySelector('.tk-content')).toHaveAttribute(
      'data-tk-styles',
      'table pre'
    );
  });

  it('空数组 / false 不写属性', () => {
    const { container, rerender } = render(
      <MarkdownContent content={TABLE_SAMPLE} disableDefaultStyles={[]} />
    );
    expect(container.querySelector('.tk-content')).not.toHaveAttribute('data-tk-styles');
    rerender(<MarkdownContent content={TABLE_SAMPLE} disableDefaultStyles={false} />);
    expect(container.querySelector('.tk-content')).not.toHaveAttribute('data-tk-styles');
  });

  it('StreamingMarkdown 透传样式开关', () => {
    const { container } = render(
      <StreamingMarkdown content={TABLE_SAMPLE} disableDefaultStyles={['table']} />
    );
    expect(container.querySelector('.tk-content')).toHaveAttribute('data-tk-styles', 'table');
  });

  it('CSS 对五类规则都加了 :not 开关分组', () => {
    const css = readSourceStyles();
    for (const category of ['table', 'ul', 'ol', 'pre', 'blockquote']) {
      expect(css).toContain(`data-tk-styles~='${category}'`);
    }
  });
});

describe('debug.onMetrics — 渲染指标', () => {
  it('上报 renderCount / remarkMs / commitMs，并在重渲染时递增', () => {
    const onMetrics = vi.fn();
    const { rerender } = render(
      <MarkdownContent content="初稿" debug={{ onMetrics }} />
    );
    expect(onMetrics).toHaveBeenCalled();
    const first = onMetrics.mock.calls.at(-1)?.[0];
    expect(first.renderCount).toBeGreaterThan(0);
    expect(typeof first.remarkMs).toBe('number');
    expect(first.commitMs).toBeGreaterThanOrEqual(0);
    expect(first.remarkMs).toBeGreaterThanOrEqual(0);

    const firstCount = first.renderCount;
    rerender(<MarkdownContent content="第二稿" debug={{ onMetrics }} />);
    const second = onMetrics.mock.calls.at(-1)?.[0];
    expect(second.renderCount).toBeGreaterThan(firstCount);
  });

  it('不传 debug 时无副作用', () => {
    const { container } = render(<MarkdownContent content="静默" />);
    expect(container.textContent).toBe('静默');
  });
});
