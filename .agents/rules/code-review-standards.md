---
trigger: model_decision
description: 全栈代码审查 SSLM 门禁、修复核销证据链与系统健壮性防呆审查清单。
globs: "*"
---

# 全栈代码审查与健壮性核销规范

> **Scope (Globs)**: `["*"]`
> 系统健壮性 14 条详述与复盘原理见 [系统健壮性与防御性编程规范.md](../../docs/03-技术/08-规范与契约/系统健壮性与防御性编程规范.md)。

## 1. SSLM 静态与依赖审查门禁

审查通过前必须在本地真实跑通增量静态检查（未运行不得判定通过）：
> **汇报口径**：只列问题与阻断（`文件:行` + 一句问题 + 一句改法），通过项不写、不打 ✅、不做全绿清单。
- **后端**：`ruff check <files>`、`mypy <files> --config-file mypy.ini`、`pytest <test_file> -v`
- **前端**：`pnpm lint`、`pnpm typecheck`
- **TAPD 提交门禁**：PR 前运行 `python3 .agents/skills/cnb-pr-check/scripts/pr_tapd_check.py check-git --base origin/main --head HEAD` 确认无 `status: error`。

## 2. 缺陷修复核销证据要求 (176 / 178 / 210 / 514 复盘)

1. **真实基线与业务后果断言**：按「原触发 → 当前行为 → 真实输出证据 → 残留/回归」对账；用真实 ORM / Pydantic 实例验证，断言真实业务后果（任务已停、新租约有效、重置后不可读回、前端渲染行未丢失、PDF 物理文字与总页数一致）。
2. **防局部打补丁**：推演输入全集（如举证方三方隔离 `ours` / `opposing` / `third_party`）与生命周期全态；分批处理必须有 Reduce/Reconcile 归并；正则清洗数量词必须带中文量词或 `共` 字，严禁误删括号内账号/尾号。
3. **跨层透传与防 OOM 熔断**：核对引擎输出 → 领域模型 → DTO 无静默丢字段，三处 `EngineExecutionRequest` 同构且 `/api/v1/internal/*` 不泄漏到对外 OpenAPI；流式拉取失败回退全量内存前须二次校验文件大小（>64 MB 熔断跳过）；长事务批量写须用 `SAVEPOINT`；大文件/批处理全失败抛 422。
4. **控制参数、常量与文档对齐**：检查布尔控制开关双态有效且无死参数；检查专有配置异常未被顶层 `except Exception` 改写；抽取公共常量须全局替换全部内联点且语义不偏移；`spec`/`plan`/`tasks` 参数口径须由真实代码反推；改动范围收敛于任务清单。

## 3. 核心负向清单

- 禁止 `except:` / `except Exception: pass`、API URI 动词、前端仅 `console` 吞错、静态 `node_matcher`、隐式 `ContextVar` 读取属主。
- Docstring 与实现不一致按缺陷处理：公开函数缺 `Args` / `Returns`、参数条只复述参数名、`Returns` 不写类型与结构、`Raises: Exception`、签名变更未同步。
- 涉及 LLM 输出的修复须核对 Live LLM ≥ 3 次运行凭据。

## 4. 相关技能

- **`code-review`** / **`bug-ops`**
