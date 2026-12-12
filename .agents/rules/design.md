---
trigger: model_decision
description: 前端 UI 视觉设计、Design Token、圆角动效与用户界面去技术化命名空间规范。
globs: "frontend-v2/src/components/**/*, frontend-v2/src/app/**/*, frontend-v2/src/**/*.css, admin-frontend/src/**/*, sdks/tilo-content-kit/src/**/*"
---

# 前端 UI 视觉设计与展示文案规范

> **Scope (Globs)**: `["frontend-v2/src/components/**/*", "frontend-v2/src/app/**/*", "frontend-v2/src/**/*.css", "admin-frontend/src/**/*", "sdks/tilo-content-kit/src/**/*"]`
> 完整 Token、组件样式与尺寸定义见 **`lawtech-design-system`** 技能。

## 1. 视觉原则与 Design Token (SSOT)

- **色调分层与色彩克制**：黑白灰石板色为主，仅用 1px `border-ghost-border` 或 2px 左侧指示条（`border-l-2 border-primary`），禁止大面积彩色背景块、整行彩色背景或 ≥3 个异色药丸胶囊；单视窗仅一个 Primary CTA。
- **Token SSOT (`src/styles/variables.css`)**：双层 Token（应用层 `--v3-*` / 桌面壳层 `--desktop-*`）互不替代；严禁硬编码十六进制色值、Tailwind 原始色阶（`bg-red-50` 等）或情绪化色彩词；状态文字使用前景 Token（`text-status-success-foreground`），禁止裸用背景 Token；新增 CSS 变量须同步亮/暗两套并在 `@theme inline` 注册。
- **排版、圆角与动效**：7 级字阶用 `--v3-font-*` / `--text-*`（`rem` 驱动高分屏阶梯）；圆角硬上限 `rounded-2xl`（20px），禁 ≥24px 大圆角；动效只用 `transform`/`opacity` 与 `duration-*`/`ease-*` Token；Z-Index 使用 `z-sticky`/`z-panel`/`z-modal`；优先复用 `globals.css` `@utility` 工具类与 `fmtColor`/`fmtChip`。

## 2. 用户界面去技术化展示命名空间 (红线)

面向律师与普通用户的 UI、Tab、弹窗、按钮、Toast 及空态禁用程序员内部技术词（代码内部标识符保持技术稳定不变）：

| 违禁技术词 (禁用) | 标准业务用词 (必须使用) |
|---|---|
| 原始录入 / 输入源 | 初始案情 / 案情底稿 |
| 清洗 / 执行清洗 | 整理案情 / 智能整理 |
| 交付物 / 产出物 / 沉淀为资产 | 办案成果 / 本阶段成果 / 保存至办案成果 |
| 物理物化 / 落库 / 强制重跑 | 文书自动生成 / 生成中... / 重新分析·重新生成 |
| 解析 / AI 解析 / 元数据 | 智能分析·识别报告 / 文档属性与要素 |
| 受限沙盒 / 驾驶舱 / Cockpit | 安全测算引擎 / 案件工作台·研判工作台 |
| 只读冻结 / 陈旧版本 / 源码 (JSON) | 结案 (只读) / 历史版本 / 原始文本·输入格式有误 |

## 3. 相关技能

- **`lawtech-design-system`** / **`frontend-ui-design`**
