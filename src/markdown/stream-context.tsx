/**
 * stream-context — /markdown 流式渲染上下文
 *
 * 以 Context 下发 streamStatus 与 componentsProps，让骨架组件 / 自定义标签组件
 * 自行取用宿主参数，避免 cloneElement 与自定义属性泄漏到 DOM。
 */
import * as React from 'react';
import type { CustomTagComponents, IncompleteMarkdownComponentMap, IncompleteMarkdownMode } from './types';

export type StreamStatus = 'loading' | 'done';

export interface MarkdownStreamState {
  streamStatus: StreamStatus;
  hasNextChunk: boolean;
  incompleteMarkdown: IncompleteMarkdownMode;
  /** 宿主透传给自定义组件的额外参数；组件内消费，不写入 DOM。 */
  componentsProps: Readonly<Record<string, unknown>>;
  incompleteMarkdownComponentMap?: IncompleteMarkdownComponentMap;
  customTagComponents?: CustomTagComponents;
}

const EMPTY_PROPS: Readonly<Record<string, unknown>> = Object.freeze({});

const DEFAULT_STREAM_STATE: MarkdownStreamState = {
  streamStatus: 'done',
  hasNextChunk: false,
  incompleteMarkdown: 'off',
  componentsProps: EMPTY_PROPS,
};

export const MarkdownStreamContext = React.createContext<MarkdownStreamState>(DEFAULT_STREAM_STATE);

/** 读取当前流式渲染状态；非流式容器返回 `streamStatus: 'done'` 的稳定默认值。 */
export function useMarkdownStream(): MarkdownStreamState {
  return React.useContext(MarkdownStreamContext);
}
