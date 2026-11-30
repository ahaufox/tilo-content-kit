/**
 * engine — Mermaid 动态加载、串行渲染队列与临时 DOM 清理（仅客户端）
 *
 * 关键约束：
 * 1. 本文件不静态 import mermaid；只有 `loadMermaid()` 内才 `import('mermaid')`，
 *    因此主入口 / `/markdown` 的模块图不会带入 mermaid。
 * 2. Mermaid 的 `initialize` 写全局配置，多个实例并发渲染会互相覆盖主题；
 *    这里用模块级 Promise 链把「initialize → parse → render」串行化。
 * 3. 渲染产生的临时 DOM 必须按 id 清理；卸载/竞态/超时都不能把错误图留在页面。
 */

export interface MermaidRenderOutput {
  svg: string;
  bindFunctions?: (element: Element) => void;
}

interface MermaidLike {
  initialize: (config: Record<string, unknown>) => void;
  parse?: (code: string) => Promise<unknown>;
  render: (id: string, code: string) => Promise<MermaidRenderOutput>;
  reset?: () => void;
}

export type MermaidEngineStage = 'load' | 'parse' | 'render';

export class MermaidEngineError extends Error {
  readonly stage: MermaidEngineStage;

  constructor(stage: MermaidEngineStage, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'MermaidEngineError';
    this.stage = stage;
  }
}

export class MermaidTimeoutError extends Error {
  constructor() {
    super('Mermaid render timed out');
    this.name = 'MermaidTimeoutError';
  }
}

let modulePromise: Promise<MermaidLike> | null = null;

/** 动态加载 mermaid；失败后清空缓存，允许下一次重试。 */
export function loadMermaid(): Promise<MermaidLike> {
  if (typeof window === 'undefined') {
    return Promise.reject(new MermaidEngineError('load', new Error('mermaid 只能在客户端加载')));
  }
  if (!modulePromise) {
    modulePromise = import('mermaid')
      .then((mod) => {
        const candidate = (mod as { default?: unknown }).default ?? mod;
        const mermaid = candidate as Partial<MermaidLike>;
        if (typeof mermaid.initialize !== 'function' || typeof mermaid.render !== 'function') {
          throw new Error('mermaid 模块缺少 initialize/render');
        }
        return mermaid as MermaidLike;
      })
      .catch((error: unknown) => {
        modulePromise = null;
        throw new MermaidEngineError('load', error);
      });
  }
  return modulePromise;
}

let renderChain: Promise<unknown> = Promise.resolve();

/** 仅测试用：清空动态加载缓存与串行链，避免测试间共享在途渲染。 */
export function resetMermaidEngineForTests(): void {
  modulePromise = null;
  renderChain = Promise.resolve();
}

/** 把 Mermaid 渲染串行化；前一个失败不能阻断后续任务。 */
export function enqueueMermaidRender<T>(task: () => Promise<T>): Promise<T> {
  const run = renderChain.then(task, task);
  renderChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** 移除 Mermaid 渲染可能遗留的临时节点；重复调用安全。 */
export function cleanupMermaidDom(id: string): void {
  if (typeof document === 'undefined' || !id) return;
  for (const candidate of [id, `d${id}`, `mermaid-${id}`]) {
    try {
      document.getElementById(candidate)?.remove();
    } catch {
      // id 非法或节点已不存在，忽略
    }
  }
  try {
    document.querySelectorAll(`[data-tk-mermaid-temp="${id}"]`).forEach((node) => node.remove());
  } catch {
    // 选择器异常时不阻塞主流程
  }
}

/**
 * 渲染一次 Mermaid。调用方负责超时与取消；本函数只保证串行与错误阶段。
 */
export async function renderMermaid(
  id: string,
  code: string,
  config: Record<string, unknown>,
): Promise<MermaidRenderOutput> {
  return enqueueMermaidRender(async () => {
    const mermaid = await loadMermaid();

    try {
      mermaid.reset?.();
      mermaid.initialize(config);
    } catch (error) {
      throw new MermaidEngineError('render', error);
    }

    if (typeof mermaid.parse === 'function') {
      try {
        await mermaid.parse(code);
      } catch (error) {
        throw new MermaidEngineError('parse', error);
      }
    }

    try {
      return await mermaid.render(id, code);
    } catch (error) {
      throw new MermaidEngineError('render', error);
    }
  });
}

export interface MermaidPrecheckResult {
  ok: boolean;
  code: string;
  reason?: 'empty' | 'too-large';
  message?: string;
}

const MAX_SOURCE_LENGTH = 100_000;

/**
 * 轻量预检：只处理空源码 / 超大源码；语法交给 mermaid.parse。
 * 不在这里枚举 diagram type，避免把 Mermaid 新版本支持的图类型挡在门外。
 */
export function precheckMermaidCode(code: string): MermaidPrecheckResult {
  const normalized = String(code ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n+$/, '');
  if (!normalized.trim()) {
    return { ok: false, code: normalized, reason: 'empty', message: '图表源码为空' };
  }
  if (normalized.length > MAX_SOURCE_LENGTH) {
    return {
      ok: false,
      code: normalized,
      reason: 'too-large',
      message: '图表源码过长，已回退为源码展示',
    };
  }
  return { ok: true, code: normalized };
}

export function errorDetail(error: unknown, maxLength = 180): string | undefined {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : undefined;
  if (!raw) return undefined;
  const firstLine = raw.split('\n')[0]?.trim();
  if (!firstLine) return undefined;
  return firstLine.length > maxLength ? `${firstLine.slice(0, maxLength)}…` : firstLine;
}

/** 给一次渲染加超时；底层 Promise 继续跑，由调用方在 finally 清理临时 DOM。 */
export function withMermaidTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new MermaidTimeoutError()), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** 生成合法且可读的渲染 id；Mermaid 会把它用于临时节点与 SVG id。 */
export function createMermaidRenderId(base: string, sequence: number): string {
  const safeBase = base.replace(/[^a-zA-Z0-9_-]/g, '') || 'mermaid';
  return `tk-mermaid-${safeBase}-${sequence}`;
}
