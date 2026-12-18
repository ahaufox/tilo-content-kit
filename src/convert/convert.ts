/**
 * convert/convert — Markdown ↔ HTML 转换（重依赖入口）
 *
 * 为什么与 /content 分离：本文件在模块顶层创建 TurndownService 并 import marked，
 * 属不可 tree-shake 的副作用。只做判定/清洗的调用方不应被迫加载两个转换器。
 *
 * 依赖方向：convert → content(判定/表格宽度) + legal(公文归一化)，不得反向。
 */
import { marked } from 'marked';
import TurndownService from 'turndown';
import {
  containsDisguisedMarkdown,
  isBlockContent,
  isHtml,
  isMarkdown,
} from '../content/classify';
import { injectTableWidthsToHtml } from '../content/table-html-inject';
import { normalizeLegalMarkdown } from '../legal/normalize';
import { promoteLegalHeadingsInHtml } from '../legal/legal-section-headings';

/**
 * 将块级容器 <div align="X"> / <p align="X"> 的对齐属性下沉到其内部块级子元素
 * （p / h1-h6），转为 style="text-align: X"，并解包容器本身。
 *
 * Tiptap 未注册 div 节点扩展，且 @tiptap/extension-text-align 仅识别
 * style="text-align: ..."，直接传入 <div align="X"> 会导致对齐属性被 unwrap 吞掉。
 * 此函数在进入编辑器前把 align 下沉为内联 style，确保居中/右对齐在编辑态不丢失。
 */
const downcastAlignToInlineStyle = (html: string): string => {
  if (!html) return html;
  return html.replace(
    /<(div|p)\b([^>]*)\balign\s*=\s*["']?\s*(center|right|left|justify)\s*["']?([^>]*)>([\s\S]*?)<\/\1>/gi,
    (_m: string, _tag: string, _before: string, align: string, _after: string, inner: string) => {
      const style = `text-align: ${align}`;
      // 内部已含块级标签：给每个块级子元素注入 style="text-align: ..."
      if (/<(p|h[1-6]|ol|ul|li|blockquote|table)\b/i.test(inner)) {
        return inner.replace(/<(p|h[1-6]|li)\b([^>]*)>/gi, (m: string, t: string, attrs: string) => {
          if (/style\s*=\s*["'][^"']*text-align/i.test(attrs)) {
            return m;
          }
          return `<${t}${attrs} style="${style}">`;
        });
      }
      // 内部为纯文本：按段落拆分，包裹为带对齐样式的 <p>（软换行转 <br>）
      const trimmedInner = inner.trim();
      if (!trimmedInner) return '';
      return trimmedInner
        .split(/\n\s*\n+/)
        .map((p: string) => {
          const lines = p.split('\n').map((l: string) => l || '<br>').join('<br>');
          return `<p style="${style}">${lines}</p>`;
        })
        .join('');
    },
  );
};

const TIGHT_LINE_RE = /^\s*(?:[-*+]|\d+[.、)])\s+|^\s*\|.*\|\s*$|^\s*>/;

/**
 * 对纯单换行分隔（无 `\n\n`）的多行长文本按段落补空行，避免 `marked(breaks: true)` 与纯文本兜底分支将整篇文档塌陷为单段 `<p>...<br>`。
 * 保留 `<= 3` 非空行的短块（例如地址/落款 2~3 行软换行），且保持列表、表格、引用与代码块内部紧凑。
 */
const splitTightParagraphLines = (raw: string): string => {
  const normalized = raw.replace(/\r\n?/g, '\n');
  if (normalized.includes('\n\n') || isHtml(normalized)) return raw;

  const lines = normalized.split('\n');
  if (lines.filter((l) => l.trim()).length < 4) return raw;

  const out: string[] = [];
  let inCodeFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      out.push(line);
      continue;
    }
    if (inCodeFence || !trimmed) {
      if (inCodeFence) out.push(line);
      continue;
    }
    const prev = out[out.length - 1];
    if (prev && !(TIGHT_LINE_RE.test(prev) && TIGHT_LINE_RE.test(trimmed))) {
      out.push('');
    }
    out.push(line);
  }
  return out.join('\n');
};

/**
 * 强制确保内容为合法 HTML 格式（Markdown 自动解析为 HTML）
 */
