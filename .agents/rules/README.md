# AI Agent Rules Index

本目录为项目级 AI 规则唯一事实来源（SSOT），镜像目录只读。

## 上下文分层与预算

- **入口层**：根 `AGENTS.md`（≤120 行）+ 高频目录 `AGENTS.md`（≤70 行），只放路由、命令与局部红线。
- **规则层**：本目录共 15 份核心规则；`trigger: always_on` 严格控制在 **≤8 KB**（仅保留跨仓通用准则与提交门禁），其余 13 份按 `globs` 动态加载。
- **详述层**：长篇工程细则与复盘原理沉淀于 `docs/03-技术/08-规范与契约/`；可复用步骤与脚本沉淀于 `.agents/skills/`；历史决策与记忆沉淀于 `.agents/notes/`。

## 规则强度三级语气

| 级别 | 用词 | 适用范围 |
|---|---|---|
| **红线 (Hard)** | 严禁 / 必须 | 安全鉴权、数据隔离、Alembic、不手改生成契约、时间函数、日志检查 |
| **强制 (Must)** | 必须 | Repository / AgentRegistry / ScopedState / CI 门禁 / 跨端契约 |
| **建议 (Recommended)** | 建议 / 应 | 命名风格、注释细节、非关键布局偏好 |

## 规则清单 (15 份)

| 规则文件 | 触发方式 | 覆盖范围与核心职责 |
|---|---|---|
| `global-standards.md` | `always_on` | 全栈执行纪律、客观中文表达、TAPD 认领入口与跨仓红线总索引 |
| `git-commit-message.md` | `always_on` | 用户 Review 提交门禁、中文 Conventional Commits、双远端推送、TAPD 关联与子模块顺序 |
| `backend-python-standards.md` | `model_decision` | Python/FastAPI 分层、异常处理、字段映射防呆、514 双向契约、异步启动与 Docstring |
| `backend-auth-security-standards.md` | `model_decision` | 三层防御、公共路由白名单、`require_case_access` 守卫、显式 `user_id` 与安全 AST |
| `backend-database-standards.md` | `model_decision` | Repository SSOT、`SAVEPOINT` 事务切片、级联拓扑与 Alembic 迁移 |
| `backend-ai-workflow-standards.md` | `model_decision` | 核心引擎专线化、Zero-DB、`ScopedState`、锁租约、Prompt 配方与 XML 缓存信封 |
| `frontend-standards.md` | `model_decision` | 前端分层、Props 审计、Zustand、`@tilo/api-client`、Fetch 适配器、Portal 协同与 ESM 兼容 |
| `frontend-desktop-standards.md` | `model_decision` | Electron Web 一致性首选、特化边界、双模态降级与主进程安全隔离 |
| `design.md` | `model_decision` | Design Token、色调分层、圆角动效限制与用户界面去技术化命名空间 |
| `streaming-standards.md` | `model_decision` | SSE 事件契约、前端防挂死状态机、键名双轨归一化与超时预算 |
| `testing-standards.md` | `model_decision` | 抓大放小策略、`.venv` 路径、防伪绿灯、Live LLM 3 次门禁与 Playwright/Electron 分层 |
| `code-review-standards.md` | `model_decision` | SSLM 审查、176/178/210/514 核销证据链与系统健壮性审查要点 |
| `infra-engineering-standards.md` | `model_decision` | Ruff/Biome/ESLint 门禁、AST 字段/鉴权/超时审计与 MinIO 四重持久化自愈 |
| `infra-tapd-integration-standards.md` | `model_decision` | TAPD 认领、建单边界、流转边校验、写门禁、19 位长 ID 与数据安全边界 |
| `docs-and-delivery-standards.md` | `model_decision` | 多仓文档落位、本地专案归档、闭环验收标准与 Agent 配置同步维护 |
