/**
 * MermaidDiagram — 已闭合 Mermaid 源码 → SVG 的安全异步渲染器
 *
 * 不在 render 阶段 import mermaid、不在解析前逐 token 调 render：
 * 流式场景由 `hasNextChunk` 控制，未闭合时只显示源码占位，代码块闭合后
 * 才进入串行渲染队列。渲染结果按实例序号取最新，旧请求晚到直接丢弃。
 */
import * as React from 'react';
import {
  MermaidEngineError,
  MermaidTimeoutError,
  cleanupMermaidDom,
  createMermaidRenderId,
  errorDetail,
  precheckMermaidCode,
  renderMermaid,
  withMermaidTimeout,
  type MermaidRenderOutput,
} from './engine';
import {
  mermaidThemeMode,
  resolveMermaidTheme,
  type ResolvedMermaidTheme,
} from './theme';
import type {
  MermaidDiagramProps,
  MermaidErrorFallbackProps,
  MermaidRenderError,
} from './types';

type DiagramState =
  | { status: 'streaming' }
  | { status: 'rendering' }
  | { status: 'ready'; svg: string; bindFunctions?: (element: Element) => void }
  | { status: 'error'; error: MermaidRenderError };

interface MermaidConfig {
  startOnLoad: boolean;
  securityLevel: 'strict';
  suppressErrorRendering: boolean;
  theme: 'base';
  themeVariables: Record<string, string | number | boolean | undefined>;
  fontFamily?: string;
  htmlLabels: boolean;
  flowchart: { htmlLabels: boolean; curve: string };
  [key: string]: unknown;
}

function buildMermaidConfig(theme: ResolvedMermaidTheme): MermaidConfig {
  const fontFamily =
    typeof theme.variables.fontFamily === 'string' ? theme.variables.fontFamily : undefined;
  return {
    startOnLoad: false,
    // strict 下 Mermaid 用 DOMPurify 清理标签；SVG 最终仍只从 render 返回。
    securityLevel: 'strict',
    // 错误时不要向 body 注入「Syntax error」图，由本组件统一兜底
    suppressErrorRendering: true,
    theme: 'base',
    themeVariables: theme.variables,
    ...(fontFamily ? { fontFamily } : {}),
    htmlLabels: true,
    flowchart: { htmlLabels: true, curve: 'basis' },
  };
}

function defaultErrorCopy(reason: MermaidRenderError['reason']): string {
  switch (reason) {
    case 'empty':
      return '图表源码为空';
    case 'parse':
      return 'Mermaid 语法解析失败，已回退为源码';
    case 'timeout':
      return 'Mermaid 渲染超时，已回退为源码';
    case 'missing-dependency':
      return '未加载到 mermaid 依赖，请宿主安装 mermaid@11 后再使用 /mermaid 入口';
    case 'too-large':
      return '图表源码过长，已回退为源码展示';
    case 'aborted':
      return '渲染已取消';
    case 'render':
    default:
      return 'Mermaid 渲染失败，已回退为源码';
  }
}

function mapRenderError(error: unknown, code: string): MermaidRenderError {
  if (error instanceof MermaidTimeoutError) {
    return {
      reason: 'timeout',
      message: defaultErrorCopy('timeout'),
      detail: errorDetail(error),
      code,
    };
  }
  if (error instanceof MermaidEngineError) {
    const reason: MermaidRenderError['reason'] =
      error.stage === 'load' ? 'missing-dependency' : error.stage;
    return {
      reason,
      message: defaultErrorCopy(reason),
      detail: errorDetail(error),
      code,
    };
  }
  return {
    reason: 'render',
    message: defaultErrorCopy('render'),
    detail: errorDetail(error),
    code,
  };
}

function MermaidSource({
  code,
  note,
}: {
  code: string;
  note?: string;
}) {
  const text = code.trim();
  return (
    <div className="tk-mermaid-source">
      {note ? (
        <p className="tk-mermaid-source-note" role="status">
          {note}
        </p>
      ) : null}
      {text ? (
        <pre>
          <code className="language-mermaid">{code}</code>
        </pre>
      ) : (
        <p className="tk-mermaid-source-empty">等待图表源码…</p>
      )}
    </div>
  );
}

