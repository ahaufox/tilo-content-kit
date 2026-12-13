#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
plan_audit_guard.py — 方案与实施计划前置自动化静态审计工具 (增强版)

核心功能：
  1. 结构完备性探测：自动识别并验证待办三件套（spec.md, plan.md, tasks.md）；
  2. 引用文件存在性审计：自动提取方案中提及的源码文件，校验路径是否在仓库中真实可解析（不做事先设定的体量阈值判定）；
  3. 文档内部引用死链审计：智能过滤正则表达式与协议，精准探测失效的相对路径；
  4. 复审对账感知：自动探测既有历史审查报告（plan-review.md），提取初审结论与待整改项；
  5. 多格式输出：支持终端高亮、Markdown 报告嵌入片段与 JSON 结构化数据输出。

使用示例：
  python3 plan_audit_guard.py docs/00-7待办/story-1000038-模型价格兜底库/
  python3 plan_audit_guard.py docs/00-7待办/story-1000038-模型价格兜底库/ --format=markdown
"""

import re
import os
import sys
import json
import argparse
from pathlib import Path
from urllib.parse import unquote
from typing import Dict, List, Any, Tuple


def find_repo_root(start_path: Path) -> Path:
    """自底向上查找 Git 仓库根目录。

    `.git` 优先：子仓（如 frontend-v2）自带 `.git` 文件时即为其仓库根；
    `.agents` 仅在没有 `.git` 的情况下作为兜底标记，避免规则/技能镜像目录导致提前返回。
    """
    curr = start_path.resolve()
    agents_hit: Path | None = None
    while curr != curr.parent:
        if (curr / ".git").exists():
            return curr
        if agents_hit is None and (curr / ".agents").exists():
            agents_hit = curr
        curr = curr.parent
    return agents_hit if agents_hit is not None else start_path.resolve()


# 已知子仓名（用于路径剥离与候选基址推导）
SUBREPO_NAMES = ("frontend-v2", "tilo-backend-app", "tilo-core-engine", "admin-frontend", "prod-dev-ops")


def _module_test_roots(repo_root: Path) -> List[Path]:
    """收集子仓内直接包含 `tests/` 目录的模块根，用于解析模块相对写法的 `tests/...` 引用。

    方案文档常以「进入模块目录后执行」的相对路径书写测试文件（如
    `tests/test_master_copilot_evidence_directory_prompt.py`），这类路径在仓库根
    无法定位，需以各模块根为候选基址重试。
    """
    roots: List[Path] = []
    skip_dirs = {
        ".git", ".venv", "node_modules", "__pycache__", "dist", "build",
        ".mypy_cache", ".pytest_cache", ".ruff_cache", "coverage", ".next",
    }
    for name in ("tilo-core-engine", "tilo-backend-app", "admin-frontend"):
        sub = repo_root / name
        if not sub.is_dir():
            continue
        for current, dirnames, _ in os.walk(sub):
            dirnames[:] = [d for d in dirnames if d not in skip_dirs]
            if "tests" in dirnames:
                roots.append(Path(current))
    return roots


def _draft_version_key(path: Path) -> Tuple[int, int]:
    """按版本/编号排序审查底稿：`plan-review-2.0.md` > `plan-review-1.9.md` > `plan-review.md`。"""
    match = re.search(r"(\d+)(?:\.(\d+))?", path.stem)
    if not match:
        return (-1, -1)
    return (int(match.group(1)), int(match.group(2) or 0))


def _candidate_bases(repo_root: Path) -> List[Path]:
    """候选解析基址：仓库根 → 主仓根（父目录）→ 各子仓根 → 子仓服务根 → SDK 子仓根。"""
    bases: List[Path] = [repo_root]
    parent = repo_root.parent
    if parent != repo_root:
        bases.append(parent)
    for name in SUBREPO_NAMES:
        child = repo_root / name
        if child.is_dir():
            bases.append(child)
            # 服务根（如 tilo-backend-app/backend）用于解析裸 `tests/...` 写法
            for service_root in ("backend", "app"):
                if (child / service_root).is_dir():
                    bases.append(child / service_root)
    for sdk_root in (repo_root / "sdks", parent / "sdks"):
        if sdk_root.is_dir():
            for sdk_child in sorted(sdk_root.iterdir()):
                if sdk_child.is_dir():
                    bases.append(sdk_child)
    bases.extend(_module_test_roots(repo_root))
    return bases


def _resolve_referenced_path(raw: str, repo_root: Path) -> Tuple[str, Path]:
    """在候选基址下解析引用路径，返回 (门禁判定用相对路径, 绝对路径)。

    兼容两种书写形态：
      - 主仓写法 `frontend-v2/src/...`
      - 子仓写法 `src/...`（相对 frontend-v2 仓库根）
    """
    raw_l = raw.lstrip("/")
    parts = Path(raw_l).parts
    stripped: str | None = None
    if parts and parts[0] in SUBREPO_NAMES:
        stripped = str(Path(*parts[1:]))

    fallback: Tuple[str, Path] | None = None
    for base in _candidate_bases(repo_root):
        for rel in ([raw_l] + ([stripped] if stripped else [])):
            abs_path = base / rel
            if abs_path.is_file():
                resolved = abs_path.resolve()
                try:
                    rel_out = str(resolved.relative_to(repo_root))
                except ValueError:
                    rel_out = rel
                return rel_out, resolved
            if fallback is None:
                fallback = (rel, abs_path)
    return fallback if fallback is not None else (raw_l, repo_root / raw_l)


def extract_referenced_code_paths(content: str, repo_root: Path) -> List[Tuple[str, Path]]:
    """从方案文档中通过正则提取提及的源码文件路径。

    路径书写形态兼容：
      - 主仓写法 `frontend-v2/src/...`、`tilo-backend-app/backend/...`
      - 子仓写法 `src/...`、`tests/...`、`sdks/...`
    """
    results = []
    seen = set()

    # 路径字符类需覆盖 React Router 约定：并行路由段 `(main)` 与动态段 `[id]`，
    # 否则 `frontend-v2/src/app/(main)/cases/[id]/...` 一律无法被识别。
    _SEG = r"[a-zA-Z0-9_\-\./()\[\]]"
    pattern = re.compile(
        rf"""(?x)
        (?P<path>
            (?:file://)?/?{_SEG}*
            (?:frontend-v2|tilo-backend-app|backend|tilo-core-engine|admin-frontend|prod-dev-ops)
            /{_SEG}+\.[a-zA-Z0-9]+
          |
            (?:src|tests|sdks|scripts)/{_SEG}+\.[a-zA-Z0-9]+
        )
        """
    )

    for match in pattern.finditer(content):
        raw = match.group("path").strip("`").strip()
        raw = raw.replace("file://", "")

        rel_str, abs_path = _resolve_referenced_path(raw, repo_root)

        if any(rel_str.endswith(ext) for ext in [".ts", ".tsx", ".py", ".js", ".jsx", ".css", ".sql", ".yml", ".yaml", ".json"]):
            if rel_str not in seen:
                seen.add(rel_str)
                results.append((rel_str, abs_path))

    return results


def audit_plan_structure(target_path: Path, repo_root: Path) -> Dict[str, Any]:
    """主审计执行器"""
    is_dir = target_path.is_dir()
    plan_dir = target_path if is_dir else target_path.parent
    main_plan_file = target_path if not is_dir else (plan_dir / "plan.md")

    report: Dict[str, Any] = {
        "target_path": str(target_path.relative_to(repo_root) if target_path.is_relative_to(repo_root) else target_path),
        "mode": "feature_directory" if is_dir else "single_file",
        "structure_check": {},
        "referenced_files": [],
        "broken_links": [],
        "rejected_notes_hints": [],
        "prior_review": None,
        "summary": {
            "blockers_count": 0,
            "total_files_audited": 0,
            "unresolved_count": 0
        }
    }

    # 1. 结构完备性探测（固定三件套模型：spec.md / plan.md / tasks.md）
    if is_dir:
        expected_docs = {
            "spec.md": "需求规格 (Spec)",
            "plan.md": "实施方案 (Plan)",
            "tasks.md": "任务与验收清单 (Tasks & AC)",
        }
        for doc_name, desc in expected_docs.items():
            doc_p = plan_dir / doc_name
            exists = doc_p.exists()
            report["structure_check"][doc_name] = {
                "description": desc,
                "exists": exists,
                "path": str(doc_p.relative_to(repo_root) if doc_p.is_relative_to(repo_root) else doc_p)
            }
            if not exists and doc_name in ["spec.md", "plan.md"]:
                report["summary"]["blockers_count"] += 1

        # 检查是否存在历史审查报告
        # 优先单一 SSOT `plan-review.md`；缺失时回退到版本化底稿（plan-review-{x}.md）最新者，
        # 以兼容按版本化命名产出底稿的审查流程。
        prior_review_p = plan_dir / "plan-review.md"
        if not prior_review_p.exists():
            versioned_drafts = sorted(plan_dir.glob("plan-review-*.md"))
            if versioned_drafts:
                prior_review_p = max(versioned_drafts, key=_draft_version_key)
            else:
                prior_review_p = plan_dir / "review-report.md"
        if prior_review_p.exists():
            report["prior_review"] = {
                "exists": True,
                "path": str(prior_review_p.relative_to(repo_root) if prior_review_p.is_relative_to(repo_root) else prior_review_p)
            }

    # 2. 读取方案内容并提取被提及的源码路径与死链排查
    all_content = ""
    docs_to_scan = [main_plan_file]
    if is_dir:
        for md_file in plan_dir.glob("**/*.md"):
            rel_parts = md_file.relative_to(plan_dir).parts
            if any(part.startswith(".") for part in rel_parts):
                continue
            # 排除生成的审查报告与历史对账报告自身，防止报告引用循环干扰
            if md_file.is_file() and not (
                md_file.name.startswith("plan-review") or md_file.name.startswith("review-report")
            ):
                docs_to_scan.append(md_file)

    scanned_md_paths = set()
    for md in docs_to_scan:
        if md.exists() and md not in scanned_md_paths:
            scanned_md_paths.add(md)
            try:
                with open(md, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                    all_content += "\n" + content

                    # 探测本地相对死链
                    for link_match in re.finditer(r"\[([^\]]+)\]\(([^)]+)\)", content):
                        raw_link = link_match.group(2).strip()
                        # 过滤非文件链接与特殊语法
                        if any(raw_link.startswith(prefix) for prefix in ["http://", "https://", "#", "mailto:", "citation:"]):
                            continue
                        if raw_link in ["url", "...", "http", "https"]:
                            continue
                        if any(c in raw_link for c in ["?", "*", "\\", "..", "..."]) and not raw_link.startswith("../"):
                            continue

                        # 处理 file:// 绝对路径
                        if raw_link.startswith("file://"):
                            clean_abs = unquote(raw_link.replace("file://", "")).split("#")[0]
                            resolved_link = Path(clean_abs)
                        else:
                            clean_rel = unquote(raw_link.split("#")[0])
                            resolved_link = (md.parent / clean_rel).resolve()

                        if not resolved_link.exists():
                            report["broken_links"].append({
                                "source_doc": str(md.relative_to(repo_root) if md.is_relative_to(repo_root) else md),
                                "link_text": link_match.group(1),
                                "target_link": raw_link
                            })
            except Exception:
                pass

    # 3. 审计被引用的源码文件是否真实存在（不判定体量阈值）
    ref_files = extract_referenced_code_paths(all_content, repo_root)
    report["summary"]["total_files_audited"] = len(ref_files)

    for rel_path, abs_path in ref_files:
        item = {
            "path": rel_path,
            "exists": abs_path.is_file(),
        }
        report["referenced_files"].append(item)

    # 未能在仓库中定位的引用路径单独计数，避免被计入「已审计」口径而静默漏审
    report["summary"]["unresolved_count"] = sum(
        1 for item in report["referenced_files"] if not item["exists"]
    )
    report["rejected_notes_hints"] = scan_rejected_notes_hints(all_content, repo_root)

    return report


_NOTE_STOPWORDS = frozenset({
    # 英文模板/停用词
    "agent", "note", "date", "status", "rejected", "problem", "alternatives",
    "considered", "tapd", "http", "https", "none", "true", "false", "todo",
    "this", "that", "with", "from", "into", "when", "then", "also", "only",
    "must", "should", "will", "have", "been", "were", "what", "which",
    # 泛化工程词（出现在合规做法里，不能当作「已否决」信号）
    "home", "fact", "import", "update", "json", "prompt", "prompts", "confirm",
    "dry-run", "dryrun", "pydantic", "openapi", "model_dump", "snake", "camel",
    "langgraph", "scopedstate", "workflowregistry", "zero-db", "engine_bridge",
    "schema", "schemas", "readme", "file:", "link:", "001-", "099-",
    # 中文模板/高频泛化停用词
    "方案", "问题", "原因", "背景", "结论", "说明", "建议", "需要", "通过",
    "使用", "进行", "实现", "支持", "避免", "禁止", "严禁", "不再", "是否",
    "以及", "如果", "因为", "所以", "已经", "可以", "当前", "采用", "否决",
    "放弃", "替代", "历史", "设计", "文档", "目录", "文件", "系统", "模块",
    "功能", "接口", "数据", "处理", "检查", "验证", "测试", "更新", "修改",
    "新增", "删除", "清理", "同步", "改造", "优化", "调整", "变更", "配置",
    "项目", "仓库", "代码", "脚本", "规则", "技能", "逻辑", "流程", "方式",
    "机制", "策略", "内容", "信息", "记录", "状态", "结果", "默认", "统一",
})

_ZH_SPLIT_RE = re.compile(
    r"[\s，。、；：！？「」『』（）()\[\]【】/\\|·,.;:!?\"'`\-]+|"
    r"(?:在|的|了|与|和|及|或|对|把|被|向|从|到|中|内|外|上|下|不|未|无|只|都|再|均|也|按|按需|基于|关于|用于)"
)

# rejected 笔记里唯一机器可读的否决信号行（`## Consequences` 内的「识别信号：…」）
_SIGNAL_LINE_RE = re.compile(r"^\s*[-*]?\s*识别信号\s*[:：]\s*(.+)$", re.MULTILINE)
# 从识别信号行里取工程术语：反引号片段 + 含分隔符或足够长的 ASCII 词
_SIGNAL_CODE_RE = re.compile(r"`([^`\n]{2,60})`")
_SIGNAL_ASCII_RE = re.compile(r"(?<![\w/.-])([A-Za-z][\w./-]{3,})(?![\w/.-])")

# 抽取时的最小信息量门槛：ASCII 词要么够长，要么带工程分隔符，否则极易误命中
_ASCII_WEAK_MAX_LEN = 6
_ASCII_SEPARATORS = frozenset("._-/:=")


def _clean_term(raw: str) -> str:
    """归一化单个候选词：去掉首尾标点、赋值尾巴、路径通配后缀与引号。

    Args:
        raw: 原始候选词片段。

    Returns:
        str: 归一化后的小写词。
    """
    token = raw.strip().strip("`\"'“”「」『』()（）[]【】").strip()
    token = token.rstrip("*").rstrip("/").rstrip(".").rstrip("=").strip()
    token = re.sub(r"\s+", " ", token)
    return token.strip().lower()


def _is_weak_ascii(token: str) -> bool:
    """判断 ASCII 词是否过弱，易造成误命中。

    Args:
        token: 待判断的词。

    Returns:
        bool: 不含分隔符、无空格且长度小于阈值时返回 True。
    """
    if not token.isascii():
        return False
    if any(ch in _ASCII_SEPARATORS for ch in token) or " " in token:
        return False
    return len(token) < _ASCII_WEAK_MAX_LEN


def _compact(text: str) -> str:
    """去掉空白与强调符，用于「同一术语不同写法」的宽松比对。

    Args:
        text: 待紧凑化的文本。

    Returns:
        str: 移除空白与强调符后的小写文本。
    """
    return re.sub(r"[\s`*「」『』]", "", text.lower())


def _extract_note_terms(note: Path, title: str, text: str) -> List[str]:
    """从 rejected 笔记中提取「已否决做法」的关键词。

    只认两处来源，避免把 `## Consequences` 里的合规结论当成否决信号：
      1. `识别信号：…` 行（`## Consequences` 中显式声明的检测特征）；
      2. 文件名主题（`YYYY-MM-DD-<中文主题>.md` 的主题部分），代表被否决的做法本身。
    无识别信号行时才回退到标题，保证老笔记仍可被扫描。

    Args:
        note: rejected 笔记文件路径，用于取文件名主题。
        title: 笔记标题。
        text: 笔记全文。

    Returns:
        List[str]: 去重后的候选关键词列表。
    """
    candidates: List[str] = []
    seen_terms: set[str] = set()

    def _add(raw_token: str) -> None:
        """清洗并把单个候选词加入去重结果集，过滤过短或弱信号词。

        Args:
            raw_token: 原始候选词片段。

        Returns:
            None: 无返回值；副作用为向闭包内 candidates 追加合规词。
        """
        token = _clean_term(raw_token)
        if not token or token in _NOTE_STOPWORDS or token in seen_terms:
            return
        has_zh = bool(re.search(r"[\u4e00-\u9fff]", token))
        if has_zh:
            if len(token) < 2 or len(token) > 24:
                return
        else:
            if len(token) < 4 or _is_weak_ascii(token):
                return
        seen_terms.add(token)
        candidates.append(token)

    for signal_line in _SIGNAL_LINE_RE.findall(text):
        for span in _SIGNAL_CODE_RE.findall(signal_line):
            _add(span)
        for token in _SIGNAL_ASCII_RE.findall(_SIGNAL_CODE_RE.sub(" ", signal_line)):
            _add(token)

    # 文件名主题：被否决做法的最小完整表述，作为弱信号兜底
    slug_body = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", note.stem)
    _add(slug_body)

    if not _SIGNAL_LINE_RE.search(text):
        # 老笔记无识别信号行：退回「标题 + Problem 段 + 显式否决条目」，跳过 Consequences 等正向段
        for chunk in [title] + _fallback_chunks(text):
            cleaned = re.sub(r"^Agent Note:\s*", "", chunk).strip()
            for span in _SIGNAL_CODE_RE.findall(cleaned):
                _add(span)
            for token in _SIGNAL_ASCII_RE.findall(_SIGNAL_CODE_RE.sub(" ", cleaned)):
                _add(token)
            for seg in _ZH_SPLIT_RE.split(cleaned):
                if seg.strip() and re.search(r"[\u4e00-\u9fff]", seg):
                    _add(seg)

    return candidates


_FALLBACK_SECTION_RE = re.compile(r"^##\s+(.+?)\s*$", re.MULTILINE)
_FALLBACK_KEEP_HEADING_RE = re.compile(r"problem|问题|原因|背景", re.IGNORECASE)
_FALLBACK_REJECT_LINE_RE = re.compile(r"否决|rejected|反例|禁止这样|不可取", re.IGNORECASE)


def _fallback_chunks(text: str) -> List[str]:
    """老笔记回退取材：Problem 段全文 + 任意显式标注「否决」的行（跳过正向结论段）。

    Args:
        text: 笔记全文。

    Returns:
        List[str]: 取材片段列表。
    """
    chunks: List[str] = []
    matches = list(_FALLBACK_SECTION_RE.finditer(text))
    for idx, match in enumerate(matches):
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        body = text[match.end():end]
        if _FALLBACK_KEEP_HEADING_RE.search(match.group(1)):
            chunks.append(body)
        else:
            chunks.extend(
                line for line in body.splitlines()
                if _FALLBACK_REJECT_LINE_RE.search(line) and "采用" not in line
            )
    return chunks


def scan_rejected_notes_hints(all_content: str, repo_root: Path) -> List[Dict[str, Any]]:
    """只读扫描 .agents/notes/rejected/，提示方案是否触及历史已否决思路（不阻断）。

    Args:
        all_content: 待检查的方案全文。
        repo_root: 仓库根目录，用于定位 .agents/notes/rejected/。

    Returns:
        List[Dict[str, Any]]: 命中的历史否决提示列表；目录缺失或无命中时为空列表。
    """
    rejected_dir = repo_root / ".agents" / "notes" / "rejected"
    if not rejected_dir.is_dir() or not all_content.strip():
        return []
    lowered_plan = all_content.lower()
    compact_plan = _compact(all_content)
    hints: List[Dict[str, Any]] = []
    for note in sorted(rejected_dir.glob("*.md")):
        if note.name in {"README.md", "AGENTS.md"}:
            continue
        text = note.read_text(encoding="utf-8", errors="ignore")
        title_match = re.search(r"^#\s+Agent Note:\s*(.+)$", text, re.MULTILINE)
        title = title_match.group(1).strip() if title_match else note.stem
        candidates = _extract_note_terms(note, title, text)
        # 术语在正文里可能带空格/反引号差异（`业务后端直连本地 Agent` vs 文件名写法），故做一次紧凑比对
        matched = [t for t in candidates if t in lowered_plan or (_compact(t) and _compact(t) in compact_plan)]
        explicit_ref = note.name.lower() in lowered_plan
        if explicit_ref or len(matched) >= 2:
            rel_note = str(note.relative_to(repo_root) if note.is_relative_to(repo_root) else note)
            hints.append(
                {
                    "note_path": rel_note,
                    "title": title,
                    "matched_terms": ([note.name] if explicit_ref else []) + matched[:5],
                }
            )
    return hints


def format_markdown_report(data: Dict[str, Any]) -> str:
    """将审计结果格式化为嵌入审查报告的精简 Markdown 片段。

    输出以异常驱动：全绿时仅输出一行汇总；仅缺失/未定位/断链等异常存在时展开对应明细，
    齐全项不再逐行铺陈，控制嵌入审查报告与对话的体积。
    """
    s = data["summary"]
    lines = []
    unresolved = s.get("unresolved_count", 0)
    resolved_suffix = (
        f"（成功解析 {s['total_files_audited'] - unresolved} / 未解析 {unresolved}）"
        if unresolved
        else ""
    )
    lines.append(
        f"### 前置审计 (Plan Audit Guard): 阻断 {s['blockers_count']} / 引用源码 {s['total_files_audited']} 个{resolved_suffix}"
    )

    if unresolved:
        lines.append(
            f"- ⚠️ 有 {unresolved} 条引用路径未能在仓库中定位，已排除出审计范围，需人工核对"
        )

    if data.get("prior_review"):
        prior_path = data["prior_review"]["path"]
        lines.append(f"- 触发二审模式: 已存在历史审查报告 `{prior_path}`")

    for hint in data.get("rejected_notes_hints") or []:
        terms = "、".join(hint.get("matched_terms") or [])
        lines.append(
            f"- ⚠️ 命中已否决方案：`{hint['note_path']}`（{hint['title']}；命中词：{terms}），请确认已规避"
        )

    if data["structure_check"]:
        missing = [
            name
            for name, item in data["structure_check"].items()
            if not item["exists"]
        ]
        if missing:
            lines.append(f"- 文档完备性: 缺失 `{', '.join(missing)}`")
        else:
            lines.append(f"- 文档完备性 {len(data['structure_check'])}/{len(data['structure_check'])}")

    if data["broken_links"]:
        lines.append("")
        lines.append("#### 断链（计划路径不存在）")
        for bl in data["broken_links"][:10]:
            lines.append(f"- `{bl['source_doc']}` → `{bl['target_link']}`")
        remaining_links = len(data["broken_links"]) - 10
        if remaining_links > 0:
            lines.append(f"- …另有 {remaining_links} 条断链未展开")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="方案与实施计划前置自动化静态审计工具")
    parser.add_argument("target", help="目标任务目录或 plan.md 路径")
    parser.add_argument("--format", choices=["text", "markdown", "json"], default="text", help="输出格式")
    args = parser.parse_args()

    target_path = Path(args.target).resolve()
    if not target_path.exists():
        print(f"❌ 错误: 目标路径不存在: {target_path}", file=sys.stderr)
        sys.exit(1)

    repo_root = find_repo_root(target_path)
    report = audit_plan_structure(target_path, repo_root)

    if args.format == "json":
        print(json.dumps(report, ensure_ascii=False, indent=2))
    elif args.format == "markdown":
        print(format_markdown_report(report))
    else:
        print("=" * 68)
        print(" 🔍 方案设计前置静态审计结果 (Plan Audit Guard)")
        print("=" * 68)
        print(f"目标: {report['target_path']}")
        print(f"阻断项: {report['summary']['blockers_count']} | 引用源码: {report['summary']['total_files_audited']} 个")
        if report.get("prior_review"):
            print(f"历史审查: 发现既有审查报告 -> {report['prior_review']['path']}")
        print("-" * 68)

        if report["structure_check"]:
            missing = [k for k, v in report["structure_check"].items() if not v["exists"]]
            if missing:
                print("【文档完备性缺失】")
                for k in missing:
                    print(f"  ❌ {k:15} - {report['structure_check'][k]['description']}")
            else:
                total = len(report["structure_check"])
                print(f"【文档完备性】{total}/{total} 全备")
            print("-" * 68)

        if report["broken_links"]:
            print("【⚠️ 文档内部断链】")
            for bl in report["broken_links"]:
                print(f"  🔗 {bl['source_doc']} -> 目标 '{bl['target_link']}' 不存在")
            print("-" * 68)

        if report.get("rejected_notes_hints"):
            print("【⚠️ 命中已否决历史决策】")
            for hint in report["rejected_notes_hints"]:
                terms = ", ".join(hint.get("matched_terms") or [])
                print(f"  ⚠️ {hint['note_path']} ({hint['title']}) | 命中词: {terms}")
            print("-" * 68)

        print("审计完成。")


if __name__ == "__main__":
    main()
