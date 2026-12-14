# CNB PR 行级评审（CNB Review API）

本文件为 `code-review` 技能的 CNB PR 行级评审细则。

（合并自原 `cnb-code-review` 技能）在 CNB 平台对 PR 变更做行级评审并回写评审意见时使用。

### 1. 获取 PR 变更

使用 `cnb-ops` 技能获取 PR 的代码变更。

**需过滤的非代码文件**（不评审）：
- 依赖锁文件：`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `go.sum`, `Cargo.lock` 等
- 图片/字体/二进制/压缩文件：`*.png`、`*.woff`、`*.exe`、`*.zip`、`*.min.js`、`*.map` 等
- 构建产物目录：`dist/`, `build/`, `out/`, `target/`, `.next/`；依赖目录：`node_modules/`, `vendor/`, `.venv/`

**文件限制**：最多评审 30 个文件；diff 最大 100000 字符（超出则截断）。

### 2. 分析代码

- **只评审新增代码**（diff 中 `+` 开头的行，不含 `+++` 文件头）；禁止评审删除/上下文/未修改代码。
- 忽略 EOF 换行符、行尾空格、缩进风格（应由 linter 处理）。
- 当 diff 上下文不足以理解代码时，使用 Read 工具读取源文件确认准确行号。

### 3. 输出评审结果（JSON）

```json
{
  "status": "passed | needs_modification | critical",
  "issues": [
    {
      "severity": "critical | warning | info",
      "file": "文件路径",
      "start_line": 起始行号,
      "end_line": 结束行号,
      "problem": "问题：描述问题",
      "suggestion": "建议：修复建议"
    }
  ]
}
```

- `status`: `passed` 通过 / `needs_modification` 需要修改 / `critical` 存在严重问题
- `severity`: `critical` 严重（安全漏洞、崩溃 Bug）/ `warning` 警告 / `info` 建议
- `start_line`/`end_line` 对应 **diff 新文件行号（右侧）**，务必通过读取源文件确认
- `problem` / `suggestion` 各限一句中文，分别 ≤ 60 / 80 字：直说缺陷与改法，不带客套、复述与推理过程
- 无问题时 `issues` 为空数组 `[]`

### 4. 发送评审评论

API 基础地址从 `CNB_API_ENDPOINT` 获取（默认 `https://api.cnb.cool`），仓库名从 `CNB_REPO_SLUG`，PR 编号从 `CNB_PULL_REQUEST_IID`。

**有问题时**（PostPullReview 行级评论，最多 10 条，优先严重程度高的）：

```bash
curl -X POST \
  "${CNB_API_ENDPOINT:-https://api.cnb.cool}/${CNB_REPO_SLUG}/-/pulls/${CNB_PULL_REQUEST_IID}/reviews" \
  -H "Accept: application/vnd.cnb.api+json" \
  -H "Authorization: Bearer $CNB_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "body": "**评审结果**: 需要修改",
  "event": "comment",
  "comments": [
    {"body": "问题: ...\\n建议: ...", "path": "文件路径",
     "start_line": 起始行号, "start_side": "right",
     "end_line": 结束行号, "end_side": "right",
     "subject_type": "line"}
  ]
}'
```

**无问题时**（PostPullComment 总结评论）：

```bash
curl -X POST \
  "${CNB_API_ENDPOINT:-https://api.cnb.cool}/${CNB_REPO_SLUG}/-/pulls/${CNB_PULL_REQUEST_IID}/comments" \
  -H "Accept: application/vnd.cnb.api+json" \
  -H "Authorization: Bearer $CNB_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"body": "**评审结果**: 通过\\n\\n代码质量良好，未发现明显问题。"}'
```
