/**
 * 法定文书段落大标题加粗与居中归一化（CNB #562 / #564 / Bug 1000074）
 *
 * 与后端 `tilo_export.docx_parse_helpers` 保持同源：
 * 「诉讼请求」「事实与理由」「答辩请求」「仲裁请求」等独立成行时统一加粗居中；
 * 已带 Markdown 标题或粗体标记的行保持原样，避免重复包裹。
 */

/** 法定文书段落大标题白名单（与 tilo_export.docx_parse_helpers.LEGAL_SECTION_SUBHEADING_LABELS 对齐） */
export const LEGAL_SECTION_HEADING_LABELS = [
  '诉讼请求',
  '答辩请求',
  '反诉请求',
  '仲裁请求',
  '上诉请求',
  '再审请求',
  '执行请求',
  '保全请求',
  '申请请求',
  '复议请求',
  '异议请求',
  '请求事项',
  '申请事项',
  '异议事项',
  '事实与理由',
  '事实和理由',
  '事实及理由',
  '事实与经过',
  '抗辩理由',
  '上诉理由',
  '再审理由',
  '异议理由',
  '申请理由',
  '复议理由',
  '执行依据与理由',
  '查明事实',
  '经审理查明',
  '本院认为',
  '仲裁庭意见',
] as const;

const LEGAL_SECTION_LABEL_GROUP = `(?:${LEGAL_SECTION_HEADING_LABELS.join('|')}|理(?:\\s|\\u3000)*由)`;

/** 单行裸小标题：匹配标题文字与可选冒号，不含任何 Markdown 标记 */
const SECTION_HEADING_LINE = new RegExp(`^(${LEGAL_SECTION_LABEL_GROUP})([：:])?[^\\S\\n]*$`);

/** 独立成行的裸小标题（兼容有/无冒号，保留行首缩进与行尾水平空白） */
const SECTION_HEADING_WITH_LINE = new RegExp(
  `(^|\\n)(?![\\t ]*#)(?![\\t ]*\\*\\*)([^\\S\\n]*)(${LEGAL_SECTION_LABEL_GROUP})([：:]?)([^\\S\\n]*)(?=\\n|$)`,
  'g',
);

/** 剥离行内 HTML 标签与首尾 Markdown 修饰符，用于统一判定段落大标题 */
const INLINE_TAG_STRIP_RE = /<\/?(?:strong|b|em|i|u|span|p|div)\b[^>]*>/gi;

/** 法定文书主标题后缀白名单（与后端 docx_export_pipeline / doc_contract 对齐） */
const STATUTORY_DOC_TITLE_RE =
  /^(?!原告|被告|第三人|申请人|被申请人|上诉人|被上诉人|委托(?:诉讼)?代理人|法定代表人|负责人)[^：:，。！？；\r\n]{2,30}(?:起诉状|上诉状|答辩状|反诉状|再审申请书|申诉书|申请书|代理词|辩护词|质证意见|法律意见书|律师函|催告函|授权委托书|调解协议|和解协议|起诉书|公诉词|抗诉书|裁定书|判决书|决定书|通知书|证据目录(?:清单)?|证据清单)(?:[（(][^）)]{1,16}[）)])?(?:草稿)?$/;

/**
 * 判断单行文本（可含 Markdown 前后缀或行内标签）是否为独立成行的法定段落大标题。
 */
export function isLegalSectionSubheading(line: string): boolean {
  if (!line || typeof line !== 'string') return false;
  const clean = line
    .replace(INLINE_TAG_STRIP_RE, '')
    .replace(/^[#>*\-\s]+|[#>*\-\s]+$/g, '')
    .trim();
  return SECTION_HEADING_LINE.test(clean);
}

/**
 * 将 Markdown 中独立成行的裸小标题规范化为粗体标记。
 */
export function boldLegalSectionHeadings(markdown: string): string {
  if (!markdown) return '';
  return markdown.replace(
    SECTION_HEADING_WITH_LINE,
    (
      _match: string,
      prefix: string,
      indent: string,
      label: string,
      colon: string,
      trailing: string,
    ) => `${prefix}${indent}**${label}${colon}**${trailing}`,
  );
}

/**
 * 将单行裸小标题直接转换为 `<strong>` HTML。
 * 供不经过 Markdown 预处理的渲染路径（如共享文档预览）复用，无匹配时返回 null。
 */
export function legalSectionHeadingHtml(text: string): string | null {
  const match = SECTION_HEADING_LINE.exec(text.trim());
  return match ? `<strong>${match[1]}${match[2] || ''}</strong>` : null;
}

function injectCenterAlignAttr(attrs: string): string {
  if (/\btext-align\s*:/i.test(attrs) || /\balign\s*=/i.test(attrs)) {
    return attrs;
  }
  if (/\bstyle\s*=\s*"([^"]*)"/i.test(attrs)) {
    return attrs.replace(/\bstyle\s*=\s*"([^"]*)"/i, (_m, existing: string) => {
      const trimmed = existing.trim().replace(/;+$/, '');
      return `style="${trimmed ? `${trimmed}; ` : ''}text-align: center"`;
    });
  }
  if (/\bstyle\s*=\s*'([^']*)'/i.test(attrs)) {
    return attrs.replace(/\bstyle\s*=\s*'([^']*)'/i, (_m, existing: string) => {
      const trimmed = existing.trim().replace(/;+$/, '');
      return `style="${trimmed ? `${trimmed}; ` : ''}text-align: center"`;
    });
  }
  return `${attrs} style="text-align: center"`;
}

