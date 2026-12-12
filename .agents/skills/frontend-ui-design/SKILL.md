---
name: frontend-ui-design
description: "UI 设计 + 高端沉浸式 UI / Production-grade Frontend UI Design + Premium Immersive UI Craft。生成组件、页面、应用等可运行代码，审美避免模板化 AI 风，追求独特视觉风格；内置精品模式支持高级动效(Framer Motion/GSAP)、Design Token、滚动叙事、磁性交互和玻璃态等特效。适用场景：业务页面、着陆页/品牌页、复杂交互动效、UI 组件从 0 到 1、Design System 搭建、暗黑模式/响应式适配。关键词：UI设计/前端设计/动效/Design Token/暗黑模式/品牌设计/视觉设计/UI animation/typography/dark mode/design system/premium UI/landing page/visual design/brand identity/frontend design/creative UI。"
---

# UI 设计与前端实现技能 (frontend-ui-design)

详细生产级实现标准、`DESIGN_SPEC.md` 规范与精品沉浸式模式见：[premium-and-specs.md](references/premium-and-specs.md)（若在 `frontend-v2` 业务开发，优先联动 `lawtech-design-system` 遵循 `--v3-*` / `--desktop-*`）。

## 1. 严格边界与触发范围

- **合规与安全**：严禁未经验证删除核心业务逻辑或输出无关代码；严禁直接复制受版权保护的商标/视觉资产或长段歌词（仅可复现功能结构+原创视觉）。
- **业务命名空间**：严格遵守 [design.md](../../rules/design.md)，禁止在 UI 文本、按钮、Tab 与弹窗中使用技术术语（如“录入/清洗/交付物/物化/沙盒/驾驶舱/冻结/陈旧/沉淀/资产”）。
- **适用**：Web 页面/着陆页/后台看板/表单弹窗/动效组件从 0 到 1。**不适用**：纯后端逻辑、非视觉小修（走常规 workflow）。

## 2. 设计决策（编码前先明确 4 项）

1. **目的**：界面解决什么问题、谁使用、成功标准是什么。
2. **语气（必须“选边站”，宁强不庸）**：从极简编辑 / 奢华精致 / 工业机能 / 粗粝野生 / 复古未来 / 童趣玩具 / 艺术装饰 / 有机自然 / 密度信息墙 / 柔和粉彩中明确选 1 个主方向。
3. **约束**：技术栈（React/Next.js、AntD 仅限管理端、Tailwind/CSS Modules）、首屏性能、A11y 与空/错/权限态。
4. **记忆点**：用户离开后唯一会记住的视觉或交互特征。

> 信息不足以开工时最多提 1 个关键澄清问题；用户未指定时默认选定 1 个强风格并说明理由。

## 3. 交付物规范与负向约束

**必须按顺序输出**：① 设计方向声明（1 句话 + 3–5 要点）→ ② UI 设计规范文档（色板/字体/间距/组件原子规则）→ ③ 信息结构与布局 → ④ 可运行实现代码（含路径与依赖假设）→ ⑤ 可访问性与响应式（≤480 / 768 / ≥1024）→ ⑥ 可替换项。多方案须用表格对比审美、场景、复杂度与风险。

**严格避免**：默认系统字体堆砌、“紫色渐变+白底+圆角卡片+轻阴影”AI 模板风、Hero+三卡片+FAQ 千篇一律拼装、AntD 默认风不改样式、影响性能/可读性的无意义炫技、缺失空/错/加载态及键盘 focus 态。
