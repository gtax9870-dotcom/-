#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""추출 레코드의 이상치 검증 — 단위·품목코드·탄소배출계수 중심.

각 규칙은 '무엇을 보고', '무엇이면 이상인지', '어디를 고치면 되는지'를 남깁니다.
심각도는 셋입니다.

  error — 계산에 쓰면 금액이 틀어지는 값. 고치기 전에는 산정하지 않습니다.
  warn  — 틀렸을 수 있지만 사람이 확인하면 넘어갈 수 있는 값.
  info  — 자동으로 바꿔 읽은 값(kg→t 등). 바꿨다는 사실을 숨기지 않습니다.

규칙은 결정적이고, 같은 입력에 같은 출력을 냅니다. `as_of`를 넣으면 '오늘'을
바꿀 수 있어 테스트가 달력에 흔들리지 않습니다.
"""
from __future__ import annotations

import datetime as _dt
import re
from typing import Dict, List, Optional

from . import catalog as _catalog

SEVERITY_ORDER = {"error": 0, "warn": 1, "info": 2}

UNIT_LABEL = {"t": "톤", "kg": "kg", "g": "g", "kwh": "kWh", "mwh": "MWh", "m3": "㎥", "ea": "개"}


def _f(code: str, severity: str, message: str, field: str = "", line: Optional[int] = None,
       evidence: Optional[Dict[str, object]] = None) -> Dict[str, object]:
    return {"code": code, "severity": severity, "message": message,
            "field": field, "line": line, "evidence": evidence or {}}


def validate(record: Dict[str, object], as_of: str = "2026-12-13",
             cat: Optional[_catalog.Catalog] = None) -> List[Dict[str, object]]:
    cat = cat or _catalog.load()
    findings: List[Dict[str, object]] = []
    doc = record.get("document", {}) or {}
    lines = record.get("lines", []) or []
    totals = record.get("totals", {}) or {}
    today = _dt.date.fromisoformat(as_of)

    # ── 문서 머리 ────────────────────────────────────────────
    if doc.get("type") == "unknown":
        findings.append(_f("DOC_TYPE_UNKNOWN", "warn",
                           "송품장인지 고지서인지 판별하지 못했습니다. 표와 라벨을 확인하세요.", "type"))
    if not doc.get("number"):
        findings.append(_f("DOC_NUMBER_MISSING", "warn",
                           "문서번호가 없습니다. 같은 문서를 두 번 올렸는지 확인할 수 없습니다.", "number"))
    issued = doc.get("issued_at")
    if not issued:
        findings.append(_f("DOC_DATE_MISSING", "warn", "발행일을 읽지 못했습니다.", "issued_at"))
    else:
        d = _dt.date.fromisoformat(issued)
        if d > today:
            findings.append(_f("DOC_DATE_FUTURE", "warn",
                               f"발행일 {issued}이(가) 오늘({today.isoformat()})보다 뒤입니다. 연도를 확인하세요.",
                               "issued_at", evidence={"issued_at": issued, "as_of": as_of}))
        elif (today - d).days > 365:
            findings.append(_f("DOC_DATE_STALE", "info",
                               f"발행일이 {issued}로 1년 넘게 지났습니다. 신고 대상 기간의 문서인지 확인하세요.",
                               "issued_at"))
    due = doc.get("due_at")
    if due and issued and _dt.date.fromisoformat(due) < _dt.date.fromisoformat(issued):
        findings.append(_f("DOC_DUE_BEFORE_ISSUE", "error",
                           f"납기일 {due}이(가) 발행일 {issued}보다 앞섭니다.", "due_at"))

    bizno = doc.get("business_no")
    if bizno and not doc.get("business_no_valid"):
        findings.append(_f("BIZNO_INVALID", "warn",
                           f"사업자등록번호 {bizno}의 검증 숫자가 맞지 않습니다(오타 가능).",
                           "business_no", evidence={"business_no": bizno}))
    if doc.get("currency") and not re.fullmatch(r"[A-Z]{3}", str(doc["currency"])):
        findings.append(_f("CURRENCY_UNKNOWN", "warn",
                           f"통화 '{doc['currency']}'를 ISO 3자리 코드로 읽지 못했습니다.", "currency"))

    # ── 줄(items) ────────────────────────────────────────────
    if doc.get("type") == "invoice" and not lines:
        findings.append(_f("NO_LINES", "error",
                           "품목 줄을 하나도 읽지 못했습니다. 표 머리글(품명·수량·단가·금액)을 확인하세요.", "lines"))

    seen_hs: Dict[str, int] = {}
    for ln in lines:
        n = ln.get("line")
        hs = str(ln.get("hs_code") or "")
        digits = re.sub(r"\D", "", hs)
        if not hs:
            findings.append(_f("HS_MISSING", "warn", "HS/CN 코드 칸이 비어 있습니다.", "hs_code", n))
        elif len(digits) not in (4, 6, 8, 10):
            findings.append(_f("HS_FORMAT", "error",
                               f"HS 코드 '{hs}'가 {len(digits)}자리입니다. 4·6·8·10자리여야 합니다.",
                               "hs_code", n, {"hs_code": hs, "digits": len(digits)}))
        else:
            seen_hs[digits] = seen_hs.get(digits, 0) + 1
            if not cat.is_cbam_code(hs):
                findings.append(_f("HS_NOT_CBAM", "warn",
                                   f"'{hs}'는 이 도구의 CBAM 품목표에 없습니다. 품목 판정을 확인하세요.",
                                   "hs_code", n, {"hs_code": hs}))

        qty = ln.get("quantity")
        unit = ln.get("unit")
        if qty is None:
            findings.append(_f("QTY_MISSING", "error", "수량을 읽지 못했습니다.", "quantity", n))
        elif qty <= 0:
            findings.append(_f("QTY_NONPOSITIVE", "error",
                               f"수량이 {qty}입니다. 0 이하인 줄은 산정에서 빼야 합니다.", "quantity", n))
        if not unit:
            findings.append(_f("UNIT_MISSING", "warn", "단위 칸이 비어 있습니다(t·kg 등).", "unit", n))
        elif unit not in UNIT_LABEL:
            findings.append(_f("UNIT_UNKNOWN", "warn",
                               f"단위 '{ln.get('unit_raw') or unit}'를 해석하지 못했습니다.", "unit", n))
        elif unit == "kg":
            findings.append(_f("UNIT_KG_CONVERTED", "info",
                               f"{qty:g} kg을 {float(ln.get('quantity_t') or 0):g} 톤으로 환산했습니다.",
                               "unit", n, {"kg": qty, "t": ln.get("quantity_t")}))

        # 단가 × 수량 = 금액
        price, amount, q_t = ln.get("unit_price"), ln.get("amount"), ln.get("quantity_t")
        if price is not None and amount is not None and qty:
            # 단가가 kg 기준인데 수량이 톤이면 1,000배 차이가 납니다 — 단위 사고의 대표 유형
            calc = price * qty
            if abs(calc - amount) > max(1.0, abs(amount) * 0.005):
                ratio = amount / calc if calc else 0
                hint = ""
                if ratio and (abs(ratio - 1000) < 1 or abs(ratio - 0.001) < 1e-9):
                    hint = " 단가와 수량의 단위가 1,000배 어긋난 것으로 보입니다(kg↔t)."
                findings.append(_f("AMOUNT_MISMATCH", "error",
                                   f"{qty:g} × {price:g} = {calc:,.2f}인데 금액이 {amount:,.2f}입니다.{hint}",
                                   "amount", n, {"quantity": qty, "unit_price": price,
                                                 "computed": round(calc, 3), "stated": amount,
                                                 "ratio": round(ratio, 6)}))

        # 순중량 ↔ 수량(톤)
        w = ln.get("net_weight_kg")
        if w and q_t:
            ratio = w / q_t
            if not (900 <= ratio <= 1100):
                findings.append(_f("WEIGHT_RATIO", "warn",
                                   f"순중량 {w:g} kg ÷ 수량 {q_t:g} 톤 = {ratio:,.0f} kg/t입니다. "
                                   "1톤은 1,000 kg이니 수량·중량 중 하나가 어긋났습니다.",
                                   "net_weight_kg", n,
                                   {"net_weight_kg": w, "quantity_t": q_t, "kg_per_t": round(ratio, 3)}))

        # 배출계수 — 단위·범위·기본값 대비
        ef = ln.get("emission_factor")
        if ef is not None:
            ef_unit = ln.get("emission_factor_unit")
            ef_t = ef * 1000.0 if ef_unit == "per_kg" else ef
            if ef_unit == "per_kg":
                findings.append(_f("EF_UNIT_PER_KG", "warn",
                                   f"배출계수 {ef:g} tCO2e/kg을 톤 기준 {ef_t:g} tCO2e/t로 바꿔 읽었습니다. "
                                   "톤당 값이 맞는지 확인하세요.", "emission_factor", n,
                                   {"stated": ef, "per_tonne": ef_t}))
            sector = ln.get("sector")
            rng = _catalog.FACTOR_RANGE.get(str(sector)) if sector else None
            if rng and not (rng[0] <= ef_t <= rng[1]):
                findings.append(_f("EF_RANGE", "error",
                                   f"배출계수 {ef_t:g} tCO2e/t가 {sector} 통상 범위 "
                                   f"({rng[0]:g}~{rng[1]:g})를 벗어납니다. 단위(kg↔t)나 소수점을 확인하세요.",
                                   "emission_factor", n,
                                   {"per_tonne": ef_t, "range": list(rng), "sector": sector}))
            base = ln.get("default_ef")
            if base:
                dev = (ef_t - float(base)) / float(base)
                if abs(dev) > 0.5:
                    findings.append(_f("EF_DEFAULT_DEVIATION", "warn",
                                       f"실측 배출계수 {ef_t:g}가 EU 기본값 {float(base):g}의 "
                                       f"{dev * 100:+.0f}%입니다. 실측 근거(검증보고서)를 붙이세요.",
                                       "emission_factor", n,
                                       {"measured": ef_t, "default": base, "deviation": round(dev, 4)}))

    # ── 합계 ─────────────────────────────────────────────────
    declared = totals.get("declared") or {}
    if declared.get("amount") and totals.get("amount"):
        diff = float(totals["amount"]) - float(declared["amount"])
        if abs(diff) > max(1.0, abs(float(declared["amount"])) * 0.005):
            findings.append(_f("TOTAL_AMOUNT_MISMATCH", "warn",
                               f"줄 합계 {float(totals['amount']):,.2f}와 표에 적힌 합계 "
                               f"{float(declared['amount']):,.2f}가 {diff:+,.2f} 다릅니다.",
                               "totals.amount", declared.get("line"),
                               {"computed": totals["amount"], "stated": declared["amount"]}))
    if declared.get("quantity_t") and totals.get("quantity_t"):
        diff = float(totals["quantity_t"]) - float(declared["quantity_t"])
        if abs(diff) > max(0.001, float(declared["quantity_t"]) * 0.005):
            findings.append(_f("TOTAL_QTY_MISMATCH", "warn",
                               f"줄 수량 합계 {float(totals['quantity_t']):g}톤과 표의 합계 "
                               f"{float(declared['quantity_t']):g}톤이 다릅니다.",
                               "totals.quantity_t", declared.get("line")))

    # ── 고지서 ───────────────────────────────────────────────
    if doc.get("type") == "bill":
        usage = totals.get("usage")
        unit = totals.get("unit")
        rate = totals.get("unit_rate")
        rate_unit = _rate_unit(totals.get("unit_rate_unit"))
        amount = totals.get("amount")
        if usage is None:
            findings.append(_f("BILL_USAGE_MISSING", "error", "사용량을 읽지 못했습니다.", "usage"))
        if unit and unit not in ("kwh", "mwh", "m3", "t", "kg"):
            findings.append(_f("BILL_UNIT_UNKNOWN", "warn",
                               f"사용량 단위 '{unit}'를 해석하지 못했습니다.", "usage"))
        if usage is not None and rate and amount:
            u, r = float(usage), float(rate)
            if unit == "kwh" and rate_unit == "mwh":
                u_eff, note = u / 1000.0, "kWh 사용량을 MWh 단가에 맞춰 1,000으로 나눴습니다"
            elif unit == "mwh" and rate_unit == "kwh":
                u_eff, note = u * 1000.0, "MWh 사용량을 kWh 단가에 맞춰 1,000을 곱했습니다"
            else:
                u_eff, note = u, ""
            calc = u_eff * r
            if abs(calc - float(amount)) > max(1.0, abs(float(amount)) * 0.005):
                hint = f" ({note})" if note else " 단가의 단위(원/kWh 등)를 확인하세요."
                findings.append(_f("BILL_AMOUNT_MISMATCH", "error",
                                   f"사용량 {u:g} × 단가 {r:g} = {calc:,.0f}인데 청구금액이 "
                                   f"{float(amount):,.0f}입니다.{hint}",
                                   "totals.amount", None,
                                   {"computed": round(calc, 2), "stated": amount,
                                    "usage": u, "unit": unit, "rate_unit": rate_unit}))
        period = doc.get("period") or {}
        if period.get("start") and period.get("end"):
            if _dt.date.fromisoformat(period["end"]) < _dt.date.fromisoformat(period["start"]):
                findings.append(_f("BILL_PERIOD_INVALID", "error",
                                   "청구기간의 끝이 시작보다 앞섭니다.", "period"))

    findings.sort(key=lambda x: (SEVERITY_ORDER.get(x["severity"], 9), x.get("line") or 0, x["code"]))
    return findings


def _rate_unit(raw: Optional[str]) -> Optional[str]:
    """'원/kWh' → kwh, 'EUR/t' → t."""
    if not raw:
        return None
    tail = str(raw).split("/")[-1].strip().lower()
    for canon, words in (("kwh", ("kwh",)), ("mwh", ("mwh",)), ("m3", ("m3", "㎥")),
                         ("t", ("t", "톤")), ("kg", ("kg",))):
        if tail in words:
            return canon
    return None


def summarize(findings: List[Dict[str, object]]) -> Dict[str, int]:
    counts = {"error": 0, "warn": 0, "info": 0}
    for f in findings:
        counts[f["severity"]] = counts.get(f["severity"], 0) + 1
    return counts
