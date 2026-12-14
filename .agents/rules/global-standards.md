---
trigger: always_on
---

# 全栈通用核心准则

> **Scope (Globs)**: `["*"]` | 原则：**安全 > 质量 > 速度**，各事实只在一个权威位置维护。

## 1. 智能体执行纪律与客观表达

1. **终局闭环**：在当前回合自主推进到“编码完整 + 静态检查/测试/日志无报错”，不将应由智能体执行的步骤推给用户；遇外部阻断清晰说明已完成项、根因与单步恢复动作。
2. **两阶段门禁与疑问集中**：涉及多模块或架构/契约变更先出方案与验收标准获批再编码；待确认事项集中整理为含背景、优劣与推荐项的清单一次呈报。
3. **强制中文与零谄媚客观文风**：回复、注释与 Commit 严格用简体中文（代码标识符、命令、契约键保持英文）；直奔事实与方案，禁用奉承套话及“绝不/保证/铁律/死守/坚决/严防/万无一失”等绝对化誓言词与口号化修辞。
4. **铁证防幻觉**：严禁未经复跑验证断言“已通过/已修复”，结论须附真实命令退出码、收集数（`collected > 0`）或日志检查结果；门禁失败若受外部历史债务影响须分离标注，不得虚构全仓绿灯；证据不足客观标“待补充/暂无证据”。
5. **用户界面去技术化**：面向普通用户与律师的 UI 文案与引导禁用内部术语（如“录入/清洗/交付物/物化/沙盒/驾驶舱/影响池/只读冻结/陈旧/沉淀/资产”），遵守 `design.md` 法定专业用词。
6. **检查类汇报只列问题**：审查/审计/门禁/诊断/测试的结论只输出问题与阻断（`文件:行` + 一句问题 + 一句改法），通过项不写、不打 ✅、不做全绿清单与维度铺开；全部通过一句话收口。

## 2. 任务事实源与开始前认领

- **事实源**：需求与缺陷以 TAPD（`45169333`）为准，产品规划见 `docs/02-规划/`。对需求或缺陷动手前先在 TAPD 认领（他人处理中则停止并告知用户），详规见 `infra-tapd-integration-standards.md`。
- **建单边界**：跨仓、表结构、契约、Prompt、用户可感知变化或需先出方案的工作先建单；其余小改动不建本地目录，挂长期「日常小修」需求（`1145169333001000108`）。
- **专案文档**：开发细节放主仓 `docs/00-7待办/story-<7位>-主题/`（随 git 跟踪），完成后移至 `已完成/`；长期决策与经验教训沉淀至 `.agents/notes/`（`notes-manager`）。

## 3. 跨仓核心红线索引

- **安全与权限**：路由默认鉴权，公开白名单收敛 `public_routes.py`；`{case_id}` 路由挂载 `require_case_access`（越权 404）；Service 显式传 `user_id`；`tilo-core-engine` 仅内部专线暴露。
- **数据与时间**：表结构变更走 Alembic；业务时间 `now_cst_naive()`，JWT 用 `now_utc_aware()`；SQLModel naive datetime 显式 `sa_type=DateTime(timezone=False)`；文件须入 MinIO + `FileMetadata` 且正文留 `CaseNodeAsset.payload["content"]`。
- **契约与调度**：前端接口类型统一从 `@tilo/api-client` 导入；Pydantic `model_dump()` 键名严格用 `snake_case`，禁用 `camelCase` 兼容与静态 `node_matcher`；业务后端严禁本地 `agents/`，统一走 `engine_bridge.py` 调度核心引擎。
- **请求态与测试**：进程级单例 Agent/Registry 禁挂可变请求态；测试抓大放小、护主干契约；涉及 LLM 输出须 Live LLM 真实运行 ≥ 3 次；超时统一 `from configs.domains.timeouts import TIMEOUTS`。
- **环境日志门禁**：完成任务前须检查 `tilo-backend-app/backend/logs/{env}_{port}/error.log`（及 Linux 下 `/var/log/nginx/error.log`），确认无未捕获异常或 500/502。
- **文件体量**：拒绝机械按行数拆碎，优先拆函数（业务模块函数 ≤50~150 行）；纯契约/类型/Golden/测试免限；热点大文件禁堆叠 `if-else`。

## 4. 平台差异 (macOS / Linux dev)

- **macOS 本机**：无 Nginx，使用 `dev-ops/mac-local.sh` 以 `127.0.0.1:9xxx` 直连，`.env.local` 隔离（不进 git）；`/var/log/nginx/error.log` 记为“不适用”。
- **Linux dev 栈**：使用 `dev-ops/dev-deploy.sh`、`backend.sh -c` 等（8xxx + Nginx）。

## 5. 相关技能

- **`work-session`**：会话启动自检、任务交接与待办/TAPD 对账。
- **`notes-manager`**：提取复盘教训并沉淀至 `.agents/notes/`。
