/**
 * 各能力入口的最小参考代码片段（对齐 demo 的 data/snippets）
 *
 * 与 docs 站各 Demo 一一对应，挂在每张演示卡底部的「代码参考」折叠区，
 * 供「核对某一项能力时，打开即看、下方即是参考代码」。
 * 注意：模板字符串内容紧跟反引号、且结尾紧贴闭合反引号，避免首尾出现空行。
 */
/** 包管理器安装命令：Tab 顺序即展示顺序，默认第一项 */
export const PACKAGE_MANAGERS = ['pnpm', 'npm', 'yarn'] as const;

export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

const PKG = '@tilo-ui/content-kit';

/** 同一份包名版本，按包管理器给出等价安装命令（StartSection 的 InstallTabs 消费） */
export const INSTALL_SNIPPETS: Record<PackageManager, string> = {
  pnpm: `pnpm add ${PKG}`,
  npm: `npm install ${PKG}`,
  yarn: `yarn add ${PKG}`,
};

export const SNIPPETS = {
  start: `import { useState, useEffect } from 'react';
import { StreamingMarkdown } from '@tilo-ui/content-kit/markdown';
import '@tilo-ui/content-kit/styles.css';

function AgentReply({ body }: { body: ReadableStream<Uint8Array> }) {
  const [text, setText] = useState('');
  const [streaming, setStreaming] = useState(true);
  useEffect(() => {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let acc = '';
    (async () => {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          setStreaming(false);
          break;
        }
        acc += decoder.decode(value, { stream: true });
        setText(acc);
      }
    })();
    return () => reader.cancel();
  }, [body]);
  return <StreamingMarkdown content={text} hasNextChunk={streaming} />;
}`,

  stream: `import { StreamingMarkdown } from '@tilo-ui/content-kit/markdown';

<StreamingMarkdown content={accumulated} hasNextChunk={busy} />`,
  markdown: `import { MarkdownContent } from '@tilo-ui/content-kit/markdown';
import '@tilo-ui/content-kit/styles.css';

<MarkdownContent content={source} />`,
  mermaid: `import { MarkdownContent, defaultMarkdownComponents } from '@tilo-ui/content-kit/markdown';
import { MermaidDiagram } from '@tilo-ui/content-kit/mermaid';

const components = {
  ...defaultMarkdownComponents,
  code: ({ className, children, ...props }) =>
    className?.includes('language-mermaid') ? (
      <MermaidDiagram
        code={String(children ?? '').replace(/\\n$/, '')}
        hasNextChunk={streaming}
      />
    ) : (
      <code className={className} {...props}>{children}</code>
    ),
};

<MarkdownContent content={source} components={components} />`,
  convert: `import { ensureHtml, htmlToMarkdown } from '@tilo-ui/content-kit/convert';

const html = ensureHtml(markdown);
const md = htmlToMarkdown(html);`,
  content: `import {
  sanitizeHtml,
  isMarkdown,
  isHtml,
  calculateTableColumnWidths,
  injectTableWidthsToHtml,
} from '@tilo-ui/content-kit/content';

const clean = sanitizeHtml(dirty);          // 白名单剥离 script / iframe / 事件属性
const widths = calculateTableColumnWidths(rows);
const html = injectTableWidthsToHtml(tableHtml);`,
  legal: `import {
  normalizeLegalMarkdown,
  stripLeadingDocumentTitle,
  boldLegalSectionHeadings,
} from '@tilo-ui/content-kit/legal';

const next = normalizeLegalMarkdown(source);`,
  theme: `import { applyProfile, profileFromDocumentTemplate } from '@tilo-ui/content-kit/theme';

const profile = profileFromDocumentTemplate(settings);
const { style, applied, rejected } = applyProfile(profile);`,
  editor: `import { RichEditor, EditorToolbar, TableBubbleMenu } from '@tilo-ui/content-kit/editor';

// 开箱即用的受控编辑器（自带 EditorToolbar、TableBubbleMenu、文字颜色标红与表格持久化）
<RichEditor
  value={markdown}
  onChange={setMarkdown}
  placeholder="在此输入或编辑内容..."
  showTableBubbleMenu={true} // 表格浮动上下文菜单开关（默认 true，传 false 关闭）
  heightMode="auto"          // 高度模式：'auto' | 'full' | 'fixed'
/>`,
  collab: `import { computeMembers, tiloAwarenessAdapter } from '@tilo-ui/content-kit/collab';

// 连接与鉴权由宿主注入；本演示使用内存 Mock provider。
const view = computeMembers(provider, tiloAwarenessAdapter);`,
} as const;
