/**
 * remark-custom-tags — 白名单自定义标签 → mdast customTag
 *
 * 只在宿主显式传入 `customTags` 时装配。处理范围：
 *   1. 行内 `<tag attr="v">…</tag>`：保留在段落内，经 handler 输出为
 *      `span[data-tk-tag][data-tk-attrs]`；
 *   2. 独占段落的标签 / 块级 HTML 节点：提升到段落父级，输出为
 *      `div[data-tk-tag][data-tk-attrs]`，避免 `div` 嵌 `p`；
 *   3. 非白名单标签不进入 AST，保持 react-markdown 的纯文本转义现状。
 *   4. 块级 HTML 节点内文在 mdast 中已是单个 `html` 节点，无法二次解析 Markdown，
 *      按 text + break 呈现；行内标签内文保留原有 mdast（粗体 / 链接等）。
 *
 * 安全边界：只接受白名单标签名；属性仅保留字符串键值（布尔属性值为空串），
 * 丢弃 `on*` 事件属性、`style` / `srcdoc` / `srcset`，以及 `javascript:` /
 * `vbscript:` / `data:` 等危险 URL scheme；限制属性数量与值长度；属性以 JSON 字符串写入
 * `data-tk-attrs`，由宿主组件解释，不直接展开到 DOM。
 */
interface MutableNode {
  type: string;
  value?: string;
  children?: MutableNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
  position?: {
    start?: { line?: number; column?: number; offset?: number };
    end?: { line?: number; column?: number; offset?: number };
  };
}

export interface RemarkCustomTagOptions {
  /** 白名单标签名（大小写不敏感）。 */
  customTags: readonly string[];
}

interface ParsedOpenTag {
  name: string;
  attributes: Record<string, string>;
  selfClosing: boolean;
}

interface ParsedBlockPair {
  name: string;
  attributes: Record<string, string>;
  inner: string;
}

interface CustomTagHastElement {
  type: 'element';
  tagName: string;
  properties: Record<string, unknown>;
  children: unknown[];
}

const OPEN_TAG_RE = /^<([A-Za-z][A-Za-z0-9-]*)((?:\s+[^<>]*)?)\s*(\/?)>/;
const CLOSE_TAG_RE = /^<\/([A-Za-z][A-Za-z0-9-]*)\s*>/;
const BLOCK_PAIR_RE = /^<([A-Za-z][A-Za-z0-9-]*)((?:\s+[^<>]*)?)\s*>([\s\S]*?)<\/\1\s*>/i;
const ATTR_RE =
  /([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const MAX_ATTRIBUTES = 32;
const MAX_ATTRIBUTE_VALUE_LENGTH = 1024;
const BLOCKED_ATTRIBUTES = new Set(['style', 'srcdoc', 'srcset']);
const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'xlink:href',
  'action',
  'formaction',
  'poster',
  'cite',
  'background',
]);

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);?/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n');
}

function isSafeUrl(value: string): boolean {
  const normalized = decodeEntities(value)
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .toLowerCase();
  return !/^(?:javascript|vbscript|data):/.test(normalized);
}

function normalizeName(name: string): string {
  return name.toLowerCase();
}

function parseAttributes(raw: string | undefined): Record<string, string> {
  const attributes: Record<string, string> = {};
  if (!raw) return attributes;
  ATTR_RE.lastIndex = 0;
  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR_RE.exec(raw)) !== null) {
    const name = match[1];
    const lower = name.toLowerCase();
    const rawValue = match[3] ?? match[4] ?? match[5] ?? '';
    // 事件属性、样式与可执行 URL 一律丢弃；宿主即使直接展开 attributes 也不会触发脚本。
    if (/^on/i.test(lower) || BLOCKED_ATTRIBUTES.has(lower)) continue;
    if (URL_ATTRIBUTES.has(lower) && !isSafeUrl(rawValue)) continue;
    if (count >= MAX_ATTRIBUTES) break;
    attributes[name] = rawValue.slice(0, MAX_ATTRIBUTE_VALUE_LENGTH);
    count += 1;
  }
  return attributes;
}