export const ensureHtml = (content: string): string => {
  if (!content) return '';
  const prepared = splitTightParagraphLines(content);
  // 如果已经是合法且结构完整的 HTML 格式（且不含伪装 Markdown），注入表格列宽后返回
  if (isHtml(prepared)) {
    return promoteLegalHeadingsInHtml(downcastAlignToInlineStyle(injectTableWidthsToHtml(prepared)));
  }
  // 如果是 Markdown 格式（或伪装在简易 HTML 外壳中的 Markdown），使用规范化预处理 + marked 解析
  if (isMarkdown(prepared) || containsDisguisedMarkdown(prepared) || /(?:^|\n)\s*(?:#{1,6}\s+|\||\*\*|[一二三四五六七八九十]+、)/m.test(prepared)) {
    try {
      const normalized = normalizeLegalMarkdown(prepared);
      const parsed = marked.parse(normalized, { gfm: true, breaks: true });
      if (typeof parsed === 'string') {
        // TipTap TableCell: content="block+" 要求每个单元格至少有一个 block 节点
        // 空 <td></td> 会被 ProseMirror schema 验证丢弃，导致缺行缺列
        const fixedHtml = parsed
          .replace(/<td><\/td>/g, '<td><span>​</span></td>')
          .replace(/<th><\/th>/g, '<th><span>​</span></th>');
        return promoteLegalHeadingsInHtml(downcastAlignToInlineStyle(injectTableWidthsToHtml(fixedHtml)));
      }
    } catch (e) {
      console.error('Failed to parse markdown in convert:', e);
    }
  }

  // 否则按 Markdown 段落语义转换：
  //   \n\n = 段落分隔 → </p><p>
  //   \n   = 段内软换行 → <br>
  const paragraphs = prepared.split(/\n\n+/);
  const fallbackHtml = paragraphs
    .map((p) => {
      const lines = p.split('\n');
      return `<p>${lines.map((l) => l || '<br>').join('<br>')}</p>`;
    })
    .join('');
  return promoteLegalHeadingsInHtml(fallbackHtml);
};

/**
 * 将内容转换为行内 HTML 格式（不包裹 <p> 块级标签，避免选区插入时造成意外断行）
 */
export const ensureInlineHtml = (content: string): string => {
  if (!content) return '';
  const trimmed = content.trim();
  if (!trimmed) return '';

  // 如果原本被单个 <p>...</p> 包裹且内部没有其他块级标签，先剥离外层 <p>
  let cleanText = trimmed;
  if (/^\s*<p>([\s\S]*?)<\/p>\s*$/i.test(cleanText)) {
    const inner = cleanText.replace(/^\s*<p>([\s\S]*?)<\/p>\s*$/i, '$1');
    if (!/<\/?(p|div|ul|ol|li|h[1-6]|blockquote|table|pre|hr)[\s\S]*?>/i.test(inner)) {
      cleanText = inner.trim();
    }
  }

  // 使用 marked.parseInline 解析行内 Markdown 语法
  try {
    const parsed = marked.parseInline(cleanText);
    if (typeof parsed === 'string') {
      return parsed;
    }
  } catch (e) {
    console.error('Failed to parse inline markdown in convert:', e);
  }

  return cleanText;
};

/**
 * 为选区替换准备 HTML 内容：
 * - 当 isInline 为 true 且内容不包含块级结构时，返回行内 HTML（避免破坏当前段落导致换行）
 * - 否则返回标准块级 HTML（ensureHtml）
 */
export const ensureSelectionHtml = (content: string, isInline: boolean = false): string => {
  if (!content) return '';
  const trimmed = content.trim();
  if (!trimmed) return '';

  if (isInline && !isBlockContent(trimmed)) {
    return ensureInlineHtml(trimmed);
  }

  return ensureHtml(trimmed);
};

// 初始化并配置全局 Turndown 转换实例
const turndownService = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
});

