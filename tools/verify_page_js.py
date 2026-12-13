#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""extract.html 안의 JavaScript가 Python 모듈과 같은 답을 내는지 확인합니다.

    python3 tools/verify_page_js.py

브라우저 없이 dukpy(Duktape)로 페이지의 스크립트를 실행합니다. 페이지는
DOM·해시 부분을 빼고 파서·검증·산정 함수만 떼어 내 실행하고, 같은 예제 문서로
Python(aiextract)과 결과를 맞춰 봅니다. dukpy가 없으면 건너뜁니다.
"""
from __future__ import annotations

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from aiextract import catalog, emit  # noqa: E402

PAGE = os.path.join(ROOT, "extract.html")
SAMPLES = {
    "invoice": os.path.join(ROOT, "examples", "ai-extract", "invoice-steel-ko.txt"),
    "alu": os.path.join(ROOT, "examples", "ai-extract", "invoice-alu-bad-ko.txt"),
    "bill": os.path.join(ROOT, "examples", "ai-extract", "bill-power-ko.txt"),
    "billbad": os.path.join(ROOT, "examples", "ai-extract", "bill-power-bad-ko.txt"),
}
AS_OF = "2026-12-13"


def page_logic() -> str:
    with open(PAGE, encoding="utf-8") as f:
        page = f.read()
    m = re.search(r"<script>(.*?)</script>", page, re.S)
    if not m:
        raise SystemExit("extract.html에서 스크립트를 찾지 못했습니다")
    script = m.group(1)
    # DOM·화면·해시(async) 부분은 떼어 냅니다 — 순수 로직만 비교합니다.
    for marker in ("/* ── 해시", "/* ── 화면"):
        if marker in script:
            script = script[:script.index(marker)]
    return script


def run_js(samples: dict) -> dict:
    import dukpy

    catalog_json = json.dumps(
        {"goods": [{k: g.get(k) for k in ("k", "n", "code", "sector", "base", "bm")} for g in catalog.load().goods],
         "factor": {str(y): v for y, v in catalog.load().factor.items()},
         "ranges": {s: list(r) for s, r in catalog.FACTOR_RANGE.items()}},
        ensure_ascii=False)
    prelude = f"""
    var document = {{getElementById: function(id){{ return {{textContent: {json.dumps(catalog_json)}}}; }}}};
    """
    tail = """
    var out = {};
    var AS_OF = '2026-12-13';
    var SAMPLES = %s;
    for (var key in SAMPLES) {
      var rec = parseDoc(SAMPLES[key], 'text');
      rec.findings = validateDoc(rec, AS_OF);
      out[key] = {
        doc: rec.document,
        lines: rec.lines.map(function(l){ return {no:l.no, hs:l.hs_code, qty:l.quantity, unit:l.unit,
          qty_t:l.quantity_t, price:l.unit_price, amount:l.amount, ef:l.emission_factor,
          ef_unit:l.emission_factor_unit, goods:l.goods_key, sector:l.sector}; }),
        totals: rec.totals,
        findings: rec.findings.map(function(f){ return [f.code, f.severity, f.line]; }),
        counts: countsOf(rec.findings)
      };
      if (out[key].counts.error === 0 && rec.document.type === 'invoice') {
        out[key].estimate = estimateDoc(rec, 2026, 82.32, 1434, 'actual');
      }
    }
    JSON.stringify(out);
    """ % json.dumps(samples, ensure_ascii=False)
    return json.loads(dukpy.evaljs(prelude + page_logic() + tail))


def python_side(samples: dict) -> dict:
    out = {}
    for key, text in samples.items():
        result = emit.analyze(text, as_of=AS_OF, mode="actual")
        rec = result["record"]
        out[key] = {
            "doc": rec["document"],
            "lines": [{k: l.get(k) for k in ("no", "hs_code", "quantity", "unit", "quantity_t",
                                             "unit_price", "amount", "emission_factor",
                                             "emission_factor_unit", "goods_key", "sector")}
                      for l in rec["lines"]],
            "totals": rec["totals"],
            "findings": [[f["code"], f["severity"], f["line"]] for f in rec["findings"]],
            "counts": result["counts"],
        }
        if result["estimate"]:
            out[key]["estimate"] = result["estimate"]
    return out


def main() -> int:
    try:
        import dukpy  # noqa: F401
    except ImportError:
        print("dukpy가 없어 건너뜁니다 (pip install dukpy)")
        return 0
    samples = {k: open(p, encoding="utf-8").read() for k, p in SAMPLES.items()}
    js = run_js(samples)
    py = python_side(samples)
    problems = []
    for key in samples:
        a, b = js[key], py[key]
        for field in ("doc", "totals", "counts"):
            if a[field] != b[field]:
                problems.append((key, field, a[field], b[field]))
        if [(c, s, l) for c, s, l in a["findings"]] != [(c, s, l) for c, s, l in b["findings"]]:
            problems.append((key, "findings",
                             [(c, s, l) for c, s, l in a["findings"]],
                             [(c, s, l) for c, s, l in b["findings"]]))
        js_lines = [{k: v for k, v in l.items()} for l in a["lines"]]
        map_keys = {"hs": "hs_code", "qty": "quantity", "qty_t": "quantity_t", "price": "unit_price",
                    "amount": "amount", "ef": "emission_factor", "ef_unit": "emission_factor_unit",
                    "goods": "goods_key"}
        for jl, pl in zip(js_lines, b["lines"]):
            for jk, pk in map_keys.items():
                if jl[jk] != pl[pk]:
                    problems.append((key, f"line.{pk}", jl[jk], pl[pk]))
        if "estimate" in a and "estimate" in b:
            if a["estimate"]["totals"] != b["estimate"]["totals"]:
                problems.append((key, "estimate.totals", a["estimate"]["totals"], b["estimate"]["totals"]))
    if problems:
        for p in problems:
            print("불일치:", p[0], p[1], "\n  JS:", p[2], "\n  PY:", p[3])
        return 1
    print(f"페이지 JS와 Python이 같은 결과: 예제 {len(samples)}건 · 지적 {sum(len(v['findings']) for v in js.values())}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
