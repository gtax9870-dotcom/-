#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""opencore-extract(송품장·고지서 자동 추출) 검증.

    python3 -m unittest discover -s tests -v

표준 라이브러리만 씁니다. CI에는 pypdf·PyMuPDF가 없으므로 PDF도 우리 추출기
(`aiextract/pdftext.py`)로 읽습니다 — 저장소에 들어 있는 예제 PDF는 reportlab이
만든 서브셋 폰트·ToUnicode CMap 문서라, 실제 한글 PDF에서 무엇이 되는지 보여 줍니다.

축은 셋입니다.
  1) 값의 출처 — 상수는 cbam.html 한 곳에서만 옵니다(페이지와 어긋나면 실패).
  2) 숫자 — 추출·검증·산정이 문서의 숫자와 맞는지.
  3) 경계 — 틀린 문서를 통과시키지 않는지(에러가 있으면 산정 보류).
"""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from aiextract import catalog, emit, mcp, parser, pdftext, validate  # noqa: E402

EX = os.path.join(ROOT, "examples", "ai-extract")
CLEAN = os.path.join(EX, "invoice-steel-ko.txt")
CLEAN_PDF = os.path.join(EX, "invoice-steel-ko.pdf")
BAD = os.path.join(EX, "invoice-alu-bad-ko.txt")
BILL = os.path.join(EX, "bill-power-ko.txt")
BILL_BAD = os.path.join(EX, "bill-power-bad-ko.txt")
AS_OF = "2026-12-13"


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def analyze(path, **kw):
    return emit.analyze(read(path), as_of=AS_OF, **kw)


def codes(findings):
    return [f["code"] for f in findings]


class CatalogTest(unittest.TestCase):
    def test_reads_goods_and_factor_from_the_page(self):
        cat = catalog.load()
        self.assertGreaterEqual(len(cat.goods), 10)
        steel = cat.by_key("steel_flat")
        self.assertIsNotNone(steel)
        self.assertEqual(steel["code"], "7208")
        self.assertAlmostEqual(float(steel["base"]), 2.118, places=6)
        self.assertAlmostEqual(float(steel["bm"]), 1.370, places=6)
        self.assertAlmostEqual(cat.factor_of(2026), 0.975)
        self.assertAlmostEqual(cat.factor_of(2030), 0.515)
        self.assertEqual(cat.factor_of(2034), 0.0)

    def test_code_lookup_uses_the_longest_prefix(self):
        cat = catalog.load()
        self.assertEqual(cat.by_code("7208 39 00")["k"], "steel_flat")
        self.assertEqual(cat.by_code("7210 49 00")["k"], "steel_coated")
        self.assertEqual(cat.by_code("7604 29 90")["k"], "alu_ext")
        self.assertIsNone(cat.by_code("8471 30 00"))
        self.assertIsNone(cat.by_code(""))

    def test_every_sector_has_an_anomaly_range(self):
        """품목군이 늘었는데 감시 범위가 없으면, 그 품목의 계수 오류를 못 잡습니다."""
        cat = catalog.load()
        for g in cat.goods:
            self.assertIn(str(g["sector"]), catalog.FACTOR_RANGE, f"{g['k']} 품목군 범위 없음")


class ParserTest(unittest.TestCase):
    def test_clean_invoice_fields(self):
        rec = parser.parse(read(CLEAN))
        doc = rec["document"]
        self.assertEqual(doc["type"], "invoice")
        self.assertEqual(doc["number"], "EX-2026-1112")
        self.assertEqual(doc["issued_at"], "2026-11-20")
        self.assertEqual(doc["currency"], "EUR")
        self.assertEqual(doc["supplier"], "대한스틸 주식회사")
        self.assertEqual(doc["buyer"], "Nordstahl GmbH")
        self.assertTrue(doc["business_no_valid"])
        self.assertEqual(doc["year"], 2026)
        self.assertEqual(rec["provenance"]["number"], "line 2")

    def test_clean_invoice_lines_and_totals(self):
        rec = parser.parse(read(CLEAN))
        self.assertEqual(len(rec["lines"]), 2)
        first = rec["lines"][0]
        self.assertEqual(first["hs_code"], "7208 39 00")
        self.assertEqual(first["quantity"], 1000.0)
        self.assertEqual(first["unit"], "t")
        self.assertEqual(first["quantity_t"], 1000.0)
        self.assertEqual(first["goods_key"], "steel_flat")
        self.assertEqual(rec["lines"][1]["goods_key"], "steel_coated")
        t = rec["totals"]
        self.assertEqual(t["quantity_t"], 1250.0)
        self.assertEqual(t["amount"], 796250.0)
        self.assertEqual(t["net_weight_kg"], 1250000.0)
        self.assertEqual(t["emissions_tco2e"], 2693.0)
        self.assertEqual(t["declared"]["amount"], 796250.0)

    def test_type_detection_for_bill(self):
        rec = parser.parse(read(BILL))
        self.assertEqual(rec["document"]["type"], "bill")
        self.assertEqual(rec["document"]["number"], "2026-10-EL-88213")
        self.assertEqual(rec["totals"]["usage"], 12450.0)
        self.assertEqual(rec["totals"]["unit"], "kwh")
        self.assertEqual(rec["totals"]["unit_rate"], 187.4)
        self.assertEqual(rec["totals"]["amount"], 2333130.0)

    def test_unknown_document_stays_empty_rather_than_guessed(self):
        rec = parser.parse("아무 내용 없는 메모입니다.\n두 번째 줄.")
        self.assertEqual(rec["document"]["type"], "unknown")
        self.assertEqual(rec["lines"], [])


class PdfTest(unittest.TestCase):
    def test_builtin_extractor_reads_korean_pdf(self):
        with open(CLEAN_PDF, "rb") as f:
            text, stats = pdftext.extract_text(f.read(), backend="builtin")
        self.assertEqual(stats["backend"], "builtin")
        self.assertGreater(stats["cmap_codes"], 50)
        self.assertIn("송품장", text)
        self.assertIn("EX-2026-1112", text)
        self.assertIn("열연 코일", text)
        self.assertIn("2.118", text)

    def test_pdf_path_matches_text_path(self):
        """PDF로 읽으나 텍스트로 읽으나 같은 레코드가 나와야 합니다."""
        with open(CLEAN_PDF, "rb") as f:
            pdf_text, _ = pdftext.extract_text(f.read(), backend="builtin")
        a = emit.analyze(pdf_text, as_of=AS_OF, source="pdf")
        b = analyze(CLEAN)
        self.assertEqual(a["record"]["document"], b["record"]["document"])
        self.assertEqual([l["goods_key"] for l in a["record"]["lines"]],
                         [l["goods_key"] for l in b["record"]["lines"]])
        self.assertEqual(a["record"]["totals"]["amount"], b["record"]["totals"]["amount"])
        self.assertEqual(a["counts"], b["counts"])

    def test_rejects_non_pdf_and_encrypted(self):
        with self.assertRaises(pdftext.PdfTextError):
            pdftext.extract_text(b"not a pdf", backend="builtin")
        with self.assertRaises(pdftext.PdfTextError):
            pdftext.extract_text(b"%PDF-1.7\n1 0 obj << /Encrypt 1 0 R >>", backend="builtin")


class ValidationTest(unittest.TestCase):
    def test_clean_invoice_has_no_findings(self):
        result = analyze(CLEAN)
        self.assertEqual(result["counts"], {"error": 0, "warn": 0, "info": 0})
        self.assertFalse(result["blocked"])
        self.assertIsNotNone(result["estimate"])

    def test_bad_invoice_is_caught_on_unit_code_and_factor(self):
        rec = parser.parse(read(BAD))
        found = codes(validate.validate(rec, as_of=AS_OF))
        for expected in ("EF_RANGE", "EF_UNIT_PER_KG", "EF_DEFAULT_DEVIATION",
                         "WEIGHT_RATIO", "BIZNO_INVALID", "DOC_DATE_FUTURE",
                         "UNIT_KG_CONVERTED"):
            self.assertIn(expected, found)
        result = analyze(BAD)
        self.assertTrue(result["blocked"])
        self.assertIsNone(result["estimate"])

    def test_amount_mismatch_detects_kg_tonne_confusion(self):
        text = read(CLEAN).replace("| 620 | 620,000 |", "| 620 | 620 |")
        rec = parser.parse(text)
        findings = [f for f in validate.validate(rec, as_of=AS_OF) if f["code"] == "AMOUNT_MISMATCH"]
        self.assertEqual(len(findings), 1)
        self.assertIn("1,000배", findings[0]["message"])
        self.assertEqual(findings[0]["severity"], "error")

    def test_totals_row_is_compared_with_line_sum(self):
        text = read(CLEAN).replace("| | | 1,250 | 톤 | | 796,250 |", "| | | 1,250 | 톤 | | 810,000 |")
        rec = parser.parse(text)
        self.assertIn("TOTAL_AMOUNT_MISMATCH", codes(validate.validate(rec, as_of=AS_OF)))

    def test_bill_arithmetic_and_unit_mismatch(self):
        self.assertEqual(validate.validate(parser.parse(read(BILL)), as_of=AS_OF), [])
        bad = validate.validate(parser.parse(read(BILL_BAD)), as_of=AS_OF)
        self.assertEqual([f["code"] for f in bad], ["BILL_AMOUNT_MISMATCH"])
        self.assertIn("1,000을 곱했습니다", bad[0]["message"])

    def test_due_date_before_issue_is_an_error(self):
        text = read(BILL).replace("납기일: 2026-11-30", "납기일: 2026-10-01")
        rec = parser.parse(text)
        self.assertIn("DOC_DUE_BEFORE_ISSUE", codes(validate.validate(rec, as_of=AS_OF)))

    def test_hs_code_format(self):
        text = read(CLEAN).replace("7208 39 00", "7208390")
        rec = parser.parse(text)
        self.assertIn("HS_FORMAT", codes(validate.validate(rec, as_of=AS_OF)))

    def test_unknown_hs_code_warns_but_does_not_block(self):
        text = read(CLEAN).replace("7208 39 00", "8471 30 00")
        result = emit.analyze(text, as_of=AS_OF)
        self.assertIn("HS_NOT_CBAM", codes(result["record"]["findings"]))
        self.assertEqual(result["counts"]["error"], 0)
        self.assertFalse(result["blocked"])

    def test_validate_is_deterministic_and_ordered(self):
        rec = parser.parse(read(BAD))
        a = validate.validate(rec, as_of=AS_OF)
        b = validate.validate(rec, as_of=AS_OF)
        self.assertEqual(a, b)
        order = {"error": 0, "warn": 1, "info": 2}
        self.assertEqual([order[f["severity"]] for f in a],
                         sorted(order[f["severity"]] for f in a))


class EstimateTest(unittest.TestCase):
    def test_cbam_formula_matches_the_patent_draft_worked_example(self):
        """특허 초안 실시예: 열연 1,000톤·2026년 → 인증서 994.05장, €81,830."""
        cat = catalog.load()
        est = cat.estimate("steel_flat", 1000, 2026, 82.32, 1434)
        self.assertAlmostEqual(est["embedded_per_tonne"], 2.3298, places=4)
        self.assertAlmostEqual(est["adjustment_per_tonne"], 1.33575, places=5)
        self.assertAlmostEqual(est["net_per_tonne"], 0.99405, places=5)
        self.assertAlmostEqual(est["certificates"], 994.05, places=2)
        self.assertAlmostEqual(est["cost_eur"], 81_830.2, places=1)
        self.assertAlmostEqual(est["cost_krw"], 994.05 * 82.32 * 1434, delta=2.0)

    def test_2030_phase_out_increases_the_bill(self):
        cat = catalog.load()
        y26 = cat.estimate("steel_flat", 1000, 2026, 82.32, 1434)
        y30 = cat.estimate("steel_flat", 1000, 2030, 82.32, 1434)
        self.assertAlmostEqual(y30["certificates"], 2047.85, places=2)
        self.assertGreater(y30["cost_eur"], y26["cost_eur"] * 2)

    def test_record_estimate_sums_lines_and_reports_unmatched(self):
        result = analyze(CLEAN, mode="actual")
        est = result["estimate"]
        self.assertEqual(len(est["lines"]), 2)
        self.assertAlmostEqual(est["totals"]["certificates"], 993.819, places=2)
        self.assertEqual(est["totals"]["unmatched_t"], 0.0)
        # 실측 모드에서는 가산이 붙지 않습니다
        self.assertAlmostEqual(est["lines"][0]["embedded_per_tonne"], 2.118, places=4)

    def test_default_mode_applies_the_markup(self):
        result = analyze(CLEAN, mode="default")
        self.assertAlmostEqual(result["estimate"]["lines"][0]["embedded_per_tonne"],
                               2.118 * 1.10, places=4)


class McpTest(unittest.TestCase):
    def _roundtrip(self, messages):
        proc = subprocess.run(
            [sys.executable, "-m", "aiextract", "serve"],
            input="\n".join(json.dumps(m, ensure_ascii=False) for m in messages) + "\n",
            capture_output=True, text=True, cwd=ROOT, timeout=60,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        return [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]

    def test_initialize_and_tools_list(self):
        out = self._roundtrip([
            {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
        ])
        self.assertEqual(len(out), 2)  # 알림에는 응답하지 않습니다
        init = out[0]["result"]
        self.assertEqual(init["serverInfo"]["name"], "opencore-extract")
        names = [t["name"] for t in out[1]["result"]["tools"]]
        self.assertEqual(names, ["extract_document", "validate_document", "analyze_document",
                                 "estimate_cbam", "list_cbam_goods"])
        for tool in out[1]["result"]["tools"]:
            self.assertEqual(tool["inputSchema"]["type"], "object")

    def test_tool_call_returns_json_content(self):
        out = self._roundtrip([{
            "jsonrpc": "2.0", "id": 7, "method": "tools/call",
            "params": {"name": "analyze_document",
                       "arguments": {"text": read(CLEAN), "year": 2030, "as_of": AS_OF}},
        }])
        payload = json.loads(out[0]["result"]["content"][0]["text"])
        self.assertFalse(out[0]["result"]["isError"])
        self.assertEqual(payload["record"]["document"]["number"], "EX-2026-1112")
        self.assertEqual(payload["estimate"]["year"], 2030)
        self.assertEqual(payload["counts"]["error"], 0)

    def test_unknown_tool_and_method_are_reported_not_crashed(self):
        out = self._roundtrip([
            {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
             "params": {"name": "nope", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 2, "method": "resources/list"},
        ])
        self.assertTrue(out[0]["result"]["isError"])
        self.assertEqual(out[1]["error"]["code"], -32601)

    def test_parse_error_is_answered(self):
        proc = subprocess.run([sys.executable, "-m", "aiextract", "serve"],
                              input="{not json}\n", capture_output=True, text=True,
                              cwd=ROOT, timeout=60)
        reply = json.loads(proc.stdout.strip().splitlines()[0])
        self.assertEqual(reply["error"]["code"], -32700)

    def test_handle_is_pure_json(self):
        """transport를 바꿔도 같은 함수(handle)를 씁니다 — HTTP 래퍼를 붙일 때의 이음매."""
        resp = mcp.handle({"jsonrpc": "2.0", "id": 3, "method": "ping"})
        self.assertEqual(resp["result"], {})


class CliTest(unittest.TestCase):
    def _run(self, *args):
        return subprocess.run([sys.executable, "-m", "aiextract", *args],
                              capture_output=True, text=True, cwd=ROOT, timeout=60)

    def test_analyze_exit_codes(self):
        self.assertEqual(self._run("analyze", CLEAN, "--as-of", AS_OF).returncode, 0)
        self.assertEqual(self._run("analyze", BAD, "--as-of", AS_OF).returncode, 1)

    def test_extract_compact_is_valid_json(self):
        proc = self._run("extract", CLEAN, "--compact")
        rec = json.loads(proc.stdout)
        self.assertEqual(rec["schema"], "opencore.extract/1")

    def test_pdf_backend_builtin_through_cli(self):
        proc = self._run("analyze", CLEAN_PDF, "--pdf-backend", "builtin", "--as-of", AS_OF)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("EX-2026-1112", proc.stdout)

    def test_schema_and_goods(self):
        schema = json.loads(self._run("schema").stdout)
        self.assertEqual(schema["name"], "opencore-extract")
        self.assertEqual(len(schema["tools"]), 5)
        goods = self._run("goods").stdout.strip().splitlines()
        self.assertGreaterEqual(len(goods), 10)


class PageConsistencyTest(unittest.TestCase):
    """웹 페이지(/extract)가 계산기 페이지와 같은 상수를 쓰는지 — 빌드 없이 확인."""

    def test_extract_page_catalog_matches_cbam_page(self):
        page_path = os.path.join(ROOT, "extract.html")
        self.assertTrue(os.path.exists(page_path), "extract.html이 없습니다")
        with open(page_path, encoding="utf-8") as f:
            page = f.read()
        m = re.search(r'<script id="catalog" type="application/json">(.*?)</script>', page, re.S)
        self.assertIsNotNone(m, "extract.html에 catalog JSON 블록이 없습니다")
        page_cat = json.loads(m.group(1))
        cat = catalog.load()
        self.assertEqual(len(page_cat["goods"]), len(cat.goods))
        for a, b in zip(page_cat["goods"], cat.goods):
            for key in ("k", "code", "sector", "base", "bm"):
                self.assertEqual(a[key], b[key], f"{a['k']}의 {key}가 cbam.html과 다릅니다")
        self.assertEqual({int(k): v for k, v in page_cat["factor"].items()}, cat.factor)

    def test_extract_page_has_no_tracker(self):
        with open(os.path.join(ROOT, "extract.html"), encoding="utf-8") as f:
            page = f.read()
        for tracker in ("googletagmanager", "gtag(", "fbq(", "adsbygoogle", "ca-pub-"):
            self.assertNotIn(tracker, page)

    def test_extract_page_loads_nothing_from_outside(self):
        """페이지는 서버 없이 열려야 합니다 — 스크립트·스타일·폰트를 밖에서 받지 않습니다."""
        with open(os.path.join(ROOT, "extract.html"), encoding="utf-8") as f:
            page = f.read()
        for pattern in (r"<script[^>]+src=", r"<link[^>]+rel=[\"']stylesheet", r"fetch\(",
                        r"XMLHttpRequest", r"googletagmanager", r"google-analytics", r"<iframe"):
            self.assertIsNone(re.search(pattern, page), f"외부 호출 의심: {pattern}")


class PageScriptParityTest(unittest.TestCase):
    """페이지가 브라우저에서 하는 계산이 Python 모듈과 같은지 (dukpy가 있으면)."""

    @unittest.skipUnless(__import__("importlib").util.find_spec("dukpy"), "dukpy 없음 — 브라우저 밖 실행 불가")
    def test_page_javascript_matches_python(self):
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import verify_page_js  # noqa: E402

        self.assertEqual(verify_page_js.main(), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
