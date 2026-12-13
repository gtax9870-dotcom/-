# Changelog

All notable changes to this repository. The calculators are dated by the law they apply, so an entry names the rule that changed, not only the page.

## [Unreleased]

- **Open Core #2 — `aiextract/`**: a stdlib-only parser and validator for 송품장 (commercial invoice) and 고지서 (bill) text and PDFs, with a CLI, a JSON record schema and an MCP server (`python3 -m aiextract serve`). Twenty-eight validation codes covering units, HS/CN code format, emission-factor range, weight/quantity ratio, line and total arithmetic, dates and the Korean business-number checksum. Constants are parsed out of `cbam.html`, so the two cannot drift silently.
- `extract.html` (`/extract`): the same parser in the browser — paste a document, get the fields, the findings and the CBAM certificate cost; nothing leaves the page.
- `aiextract/pdftext.py`: a PDF text extractor that needs no dependencies (FlateDecode, ASCII85, ToUnicode CMaps, 1- and 2-byte font codes); reads the Korean sample PDF in `examples/ai-extract/`.
- `examples/ai-extract/`: four sample documents (one clean invoice, one broken invoice, two bills) and one Korean PDF.
- `tools/sync_catalog.py`, `tools/verify_page_js.py`; the suite is now 52 tests.
- README: badges, demo screenshots and a short table of contents; contribution rules moved to `CONTRIBUTING.md`.
- CI: the test suite now runs on every push and pull request (Python 3.10–3.12).

## [0.3.0] — 2026-12-13

- Verification suite (`tests/test_calculators.py`): 16 tests over self-containment, identifiers, constants and worked examples.
- `examples/worked-examples.md`: three cases with every intermediate number.
- `docs/FORMULAS.en.md`: English edition of the formula and source document.
- `serve.sh` for a local preview on port 8000.

## [0.2.0] — 2026-12-11

- Added `sub.html` (subscription inflation) and `docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md`.
- Added `salary.html` (take-home pay 2026·2027, severance, unemployment benefit), `rent.html` (jeonse vs monthly rent) and `refund.html` (freelancer 3.3% refund, health-insurance dependent test).
- Email-result form on `calc`, `cbam`, `year-end` and `sub`, posting to a Google Form; remove the `MAIL` constant to take it out.

## [0.1.0] — 2026-12-11

- First public set: `calc.html`, `cbam.html`, `year-end.html`.
- 2026 constants: stress DSR, acquisition tax, CBAM default values (EU) 2025/2621 as replaced by (EU) 2026/1740, free-allocation factors under Directive 2003/87/EC Art. 10a(1a).
- MIT licence.
