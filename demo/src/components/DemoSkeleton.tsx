/**
 * DemoSkeleton — 主演示的骨架占位组件
 *
 * 只在「骨架占位」开关打开时使用；映射到所有 IncompleteKind，
 * 用一个三点的脉动占位替代未闭合片段，避免半截语法直接可见。
 */
import type { IncompleteComponentProps, IncompleteMarkdownComponentMap } from '@tilo-ui/content-kit/markdown';

function Shimmer({ kind }: IncompleteComponentProps) {
  return (
    <span className="demo-skeleton" data-kind={kind} aria-label="生成中">
      <span />
      <span />
      <span />
    </span>
  );
}

export const SHOWCASE_SKELETONS: IncompleteMarkdownComponentMap = {
  bold: Shimmer,
  italic: Shimmer,
  strike: Shimmer,
  inlineCode: Shimmer,
  link: Shimmer,
  image: Shimmer,
  table: Shimmer,
  codeFence: Shimmer,
  customTag: Shimmer,
};
