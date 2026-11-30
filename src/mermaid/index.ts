/**
 * /mermaid 子入口
 *
 * 只导出独立图表组件与契约类型；不 re-export `/markdown`，避免宿主
 * 仅需要图表时被 Markdown 渲染链拖入。mermaid 本体在运行时动态加载，
 * 未安装/未使用本入口的主包不受影响。
 */
export { MermaidDiagram } from './MermaidDiagram';
export { default } from './MermaidDiagram';
export { CONTENT_KIT_VERSION } from '../version';
export type {
  MermaidDiagramProps,
  MermaidErrorFallbackProps,
  MermaidErrorReason,
  MermaidRenderError,
  MermaidTheme,
  MermaidThemeConfig,
  MermaidThemeMode,
  MermaidThemeVariables,
} from './types';
