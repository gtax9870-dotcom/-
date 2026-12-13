#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""extract.html의 카탈로그 블록을 cbam.html에서 다시 채웁니다.

    python3 tools/sync_catalog.py          # 파일을 고칩니다
    python3 tools/sync_catalog.py --check  # 고칠 것이 있으면 종료 코드 1

페이지는 단일 파일이어야 해서(서버 없이 열려야 함) 상수 JSON을 안에 넣습니다.
그 JSON이 cbam.html과 어긋나면 tests/test_aiextract.py가 실패합니다 — 계수를
한 곳에서만 관리하겠다는 약속을 테스트가 지키게 한 것입니다.
"""
from __future__ import annotations

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from aiextract import catalog  # noqa: E402

PAGE = os.path.join(ROOT, "extract.html")
BLOCK = re.compile(r'(<script id="catalog" type="application/json">)(.*?)(</script>)', re.S)


def build() -> str:
    cat = catalog.load()
    payload = {
        "goods": [{k: g.get(k) for k in ("k", "n", "code", "sector", "base", "bm")} for g in cat.goods],
        "factor": {str(y): v for y, v in sorted(cat.factor.items())},
        "ranges": {sec: list(rng) for sec, rng in catalog.FACTOR_RANGE.items()},
    }
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def main() -> int:
    check = "--check" in sys.argv
    with open(PAGE, encoding="utf-8") as f:
        page = f.read()
    m = BLOCK.search(page)
    if not m:
        print("extract.html에 catalog 블록이 없습니다", file=sys.stderr)
        return 2
    new = build()
    if m.group(2) == new:
        print("카탈로그가 이미 cbam.html과 같습니다")
        return 0
    if check:
        print("카탈로그가 cbam.html과 다릅니다 — python3 tools/sync_catalog.py", file=sys.stderr)
        return 1
    page = page[:m.start(2)] + new + page[m.end(2):]
    with open(PAGE, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"extract.html 카탈로그 갱신: 품목 {len(json.loads(new)['goods'])}개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
