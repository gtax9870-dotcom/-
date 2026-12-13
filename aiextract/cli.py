#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""명령줄 인터페이스.

    python3 -m aiextract extract  examples/ai-extract/invoice-steel-ko.txt
    python3 -m aiextract extract  examples/ai-extract/invoice-steel-ko.pdf
    cat doc.txt | python3 -m aiextract analyze --year 2027 --price 85 --fx 1450
    python3 -m aiextract validate record.json
    python3 -m aiextract estimate steel_flat --tons 1000 --year 2030
    python3 -m aiextract goods
    python3 -m aiextract schema
    python3 -m aiextract serve            # MCP (stdio)

종료 코드: 0 정상, 1 error 지적 있음, 2 입력·실행 오류.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Dict, List, Optional

from . import catalog as _catalog
from . import emit as _emit
from . import parser as _parser
from . import pdftext
from . import validate as _validate


def _read_input(path: Optional[str], pdf_backend: str) -> Dict[str, object]:
    if not path or path == "-":
        text = sys.stdin.read()
        return {"text": text, "source": "text", "meta": {}}
    if path.lower().endswith(".pdf"):
        with open(path, "rb") as f:
            data = f.read()
        text, stats = pdftext.extract_text(data, backend=pdf_backend)
        if not text.strip():
            raise SystemExit(f"PDF에서 텍스트를 찾지 못했습니다({stats.get('backend')}). "
                             "스캔 이미지 PDF라면 OCR이 필요합니다.")
        return {"text": text, "source": "pdf", "meta": stats}
    with open(path, encoding="utf-8") as f:
        return {"text": f.read(), "source": "text", "meta": {}}


def _print(obj: object, compact: bool = False) -> None:
    if compact:
        print(json.dumps(obj, ensure_ascii=False))
    else:
        print(json.dumps(obj, ensure_ascii=False, indent=2))


