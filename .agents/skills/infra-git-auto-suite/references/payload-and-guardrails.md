# infra-git-auto-suite 详细参考：载荷、守门与冲突处理

> 入口见 [../SKILL.md](../SKILL.md)。本文件承载原 `SKILL.md` 中的长示例、载荷字段表、执行器参数、冲突处理与子模块拓扑细则。

## 1. 标准分桶领域体系

```
[工作区变更]
   ├── 1. 数据库与存储域 (DB)      ──→ feat(db) / fix(db) / refactor(db)
   ├── 2. 后端服务与路由域 (Backend) ──→ feat(backend) / fix(api) / test(backend)
   ├── 3. 用户端应用域 (Frontend-v2) ──→ feat(frontend) / fix(frontend) / style(frontend)
   ├── 4. 管理后台应用域 (Admin)    ──→ feat(admin) / fix(admin) / chore(admin)
   ├── 5. 规划与项目文档域 (Docs)    ──→ docs: 描述
   └── 6. 工程基建与规则域 (Infra)   ──→ chore(infra) / feat(skill) / ci: 描述
```

### 各领域分桶规范速查

| 领域分类 | 涵盖路径示例 | 推荐 Commit Message | 专属验证命令 (`verify_cmds`) |
|---------|-------------|---------------------|---------------------------|
| **1. 数据库层** | `tilo-backend-app/backend/models/`, `tilo-backend-app/backend/alembic/`, `tilo-backend-app/backend/repositories/`, `sqls/` | `feat(db): 新增用户账户统计关联字段` | `cd tilo-backend-app/backend && ruff check --no-cache <files>` |
| **2. 后端核心层** | `tilo-backend-app/backend/routers/`, `tilo-backend-app/backend/services/`, `tilo-core-engine/agents/`, `tilo-backend-app/backend/schemas/` | `feat(backend): 实现用户数据概览接口及统计服务` | `ruff check --no-cache <files>`<br>`cd tilo-backend-app/backend && ../../.venv/bin/pytest <test_files> -v` |
| **3. 前端客户端** | `frontend-v2/src/`, `frontend-v2/openapi.json` | `feat(frontend): 用户设置页新增统计卡片与指标网格` | `cd frontend-v2 && pnpm lint`<br>`cd frontend-v2 && pnpm test -- --run <test_files>` |
| **4. 管理后台** | `admin-frontend/src/`, `admin-frontend/config/oneapi.json` | `feat(admin): 案件管理详情同步最新字段契约` | `cd admin-frontend && pnpm lint` |
| **5. 文档** | `docs/01-版本记录/` ~ `docs/08-跨仓协同/`, `*.md`（`docs/00-7待办/` 是本地开发文档，已 gitignore，不入任何桶） | `docs: 追加账户统计接口变更记录` | 检查 Markdown 链接与排版格式 |
| **6. 基建与技能** | `.agents/`, `scripts/`, `dev-ops/`, `.github/` | `feat(skill): infra-git-auto-suite 升级为默认分组提交` | 运行对应脚本自测 |

> 后端接口修改伴随的配套单测属于同领域文件，应与模块代码同桶；严禁把前端测试或文档塞入后端桶。

## 2. 执行流程（3 步）

### 第 1 步：预检

```bash
python3 .agents/skills/infra-git-auto-suite/execute.py --preflight
```

返回 `python_cmd` / `has_venv` / `has_pytest`，据此决定验证命令的解释器绝对路径。

### 第 2 步：变更分析与分组分桶

```bash
git status --porcelain && echo '---' && git diff --cached --stat && git diff --stat
```

1. 识别所有变动文件的领域归属；2. 互斥领域严格拆成不同桶；3. 按依赖拓扑排序（DB → 后端 → 前端 → 文档）；4. 为每桶分配独立验证命令与 Commit Message（**业务提交须带 `--story=<19位> --user=<TAPD昵称>`**）。

### 第 3 步：组装并执行

载荷格式见 [../input.schema.json](../input.schema.json)。推荐 JSON 文件传参，避免引号转义问题：

