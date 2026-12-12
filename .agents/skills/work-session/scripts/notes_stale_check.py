#!/usr/bin/env python3
"""只读扫描 .agents/notes/proposed/ 中超过指定天数的未拍板草案。"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path
from typing import Any

DATE_RE = re.compile(r"^Date:\s*(\d{4}-\d{2}-\d{2})\s*$", re.MULTILINE)
TITLE_RE = re.compile(r"^#\s+Agent Note:\s*(.+?)\s*$", re.MULTILINE)


def find_stale_proposed_notes(
    repo_root: Path,
    days: int = 14,
    today: dt.date | None = None,
) -> list[dict[str, Any]]:
    """返回 Date 距今超过 days 天的 proposed 笔记列表。"""
    ref_today = today or dt.date.today()
    proposed_dir = repo_root / ".agents" / "notes" / "proposed"
    if not proposed_dir.is_dir():
        return []
    stale: list[dict[str, Any]] = []
    for md in sorted(proposed_dir.glob("*.md")):
        if md.name in {"README.md", "AGENTS.md"}:
            continue
        text = md.read_text(encoding="utf-8", errors="ignore")
        m_date = DATE_RE.search(text)
        if not m_date:
            continue
        try:
            note_date = dt.date.fromisoformat(m_date.group(1))
        except ValueError:
            continue
        age = (ref_today - note_date).days
        if age >= days:
            m_title = TITLE_RE.search(text)
            stale.append(
                {
                    "path": str(md.relative_to(repo_root)),
                    "title": m_title.group(1) if m_title else md.stem,
                    "date": note_date.isoformat(),
                    "age_days": age,
                }
            )
    return stale


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="扫描 .agents/notes/proposed/ 超期未拍板草案")
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parents[4],
        help="主仓根目录路径",
    )
    parser.add_argument("--days", type=int, default=14, help="超期天数阈值（默认 14）")
    parser.add_argument("--json", action="store_true", help="输出 JSON 格式")
    args = parser.parse_args(argv)

    stale = find_stale_proposed_notes(args.repo_root.resolve(), days=args.days)
    if args.json:
        print(json.dumps({"days_threshold": args.days, "count": len(stale), "stale_notes": stale}, ensure_ascii=False, indent=2))
    elif not stale:
        print(f"[OK] .agents/notes/proposed/ 无超过 {args.days} 天未流转草案")
    else:
        print(f"[WARN] 发现 {len(stale)} 份超过 {args.days} 天未流转草案：")
        for item in stale:
            print(f"  - {item['path']} ({item['date']}, {item['age_days']}天): {item['title']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
