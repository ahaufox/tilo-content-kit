/**
 * theme — 把容器上的 `--tk-*` token 映射为 Mermaid themeVariables
 *
 * 取舍：
 * - 统一用 Mermaid 的 `base` 主题 + themeVariables，不切 mermaid 内置
 *   light/dark 主题，避免图表配色脱离内容区 token；
 * - token 缺失（SSR、测试、宿主未注入）时回落到内置亮/暗色板；
 * - Mermaid 没有圆角 token，圆角交给 `.tk-mermaid` 容器样式，SVG 内节点
 *   保留 Mermaid 默认；无法映射的变量不硬造。
 */
import type { MermaidTheme, MermaidThemeConfig, MermaidThemeMode, MermaidThemeVariables } from './types';

type ColorScheme = 'light' | 'dark';

interface TokenValues {
  bg?: string;
  card?: string;
  surfaceLow?: string;
  border?: string;
  tertiary?: string;
  textMain?: string;
  textBody?: string;
  textMuted?: string;
  fontFamily?: string;
  fontSize?: string;
}

const LIGHT_FALLBACK: MermaidThemeVariables = {
  background: '#ffffff',
  primaryColor: '#f6f8fa',
  primaryTextColor: '#1f2328',
  primaryBorderColor: '#d0d7de',
  lineColor: '#0969da',
  secondaryColor: '#f6f8fa',
  tertiaryColor: '#ffffff',
  textColor: '#1f2328',
  mainBkg: '#ffffff',
  nodeBorder: '#d0d7de',
  clusterBkg: '#f6f8fa',
  clusterBorder: '#d0d7de',
  defaultLinkColor: '#0969da',
  titleColor: '#1f2328',
  edgeLabelBackground: '#ffffff',
  actorBkg: '#ffffff',
  actorBorder: '#d0d7de',
  actorTextColor: '#1f2328',
  actorLineColor: '#8c959f',
  signalColor: '#1f2328',
  signalTextColor: '#1f2328',
  labelBoxBkgColor: '#f6f8fa',
  labelBoxBorderColor: '#d0d7de',
  labelTextColor: '#1f2328',
  loopTextColor: '#1f2328',
  noteBkgColor: '#fff8c5',
  noteBorderColor: '#d4a72c',
  noteTextColor: '#1f2328',
  activationBkgColor: '#f6f8fa',
  activationBorderColor: '#0969da',
  sequenceNumberColor: '#ffffff',
  fontFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  fontSize: '14px',
};

const DARK_FALLBACK: MermaidThemeVariables = {
  background: '#0d1117',
  primaryColor: '#161b22',
  primaryTextColor: '#e6edf3',
  primaryBorderColor: '#30363d',
  lineColor: '#58a6ff',
  secondaryColor: '#161b22',
  tertiaryColor: '#0d1117',
  textColor: '#e6edf3',
  mainBkg: '#0d1117',
  nodeBorder: '#30363d',
  clusterBkg: '#161b22',
  clusterBorder: '#30363d',
  defaultLinkColor: '#58a6ff',
  titleColor: '#e6edf3',
  edgeLabelBackground: '#0d1117',
  actorBkg: '#161b22',
  actorBorder: '#30363d',
  actorTextColor: '#e6edf3',
  actorLineColor: '#8b949e',
  signalColor: '#e6edf3',
  signalTextColor: '#e6edf3',
  labelBoxBkgColor: '#161b22',
  labelBoxBorderColor: '#30363d',
  labelTextColor: '#e6edf3',
  loopTextColor: '#e6edf3',
  noteBkgColor: '#3b2300',
  noteBorderColor: '#9e6a03',
  noteTextColor: '#e6edf3',
  activationBkgColor: '#161b22',
  activationBorderColor: '#58a6ff',
  sequenceNumberColor: '#0d1117',
  fontFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  fontSize: '14px',
};

export interface ResolvedMermaidTheme {
  mode: ColorScheme;
  variables: MermaidThemeVariables;
}

/** 把 props 归一为配置对象，避免各处重复判 string/object。 */
export function normalizeMermaidTheme(theme: MermaidTheme | undefined): MermaidThemeConfig {
  if (!theme) return { mode: 'auto' };
  return typeof theme === 'string' ? { mode: theme } : theme;
}

/** 只读 theme 的 mode，用于决定是否安装主题变化监听。 */
export function mermaidThemeMode(theme: MermaidTheme | undefined): MermaidThemeMode {
  return normalizeMermaidTheme(theme).mode ?? 'auto';
}

function isDarkValue(value: string | null | undefined): boolean {
  return !!value && /(^|[\s_-])(dark|night|dim|black)([\s_-]|$)/i.test(value);
}

