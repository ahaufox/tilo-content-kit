/**
 * StreamingPreview — 流式 / 静态分屏对照 + 渲染指标读数
 *
 * 左侧 StreamingMarkdown 只持有当前已推流的前缀文本，右侧 MarkdownContent
 * 持有同一场景的完整终稿；两侧共用同一套 remark 插件、预处理与主题样式。
 * 指标通过 `debug.onMetrics` 回调写入 DOM 文本，避免 setState 触发自渲染循环。
 */
import { useCallback, useRef, type CSSProperties } from 'react';
import {
  MarkdownContent,
  StreamingMarkdown,
  type CustomTagComponents,
  type IncompleteMarkdownComponentMap,
  type IncompleteMarkdownMode,
  type MarkdownMetrics,
} from '@tilo-ui/content-kit/markdown';
import { SplitPanes } from './SplitPanes';

export interface StreamingPreviewProps {
  /** 当前已推流的前缀文本 */
  text: string;
  /** 同一场景的完整终稿 */
  fullText: string;
  /** 是否还有后续分片（控制补全与尾部光标） */
  hasNextChunk: boolean;
  /** 是否正在推进（控制末块动画） */
  animate: boolean;
  dark: boolean;
  style?: CSSProperties;
  /** 自定义标签白名单；两侧共用 */
  customTags?: string[];
  /** 自定义标签组件表；两侧共用 */
  customTagComponents?: CustomTagComponents;
  /** 左栏补全策略：complete 补全 / placeholder 骨架 */
  incompleteMarkdown?: IncompleteMarkdownMode;
  /** 骨架占位组件映射 */
  incompleteMarkdownComponentMap?: IncompleteMarkdownComponentMap;
  /** 是否关闭 table/ul/ol/pre/blockquote 默认样式 */
  disableDefaultStyles?: boolean;
}

export function StreamingPreview({
  text,
  fullText,
  hasNextChunk,
  animate,
  dark,
  style,
  customTags,
  customTagComponents,
  incompleteMarkdown = 'complete',
  incompleteMarkdownComponentMap,
  disableDefaultStyles,
}: StreamingPreviewProps) {
  const metricsRef = useRef<HTMLSpanElement | null>(null);
  const onMetrics = useCallback((metrics: MarkdownMetrics) => {
    const node = metricsRef.current;
    if (!node) return;
    node.textContent = `渲染 ${metrics.renderCount} 次 · 预处理 ${metrics.remarkMs.toFixed(1)} ms · 提交 ${metrics.commitMs.toFixed(1)} ms`;
  }, []);

  return (
    <div
      className={`demo-panel${dark ? ' dark' : ''}`}
      style={style}
      data-testid="demo-panel"
    >
      <SplitPanes
        label="流式与静态对照"
        panes={[
          {
            id: 'stream',
            label: '流式输出',
            className: 'demo-io-pane',
            content: (
              <>
                <span className="pane-label">
                  流式输出（未闭合语法自动补全{incompleteMarkdown === 'placeholder' ? ' / 骨架占位' : ''}）
                </span>
                <StreamingMarkdown
                  content={text}
                  hasNextChunk={hasNextChunk}
                  enableAnimation={animate}
                  openLinksInNewTab={false}
                  incompleteMarkdown={incompleteMarkdown}
                  incompleteMarkdownComponentMap={incompleteMarkdownComponentMap}
                  customTags={customTags}
                  customTagComponents={customTagComponents}
                  disableDefaultStyles={disableDefaultStyles}
                  debug={{ onMetrics }}
                />
                <span
                  className="pane-label"
                  data-testid="stream-metrics"
                  ref={metricsRef}
                />
              </>
            ),
          },
          {
            id: 'final',
            label: '静态终稿',
            className: 'demo-io-pane',
            content: (
              <>
                <span className="pane-label">静态终稿（同一份完整文本）</span>
                <MarkdownContent
                  content={fullText}
                  openLinksInNewTab={false}
                  customTags={customTags}
                  customTagComponents={customTagComponents}
                  disableDefaultStyles={disableDefaultStyles}
                />
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

export default StreamingPreview;