/** 解析完整开标签（`<tag a="b">` / `<tag/>`），失败返回 null。 */
function parseOpenTag(value: string): ParsedOpenTag | null {
  const trimmed = value.trim();
  const match = OPEN_TAG_RE.exec(trimmed);
  if (!match || match[0] !== trimmed) return null;
  return {
    name: normalizeName(match[1]),
    attributes: parseAttributes(match[2]),
    selfClosing: match[3] === '/',
  };
}

/** 解析闭标签（`</tag>`），失败返回 null。 */
function parseCloseTag(value: string): string | null {
  const trimmed = value.trim();
  const match = CLOSE_TAG_RE.exec(trimmed);
  if (!match || match[0] !== trimmed) return null;
  return normalizeName(match[1]);
}

/** 解析「一个 HTML 节点里同时包含开闭标签」的块级形态。 */
function parseBlockPair(value: string): ParsedBlockPair | null {
  const trimmed = value.trim();
  const match = BLOCK_PAIR_RE.exec(trimmed);
  if (!match || match[0] !== trimmed) return null;
  return {
    name: normalizeName(match[1]),
    attributes: parseAttributes(match[2]),
    inner: match[3],
  };
}

function createCustomTag(
  name: string,
  attributes: Record<string, string>,
  children: MutableNode[],
  block: boolean,
  position?: MutableNode['position']
): MutableNode {
  return {
    type: 'customTag',
    data: {
      hName: block ? 'div' : 'span',
      hProperties: {
        'data-tk-tag': name,
        'data-tk-attrs': JSON.stringify(attributes),
      },
    },
    children,
    position,
  };
}

/** 把块级标签内文按行转成 text + break，至少保留换行视觉。 */
function blockChildrenFromText(raw: string): MutableNode[] {
  const inner = raw.replace(/^\n+/, '').replace(/\n+$/, '');
  if (!inner) return [];
  const children: MutableNode[] = [];
  inner.split('\n').forEach((line, index) => {
    if (index > 0) children.push({ type: 'break' });
    if (line) children.push({ type: 'text', value: line });
  });
  return children;
}

function findClosingInSiblings(
  siblings: MutableNode[],
  from: number,
  name: string
): number {
  let depth = 0;
  for (let index = from + 1; index < siblings.length; index += 1) {
    const sibling = siblings[index];
    if (sibling.type !== 'html' || !sibling.value) continue;
    const open = parseOpenTag(sibling.value);
    if (open && open.name === name && !open.selfClosing) {
      depth += 1;
      continue;
    }
    if (parseCloseTag(sibling.value) === name) {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return -1;
}

/** 处理行内子节点：把白名单标签包成 inline customTag（span）。 */
function transformInlineChildren(
  children: MutableNode[],
  whitelist: ReadonlySet<string>
): MutableNode[] {
  const result: MutableNode[] = [];
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type === 'html' && child.value) {
      const open = parseOpenTag(child.value);
      if (open && !open.selfClosing && whitelist.has(open.name)) {
        const closeIndex = findClosingInSiblings(children, index, open.name);
        if (closeIndex !== -1) {
          const inner = transformInlineChildren(
            children.slice(index + 1, closeIndex),
            whitelist
          );
          result.push(
            createCustomTag(open.name, open.attributes, inner, false, {
              start: child.position?.start,
              end: children[closeIndex].position?.end,
            })
          );
          index = closeIndex;
          continue;
        }
      }
      result.push(child);
      continue;
    }
    if (child.children?.length) {
      child.children = transformInlineChildren(child.children, whitelist);
    }
    result.push(child);
  }
  return result;
}