// 重写 escape：保护公文留白填空横线（连续 2 个及以上的下划线）不被无差别转义为 \_，仅对单个孤立下划线转义以避免触发 Markdown 斜体
turndownService.escape = function (string: string) {
  return string
    .replace(/\\/g, '\\\\')
    .replace(/\*/g, '\\*')
    .replace(/^-/g, '\\-')
    .replace(/^\+ /g, '\\+ ')
    .replace(/^(=+)/g, '\\$1')
    .replace(/^(#{1,6}) /g, '\\$1 ')
    .replace(/`/g, '\\`')
    .replace(/^~~~/g, '\\~~~')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/^>/g, '\\>')
    .replace(/(^|[^_])_(?!_)/g, '$1\\_')
    .replace(/^(\d+)\. /g, '$1\\. ');
};

// 支持标准 Markdown 表格转换规则
turndownService.addRule('table', {
  filter: 'table',
  replacement: function (_content: string, node: any) {
    if (!node || typeof node.querySelectorAll !== 'function') return '\n\n' + _content + '\n\n';
    const rows = Array.from(node.querySelectorAll('tr')) as any[];
    if (rows.length === 0) return '';
    const tableLines = rows.map((row: any, idx: number) => {
      const cells = Array.from(row.children).map((cell: any) =>
        cell.textContent.trim().replace(/\|/g, '\\|')
      );
      const line = `| ${cells.join(' | ')} |`;
      if (idx === 0) {
        const separator = `| ${cells.map(() => '---').join(' | ')} |`;
        return `${line}\n${separator}`;
      }
      return line;
    });
    return '\n\n' + tableLines.join('\n') + '\n\n';
  },
});

// 保留行内文字颜色标注（核对提醒红色高亮）：HTML → Markdown 双轨存取不丢颜色语义，
// 输出形如 <span style="color:red">原文</span>，供 Word 导出解析器映射为红色字体 Run
turndownService.addRule('colorSpan', {
  filter: function (node: HTMLElement) {
    if (!node || node.nodeName.toUpperCase() !== 'SPAN') return false;
    return /color\s*:/i.test((node as HTMLElement).getAttribute('style') || '');
  },
  replacement: function (content: string, node: HTMLElement | any) {
    const style = (node as HTMLElement).getAttribute('style') || '';
    const match = style.match(/color\s*:\s*([^;"']+)/i);
    const color = match ? match[1].trim() : 'red';
    return `<span style="color:${color}">${content}</span>`;
  },
});

// 支持对齐属性的 Markdown 转换规则（转为公文标准的 <div align="..."> 容器）
turndownService.addRule('alignedBlock', {
  filter: function (node: HTMLElement) {
    const nodeName = node.nodeName.toUpperCase();
    if (!['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'DIV'].includes(nodeName)) {
      return false;
    }
    const style = (node as HTMLElement).getAttribute('style') || '';
    const alignAttr = (node as HTMLElement).getAttribute('align') || '';
    return /text-align:\s*(center|right)/i.test(style) || /^(center|right)$/i.test(alignAttr);
  },
  replacement: function (content: string, node: HTMLElement | any) {
    const style = (node as HTMLElement).getAttribute('style') || '';
    const alignAttr = (node as HTMLElement).getAttribute('align') || '';
    let align = 'center';
    if (/text-align:\s*right/i.test(style) || /^right$/i.test(alignAttr)) {
      align = 'right';
    }
    const nodeName = node.nodeName.toUpperCase();
    const cleanContent = content.trim();
    if (!cleanContent) return '';

    if (/^H[1-6]$/.test(nodeName)) {
      const level = parseInt(nodeName.slice(1), 10);
      const hashes = '#'.repeat(level);
      return `\n\n<div align="${align}">\n\n${hashes} ${cleanContent}\n\n</div>\n\n`;
    }

    return `\n\n<div align="${align}">\n\n${cleanContent}\n\n</div>\n\n`;
  },
});

/**
 * 将 HTML 字符串转换为清洗后的标准 Markdown 字符串
 */
export const htmlToMarkdown = (html: string): string => {
  if (!html) return '';
  // 清理 ProseMirror/Tiptap 产生的尾部多余空段落
  const cleaned = html
    .replace(/<p><\/p>$/i, '')
    .replace(/<p><br\s*\/?><\/p>$/i, '');
  const md = turndownService.turndown(cleaned).trim();
  // 合并相邻相同的 <div align="X"> 容器，保持 Markdown 简洁优雅
  const merged = md.replace(
    /<\/div>\s*<div\s+align=["'](center|right)["']>/gi,
    '\n\n',
  );
  return merged;
};