```bash
cat << 'EOF' > /tmp/git_commit_plan.json
{
  "buckets": [
    {
      "files": [
        "tilo-backend-app/backend/schemas/system/user.py",
        "tilo-backend-app/backend/routers/users/profile.py",
        "tilo-backend-app/backend/tests/test_user_profile_stats.py"
      ],
      "verify_cmds": [
        "ruff check --no-cache tilo-backend-app/backend/schemas/system/user.py tilo-backend-app/backend/routers/users/profile.py",
        "cd tilo-backend-app/backend && ../../.venv/bin/pytest tests/test_user_profile_stats.py -v"
      ],
      "commit_message": "feat(backend): 增加用户账户统计模型与详情查询接口 --story=1145169333001000108 --user=飞箭"
    },
    {
      "files": ["docs/08-跨仓协同/interface-changelog.md"],
      "verify_cmds": [],
      "commit_message": "docs: 追加账户统计接口变更记录 --story=1145169333001000108 --user=飞箭"
    }
  ],
  "push": false
}
EOF
python3 .agents/skills/infra-git-auto-suite/execute.py --input /tmp/git_commit_plan.json
```

也可行内传入：`--input '{"buckets": [...], "push": false}'`。

## 3. 载荷字段契约

| 字段路径 | 类型 | 必填 | 默认值 | 说明 |
|---------|------|------|--------|------|
| `buckets` | `Array<Object>` | 是 | - | 原子分组列表，依次 `git add` → `verify_cmds` → `git commit` |
| `buckets[].files` | `Array<string>` | 是 | - | 同一内聚领域的文件相对路径 |
| `buckets[].commit_message` | `string` | 是 | - | Conventional Commits 中文信息，5~150 字符 |
| `buckets[].verify_cmds` | `Array<string>` | 否 | `[]` | 全部返回 0 才 commit，任一失败回滚该桶暂存 |
| `buckets[].allow_mixed` | `boolean` | 否 | `false` | 豁免跨领域检查，极少特例才开 |
| `push` | `boolean` | 否 | `false` | 全部成功后是否 `git push`（双远端） |
| `push_to_protected` | `boolean` | 否 | `false` | 向 `main`/`master`/`develop` 推送需显式授权 |
| `sync_before_commit` | `boolean` | 否 | `true` | 提交前 `git pull --rebase --autostash` |
| `tapd_check` | `boolean` | 否 | `true` | 提交前复用 `cnb-pr-check` 校验 TAPD 关键字；技能缺失自动跳过 |

## 4. 执行器防呆

- **前置安全扫描**：任何 `git add` 之前静态审查每桶文件清单，混合前后端、业务代码与文档/`.agents` 等互斥领域直接报错终止。
- **TAPD 关联校验**：任何 git 操作之前校验各桶 `commit_message`（19 位长 ID + `--user=`），豁免 `chore(submodule|deps|release)`、`Merge`、`Revert`；失败即整体终止。
- **独立回滚**：某桶验证失败仅回滚该桶暂存，不影响已提交桶。
- **命令行**：`--input <path|json>`、`--preflight`、`--repo <dir>`、`--report <path>`（默认 `./git-auto-suite-report.json`）。
- **push 策略**：默认不推送；受保护分支需 `push_to_protected: true`；只执行普通 `git push`，禁止 `--force` / `--force-with-lease`；推送前 `git ls-remote` 核对所有 push url（GitHub + CNB）无分叉。

## 5. 冲突处理与存疑登记

- **预检**：`git fetch` 后用 `git rev-list --left-right --count` 与 `git ls-remote` 检查分叉；`git diff --diff-filter=U` 确认无未合并条目。
- **分叉处置**：优先 `git pull --rebase`（或 `git merge --no-ff`），逐冲突文件语义合并，同时保留双方新增/修改。
- **禁止**：`-X ours` / `-X theirs` 整块取舍、`git checkout --ours|--theirs`、`git push --force`、删除来源不明的改动。
- **合并后复验**：重跑受影响桶 `verify_cmds`，通过后再推送。
- **存疑项**：同段语义互斥改写、契约不一致、无法判断以谁为准、来源不明改动、验证失败原因不明 → 记录（路径、双方摘要、疑点、候选方案），保留工作区原状，从本轮摘出该桶，其余确定性桶照常提交推送，流程末尾汇总统一咨询用户。

## 6. 子模块拓扑

- 先在子仓内用 `--repo <submodule>` 分桶提交并推送，再回主仓单独建立 `chore(submodule): ...` 桶回写 gitlink。
- 子模块指针桶排在主仓所有桶之后；`-dirty` 需等子模块工作区干净后再回写。
- 主仓与子模块分别 fetch 并核对远端，避免子模块新 HEAD 未推送就被主仓引用。

## 7. 完成后汇报

逐桶给出 Commit SHA、提交信息与验证结果；列出推送结果（含双远端）、跳过/存疑项清单与待用户确认事项。