def _human(analysis: Dict[str, object]) -> str:
    rec = analysis["record"]
    doc = rec["document"]
    counts = analysis["counts"]
    out: List[str] = []
    label = {"invoice": "송품장", "bill": "고지서", "unknown": "알 수 없음"}[doc["type"]]
    out.append(f"문서: {label} {doc.get('number') or '(번호 없음)'} · 발행 {doc.get('issued_at') or '—'} · "
               f"{doc.get('currency') or '통화 미상'}")
    if rec["lines"]:
        out.append(f"품목 {len(rec['lines'])}줄 · 수량 {rec['totals'].get('quantity_t') or 0:g}톤 · "
                   f"금액 {rec['totals'].get('amount') or 0:,.2f}")
    else:
        out.append(f"사용량 {rec['totals'].get('usage')} · 청구 {rec['totals'].get('amount') or 0:,.0f}")
    out.append(f"지적: error {counts['error']} · warn {counts['warn']} · info {counts['info']}")
    mark = {"error": "✗", "warn": "!", "info": "·"}
    for f in rec["findings"]:
        where = f" (줄 {f['line']})" if f.get("line") else ""
        out.append(f"  {mark[f['severity']]} [{f['code']}]{where} {f['message']}")
    est = analysis.get("estimate")
    if est:
        t = est["totals"]
        out.append(f"CBAM {est['year']}년 · 인증서 {t['certificates']:,.1f}장 · €{t['cost_eur']:,.0f} "
                   f"(약 {t['cost_krw']:,.0f}원)")
    elif analysis.get("blocked"):
        out.append("산정 보류 — error 지적을 먼저 고쳐야 합니다.")
    return "\n".join(out)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(prog="aiextract", description="송품장·고지서 자동 추출·검증 (오픈코어 프로토타입)")
    sub = ap.add_subparsers(dest="cmd")

    p_ex = sub.add_parser("extract", help="문서에서 필드를 추출합니다")
    p_ex.add_argument("path", nargs="?", help="txt/md/csv/pdf 경로 (없으면 표준입력)")
    p_ex.add_argument("--pdf-backend", default="auto", choices=["auto", "builtin", "pypdf", "fitz"])
    p_ex.add_argument("--compact", action="store_true")

    p_an = sub.add_parser("analyze", help="추출·검증·CBAM 산정")
    p_an.add_argument("path", nargs="?")
    p_an.add_argument("--pdf-backend", default="auto", choices=["auto", "builtin", "pypdf", "fitz"])
    p_an.add_argument("--year", type=int, default=2026)
    p_an.add_argument("--price", type=float, default=82.32)
    p_an.add_argument("--fx", type=float, default=1434)
    p_an.add_argument("--mode", default="actual", choices=["default", "actual"])
    p_an.add_argument("--as-of", default="2026-12-13")
    p_an.add_argument("--json", action="store_true", help="사람용 요약 대신 JSON")

    p_va = sub.add_parser("validate", help="추출 레코드(JSON)를 검증합니다")
    p_va.add_argument("path", nargs="?")
    p_va.add_argument("--as-of", default="2026-12-13")

    p_es = sub.add_parser("estimate", help="품목·물량으로 인증서 비용 계산")
    p_es.add_argument("goods_key")
    p_es.add_argument("--tons", type=float, required=True)
    p_es.add_argument("--year", type=int, default=2026)
    p_es.add_argument("--price", type=float, default=82.32)
    p_es.add_argument("--fx", type=float, default=1434)

    sub.add_parser("goods", help="CBAM 품목표")
    p_sc = sub.add_parser("schema", help="JSON·MCP 도구 스키마")
    p_sc.add_argument("--json", action="store_true", default=True)

    p_sv = sub.add_parser("serve", help="MCP 서버(stdio)")
    p_sv.add_argument("--quiet", action="store_true")

    args = ap.parse_args(argv)
    if not args.cmd:
        ap.print_help()
        return 2

    try:
        if args.cmd == "extract":
            data = _read_input(args.path, args.pdf_backend)
            rec = _parser.parse(data["text"], source=data["source"])
            rec["findings"] = _validate.validate(rec)
            _print(rec, compact=args.compact)
            return 1 if any(f["severity"] == "error" for f in rec["findings"]) else 0

        if args.cmd == "analyze":
            data = _read_input(args.path, args.pdf_backend)
            result = _emit.analyze(data["text"], year=args.year, price=args.price, fx=args.fx,
                                   mode=args.mode, as_of=args.as_of, source=data["source"])
            if args.json:
                _print(result)
            else:
                print(_human(result))
            return 1 if result["counts"]["error"] else 0

        if args.cmd == "validate":
            data = _read_input(args.path, "auto")
            try:
                rec = json.loads(data["text"])
            except json.JSONDecodeError as e:
                raise SystemExit(f"JSON을 읽지 못했습니다: {e}")
            findings = _validate.validate(rec, as_of=args.as_of)
            _print({"findings": findings, "counts": _validate.summarize(findings)})
            return 1 if any(f["severity"] == "error" for f in findings) else 0

        if args.cmd == "estimate":
            est = _catalog.load().estimate(args.goods_key, args.tons, args.year, args.price, args.fx)
            est["goods"] = _catalog.load().by_key(args.goods_key)
            _print(est)
            return 0

        if args.cmd == "goods":
            for g in _catalog.load().goods:
                print(f"{str(g.get('k')):16s} {str(g.get('code')):16s} 기본값 {g.get('base'):>6} "
                      f"벤치마크 {g.get('bm'):>6}  {g.get('n')}")
            return 0

        if args.cmd == "schema":
            _print(_emit.api_schema())
            return 0

        if args.cmd == "serve":
            from . import mcp as _mcp

            _mcp.serve()
            return 0
    except BrokenPipeError:
        return 0
    except SystemExit as e:
        print(str(e), file=sys.stderr)
        return 2
    except FileNotFoundError as e:
        print(f"파일을 찾지 못했습니다: {e.filename}", file=sys.stderr)
        return 2
    ap.print_help()
    return 2
