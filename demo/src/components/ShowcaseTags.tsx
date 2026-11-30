/**
 * ShowcaseTags — 主演示的自定义标签组件
 *
 * 四个组件分别演示块级容器、提示卡、行内引用与可交互表格：
 *   - think：块级推理面板，读取 confidence / effort 属性；
 *   - note：块级提示卡，按 tone 切换配色；
 *   - cite：行内引用徽标，读取 index / source 属性；
 *   - table-playground：内嵌 Tiptap 表格，支持拖列宽与合并/拆分单元格。
 */
import type { CustomTagProps } from '@tilo-ui/content-kit/markdown';
import { TablePlayground } from './TablePlayground';

function confidenceLabel(value: string | undefined): string | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) return null;
  return `${Math.round(parsed * 100)}%`;
}

function ThinkTag({ attributes, children }: CustomTagProps) {
  const confidence = confidenceLabel(attributes.confidence);
  return (
    <div className="demo-think" data-testid="tag-think">
      <div className="demo-think-head">
        <span className="demo-think-dot" aria-hidden="true" />
        <span>推理过程</span>
        {confidence ? <span className="demo-think-meta">置信度 {confidence}</span> : null}
        {attributes.effort ? <span className="demo-think-meta">{attributes.effort}</span> : null}
      </div>
      <div className="demo-think-body">{children}</div>
    </div>
  );
}

function NoteTag({ attributes, children }: CustomTagProps) {
  const tone = attributes.tone === 'warning' ? 'warning' : 'info';
  return (
    <div className={`demo-tag-note demo-tag-note--${tone}`} data-testid="tag-note">
      {attributes.title ? <div className="demo-tag-note-title">{attributes.title}</div> : null}
      <div className="demo-tag-note-body">{children}</div>
    </div>
  );
}

function CiteTag({ attributes, children }: CustomTagProps) {
  return (
    <span className="demo-cite" title={attributes.source} data-testid="tag-cite">
      {children}
      {attributes.index ? <sup>{attributes.index}</sup> : null}
    </span>
  );
}

/** 主演示注册的自定义标签组件表 */
export const SHOWCASE_TAG_COMPONENTS = {
  think: ThinkTag,
  note: NoteTag,
  cite: CiteTag,
  'table-playground': TablePlayground,
};
