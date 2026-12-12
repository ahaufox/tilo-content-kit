# 生产级实现标准、设计规范文档与精品模式参考

> 从 `frontend-ui-design/SKILL.md` 下沉，包含 §4 生产级实现标准、§7 框架技术建议、§10 `DESIGN_SPEC.md` 规范要求及精品/沉浸式 UI 模式。

## §4 生产级前端实现标准

- **4.1 排版与字体**：有性格的标题字体 + 克制正文字体；Web Font 说明加载方式（`next/font` 或 `<link rel="preconnect">`）、控制 2–4 个字重、提供回退栈；定义完整标题级别、行高、字距与段距。
- **4.2 色彩与主题**：CSS 变量统一管理（`--bg`/`--fg`/`--accent`），主色 + 强强调色配比，亮/暗主题保持内部一致。
- **4.3 空间与构图**：鼓励非对称、重叠、破格网格与克制留白/密度；响应式至少覆盖手机（≤480）、平板（768）、桌面（≥1024）。
- **4.4 动效与微交互**：首屏交错入场（Staggered Entrances）、悬停细腻位移/发光Feedback、平滑状态跃迁；优先 GPU 加速 CSS 动效或 Framer Motion/GSAP，必须适配 `prefers-reduced-motion: reduce`。
- **4.5 背景与细节**：避免纯白+浅影默认 SaaS 风；优先轻量 CSS 纹理/网格/纸感/局部光晕。
- **4.6 可访问性（A11y）**：键盘可达（Tab/Enter/Escape）、清晰 focus 样式、正文对比度 ≥ 4.5:1、表单配齐 label/aria。
- **4.7 工程可维护性**：拆分展示组件与业务组件；关键尺寸抽常量；说明复用与换肤方式。

## §7 框架技术建议

- **Next.js App Router & shadcn/ui**（`frontend-v2/`）：优先 `shadcn/ui`（`npx shadcn@latest add`）、`next/font`、Tailwind CSS v4 `@theme`、`next/image`、Framer Motion；注意同步遵循项目级 `lawtech-design-system`（`--v3-*` / `--desktop-*`）。
- **Ant Design（仅 `admin-frontend/`）**：必须自定义主题 token，禁止直接堆默认蓝色主题。

## §10 `DESIGN_SPEC.md` 设计规范文档要求

1. **调色板**：高亮/中性基础变量与强调/成功/警告/错误 Hex/HSL 值。
2. **字体系统**：标题与正文字体栈、回退方案及 `h1`–`small` 字号/行高/字重比例表。
3. **间距与布局**：栅格宽度/列数/Gutter 与 4px/8px 基础步进变量池。
4. **组件原子规范**：Default/Hover/Active/Disabled 交互态与统一的 `border-radius` / `box-shadow` 标准。

## 精品模式（Premium / Immersive UI）

当用户要求“高端”、“沉浸式”、“Awwwards 风格”、“动效丰富”、“品牌落地”时激活：

- **创意情感共鸣方向**：编辑极简主义（高对比单色+超大排版）、有机流畅性（柔和渐变+玻璃态+弹簧物理）、赛博技术风（深色+霓虹口音+等距排版）、电影节奏感（全视口视觉+滚动叙事）。
- **沉浸式结构**：轻量预加载与对开门/扫过揭示；全血边 Hero（`100vh`/`100dvh`）按词/字符级联动画；响应滚动方向的粘性导航。
- **动效与纹理**：GSAP ScrollTrigger 滚动叙事、磁性悬停（lerp 跟踪光标）与 `scale`/`rotateX`/`translate3d` 维度悬停；`clamp()` 至 `12vw` 标题 + `16–18px` 正文；`mix-blend-mode: overlay` 0.02–0.05 噪点叠加；`backdrop-filter` 玻璃态。
- **性能守则**：仅动画 `transform` 和 `opacity`；重度动画包裹在 `@media (prefers-reduced-motion: no-preference)`；自定义光标仅在 `@media (hover: hover) and (pointer: fine)` 启用。
- **推荐库**：React/Next.js 用 Framer Motion + Lenis + React Three Fiber；Vanilla/Astro 用 GSAP + SplitType + Lenis + Three.js。
