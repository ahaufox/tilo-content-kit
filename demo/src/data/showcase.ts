/**
 * showcase — 综合演示的「一份会介绍自己的文档」
 *
 * 推流内容不再是一篇业务样例，而是 content-kit 的能力导览：
 * 读者看到的每一个标题、表格、代码块、提示卡、引用和链接，都由 SDK 现场渲染。
 * 同时覆盖：块级自定义标签 think / note、行内引用标签 cite、表格、代码块、
 * 引用块、链接、列表、粗体与主题切换。
 *
 * 所有文案均为演示数据。
 */

export const SHOWCASE_SAMPLE = `<think confidence="0.91" effort="0.8s">
这份文档不是静态页面，而是由 @tilo-ui/content-kit 自己渲染的。
你看到的标题、表格、代码块、提示卡和引用，都会随着 token 到达逐段出现；
左侧是流式前缀，右侧是同一份 Markdown 的静态终稿。
</think>

# 一份会自己写自己的文档

**@tilo-ui/content-kit** 把 AI 输出从 token 流变成可编辑文档。下面这张表既是目录，也是八个入口的职责边界。

<note tone="info" title="你正在看的就是 Demo">
左侧是当前流式前缀，右侧是同一份 Markdown 的静态终稿；两侧共用插件、预处理与主题。滚动到这里会自动开演，也可以暂停、重播、切换暗色。工具栏里的「骨架占位」「关闭默认样式」分别对应 incompleteMarkdown 与 disableDefaultStyles；左栏底部的渲染次数与耗时来自 debug.onMetrics。
</note>

| 入口 | 职责 | 最小 API |
| :-- | --- | --- |
| /markdown | 流式与静态 Markdown | StreamingMarkdown / MarkdownContent |
| /mermaid | Mermaid 图表渲染 | MermaidDiagram |
| /convert | Markdown ⇄ HTML | ensureHtml / htmlToMarkdown |
| /content | 形态判定与清洗 | sanitizeHtml / isMarkdown |
| /legal | 中文公文归一化 | normalizeLegalMarkdown |
| /editor | Tiptap 编辑器 | RichEditor |
| /collab | Yjs 协同与撤销隔离 | createIsolatedUndoManagers |
| /theme | 主题 token 校验 | themeStyle |

## 流式渲染：先补全，再排版

半截链接、未闭合粗体、正在输入中的表格，都不应该让页面抖一下。渲染前的 scanner 会补全尾部语法；也可以切到骨架占位，用三点动画替代半截片段。

\`\`\`tsx
<StreamingMarkdown
  content={accumulated}
  hasNextChunk={busy}
  incompleteMarkdown="complete"
  customTags={['think', 'note', 'cite', 'table-playground']}
  debug={{ onMetrics: console.table }}
/>
\`\`\`

> 未闭合链接只保留标签文本，不暴露半截 URL；等 hasNextChunk 变 false 才是最终态。<cite index="1" source="CHANGELOG">行为变更</cite>

## 表格调整与单元格合并

下面这张表可以直接改：拖动列边把手调整列宽；拖选相邻单元格会高亮，可直接合并，跨行或跨列单元格也可以拆回。表格数据是演示用的费用明细。

<table-playground></table-playground>

## 其余入口，按需引入

- **转换**：ensureHtml 把 Markdown 转成可粘贴的 HTML，htmlToMarkdown 反向回读；
- **清洗**：sanitizeHtml 只保留白名单标签，脚本、iframe 与 on* 事件全部剥离；
- **法律**：normalizeLegalMarkdown 把「一、」「（一）」收成统一层级，不做法律业务可整块跳过；
- **编辑器**：RichEditor 内置工具栏、表格列宽拖拽与 Markdown 回写，合并/拆分由 Tiptap 命令驱动；
- **协同**：createIsolatedUndoManagers 把人机撤销分开，AI 改写可独立回退；
- **主题**：themeStyle 先校验 token 再注入 CSS 变量，换肤不重建样式表。

<note tone="warning" title="边界">
这里只有合成 SSE 与内存 Mock，没有真实模型网关、协同房间或鉴权；能力介绍与代码片段都来自当前仓库。
</note>

完整 API 见 [使用文档](#docs)。需要最小接入，直接看下方[开发接入](#start)。`;

/** 主演示启用的自定义标签白名单 */
export const SHOWCASE_CUSTOM_TAGS = ['think', 'note', 'cite', 'table-playground'] as const;
