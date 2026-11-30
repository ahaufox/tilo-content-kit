/**
 * DemoSection — 在线交互式综合演示（/markdown 入口）
 *
 * 只保留一篇「会介绍自己的文档」：推流内容就是 content-kit 的能力导览，
 * 在同一屏里同时展示块级/行内自定义标签、表格、代码块、引用块、链接，
 * 以及流式补全、骨架占位、默认样式开关、主题与指标。
 * 左侧 StreamingMarkdown 只持有当前已推流前缀，右侧 MarkdownContent 是同一份
 * 完整终稿；两侧共用 customTags / customTagComponents / 样式开关。
 *
 * 不再按业务场景拆 Tab，也不再在 Demo 下方逐项介绍能力：内容本身就是介绍。
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { themeStyle } from '@tilo-ui/content-kit/theme';
import { tokenizeForDemo } from './sample';
import { SHOWCASE_CUSTOM_TAGS, SHOWCASE_SAMPLE } from './data/showcase';
import DemoCard from './components/DemoCard';
import { StreamingPreview } from './components/StreamingPreview';
import { SHOWCASE_TAG_COMPONENTS } from './components/ShowcaseTags';
import { SHOWCASE_SKELETONS } from './components/DemoSkeleton';

const SPEED_OPTIONS = [
  { label: '慢速', value: 60 },
  { label: '常速', value: 30 },
  { label: '极速', value: 12 },
] as const;

/** 暗色主题 token 集（key 为 THEME_TOKENS 白名单键，即去掉 --tk- 前缀） */
const DARK_TOKENS = {
  'text-main': '#e5e7eb',
  'text-body': '#cbd5e1',
  'text-muted': '#94a3b8',
  bg: '#0f172a',
  card: '#1e293b',
  border: '#334155',
  tertiary: '#60a5fa',
  'surface-low': '#1b2540',
  'table-border': '#334155',
} as const;

const CUSTOM_TAGS = [...SHOWCASE_CUSTOM_TAGS];

export function DemoSection() {
  const chunks = useMemo(() => tokenizeForDemo(SHOWCASE_SAMPLE), []);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(SPEED_OPTIONS[1].value);
  const [emitted, setEmitted] = useState(0);
  const [dark, setDark] = useState(false);
  const [placeholder, setPlaceholder] = useState(false);
  const [disableStyles, setDisableStyles] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const autoStartedRef = useRef(false);

  const done = emitted >= chunks.length;
  const isStreaming = playing && !done;
  const hasNextChunk = emitted < chunks.length;
  const text = useMemo(() => chunks.slice(0, emitted).join(''), [chunks, emitted]);

  // 流式推进：playing 且未播完时按 speed 节奏逐片追加；播完自动清定时器
  useEffect(() => {
    if (!playing || done) return;
    const timer = window.setInterval(() => {
      setEmitted((prev) => Math.min(prev + 1, chunks.length));
    }, speed);
    return () => window.clearInterval(timer);
  }, [playing, done, speed, chunks.length]);

  // 滚动到演示区时自动开演一次，避免首屏空白；用户手动开始 / 暂停不受影响。
  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (autoStartedRef.current || !entries.some((entry) => entry.isIntersecting)) return;
        autoStartedRef.current = true;
        setPlaying(true);
        observer.disconnect();
      },
      { threshold: 0.2, rootMargin: '0px 0px -10% 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const onPlayClick = () => {
    if (done) {
      setEmitted(0);
      setPlaying(true);
      return;
    }
    setPlaying((prev) => !prev);
  };

  const onReset = () => {
    setPlaying(false);
    setEmitted(0);
  };

  // 亮色不注入 token（回落到 styles.css 内置兜底）；暗色注入 DARK_TOKENS。
  // token 缺省声明位于 styles.css 的 :root, :host，包裹层注入的 --tk-* 按
  // 继承直达 .tk-content，无需再提供去前缀变量（CSS 契约有测试锁定）。
  const themeResult = useMemo(() => themeStyle(dark ? DARK_TOKENS : {}), [dark]);

  const progress = Math.round((emitted / chunks.length) * 100);

  return (
    <DemoCard
      id="demo"
      entry="/markdown"
      title="能力导览（流式生成）"
      description={
        <>
          下面这篇文档由 <code> StreamingMarkdown </code> 和
          <code> MarkdownContent </code> 自己渲染，内容就是这套 SDK 的能力导览。
          滚动进入会自动开演；左侧流式、右侧终稿，同一份 Markdown、同一套插件与主题。
        </>
      }
    >
      <div className="demo-toolbar">
        <div className="demo-controls">
          <label className="demo-check">
            <input
              type="checkbox"
              checked={placeholder}
              onChange={(e) => setPlaceholder(e.target.checked)}
            />
            骨架占位
          </label>
          <label className="demo-check">
            <input
              type="checkbox"
              checked={disableStyles}
              onChange={(e) => setDisableStyles(e.target.checked)}
            />
            关闭默认样式
          </label>
          <select
            id="stream-speed"
            aria-label="推流速度"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="demo-select"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button className="btn" onClick={onPlayClick}>
            {done ? '重播' : playing ? '暂停' : '开始推流'}
          </button>
          <button className="btn ghost" onClick={onReset}>
            重置
          </button>
          <button className="btn ghost" onClick={() => setDark((prev) => !prev)}>
            {dark ? '亮色' : '暗色'}
          </button>
        </div>
      </div>

      <div className="demo-progress" aria-live="off">
        <div className="demo-progress-bar">
          <div className="demo-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="demo-progress-text">
          {done ? '推流完成' : isStreaming ? '推流中' : '待开始'} · {emitted}/{chunks.length} 片
        </span>
      </div>

      <div ref={stageRef} className="demo-stage">
        <StreamingPreview
          text={text}
          fullText={SHOWCASE_SAMPLE}
          hasNextChunk={hasNextChunk}
          animate={isStreaming}
          dark={dark}
          style={themeResult.style as CSSProperties}
          customTags={CUSTOM_TAGS}
          customTagComponents={SHOWCASE_TAG_COMPONENTS}
          incompleteMarkdown={placeholder ? 'placeholder' : 'complete'}
          incompleteMarkdownComponentMap={placeholder ? SHOWCASE_SKELETONS : undefined}
          disableDefaultStyles={disableStyles}
        />
      </div>
    </DemoCard>
  );
}

export default DemoSection;
