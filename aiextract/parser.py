#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""송품장·고지서 텍스트 → 구조화 레코드.

LLM을 쓰지 않습니다. 같은 문서를 넣으면 같은 JSON이 나오는 **결정적 규칙 파서**입니다.
그래서 검증 결과를 'AI가 그렇게 말했다'가 아니라 '이 규칙으로 이 칸을 읽었다'로
설명할 수 있고, 특허·감사 대응에서 필요한 재현성이 생깁니다. 규칙으로 못 읽는
문서는 비워 두고 findings에 남깁니다 — 추측해서 채우지 않습니다.
"""
from __future__ import annotations

import hashlib
import re
from typing import Dict, List, Optional, Tuple

from . import catalog as _catalog

SCHEMA = "opencore.extract/1"

# ── 라벨 사전 ────────────────────────────────────────────────
# 왼쪽: 문서에 실제로 찍히는 말, 오른쪽: 우리 레코드의 칸 이름.
LABELS = {
    "송품장 번호": "number", "송품장번호": "number", "인보이스 번호": "number",
    "invoice no": "number", "invoice number": "number", "invoice no.": "number",
    "고지서 번호": "number", "청구서 번호": "number", "문서번호": "number",
    "발행일": "issued_at", "발행일자": "issued_at", "작성일": "issued_at",
    "청구일": "issued_at", "issue date": "issued_at", "date": "issued_at",
    "납기일": "due_at", "납부기한": "due_at", "납부 마감일": "due_at", "due date": "due_at",
    "공급자": "supplier", "공급자명": "supplier", "판매자": "supplier",
    "수출자": "supplier", "seller": "supplier", "exporter": "supplier",
    "수입자": "buyer", "매입자": "buyer", "구매자": "buyer",
    "수입업체": "buyer", "buyer": "buyer", "consignee": "buyer",
    "사업자등록번호": "business_no", "사업자번호": "business_no",
    "공급자 사업자등록번호": "business_no", "business no": "business_no",
    "통화": "currency", "currency": "currency", "결제통화": "currency",
    "공급자 국가": "supplier_country", "수출국": "supplier_country", "origin": "supplier_country",
    "수입자 국가": "buyer_country", "도착국": "buyer_country", "destination": "buyer_country",
    "청구기간": "period", "사용기간": "period", "과금기간": "period",
    "원재료 생산연도": "year", "배출연도": "year", "reporting year": "year",
    "사용량": "usage", "전력사용량": "usage",
    "단가": "unit_rate", "요금단가": "unit_rate",
    "청구금액": "amount", "청구요금": "amount", "납부금액": "amount", "합계금액": "amount",
    "총액": "amount", "total": "amount", "amount due": "amount",
}

TYPE_WORDS = {
    "invoice": ("송품장", "인보이스", "commercial invoice", "invoice", "packing list", "패킹리스트"),
    "bill": ("고지서", "청구서", "요금", "납기일", "납부기한", "사용량"),
}

UNIT_ALIASES = {
    "t": ("t", "톤", "ton", "tons", "tonne", "tonnes", "mt", "metric ton"),
    "kg": ("kg", "kg.", "킬로그램", "kilogram", "kilograms"),
    "g": ("g", "그램"),
    "kwh": ("kwh", "kWh", "KWH", "킬로와트시"),
    "mwh": ("mwh", "MWh", "메가와트시"),
    "m3": ("m3", "㎥", "세제곱미터"),
    "ea": ("ea", "개", "pcs", "pc"),
}

TO_TONNE = {"t": 1.0, "kg": 0.001, "g": 0.000001}

_NUM = r"[-+]?\d[\d,]*(?:\.\d+)?"


def _clean(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\u00a0", " ").replace("\ufeff", "")
    text = re.sub(r"[ \t]+$", "", text, flags=re.M)
    return text


def _num(s: str) -> Optional[float]:
    if s is None:
        return None
    m = re.search(_NUM, str(s))
    if not m:
        return None
    try:
        return float(m.group(0).replace(",", ""))
    except ValueError:
        return None


def _unit_of(token: str) -> Optional[str]:
    t = (token or "").strip().lower().rstrip(".")
    if not t:
        return None
    for canon, aliases in UNIT_ALIASES.items():
        if t in [a.lower() for a in aliases]:
            return canon
    # "tCO2e/t", "€/t", "원/kWh" 같은 복합 표기에서 분모를 봅니다.
    if "/" in t:
        return _unit_of(t.split("/")[-1])
    return None


def _iso_date(value: str) -> Optional[str]:
    s = value.strip()
    m = re.search(r"(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})", s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
        return None
    m = re.search(r"(20\d{2})(\d{2})(\d{2})", s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    return None


def _kv_lines(text: str) -> List[Tuple[str, str, int]]:
    """'라벨: 값' 줄을 (칸이름, 값, 줄번호)로. 표의 셀은 건드리지 않습니다."""
    out: List[Tuple[str, str, int]] = []
    for idx, line in enumerate(text.split("\n"), 1):
        if "|" in line or "\t" in line:
            continue
        m = re.match(r"^\s*([^:：]{1,24})\s*[:：]\s*(.+?)\s*$", line)
        if not m:
            continue
        label = m.group(1).strip().lower()
        value = m.group(2).strip()
        field = LABELS.get(label)
        if not field:
            # '송품장 번호 (Invoice No.)' 같은 병기 표기를 앞부분으로 다시 시도
            head = re.split(r"[(\[]", label)[0].strip()
            field = LABELS.get(head)
        if field:
            out.append((field, value, idx))
    return out


def _split_cells(line: str) -> List[str]:
    if "|" in line:
        return [c.strip() for c in line.strip().strip("|").split("|")]
    if "\t" in line:
        return [c.strip() for c in line.split("\t")]
    # '2칸 이상 공백'은 표 열 구분으로 봅니다. 한 칸 공백은 품명 안의 띄어쓰기.
    return [c.strip() for c in re.split(r"\s{2,}", line.strip()) if c.strip() != ""]


HEADER_WORDS = {
    "description": ("품명", "품목", "제품명", "description", "goods", "item"),
    "spec": ("규격", "spec", "specification"),
    "hs_code": ("hs", "hs코드", "hs code", "cn코드", "cn code", "관세코드"),
    "quantity": ("수량", "quantity", "qty"),
    "unit": ("단위", "unit", "uom"),
    "unit_price": ("단가", "unit price", "price"),
    "amount": ("금액", "amount", "value"),
    "net_weight_kg": ("순중량", "중량", "net weight", "weight"),
    "emission_factor": ("배출계수", "emission factor", "ef", "tco2e/t"),
}


def _header_map(cells: List[str]) -> Optional[Dict[str, int]]:
    mapping: Dict[str, int] = {}
    for i, cell in enumerate(cells):
        low = cell.strip().lower()
        for field, words in HEADER_WORDS.items():
            if any(w in low for w in words):
                mapping.setdefault(field, i)
                break
    # 표로 인정하려면 최소 세 칸
    if len(set(mapping) & {"description", "hs_code", "quantity", "amount", "net_weight_kg"}) >= 2 and len(mapping) >= 3:
        return mapping
    return None


def _cell(cells: List[str], mapping: Dict[str, int], field: str) -> Optional[str]:
    i = mapping.get(field)
    if i is None or i >= len(cells):
        return None
    v = cells[i].strip()
    return v or None


def _parse_table(text: str) -> Tuple[List[Dict[str, object]], Optional[Dict[str, object]]]:
    """(줄 목록, 표에 적힌 합계행) — 합계행은 검증에서 '적힌 값'과 '계산한 값'을 맞춥니다."""
    lines = text.split("\n")
    mapping: Optional[Dict[str, int]] = None
    header: List[str] = []
    rows: List[Dict[str, object]] = []
    for idx, line in enumerate(lines):
        cells = _split_cells(line)
        if mapping is None:
            if len(cells) >= 3:
                mapping = _header_map(cells)
                if mapping:
                    header = cells
            continue
        if not cells or len(cells) < 2:
            continue
        joined = "".join(cells).strip().lower()
        if re.search(r"^(합계|총계|소계|total|subtotal)", joined):
            declared = {
                "amount": _num(_cell(cells, mapping, "amount") or ""),
                "quantity_t": None,
                "net_weight_kg": _num(_cell(cells, mapping, "net_weight_kg") or ""),
                "line": idx + 1,
            }
            qty = _num(_cell(cells, mapping, "quantity") or "")
            unit = _unit_of(_cell(cells, mapping, "unit") or "")
            if qty is not None and unit in TO_TONNE:
                declared["quantity_t"] = round(qty * TO_TONNE[unit], 6)
            return rows, declared
        desc = _cell(cells, mapping, "description") or ""
        if not desc:
            continue
        row: Dict[str, object] = {
            "no": len(rows) + 1,
            "description": desc,
            "hs_code": _cell(cells, mapping, "hs_code"),
            "spec": _cell(cells, mapping, "spec"),
        }
        qty_raw = _cell(cells, mapping, "quantity")
        unit_raw = _cell(cells, mapping, "unit")
        qty = _num(qty_raw) if qty_raw else None
        # 수량 칸에 단위가 붙어 있는 경우: "1,000 톤" / "1,800kg"
        if qty is not None and unit_raw is None and qty_raw:
            tail = re.sub(_NUM, "", qty_raw).strip()
            if tail:
                unit_raw = tail
        unit = _unit_of(unit_raw) if unit_raw else None
        row["quantity"] = qty
        row["unit"] = unit or (unit_raw.lower() if unit_raw else None)
        row["unit_raw"] = unit_raw
        if qty is not None and unit in TO_TONNE:
            row["quantity_t"] = round(qty * TO_TONNE[unit], 6)
        price = _num(_cell(cells, mapping, "unit_price"))
        amount = _num(_cell(cells, mapping, "amount"))
        row["unit_price"] = price
        row["amount"] = amount
        weight = _num(_cell(cells, mapping, "net_weight_kg"))
        row["net_weight_kg"] = weight
        ef_raw = _cell(cells, mapping, "emission_factor")
        ef = _num(ef_raw) if ef_raw else None
        row["emission_factor"] = ef
        row["emission_factor_unit"] = None
        ef_col = mapping.get("emission_factor")
        header_hint = header[ef_col] if ef_col is not None and ef_col < len(header) else ""
        if ef is not None:
            # 칸에 단위가 없으면 머리글의 단위를 씁니다: 배출계수(tCO2e/t) / 배출계수(kgCO2e/kg)
            if re.search(r"/\s*kg|kg당|kgco2", header_hint, re.I):
                row["emission_factor_unit"] = "per_kg"
            elif re.search(r"tco2|/\s*t\b|톤", header_hint, re.I):
                row["emission_factor_unit"] = "per_t"
        if ef_raw:
            low = ef_raw.lower().replace("co₂e", "co2e")
            if re.search(r"/\s*kg|kg당|per\s*kg", low):
                row["emission_factor_unit"] = "per_kg"
            elif re.search(r"/\s*t(?!co)", low) or "tco2e/t" in low or "per t" in low:
                row["emission_factor_unit"] = "per_t"
        row["line"] = idx + 1
        rows.append(row)
    return rows, None


def _doc_type(text: str, lines: List[Dict[str, object]]) -> str:
    low = text.lower()
    score = {"invoice": 0, "bill": 0}
    for kind, words in TYPE_WORDS.items():
        for w in words:
            if w in low:
                score[kind] += 2 if w in ("송품장", "commercial invoice", "고지서", "청구서") else 1
    if lines and any(l.get("hs_code") for l in lines):
        score["invoice"] += 2
    if re.search(r"사용량\s*[:：]|kwh|mwh", low):
        score["bill"] += 2
    if score["invoice"] == score["bill"] == 0:
        return "unknown"
    return "invoice" if score["invoice"] >= score["bill"] else "bill"


def _bizno_ok(number: str) -> bool:
    """사업자등록번호 검증(국세청 규칙). 국내 번호가 아니면 판단하지 않습니다."""
    d = re.sub(r"\D", "", number or "")
    if len(d) != 10:
        return False
    w = [1, 3, 7, 1, 3, 7, 1, 3, 5]
    s = sum(int(d[i]) * w[i] for i in range(9))
    s += (int(d[8]) * 5) // 10
    return (10 - s % 10) % 10 == int(d[9])


def parse(text: str, cat: Optional[_catalog.Catalog] = None, source: str = "text") -> Dict[str, object]:
    """문서 텍스트 → 레코드(dict). findings는 validate()가 채웁니다."""
    cat = cat or _catalog.load()
    text = _clean(text or "")
    kv = _kv_lines(text)
    fields: Dict[str, str] = {}
    sources: Dict[str, int] = {}
    for field, value, line in kv:
        if field not in fields:
            fields[field] = value
            sources[field] = line

    rows, declared = _parse_table(text)

    doc: Dict[str, object] = {
        "type": _doc_type(text, rows),
        "number": fields.get("number"),
        "issued_at": _iso_date(fields.get("issued_at", "")) if fields.get("issued_at") else None,
        "due_at": _iso_date(fields.get("due_at", "")) if fields.get("due_at") else None,
        "currency": None,
        "supplier": None,
        "buyer": None,
        "business_no": None,
        "period": None,
        "year": None,
    }
    if fields.get("currency"):
        cur = fields["currency"].strip().upper()
        doc["currency"] = {"유로": "EUR", "달러": "USD", "원": "KRW", "위안": "CNY"}.get(cur, cur[:3])
    if fields.get("supplier"):
        doc["supplier"] = re.sub(r"\s{2,}", " ", fields["supplier"]).strip()
    if fields.get("buyer"):
        doc["buyer"] = re.sub(r"\s{2,}", " ", fields["buyer"]).strip()
    if fields.get("business_no"):
        doc["business_no"] = fields["business_no"].strip()
        doc["business_no_valid"] = _bizno_ok(fields["business_no"])
    if fields.get("period"):
        parts = re.findall(r"20\d{2}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,2}", fields["period"])
        dates = [_iso_date(p) for p in parts]
        dates = [d for d in dates if d]
        doc["period"] = {"start": dates[0] if dates else None,
                         "end": dates[1] if len(dates) > 1 else None}
    if fields.get("year"):
        y = _num(fields["year"])
        doc["year"] = int(y) if y and 2000 <= y <= 2100 else None
    doc["supplier_country"] = fields.get("supplier_country")
    doc["buyer_country"] = fields.get("buyer_country")

    lines: List[Dict[str, object]] = []
    for r in rows:
        g = cat.by_code(str(r.get("hs_code") or ""))
        r["goods_key"] = g.get("k") if g else None
        r["goods_name"] = g.get("n") if g else None
        r["sector"] = g.get("sector") if g else None
        r["default_ef"] = g.get("base") if g else None
        lines.append(r)

    # 표가 없고 고지서 형태면 사용량·단가·금액을 헤더에서 집계
    totals: Dict[str, object] = {"quantity_t": 0.0, "amount": 0.0, "net_weight_kg": 0.0,
                                 "emissions_tco2e": 0.0, "lines": len(lines)}
    for r in lines:
        if r.get("quantity_t"):
            totals["quantity_t"] = round(totals["quantity_t"] + float(r["quantity_t"]), 6)
        if r.get("amount"):
            totals["amount"] = round(totals["amount"] + float(r["amount"]), 2)
        if r.get("net_weight_kg"):
            totals["net_weight_kg"] = round(totals["net_weight_kg"] + float(r["net_weight_kg"]), 3)
        ef = r.get("emission_factor")
        q_t = r.get("quantity_t")
        if ef is not None and q_t:
            ef_t = ef * 1000.0 if r.get("emission_factor_unit") == "per_kg" else ef
            totals["emissions_tco2e"] = round(totals["emissions_tco2e"] + ef_t * float(q_t), 3)
    if not lines and doc["type"] == "bill":
        totals["usage"] = _num(fields.get("usage", ""))
        totals["unit"] = _unit_of(re.sub(_NUM, "", fields.get("usage", "")))
        totals["unit_rate"] = _num(fields.get("unit_rate", ""))
        totals["unit_rate_unit"] = re.sub(_NUM, "", fields.get("unit_rate", "")).strip() or None
        totals["amount"] = _num(fields.get("amount", "")) or 0.0
        totals["lines"] = 0

    if declared:
        totals["declared"] = declared

    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
    return {
        "schema": SCHEMA,
        "source": {"kind": source, "chars": len(text), "sha256_16": digest},
        "document": doc,
        "lines": lines,
        "totals": totals,
        "provenance": {k: f"line {v}" for k, v in sources.items()},
        "findings": [],
    }
