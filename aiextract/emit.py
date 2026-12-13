#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""JSON 스키마 · MCP 도구 정의 · 산정 연결.

'AI 기능'의 접점은 여기입니다. 모델을 부르는 대신, 결정적 파서·검증기를
에이전트가 부를 수 있는 도구(함수)로 감쌉니다. 에이전트는 문장을 만들고,
숫자는 이 모듈이 만듭니다 — 환각이 숫자에 닿지 못하게 하는 구조입니다.
"""
from __future__ import annotations

from typing import Dict, List, Optional

from . import catalog as _catalog
from . import parser as _parser
from . import validate as _validate

VERSION = "0.1.0"
SERVER_NAME = "opencore-extract"

# 입력/출력 스키마 — MCP·HTTP 어느 쪽으로 감싸도 같은 것을 씁니다.
JSON_SCHEMA = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "$id": "https://james-tax-quiz-60.web.app/extract#record",
    "title": "opencore.extract record",
    "type": "object",
    "required": ["schema", "document", "lines", "totals", "findings"],
    "properties": {
        "schema": {"const": _parser.SCHEMA},
        "source": {"type": "object", "properties": {
            "kind": {"enum": ["text", "pdf", "csv", "json"]},
            "chars": {"type": "integer"},
            "sha256_16": {"type": "string"}}},
        "document": {"type": "object", "properties": {
            "type": {"enum": ["invoice", "bill", "unknown"]},
            "number": {"type": ["string", "null"]},
            "issued_at": {"type": ["string", "null"], "format": "date"},
            "due_at": {"type": ["string", "null"], "format": "date"},
            "currency": {"type": ["string", "null"]},
            "supplier": {"type": ["string", "null"]},
            "buyer": {"type": ["string", "null"]},
            "business_no": {"type": ["string", "null"]},
            "business_no_valid": {"type": "boolean"},
            "period": {"type": ["object", "null"]},
            "year": {"type": ["integer", "null"]}}},
        "lines": {"type": "array", "items": {"type": "object", "properties": {
            "no": {"type": "integer"},
            "description": {"type": "string"},
            "hs_code": {"type": ["string", "null"]},
            "quantity": {"type": ["number", "null"]},
            "unit": {"type": ["string", "null"]},
            "quantity_t": {"type": ["number", "null"]},
            "unit_price": {"type": ["number", "null"]},
            "amount": {"type": ["number", "null"]},
            "net_weight_kg": {"type": ["number", "null"]},
            "emission_factor": {"type": ["number", "null"]},
            "emission_factor_unit": {"type": ["string", "null"]},
            "goods_key": {"type": ["string", "null"]},
            "sector": {"type": ["string", "null"]},
            "default_ef": {"type": ["number", "null"]}}}},
        "totals": {"type": "object"},
        "findings": {"type": "array", "items": {"type": "object", "properties": {
            "code": {"type": "string"},
            "severity": {"enum": ["error", "warn", "info"]},
            "message": {"type": "string"},
            "field": {"type": "string"},
            "line": {"type": ["integer", "null"]},
            "evidence": {"type": "object"}}}},
    },
}

_TOOLS = [
    {
        "name": "extract_document",
        "description": "송품장·고지서 텍스트에서 문서정보·품목줄·합계를 결정적으로 추출합니다. "
                       "값을 추측해 채우지 않습니다. PDF는 서버에서 텍스트로 먼저 변환합니다.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "text": {"type": "string", "description": "문서 텍스트(줄바꿈 포함)"},
                "hint": {"type": "string", "enum": ["invoice", "bill"],
                         "description": "문서 종류를 알고 있으면 알려 주세요(자동 판별보다 정확)."},
            },
            "required": ["text"],
        },
    },
    {
        "name": "validate_document",
        "description": "추출 레코드의 이상치(단위·HS코드·배출계수·합계)를 검증하고 심각도별 지적을 돌려줍니다.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "record": {"type": "object", "description": "extract_document의 출력"},
                "as_of": {"type": "string", "format": "date", "description": "기준일(기본 2026-12-13)"},
            },
            "required": ["record"],
        },
    },
    {
        "name": "analyze_document",
        "description": "추출·검증·CBAM 인증서 산정을 한 번에 수행합니다. error가 있으면 산정하지 않습니다.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "text": {"type": "string"},
                "year": {"type": "integer", "minimum": 2026, "maximum": 2034},
                "price": {"type": "number", "description": "인증서 가격(€/t). 기본 82.32"},
                "fx": {"type": "number", "description": "원/€. 기본 1434"},
                "mode": {"type": "string", "enum": ["default", "actual"],
                         "description": "default=EU 기본값, actual=문서의 실측 배출계수"},
                "as_of": {"type": "string", "format": "date"},
            },
            "required": ["text"],
        },
    },
    {
        "name": "estimate_cbam",
        "description": "품목·물량·연도로 내재배출량·무상할당 조정·인증서 수량·비용을 계산합니다(/cbam 페이지와 같은 식).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "goods_key": {"type": "string"},
                "tons": {"type": "number"},
                "year": {"type": "integer"},
                "price": {"type": "number"},
                "fx": {"type": "number"},
                "cscf": {"type": "number"},
            },
            "required": ["goods_key", "tons", "year"],
        },
    },
    {
        "name": "list_cbam_goods",
        "description": "이 도구가 아는 CBAM 품목과 기본값·벤치마크 목록입니다.",
        "inputSchema": {"type": "object", "properties": {}},
    },
]


def tools() -> List[Dict[str, object]]:
    return [dict(t) for t in _TOOLS]


def api_schema() -> Dict[str, object]:
    """CLI·HTTP·MCP 어디에 붙여도 되는 한 장짜리 정의."""
    return {
        "name": SERVER_NAME,
        "version": VERSION,
        "transport": ["mcp/stdio (JSON-RPC 2.0)", "cli", "http (선택)"],
        "record_schema": JSON_SCHEMA,
        "tools": tools(),
        "constants_source": "cbam.html (GOODS·FACTOR·MARKUP)",
    }


def estimate_record(record: Dict[str, object], year: int = 2026, price: float = 82.32,
                    fx: float = 1434.0, mode: str = "default",
                    cat: Optional[_catalog.Catalog] = None) -> Dict[str, object]:
    """레코드 → CBAM 인증서 산정. mode=actual이면 줄의 실측 계수를 씁니다."""
    cat = cat or _catalog.load()
    out_lines: List[Dict[str, object]] = []
    totals = {"certificates": 0.0, "cost_eur": 0.0, "cost_krw": 0.0,
              "embedded_tco2e": 0.0, "net_tco2e": 0.0, "unmatched_t": 0.0}
    for ln in record.get("lines", []):
        key = ln.get("goods_key")
        tons = float(ln.get("quantity_t") or 0)
        if not key or tons <= 0:
            totals["unmatched_t"] = round(totals["unmatched_t"] + tons, 6)
            continue
        g = cat.by_key(str(key))
        if g is None:
            totals["unmatched_t"] = round(totals["unmatched_t"] + tons, 6)
            continue
        ef = ln.get("emission_factor")
        ef_t = None
        if ef is not None:
            ef_t = float(ef) * 1000.0 if ln.get("emission_factor_unit") == "per_kg" else float(ef)
        actual = ef_t if mode == "actual" and ef_t else None
        est = cat.estimate(str(key), tons, year, price, fx)
        if actual:
            # 실측: 가산 없음, 조정은 그대로
            f = cat.factor_of(year)
            adj = f * float(g.get("bm", 0.0))
            net = max(0.0, actual - adj)
            est = {"embedded_per_tonne": actual, "free_allocation_factor": f,
                   "adjustment_per_tonne": adj, "net_per_tonne": net,
                   "certificates": net * tons, "cost_eur": net * tons * price,
                   "cost_krw": net * tons * price * fx}
        out_lines.append({
            "no": ln.get("no"), "goods_key": key, "goods_name": g.get("n"),
            "tons": tons, "mode": "actual" if actual else "default",
            "embedded_per_tonne": round(float(est["embedded_per_tonne"]), 4),
            "net_per_tonne": round(float(est["net_per_tonne"]), 4),
            "certificates": round(float(est["certificates"]), 3),
            "cost_eur": round(float(est["cost_eur"]), 2),
            "cost_krw": round(float(est["cost_krw"]), 0),
        })
        totals["certificates"] += float(est["certificates"])
        totals["cost_eur"] += float(est["cost_eur"])
        totals["cost_krw"] += float(est["cost_krw"])
        totals["embedded_tco2e"] += float(est["embedded_per_tonne"]) * tons
        totals["net_tco2e"] += float(est["net_per_tonne"]) * tons
    for k in ("certificates", "embedded_tco2e", "net_tco2e"):
        totals[k] = round(totals[k], 3)
    totals["cost_eur"] = round(totals["cost_eur"], 2)
    totals["cost_krw"] = round(totals["cost_krw"], 0)
    return {
        "year": year, "price_eur": price, "fx_krw_per_eur": fx, "mode": mode,
        "lines": out_lines, "totals": totals,
        "assumptions": [
            "EU 기본값 사용 시 해마다 가산(2026 +10%, 2027 +20%, 2028~ +30%, 비료 +1%)이 붙습니다."
            if mode == "default" else "실측값은 제3자 검증을 전제로 하며, 검증되지 않으면 기본값으로 되돌아갑니다.",
            "전기·수입 전구물질의 간접배출과 제9조 탄소가격 공제는 /cbam 페이지와 같이 다루지 않습니다.",
            "인증서 가격은 2026년 3분기 공식가 €82.32를 기본값으로 씁니다 — 신고 시점 값으로 바꾸세요.",
        ],
    }


def analyze(text: str, year: int = 2026, price: float = 82.32, fx: float = 1434.0,
            mode: str = "actual", as_of: str = "2026-12-13",
            source: str = "text", hint: Optional[str] = None) -> Dict[str, object]:
    """추출 → 검증 → (오류 없을 때) 산정. 에이전트가 부르는 한 번의 도구 호출."""
    cat = _catalog.load()
    record = _parser.parse(text, cat=cat, source=source)
    if hint in ("invoice", "bill"):
        record["document"]["type"] = hint
    findings = _validate.validate(record, as_of=as_of, cat=cat)
    record["findings"] = findings
    counts = _validate.summarize(findings)
    result: Dict[str, object] = {
        "record": record,
        "counts": counts,
        "estimate": None,
        "blocked": counts["error"] > 0,
    }
    if counts["error"] == 0 and record["document"]["type"] == "invoice":
        result["estimate"] = estimate_record(record, year=year, price=price, fx=fx, mode=mode, cat=cat)
    return result