function detectColorScheme(container: Element | null): ColorScheme {
  if (typeof document === 'undefined') return 'light';

  const dataTheme =
    container?.closest('[data-theme]')?.getAttribute('data-theme') ??
    document.documentElement.getAttribute('data-theme');
  if (isDarkValue(dataTheme)) return 'dark';

  const classNames = [
    document.documentElement.className,
    document.body?.className ?? '',
    container?.closest('.dark, .theme-dark, .tk-dark')?.className ?? '',
  ].join(' ');
  if (isDarkValue(classNames)) return 'dark';

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch {
      // 某些 SSR/测试环境的 matchMedia 是桩，失败时按亮色处理
    }
  }
  return 'light';
}

function readToken(style: CSSStyleDeclaration | null, name: string): string | undefined {
  if (!style) return undefined;
  const value = style.getPropertyValue(name).trim();
  // 未解析的 var(...) 直接传给 Mermaid 不会生效，按缺失处理走兜底
  if (!value || value.startsWith('var(')) return undefined;
  return value;
}

function readTokens(container: Element | null): TokenValues {
  if (!container || typeof window === 'undefined') return {};
  let style: CSSStyleDeclaration | null = null;
  try {
    style = window.getComputedStyle(container);
  } catch {
    return {};
  }
  return {
    bg: readToken(style, '--tk-bg'),
    card: readToken(style, '--tk-card'),
    surfaceLow: readToken(style, '--tk-surface-low'),
    border: readToken(style, '--tk-border'),
    tertiary: readToken(style, '--tk-tertiary'),
    textMain: readToken(style, '--tk-text-main'),
    textBody: readToken(style, '--tk-text-body'),
    textMuted: readToken(style, '--tk-text-muted'),
    fontFamily: readToken(style, '--tk-font-family-body'),
    fontSize: readToken(style, '--tk-font-size-body'),
  };
}

function variablesFromTokens(tokens: TokenValues, base: MermaidThemeVariables): MermaidThemeVariables {
  return {
    ...base,
    ...(tokens.bg ? { background: tokens.bg, edgeLabelBackground: tokens.bg } : {}),
    ...(tokens.card
      ? { primaryColor: tokens.card, mainBkg: tokens.card, actorBkg: tokens.card }
      : {}),
    ...(tokens.surfaceLow
      ? {
          secondaryColor: tokens.surfaceLow,
          clusterBkg: tokens.surfaceLow,
          labelBoxBkgColor: tokens.surfaceLow,
          activationBkgColor: tokens.surfaceLow,
        }
      : {}),
    ...(tokens.border
      ? {
          primaryBorderColor: tokens.border,
          nodeBorder: tokens.border,
          clusterBorder: tokens.border,
          actorBorder: tokens.border,
          labelBoxBorderColor: tokens.border,
        }
      : {}),
    ...(tokens.tertiary
      ? {
          lineColor: tokens.tertiary,
          defaultLinkColor: tokens.tertiary,
          activationBorderColor: tokens.tertiary,
        }
      : {}),
    ...(tokens.textMain
      ? {
          primaryTextColor: tokens.textMain,
          textColor: tokens.textMain,
          titleColor: tokens.textMain,
          actorTextColor: tokens.textMain,
          signalColor: tokens.textMain,
          signalTextColor: tokens.textMain,
          labelTextColor: tokens.textMain,
          loopTextColor: tokens.textMain,
          noteTextColor: tokens.textMain,
        }
      : {}),
    ...(tokens.textMuted ? { actorLineColor: tokens.textMuted } : {}),
    ...(tokens.fontFamily ? { fontFamily: tokens.fontFamily } : {}),
    ...(tokens.fontSize ? { fontSize: tokens.fontSize } : {}),
  };
}

/**
 * 解析最终 themeVariables。
 *
 * - `auto`：容器 token 优先，缺失项用当前亮/暗兜底补齐；
 * - `light` / `dark`：使用对应兜底色板，仅字体与字号跟容器；
 * - 显式 `variables`：最后覆盖，宿主可只改一个颜色。
 */
export function resolveMermaidTheme(
  container: Element | null,
  theme: MermaidTheme | undefined,
): ResolvedMermaidTheme {
  const config = normalizeMermaidTheme(theme);
  const requested = config.mode ?? 'auto';
  const mode = requested === 'auto' ? detectColorScheme(container) : requested;
  const tokens = readTokens(container);
  const base = mode === 'dark' ? DARK_FALLBACK : LIGHT_FALLBACK;
  const derived =
    requested === 'auto'
      ? variablesFromTokens(tokens, base)
      : {
          ...base,
          ...(tokens.fontFamily ? { fontFamily: tokens.fontFamily } : {}),
          ...(tokens.fontSize ? { fontSize: tokens.fontSize } : {}),
        };

  return {
    mode,
    variables: {
      ...derived,
      ...(config.variables ?? {}),
    },
  };
}

/** 供测试与宿主调试：拿到内置色板（不读 DOM）。 */
export function mermaidFallbackVariables(mode: ColorScheme): MermaidThemeVariables {
  return { ...(mode === 'dark' ? DARK_FALLBACK : LIGHT_FALLBACK) };
}
