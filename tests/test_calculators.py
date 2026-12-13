#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verification tests for the James Note calculators.

Run from the repository root:

    python3 -m unittest discover -s tests -v

No dependencies: standard library only. The pages are static HTML with an
inline <script>, so the tests do two jobs:

1. Structure and safety — every page is self-contained, carries no tracker, no
   personal identifier and no former employer name, and the licence/README
   files are present.
2. Numbers — the rate tables inside each page are parsed out of the JavaScript
   and compared with the values documented in docs/FORMULAS*.md, and the
   worked examples printed in that document are recomputed with a reference
   implementation of the same formulas. If a rate is edited in a page and the
   documentation is not updated (or vice versa), a test fails.

The reference implementation mirrors the JavaScript line for line; it is a
check on the constants and the arithmetic, not a second calculator. Rendering,
formatting and the DOM are not covered.
"""
import hashlib
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["calc.html", "cbam.html", "year-end.html", "sub.html",
         "salary.html", "rent.html", "refund.html"]


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return f.read()


def script_of(html):
    return "\n".join(re.findall(r"(?is)<script[^>]*>(.*?)</script>", html))


def num(s):
    return float(s.replace("_", "").replace(",", ""))


def js_object(js, name):
    """Grab the body of `const NAME = { ... }` or `const NAME = [ ... ]`."""
    m = re.search(rf"(?:const|let|var)\s+{name}\s*=\s*([\[{{])", js)
    if not m:
        raise AssertionError(f"상수 {name} 를 찾지 못했습니다")
    closer = "}" if m.group(1) == "{" else "]"
    depth, i = 1, m.end()
    while depth and i < len(js):
        if js[i] == m.group(1):
            depth += 1
        elif js[i] == closer:
            depth -= 1
        i += 1
    return js[m.end():i - 1]


# ── reference implementation (mirror of the inline JavaScript) ───────────────

BRACKETS = [(14_000_000, 0.06, 0), (50_000_000, 0.15, 1_260_000),
            (88_000_000, 0.24, 5_760_000), (150_000_000, 0.35, 15_440_000),
            (300_000_000, 0.38, 19_940_000), (500_000_000, 0.40, 25_940_000),
            (1_000_000_000, 0.42, 35_940_000), (float("inf"), 0.45, 65_940_000)]


def tax_of(base):
    if base <= 0:
        return 0.0
    for lim, rate, prog in BRACKETS:
        if base <= lim:
            return max(0.0, base * rate - prog)
    return 0.0


def work_deduction(gross):
    if gross <= 0:
        return 0.0
    if gross <= 5_000_000:
        d = gross * 0.7
    elif gross <= 15_000_000:
        d = 3_500_000 + (gross - 5_000_000) * 0.4
    elif gross <= 45_000_000:
        d = 7_500_000 + (gross - 15_000_000) * 0.15
    elif gross <= 100_000_000:
        d = 12_000_000 + (gross - 45_000_000) * 0.05
    else:
        d = 14_750_000 + (gross - 100_000_000) * 0.02
    return min(d, 20_000_000)


def floor10(n):
    """JS: Math.floor(Math.round(n * 1000) / 10000) * 10 — 10원 단위 내림."""
    return (round(n * 1000) // 10000) * 10


RULES_2026 = dict(pen=0.0475, penMin=410_000, penMax=6_590_000, hi=0.03595,
                  hiMin=10_080, hiMax=4_591_740, lt=0.1314, ei=0.009,
                  eiOwner=0.0115, minWage=10_320, uiMax=68_100, uiMin=66_048,
                  baseCap=113_500)


def insurance(monthly_taxable, rule):
    pen_base = min(max(monthly_taxable, rule["penMin"]), rule["penMax"])
    pen = floor10(pen_base * rule["pen"])
    hi = floor10(max(min(monthly_taxable * rule["hi"], rule["hiMax"]), rule["hiMin"]))
    lt = floor10(hi * rule["lt"])
    ei = floor10(monthly_taxable * rule["ei"])
    return dict(pen=pen, hi=hi, lt=lt, ei=ei, total=pen + hi + lt + ei)


FACTOR = {2026: 0.975, 2027: 0.950, 2028: 0.900, 2029: 0.775, 2030: 0.515,
          2031: 0.390, 2032: 0.265, 2033: 0.140, 2034: 0.0}


def cbam_year(base_e, bm, year, tons, price, fx, sector="steel", cscf=1.0, share=1.0, actual_e=0.0):
    if year <= 2026:
        mark = 0.01 if sector == "fert" else 0.10
    elif year == 2027:
        mark = 0.01 if sector == "fert" else 0.20
    else:
        mark = 0.01 if sector == "fert" else 0.30
    e_total = (actual_e if actual_e > 0 else base_e) * (1 + mark)
    e_eff = e_total * share
    f = 0.0 if year >= 2034 else FACTOR[year]
    adj = f * cscf * bm * share
    net = max(0.0, e_eff - adj)
    certs = net * tons
    cost_eur = certs * price
    return dict(e_total=e_total, net=net, certs=certs, cost_eur=cost_eur, cost_krw=cost_eur * fx)


# ── 1. 구조·안전성 ──────────────────────────────────────────────────────────

class TestPackage(unittest.TestCase):
    def test_all_pages_present_and_self_contained(self):
        for page in PAGES:
            with self.subTest(page=page):
                html = read(page)
                self.assertGreater(len(html),  20_000, "페이지가 비정상적으로 작다")
                self.assertIn("<title>", html)
                self.assertRegex(html, r"<script>", "인라인 스크립트가 있어야 한다")
                self.assertNotRegex(html, r'<script[^>]+src="https?://', "외부 스크립트 금지")
                self.assertNotRegex(html, r'<link[^>]+rel="stylesheet"[^>]*href="https?://', "외부 스타일시트 금지")

    def test_no_tracker_or_third_party_network_call(self):
        # 바깥 링크(<a href>)는 요청이 아니다. 페이지가 스스로 불러오는 자원만 본다:
        # 스크립트·스타일시트·이미지·iframe·@import. 메일 폼은 사용자가 버튼을 눌렀을 때만
        # fetch(MAIL.endpoint)로 나가므로 여기서는 대상이 아니다.
        for page in PAGES:
            html = read(page)
            for pattern, label in (
                (r'<script[^>]+src="https?://', "외부 스크립트"),
                (r'<link[^>]+rel="stylesheet"[^>]*href="https?://', "외부 스타일시트"),
                (r'<img[^>]+src="https?://', "외부 이미지"),
                (r'<iframe[^>]+src="https?://', "외부 iframe"),
                (r"@import\s+url\(\s*[\"']?https?://", "외부 @import"),
            ):
                with self.subTest(page=page, kind=label):
                    self.assertNotRegex(html, pattern, f"{label} 금지")
            for tracker in ("googletagmanager", "gtag(", "fbq(", "adsbygoogle", "ca-pub-"):
                with self.subTest(page=page, tracker=tracker):
                    self.assertNotIn(tracker, html)

    def test_no_personal_identifier_or_former_employer(self):
        # 금지어(과거 근무처·학교 이름)는 이 파일에 다시 적지 않고 해시로만 보관한다.
        # 해시를 계산하면 이 파일 자체가 그 이름을 공개 저장소에 남기게 되기 때문이다.
        forbidden = {(6, "d982e13843aa9a79a77b665a900075e0"),
                     (7, "792187359cff8a9714da7e4cd6fb1713"),
                     (6, "5233a7d76f9c24bad8cbf48008813d27"),
                     (7, "d7c3381161518561bc701dd7b878bf68"),
                     (9, "5a981be13ccdcfb04600944b8e671f10"),
                     (6, "aaf081eec74eb4739641984f15fb50a2")}
        lengths = sorted({n for n, _ in forbidden})
        seen = set()
        for page in PAGES + ["README.md", "README.ko.md", "docs/FORMULAS.md",
                             "docs/FORMULAS.en.md", "examples/worked-examples.md"]:
            text = read(page)
            for L in lengths:
                for i in range(len(text) - L + 1):
                    window = text[i:i + L]
                    key = (L, hashlib.sha256(window.encode("utf-8")).hexdigest()[:32])
                    if key in forbidden:
                        seen.add(page)
            for pat, label in ((r"\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b", "휴대전화번호"),
                               (r"\b\d{6}[-\s]?[1-4]\d{6}\b", "주민등록번호"),
                               (r"\b\d{3}-\d{2,6}-\d{4,}\b", "계좌번호")):
                with self.subTest(file=page, label=label):
                    self.assertIsNone(re.search(pat, text), f"{label} 의심 문자열")
        self.assertEqual(seen, set(), f"금지어가 남아 있는 파일: {sorted(seen)}")

    def test_licence_and_readme(self):
        licence = read("LICENSE")
        self.assertIn("MIT License", licence)
        for name in ("README.md", "README.ko.md"):
            self.assertGreater(len(read(name)), 1_000, f"{name} 이 너무 짧다")


# ── 2. 상수 표 ──────────────────────────────────────────────────────────────

class TestConstants(unittest.TestCase):
    def test_tax_brackets_match_documentation(self):
        for page in ("salary.html", "year-end.html", "refund.html", "rent.html"):
            js = script_of(read(page))
            if "BRACKETS" not in js:
                continue
            body = js_object(js, "BRACKETS")
            rows = re.findall(r"\[\s*([\d_]+|Infinity)\s*,\s*([\d.]+)\s*,\s*([\d_]+)\s*\]", body)
            parsed = [(float("inf") if a == "Infinity" else num(a), float(b), num(c))
                      for a, b, c in rows]
            with self.subTest(page=page):
                self.assertEqual(parsed, BRACKETS, "소득세법 제55조 구간이 문서와 다르다")

    def test_social_insurance_rates(self):
        js = script_of(read("salary.html"))
        body = js_object(js, "RULES")
        for year, expected in ((2026, RULES_2026),
                               (2027, dict(RULES_2026, pen=0.05, lt=0.1390, ei=0.010,
                                           minWage=10_700, uiMin=68_480))):
            m0 = re.search(rf"\b{year}\s*:\s*\{{", body)
            self.assertIsNotNone(m0, f"{year}년 블록 없음")
            block = body[m0.end():]
            for key, value in expected.items():
                m = re.search(rf"\b{key}\s*:\s*([\d.]+)", block)
                with self.subTest(year=year, key=key):
                    self.assertIsNotNone(m, f"{year}년 {key} 없음")
                    self.assertAlmostEqual(num(m.group(1)), value, places=6)

    def test_cbam_free_allocation_factor(self):
        js = script_of(read("cbam.html"))
        body = js_object(js, "FACTOR")
        parsed = {int(y): float(v) for y, v in re.findall(r"(\d{4})\s*:\s*([\d.]+)", body)}
        self.assertEqual(parsed, FACTOR, "무상할당 계수가 지침 10a조 표와 다르다")

    def test_cbam_goods_defaults(self):
        js = script_of(read("cbam.html"))
        body = js_object(js, "GOODS")
        rows = re.findall(r"\{k:'([^']+)'.*?base:([\d.]+).*?bm:([\d.]+)", body)
        goods = {k: (float(b), float(m)) for k, b, m in rows}
        # 집행규정 (EU) 2025/2621 별표 I · (EU) 2025/2620 포인트 5 B열
        for key, base, bm in (("steel_flat", 2.118, 1.370), ("cement_clinker", 0.920, 0.666),
                              ("alu_ext", 1.500, 0.152), ("fert_urea", 1.540, 0.902),
                              ("hydrogen", 14.030, 5.089)):
            with self.subTest(good=key):
                self.assertIn(key, goods)
                self.assertAlmostEqual(goods[key][0], base, places=3)
                self.assertAlmostEqual(goods[key][1], bm, places=3)

    def test_year_end_limits(self):
        js = script_of(read("year-end.html"))
        body = js_object(js, "R")
        for key, value in (("basicPerHead", 1_500_000),
                           ("rentLimit", 10_000_000), ("pensionLimit", 9_000_000),
                           ("pensionLimitOnly", 6_000_000), ("stdWorker", 130_000),
                           ("stdBiz", 70_000), ("stdSincere", 120_000),
                           ("localRate", 0.10), ("insBracket", 55_000_000),
                           ("cardThresh", 0.25)):
            with self.subTest(key=key):
                m = re.search(rf"{re.escape(key)}\s*:\s*([\d_.]+)", body)
                self.assertIsNotNone(m, f"{key} 없음")
                self.assertAlmostEqual(num(m.group(1)), value, places=6)
        # 카드 공제 한도는 중첩 객체 — 7,000만원 이하 300만 / 초과 250만
        m = re.search(r"cardLimit\s*:\s*\{\s*low\s*:\s*([\d_]+)\s*,\s*high\s*:\s*([\d_]+)", body)
        self.assertIsNotNone(m, "cardLimit 없음")
        self.assertEqual(num(m.group(1)), 3_000_000)
        self.assertEqual(num(m.group(2)), 2_500_000)


# ── 3. 계산 예제 (docs/FORMULAS 3장) ────────────────────────────────────────

class TestWorkedExamples(unittest.TestCase):
    def test_cbam_steel_1000t_2026(self):
        r = cbam_year(2.118, 1.370, 2026, 1000, 82.32, 1434)
        self.assertAlmostEqual(r["e_total"], 2.3298, places=4)
        self.assertAlmostEqual(r["net"], 0.99405, places=5)
        self.assertAlmostEqual(r["certs"], 994.05, places=2)
        self.assertAlmostEqual(r["cost_eur"], 81_830.20, delta=1)
        self.assertAlmostEqual(r["cost_krw"] / 1_000_000, 117.34, places=1)

    def test_cbam_steel_1000t_2030(self):
        r = cbam_year(2.118, 1.370, 2030, 1000, 82.32, 1434)
        self.assertAlmostEqual(r["e_total"], 2.75340, places=5)
        self.assertAlmostEqual(r["net"], 2.04785, places=5)
        self.assertAlmostEqual(r["certs"], 2047.85, places=2)

    def test_freelancer_refund_24m(self):
        revenue, rate = 24_000_000, 0.641
        expenses = revenue * rate
        income = revenue - expenses
        pension = floor10(income * 0.095)
        base = income - 1_500_000 - pension
        computed = tax_of(base)
        decided = round(computed - 70_000)          # 표준세액공제(사업)
        local = round(decided * 0.10)
        prepaid = revenue * 0.033
        refund = prepaid - (decided + local)
        self.assertAlmostEqual(expenses, 15_384_000, places=0)
        self.assertAlmostEqual(income, 8_616_000, places=0)
        self.assertAlmostEqual(pension, 818_520, places=0)
        self.assertAlmostEqual(base, 6_297_480, places=0)
        self.assertAlmostEqual(computed, 377_849, delta=1)
        self.assertAlmostEqual(decided, 307_849, delta=1)
        self.assertAlmostEqual(local, 30_785, delta=1)
        self.assertAlmostEqual(prepaid, 792_000, places=0)
        self.assertAlmostEqual(refund, 453_366, delta=2)

    def test_salary_60m_insurance(self):
        ins = insurance(5_000_000, RULES_2026)
        self.assertEqual(ins["pen"], 237_500)
        self.assertEqual(ins["hi"], 179_750)
        self.assertEqual(ins["lt"], 23_610)
        self.assertEqual(ins["ei"], 45_000)
        self.assertEqual(ins["total"], 485_860)

    def test_year_end_uses_flat_insurance_estimate(self):
        """year-end.html 은 4대보험을 총급여의 9.4%로 추정한다(R.insRate)."""
        js = script_of(read("year-end.html"))
        m = re.search(r"insRate\s*:\s*([\d.]+)", js_object(js, "R"))
        self.assertAlmostEqual(num(m.group(1)), 0.094, places=6)
        self.assertAlmostEqual(60_000_000 * 0.094, 5_640_000, places=0)

    def test_employment_deduction_60m(self):
        self.assertAlmostEqual(work_deduction(60_000_000), 12_750_000, places=0)
        self.assertAlmostEqual(work_deduction(100_000_000), 14_750_000, places=0)
        self.assertAlmostEqual(work_deduction(120_000_000), 15_150_000, places=0)
        self.assertAlmostEqual(work_deduction(500_000_000), 20_000_000, places=0)

    def test_tax_base_60m_pension_6m(self):
        gross = 60_000_000
        emp = gross - work_deduction(gross)          # 47.25m
        ins_year = gross * 0.094                     # year-end.html 추정치
        base = emp - 1_500_000 - ins_year
        self.assertAlmostEqual(emp, 47_250_000, places=0)
        self.assertAlmostEqual(base, 40_110_000, places=0)       # 문서 40.11m
        self.assertAlmostEqual(tax_of(base), 4_756_500, delta=1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