function DefaultErrorFallback({
  code,
  error,
  retry,
}: MermaidErrorFallbackProps) {
  return (
    <div className="tk-mermaid-error">
      <p className="tk-mermaid-error-title" role="alert">
        {error.message}
      </p>
      <button type="button" className="tk-mermaid-retry" onClick={retry}>
        重试
      </button>
      <MermaidSource code={code} />
    </div>
  );
}

export function MermaidDiagram({
  code,
  theme = 'auto',
  onError,
  className,
  hasNextChunk = false,
  debounceMs = 0,
  timeoutMs = 15_000,
  ariaLabel = 'Mermaid 图表',
  loadingFallback,
  errorFallback,
  testId,
}: MermaidDiagramProps) {
  const [state, setState] = React.useState<DiagramState>(() =>
    hasNextChunk ? { status: 'streaming' } : { status: 'rendering' },
  );
  const [themeVersion, setThemeVersion] = React.useState(0);
  const [retryVersion, setRetryVersion] = React.useState(0);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const svgRef = React.useRef<HTMLDivElement | null>(null);
  const sequenceRef = React.useRef(0);
  const pendingIdsRef = React.useRef<Set<string>>(new Set());
  const mountedRef = React.useRef(true);
  const onErrorRef = React.useRef(onError);
  const themeRef = React.useRef(theme);
  onErrorRef.current = onError;
  themeRef.current = theme;

  const themeKey = JSON.stringify(theme ?? 'auto');
  const mode = mermaidThemeMode(theme);
  const reactId = React.useId();
  const idBase = reactId.replace(/[^a-zA-Z0-9_-]/g, '') || 'mermaid';
  const retry = React.useCallback(() => setRetryVersion((value) => value + 1), []);

  // 卸载时清掉本实例所有在途/遗留临时节点，避免 body 里留半成品
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const id of [...pendingIdsRef.current]) cleanupMermaidDom(id);
      pendingIdsRef.current.clear();
    };
  }, []);

  // auto 模式才监听：token 可能由祖先 class/style/data-theme 切换注入
  React.useEffect(() => {
    if (mode !== 'auto' || typeof window === 'undefined' || typeof MutationObserver === 'undefined') {
      return;
    }
    const root = rootRef.current;
    const targets: Element[] = [];
    // 不监听 root 自身：本组件切换 state 时会改 root 的 class，
    // 若把 root 放进观察范围会形成「渲染 → class 变化 → 再渲染」循环。
    let node: Element | null = root?.parentElement ?? null;
    while (node) {
      targets.push(node);
      node = node.parentElement;
    }
    if (typeof document !== 'undefined' && document.documentElement && !targets.includes(document.documentElement)) {
      targets.push(document.documentElement);
    }

    let timer: number | undefined;
    const schedule = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        setThemeVersion((value) => value + 1);
      }, 60);
    };
    const observer = new MutationObserver(schedule);
    for (const target of targets) {
      observer.observe(target, {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-theme', 'data-tk-theme'],
      });
    }

    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    media?.addEventListener?.('change', schedule);

    return () => {
      observer.disconnect();
      if (timer !== undefined) window.clearTimeout(timer);
      media?.removeEventListener?.('change', schedule);
    };
  }, [mode]);

  React.useEffect(() => {
    // SSR / 测试环境没有 DOM：只保留占位，不触发动态 import
    if (typeof window === 'undefined') return;

    const seq = ++sequenceRef.current;
    const currentTheme = themeRef.current;

    if (hasNextChunk) {
      for (const id of [...pendingIdsRef.current]) cleanupMermaidDom(id);
      pendingIdsRef.current.clear();
      setState({ status: 'streaming' });
      return;
    }

    const precheck = precheckMermaidCode(code);
    if (!precheck.ok) {
      const error: MermaidRenderError = {
        reason: precheck.reason === 'too-large' ? 'too-large' : 'empty',
        message: precheck.message ?? defaultErrorCopy('empty'),
        code: precheck.code,
      };
      setState({ status: 'error', error });
      onErrorRef.current?.(error);
      return;
    }

    const normalizedCode = precheck.code;
    const id = createMermaidRenderId(idBase, seq);
    let cancelled = false;
    let debounceTimer: number | undefined;

    const isCurrent = () =>
      !cancelled && mountedRef.current && seq === sequenceRef.current;

    setState({ status: 'rendering' });

    const fail = (error: MermaidRenderError) => {
      if (!isCurrent()) return;
      setState({ status: 'error', error });
      onErrorRef.current?.(error);
    };

    const run = async () => {
      const resolvedTheme = resolveMermaidTheme(rootRef.current, currentTheme);
      const config = buildMermaidConfig(resolvedTheme);
      pendingIdsRef.current.add(id);

      // 底层 render 无论成功、失败、超时，最终都要清理临时节点
      const guarded = renderMermaid(id, normalizedCode, config).finally(() => {
        pendingIdsRef.current.delete(id);
        cleanupMermaidDom(id);
      });

      try {
        const output: MermaidRenderOutput = await withMermaidTimeout(guarded, timeoutMs);
        if (!isCurrent()) return;
        if (!output || typeof output.svg !== 'string' || !output.svg.trim()) {
          throw new MermaidEngineError('render', new Error('mermaid returned empty svg'));
        }
        setState({
          status: 'ready',
          svg: output.svg,
          ...(output.bindFunctions ? { bindFunctions: output.bindFunctions } : {}),
        });
      } catch (error) {
        fail(mapRenderError(error, normalizedCode));
      }
    };

    const delay = Number.isFinite(debounceMs) ? Math.max(0, debounceMs) : 0;
    if (delay > 0) {
      debounceTimer = window.setTimeout(() => {
        debounceTimer = undefined;
        void run();
      }, delay);
    } else {
      void run();
    }

    return () => {
      cancelled = true;
      if (debounceTimer !== undefined) window.clearTimeout(debounceTimer);
      pendingIdsRef.current.delete(id);
      cleanupMermaidDom(id);
    };
  }, [code, hasNextChunk, themeKey, themeVersion, retryVersion, debounceMs, timeoutMs, idBase]);

  // Mermaid 的 bindFunctions 需要等 SVG 真正进入 DOM 后再调用
  React.useLayoutEffect(() => {
    if (state.status !== 'ready' || !state.bindFunctions || !svgRef.current) return;
    try {
      state.bindFunctions(svgRef.current);
    } catch {
      // 交互绑定失败不影响图表可见性
    }
  }, [state]);

  const stateClass = `tk-mermaid--${state.status}`;
  const rootClassName = ['tk-mermaid', stateClass, className].filter(Boolean).join(' ');
  const isReady = state.status === 'ready';

  const renderErrorFallback = (error: MermaidRenderError) => {
    if (errorFallback === null) return null;
    if (typeof errorFallback === 'function') {
      return errorFallback({
        code: error.code || code,
        error,
        retry,
      });
    }
    if (errorFallback !== undefined) return errorFallback;
    return (
      <DefaultErrorFallback
        code={error.code || code}
        error={error}
        retry={retry}
      />
    );
  };

  return (
    <div
      ref={rootRef}
      className={rootClassName}
      data-tk-mermaid-state={state.status}
      data-testid={testId}
      role={isReady ? 'img' : 'group'}
      aria-label={ariaLabel}
      aria-busy={state.status === 'rendering' ? true : undefined}
    >
      {state.status === 'streaming' ? (
        <MermaidSource code={code} note="代码块尚未闭合，先显示源码" />
      ) : null}

      {state.status === 'rendering' ? (
        loadingFallback !== undefined ? (
          loadingFallback
        ) : (
          <MermaidSource code={code} note="正在渲染图表…" />
        )
      ) : null}

      {state.status === 'ready' ? (
        <div
          ref={svgRef}
          className="tk-mermaid-svg"
          dangerouslySetInnerHTML={{ __html: state.svg }}
        />
      ) : null}

      {state.status === 'error' ? renderErrorFallback(state.error) : null}
    </div>
  );
}

export default MermaidDiagram;
