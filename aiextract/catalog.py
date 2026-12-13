#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CBAM 상수 카탈로그 — cbam.html 한 파일에서 읽어 옵니다.

계산기 페이지에 박혀 있는 값(GOODS·FACTOR·MARKUP)을 코드에 복사하지 않고
HTML에서 파싱합니다. 페이지에서 계수를 고치면 추출기·검증기·API가 같은 날
같이 따라오고, 값이 두 곳에서 어긋나는 사고를 막습니다. tests/test_calculators.py
가 쓰는 방식과 같습니다(정규식 + 괄호 깊이 세기).
"""
from __future__ import annotations

import os
import re
from typing import Dict, List

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CBAM_PAGE = os.path.join(ROOT, "cbam.html")


def _read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()


def _js_block(js: str, name: str, opener: str) -> str:
    """`const NAME = { ... }` 또는 `[ ... ]`의 속 내용을 괄호 깊이로 잘라 냅니다."""
    m = re.search(rf"(?:const|let|var)\s+{name}\s*=\s*(\{opener})", js)
    if not m:
        raise AssertionError(f"상수 {name} 를 cbam.html에서 찾지 못했습니다")
    closer = "}" if opener == "{" else "]"
    depth, i = 1, m.end()
    while depth and i < len(js):
        if js[i] == opener:
            depth += 1
        elif js[i] == closer:
            depth -= 1
        i += 1
    return js[m.end():i - 1]


_JS_FIELD = re.compile(
    r"(\w+)\s*:\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"|(-?[\d.]+)|(true|false))"
)


def _parse_objects(block: str) -> List[Dict[str, object]]:
    """"{k:'a', base:1.5, safe:true}" 덩어리를 dict 목록으로 바꿉니다."""
    out: List[Dict[str, object]] = []
    depth = 0
    start = None
    for i, ch in enumerate(block):
        if ch == "{":
            if depth == 0:
                start = i + 1
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0 and start is not None:
                body = block[start:i]
                item: Dict[str, object] = {}
                for f in _JS_FIELD.finditer(body):
                    key = f.group(1)
                    if f.group(2) is not None:
                        val: object = f.group(2)
                    elif f.group(3) is not None:
                        val = f.group(3)
                    elif f.group(4) is not None:
                        raw = f.group(4)
                        val = float(raw) if "." in raw else int(raw)
                    else:
                        val = f.group(5) == "true"
                    item[key] = val
                out.append(item)
                start = None
    return out


class Catalog:
    """페이지에서 읽어 온 품목·계수표. 실패하면 조용히 넘어가지 않고 예외를 냅니다."""

    def __init__(self, page_path: str = CBAM_PAGE):
        js = "\n".join(re.findall(r"(?is)<script[^>]*>(.*?)</script>", _read(page_path)))
        self.goods: List[Dict[str, object]] = _parse_objects(_js_block(js, "GOODS", "["))
        factor_body = _js_block(js, "FACTOR", "{")
        self.factor: Dict[int, float] = {
            int(y): float(v) for y, v in re.findall(r"(\d{4})\s*:\s*([\d.]+)", factor_body)
        }
        if not self.goods or len(self.factor) < 5:
            raise AssertionError("cbam.html의 GOODS/FACTOR를 읽지 못했습니다")

    # ── 조회 ──────────────────────────────────────────────────
    def by_key(self, key: str) -> Dict[str, object] | None:
        return next((g for g in self.goods if g.get("k") == key), None)

    def by_code(self, hs_code: str) -> Dict[str, object] | None:
        """HS/CN 코드를 카탈로그 품목에 붙입니다. 가장 긴 접두사 일치를 씁니다."""
        digits = re.sub(r"\D", "", hs_code or "")
        if not digits:
            return None
        best = None
        best_len = 0
        for g in self.goods:
            gd = re.sub(r"\D", "", str(g.get("code", "")))
            if not gd or gd == "":
                continue
            if digits.startswith(gd) or gd.startswith(digits[:len(gd)]):
                if len(gd) > best_len:
                    best, best_len = g, len(gd)
        return best

    def is_cbam_code(self, hs_code: str) -> bool:
        return self.by_code(hs_code) is not None

    def factor_of(self, year: int) -> float:
        if year >= 2034:
            return 0.0
        return self.factor.get(year, 0.0)

    def markup_of(self, sector: str, year: int) -> float:
        if sector == "fert":
            return 0.01
        if year <= 2026:
            return 0.10
        if year == 2027:
            return 0.20
        return 0.30

    def default_emissions(self, goods: Dict[str, object], year: int, actual: float | None = None) -> float:
        """톤당 내재배출량 — cbam.html computeYear()와 같은 식."""
        mark = 0.0 if actual else self.markup_of(str(goods.get("sector")), year)
        base = actual if actual else float(goods.get("base", 0.0))
        return base * (1 + mark)

    def estimate(self, goods_key: str, tons: float, year: int, price: float, fx: float,
                 cscf: float = 1.0) -> Dict[str, float]:
        """인증서 수량·비용 — cbam.html computeYear()를 그대로 옮긴 것."""
        g = self.by_key(goods_key)
        if g is None:
            raise KeyError(f"품목 키를 찾지 못했습니다: {goods_key}")
        e_total = self.default_emissions(g, year)
        f = self.factor_of(year)
        adj = f * cscf * float(g.get("bm", 0.0))
        net = max(0.0, e_total - adj)
        certs = net * tons
        cost_eur = certs * price
        return {
            "embedded_per_tonne": e_total,
            "free_allocation_factor": f,
            "adjustment_per_tonne": adj,
            "net_per_tonne": net,
            "certificates": certs,
            "cost_eur": cost_eur,
            "cost_krw": cost_eur * fx,
        }


# 감시 범위: 품목군별로 '이 범위를 벗어나면 단위나 계수를 잘못 적었다'고 보는 구간.
# CBAM 기본값(2025/2621·2026/1740)과 실측 사례를 넉넉히 감싸는 폭입니다.
FACTOR_RANGE = {
    "cement": (0.30, 2.50),
    "steel": (0.30, 4.50),
    "alu": (0.05, 6.00),
    "fert": (0.50, 6.00),
    "hydrogen": (5.00, 30.00),
}

_CACHE: Dict[str, Catalog] = {}


def load(page_path: str = CBAM_PAGE) -> Catalog:
    if page_path not in _CACHE:
        _CACHE[page_path] = Catalog(page_path)
    return _CACHE[page_path]
