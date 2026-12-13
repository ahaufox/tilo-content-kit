---
trigger: model_decision
description: CI 格式化门禁、字段映射 AST 审计、MinIO 对象存储与文件持久化交付规范。
globs: ".github/workflows/**/*, .cnb.yml, scripts/**/*, ruff.toml, admin-frontend/biome.json, tilo-backend-app/backend/scripts/**/*, tilo-backend-app/backend/utils/files/storage/**/*, prod-dev-ops/**/*"
---

# 工程质量门禁与对象存储规范

> **Scope (Globs)**: `[".github/workflows/**/*", ".cnb.yml", "scripts/**/*", "ruff.toml", "admin-frontend/biome.json", "tilo-backend-app/backend/scripts/**/*", "tilo-backend-app/backend/utils/files/storage/**/*", "prod-dev-ops/**/*"]`
> MinIO Endpoint、预签名 URL 与对账详述见 [MinIO对象存储规范.md](../../docs/03-技术/08-规范与契约/MinIO对象存储规范.md)。

## 1. CI 工具链与本地闭环

- **后端**：Ruff（行宽 120，`ruff.toml`）+ MyPy（`mypy.ini`）。
- **前端**：`admin-frontend` 使用 Biome（`pnpm lint`）；`frontend-v2` 使用 ESLint + `pnpm typecheck`。
- Python/TS 改动须在本地静检通过后再交 Review，不靠远程 CI 试错。

## 2. AST 自动化审计门禁 (`audit_rules.py`)

工作目录 `tilo-backend-app/backend/`：
- `../../.venv/bin/python scripts/audit_rules.py --only field-mapping`（Schema 继承基类、Router 不返裸 dict、前端不手写响应 interface）
- `../../.venv/bin/python scripts/audit_rules.py --only field-mapping-key-drift`（Payload 容器写读键名对齐 Schema，新增即阻断）
- `../../.venv/bin/python scripts/audit_rules.py --only auth-security --fail-on-new`（鉴权与 IDOR 守卫）
- 主仓超时门禁：`python3 scripts/audit/audit_timeout_literals.py`

## 3. MinIO/S3 对象存储与四重持久化铁律

- **统一抽象**：所有文件操作通过 `get_storage_backend()`，禁止业务层直接实例化 `aioboto3`/`boto3` 或对 `s3://` 路径调 `os.path.exists()`/`os.path.getsize()`；对象键必须为相对路径；走后端代理下载，不直接暴露内网预签名 URL；FastAPI shutdown 调 `await storage.close()`。
- **四重持久化与自愈**：
  1. 业务生成文件禁止仅留在本地磁盘或 scratch，必须调 `storage.save()` 入桶；
  2. 同步登记 `FileMetadata`（核对真实字段 `bucket`、`object_key`）；
  3. 资产正文必须在 `CaseNodeAsset.payload["content"]` 双轨留存 Markdown；
  4. 下载/预览端点遇物理文件缺失不得裸抛 404，必须触发资产正文 JIT 自愈重编译；清理软删数据须用 `purge_deleted_content.py` 同步清理 MinIO，禁止裸 `DELETE`。

## 4. 相关技能

- **`backend-ops-quality`** / **`backend-ops-data`** / **`infra-env-diagnostics`**
