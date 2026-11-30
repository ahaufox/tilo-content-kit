/**
 * useStreaming — 纯显示节奏调度 Hook
 *
 * 只负责把宿主持有的完整 source 按 char / sentence 节奏逐步显示，不解析 Markdown，
 * 也不接管 SSE 真实状态。`flush()` 立即展示全部内容并停止定时器。
 */
import * as React from 'react';

export type StreamingUnit = 'char' | 'sentence';

export interface UseStreamingOptions {
  unit?: StreamingUnit;
  intervalMs?: number;
  enabled?: boolean;
}

export interface UseStreamingResult {
  displayed: string;
  isPending: boolean;
  flush: () => void;
}

const SENTENCE_END_RE = /[。！？!?；;\n]/;

function nextBoundary(source: string, from: number, unit: StreamingUnit): number {
  if (unit === 'char') return Math.min(from + 1, source.length);
  for (let i = from; i < source.length; i += 1) {
    if (SENTENCE_END_RE.test(source[i])) return i + 1;
  }
  return source.length;
}

/**
 * 将完整文本按节奏逐步显示。
 *
 * @param source 宿主持有的完整文本（流式累积值）
 * @param options 节奏参数
 * @returns displayed / isPending / flush
 */
export function useStreaming(source: string, options: UseStreamingOptions = {}): UseStreamingResult {
  const { unit = 'char', intervalMs = 16, enabled = true } = options;
  const [displayed, setDisplayed] = React.useState(() => (enabled ? '' : source));
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressRef = React.useRef(0);
  const displayedRef = React.useRef(displayed);
  const sourceRef = React.useRef(source);
  const enabledRef = React.useRef(enabled);
  const optionsKeyRef = React.useRef(`${unit}:${intervalMs}`);
  sourceRef.current = source;
  enabledRef.current = enabled;

  React.useEffect(() => {
    if (!enabled) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      progressRef.current = source.length;
      displayedRef.current = source;
      setDisplayed(source);
      return;
    }

    const optionsKey = `${unit}:${intervalMs}`;
    if (optionsKey !== optionsKeyRef.current) {
      optionsKeyRef.current = optionsKey;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // 源回退 / 内容被替换时重新起跑；纯追加则保留已有进度与既有 timer。
    if (source.length < progressRef.current || !source.startsWith(displayedRef.current)) {
      progressRef.current = 0;
      displayedRef.current = '';
      setDisplayed('');
    }
    if (source.length > progressRef.current && !timerRef.current) {
      const tick = () => {
        timerRef.current = null;
        if (!enabledRef.current) return;
        const target = sourceRef.current;
        if (progressRef.current >= target.length) return;
        const nextLen = nextBoundary(target, progressRef.current, unit);
        progressRef.current = nextLen;
        const next = target.slice(0, nextLen);
        displayedRef.current = next;
        setDisplayed(next);
        if (nextLen < target.length) {
          timerRef.current = setTimeout(tick, intervalMs);
        }
      };
      timerRef.current = setTimeout(tick, intervalMs);
    }
  }, [source, enabled, unit, intervalMs]);

  // 卸载时只清理 timer；source 变化不再 cleanup 并重建，避免连续增量永远等不到 tick。
  React.useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    []
  );

  const flush = React.useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    progressRef.current = sourceRef.current.length;
    displayedRef.current = sourceRef.current;
    setDisplayed(sourceRef.current);
  }, []);

  return { displayed, isPending: displayed.length < source.length, flush };
}