function promoteLeadingDocTitleInHtml(html: string): string {
  if (!html || /<h1\b/i.test(html)) return html;
  const leadingParaMatch = html.match(/^\s*<p\b([^>]*)>([\s\S]*?)<\/p>/i);
  if (!leadingParaMatch) return html;

  const [fullMatch, _attrs, inner] = leadingParaMatch;
  if (/<(?:br|div|p|ul|ol|table|blockquote|pre|h[1-6])\b/i.test(inner)) {
    return html;
  }
  const plainText = inner.replace(/<[^>]+>/g, '').trim();
  if (!STATUTORY_DOC_TITLE_RE.test(plainText)) {
    return html;
  }
  const cleanedInner = inner.replace(/<\/?(?:strong|b)\b[^>]*>/gi, '').trim();
  if (!cleanedInner) return html;
  return `<h1>${cleanedInner}</h1>` + html.slice(fullMatch.length);
}

function transformTopLevelSectionHeadings(chunk: string): string {
  return chunk.replace(
    /<(p|h[2-6])\b([^>]*)>([\s\S]*?)<\/\1>/gi,
    (fullMatch: string, rawTag: string, attrs: string, inner: string) => {
      if (/<(?:br|div|p|ul|ol|table|blockquote|pre|h[1-6])\b/i.test(inner)) {
        return fullMatch;
      }
      const plainText = inner.replace(/<[^>]+>/g, '').trim();
      if (!plainText || plainText.length > 24 || !isLegalSectionSubheading(plainText)) {
        return fullMatch;
      }
      const tag = rawTag.toLowerCase();
      const nextAttrs = injectCenterAlignAttr(attrs);
      if (tag === 'p') {
        const hasBold = /^\s*<(?:strong|b)\b[^>]*>[\s\S]*<\/(?:strong|b)>\s*$/i.test(inner);
        const boldInner = hasBold ? inner : `<strong>${inner.trim()}</strong>`;
        return `<p${nextAttrs}>${boldInner}</p>`;
      }
      return `<${tag}${nextAttrs}>${inner}</${tag}>`;
    },
  );
}

const CONTAINER_TAG_RE = /<(\/?)(table|blockquote|ul|ol)\b[^>]*>/gi;

/**
 * 在 HTML 渲染前统一对齐法定文书主标题与一级结构大标题：
 * - 首段为法定文书标题且全文无 `<h1>` 时升格为 `<h1>`（居中加粗二号字）；
 * - 独立成行的法定段落大标题（`诉讼请求`、`事实与理由` 等，兼容有/无冒号与 `<h2>`）统一居中加粗。
 */
export function promoteLegalHeadingsInHtml(html: string): string {
  if (!html) return '';
  const withTitle = promoteLeadingDocTitleInHtml(html);

  CONTAINER_TAG_RE.lastIndex = 0;
  let depth = 0;
  let cursor = 0;
  const parts: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = CONTAINER_TAG_RE.exec(withTitle)) !== null) {
    if (depth === 0 && match.index > cursor) {
      parts.push(transformTopLevelSectionHeadings(withTitle.slice(cursor, match.index)));
    } else if (match.index > cursor) {
      parts.push(withTitle.slice(cursor, match.index));
    }
    const isClose = match[1] === '/';
    depth = isClose ? Math.max(0, depth - 1) : depth + 1;
    parts.push(match[0]);
    cursor = match.index + match[0].length;
  }

  if (cursor < withTitle.length) {
    const tail = withTitle.slice(cursor);
    parts.push(depth === 0 ? transformTopLevelSectionHeadings(tail) : tail);
  }

  return parts.join('');
}