/** 处理段落：整段只含白名单标签时提升为块级，其余保持行内。 */
function transformParagraph(
  paragraph: MutableNode,
  whitelist: ReadonlySet<string>
): MutableNode[] {
  const next = transformInlineChildren(paragraph.children ?? [], whitelist);
  const meaningful = next.filter(
    (node) => !(node.type === 'text' && !(node.value ?? '').trim())
  );
  if (meaningful.length && meaningful.every((node) => node.type === 'customTag')) {
    for (const node of meaningful) {
      if (node.data) node.data.hName = 'div';
    }
    return meaningful;
  }
  paragraph.children = next;
  return [paragraph];
}

/** 这些节点的 children 属于行内序列，不能把标签提升成块级。 */
const INLINE_CONTAINERS = new Set([
  'heading',
  'tableCell',
  'emphasis',
  'strong',
  'delete',
  'link',
  'linkReference',
]);

/** 处理块级子节点：块级 HTML 标签提升为 customTag，段落按需拆分。 */
function transformBlockChildren(
  children: MutableNode[],
  whitelist: ReadonlySet<string>
): MutableNode[] {
  const result: MutableNode[] = [];
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type === 'html' && child.value) {
      const pair = parseBlockPair(child.value);
      if (pair && whitelist.has(pair.name)) {
        result.push(
          createCustomTag(
            pair.name,
            pair.attributes,
            blockChildrenFromText(pair.inner),
            true,
            child.position
          )
        );
        continue;
      }
      const open = parseOpenTag(child.value);
      if (open && !open.selfClosing && whitelist.has(open.name)) {
        const closeIndex = findClosingInSiblings(children, index, open.name);
        if (closeIndex !== -1) {
          const inner = transformBlockChildren(
            children.slice(index + 1, closeIndex),
            whitelist
          );
          result.push(
            createCustomTag(open.name, open.attributes, inner, true, {
              start: child.position?.start,
              end: children[closeIndex].position?.end,
            })
          );
          index = closeIndex;
          continue;
        }
      }
      result.push(child);
      continue;
    }
    if (child.type === 'paragraph') {
      result.push(...transformParagraph(child, whitelist));
      continue;
    }
    if (child.children?.length) {
      child.children = INLINE_CONTAINERS.has(child.type)
        ? transformInlineChildren(child.children, whitelist)
        : transformBlockChildren(child.children, whitelist);
    }
    result.push(child);
  }
  return result;
}

/**
 * 构造 remark 插件：把白名单 `<tag>…</tag>` 转成 `customTag` 节点。
 *
 * @param options 白名单标签列表
 * @returns 可直接放入 `remarkPlugins` 数组的 remark 插件
 */
export function remarkCustomTags(options: RemarkCustomTagOptions) {
  const whitelist = new Set(
    options.customTags.filter((tag) => typeof tag === 'string' && tag.trim()).map(normalizeName)
  );
  return (tree: unknown): void => {
    if (!tree || typeof tree !== 'object') return;
    const root = tree as MutableNode;
    if (!root.children?.length || !whitelist.size) return;
    root.children = transformBlockChildren(root.children, whitelist);
  };
}

/**
 * remark-rehype handler：`customTag` → `hName` 指定的元素（块级 div / 行内 span）。
 *
 * 属性已在插件阶段净化并以 JSON 字符串写入 `data-tk-attrs`，这里只做转交。
 */
export function customTagHandler(
  state: { all: (node: unknown) => unknown[] },
  node: { data?: { hName?: unknown; hProperties?: unknown } }
): CustomTagHastElement {
  const hName = typeof node.data?.hName === 'string' ? node.data.hName : 'div';
  const hProperties =
    node.data?.hProperties && typeof node.data.hProperties === 'object'
      ? (node.data.hProperties as Record<string, unknown>)
      : {};
  return {
    type: 'element',
    tagName: hName,
    properties: hProperties,
    children: state.all(node),
  };
}
