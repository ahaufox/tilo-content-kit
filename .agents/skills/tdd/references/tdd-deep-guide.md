# TDD 深度指南与模板（参考手册）

> 从 `tdd/SKILL.md` 下沉，包含完整 Red-Green-Refactor 示例、测试替身、属性测试、覆盖率与变异测试、常见借口与红旗、实施方案与 BDD 模板、Mermaid 流程图及代码模式。

## Red-Green-Refactor 示例与要点

```text
RED → 验证失败 → GREEN → 验证通过 → REFACTOR → 验证仍通过 → 下一个
```

### RED：写一个最小的失败测试
- 好的测试：名字清晰、测试真实行为、只测一件事（如 `test_retries_failed_operation_3_times`）。
- 坏的测试：名字模糊、测试 mock 次数而非真实业务行为。
- **验证 RED（强制）**：`python -m pytest tests/test_xxx.py::test_specific_function -v`，确认是因功能缺失失败而非拼写/语法错误；若测试直接通过说明在测已有行为。

### GREEN：写最简代码
- 只写刚好让测试通过的代码，避免超出测试范围的参数或提前优化（YAGNI）。
- **验证 GREEN（强制）**：`python -m pytest tests/test_xxx.py::test_specific_function -v`，确认当前测试与关联测试均通过且无警告报错。

### REFACTOR：清理
- 仅在绿色后消除重复、改善命名、提取辅助函数，不引入新行为，改完保持绿色。

---

## 测试替身与扩展测试方法

### 测试替身 (Test Doubles)
| 类型 | 用途 | 示例 |
|------|------|------|
| **Stub** | 提供预定义返回值 | `mock.patch('requests.get', return_value=mock_response)` |
| **Mock** | 验证方法调用和参数 | `assert mock_func.called_once_with(expected_args)` |
| **Spy** | 记录方法调用历史 | `spy = mocket.spy(requests, 'get')` |
| **Fake** | 简化的功能实现 | `InMemoryDatabase()` |

### 属性测试 (Property-based Testing)
- Python 使用 `hypothesis`（`@given(st.lists(st.integers()))`），JS/TS 使用 `fast-check`（`fc.assert(fc.property(...))`）。
- 验证幂等性、交换律/结合律、逆运算（序列化/反序列化）与极值边界条件。

### 覆盖率与变异测试
- 建议覆盖率参考：单元测试 ≥ 80%、集成测试 ≥ 60%、关键业务逻辑 ≥ 90%。
- 变异测试：Python 可用 `pytest --mutate`（目标变异分数 ≥ 70%），关注核心业务逻辑而非样板代码。

---

## 常见借口、红旗与顺序原理

### 常见借口与反驳
| 借口 | 现实 |
|------|------|
| "太简单了不用测" | 简单代码也会出错，核心断言只需 30 秒。 |
| "我之后再补测试" | 之后补的测试立刻通过，证明的是"代码做了什么"而非"应该做什么"。 |
| "已经手动测过了" | 手动测试不可重复、无记录、压力下易漏边界。 |
| "删掉 X 小时的工作太浪费了" | 保留未验证的代码才是持续累积的技术债。 |
| "留着当参考 / 先探索一下" | 探索完可以删掉原型，再从 TDD 重新开始。 |
| "测试难写 = TDD 太教条" | 难测往往意味着耦合过高，正好倒逼简化接口。 |

### 红旗 — 停下并重新开始
- 代码写在测试之前 / 测试在实现后才补 / 测试立刻通过
- 说不清测试为什么失败 / 找理由"就这一次" / "留着当参考"

### 为什么顺序很重要 & 卡住排查
- 先写测试迫使你亲眼见证它捕获功能缺失；后补测试往往流于形式或测错实现细节。
- **卡住了怎么办**：不知道怎么测 → 先写你期望的 API 断言；测试太复杂 → 简化接口设计；必须 mock 一切 → 改用依赖注入；setup 冗长 → 提取测试工厂。

---

## 逐任务实施方案文档与 BDD 规范

复杂任务（命中 [infra-tapd-integration-standards.md](../../rules/infra-tapd-integration-standards.md) 建单边界）先在 TAPD 认领，再写入本地 `docs/00-7待办/story-<7位>-<主题>/plan.md`（可用 `/a-plan`）：
1. **现状 (As Is)**；2. **目标 (To Be)**；3. **需求 (Requirements)**；4. **BDD 验收标准 (Acceptance Criteria)**；5. **测试计划 (Testing Plan)**；6. **实施计划 (Implementation Plan)**。

### BDD 风格（Given-When-Then）
```gherkin
Feature: 用户登录
  Scenario: 成功登录
    Given 用户已注册且密码正确
    When 用户输入正确的用户名和密码
    Then 用户被重定向到仪表盘
    And 显示欢迎消息
```
实施顺序：编写 Gherkin 场景 → 实现步骤定义 → 运行验证失败 → 最小实现 → 重构通过。

---

## 完整 8 步工作流与流程图

1. **调查**：搜索/阅读代码与现有测试，识别所需测试类型。
2. **澄清确认**：提问消除范围/边界歧义，定义 BDD 验收标准。
3. **写实施方案**：编写 `plan.md` 与测试替身策略。
4. **验证假设**：确认包/API 签名、版本与测试框架可用性。
5. **评审需求**：评审架构与测试重心是否符合抓大放小原则。
6. **TDD 实现与评审**：按 RED → 验证 RED → GREEN → 验证 GREEN → REFACTOR → 验证 REFACTOR 推进。
7. **属性测试补充（可选）**：对核心算法验证不变量。
8. **变异测试验证（可选）**：检查测试有效性。

```mermaid
flowchart TD
    A[调查: 搜索/浏览/读取映射代码库] --> B{需求明确?}
    B -->|否| C[澄清范围与需求]
    C --> B
    B -->|是| D[TAPD 认领后在本地专案目录写 plan.md]
    D --> E[通过搜索验证技术假设]
    E --> F{方案评审通过?}
    F -->|否| G[应用反馈完善设计]
    G --> F
    F -->|是| H[挑选最小实施步骤]
    H --> I[RED: 编写失败的测试]
    I --> J{验证 RED: 测试失败?}
    J -->|否/报错| K[修正测试或环境]
    K --> J
    J -->|是: 功能缺失| L[GREEN: 编写最小代码]
    L --> M{验证 GREEN: 测试通过?}
    M -->|否| N[修正代码]
    N --> M
    M -->|是: 全部通过| O[REFACTOR: 清理代码]
    O --> P{验证 REFACTOR: 仍通过?}
    P -->|否| Q[回退重构]
    Q --> O
    P -->|是| R{计划尚有剩余?}
    R -->|是| H
    R -->|否| S[记录实现笔记]
```

---

## TDD 命名、AAA 与数据管理模式

- **命名**：Python 用 `test_<行为>_<场景>_<预期结果>`；TS 用 `describe` + `it`。
- **AAA 模式**：每个测试清晰分段 Arrange（准备）→ Act（执行）→ Assert（断言）。
- **测试隔离**：独立、可重复、毫秒级单测、自验证。
- **Mock 原则**：只 Mock 系统边界（DB/API/FS）与自己拥有的适配层，保持 Mock 简单；前端 Playwright E2E API Mock 须由 OpenAPI 自动生成骨架。
- **数据管理**：Python 使用 `@pytest.fixture` 与测试工厂类（如 `UserFactory.create(**kwargs)`）构建测试样本。
