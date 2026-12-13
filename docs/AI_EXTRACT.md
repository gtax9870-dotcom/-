# 송품장·고지서 자동 추출·검증 — 오픈코어 프로토타입

> English summary at the end of each section is omitted on purpose: this module is for Korean trade documents, and the labels it reads are Korean. Every number it produces is checked by `tests/test_aiextract.py`.

## 0. 한 줄

송품장·고지서 텍스트(또는 PDF)에서 **품목·수량·HS코드·단가·금액·중량·배출계수**를 결정적 규칙으로 읽고, **단위·품목코드·탄소배출계수·합계**가 서로 어긋난 곳을 지적한 뒤, 통과한 문서만 `/cbam`과 같은 식으로 인증서 비용을 계산합니다.

- 계산기 페이지: [`/extract`](https://james-tax-quiz-60.web.app/extract) (브라우저 안에서만 실행, 서버 전송 없음)
- 코드: `aiextract/` (표준 라이브러리만), CLI·MCP 서버 포함, MIT
- 상수: `cbam.html`의 `GOODS`·`FACTOR`를 **그 파일에서 직접 읽습니다** — 계수를 두 곳에서 관리하지 않습니다.

## 1. 왜 'AI'인데 모델을 부르지 않나

수출 서류에서 숫자를 뽑는 일에 LLM을 그대로 쓰면 세 가지가 무너집니다.

1. **재현성** — 같은 문서를 두 번 넣어 다른 숫자가 나오면 검증기관·관세 당국 앞에서 설명할 수 없습니다.
2. **환각** — 문서에 없는 계수·금액을 그럴듯하게 채웁니다. 그 숫자가 신고서에 들어가면 책임은 사람에게 남습니다.
3. **추적** — 어느 칸을 왜 그렇게 읽었는지 남지 않습니다.

그래서 역할을 나눴습니다. **문장은 모델이, 숫자는 코드가.** 이 모듈은 모델이 부를 수 있는 도구(함수)로 노출되고(MCP), 모델이 만든 요약문의 숫자를 원본과 대조하는 것은 별도 검증 규칙이 합니다. 파서는 규칙 기반이라 같은 입력에 같은 JSON을 돌려줍니다.

## 2. 무엇을 읽나

| 칸 | 문서에 찍히는 말(예) | 레코드 |
|---|---|---|
| 문서번호 | `송품장 번호`, `Invoice No.`, `고지서 번호` | `document.number` |
| 발행일·납기일 | `발행일`, `청구일`, `납기일` | `document.issued_at`, `due_at` |
| 당사자 | `공급자`, `수입자`, `사업자등록번호`, `공급자 국가` | `document.supplier` … |
| 통화·연도 | `통화`, `원재료 생산연도` | `document.currency`, `year` |
| 품목줄 | 표 머리글 `품명 · 규격 · HS코드 · 수량 · 단위 · 단가 · 금액 · 순중량 · 배출계수` | `lines[]` |
| 합계행 | `합계`, `총계`, `total` | `totals.declared` |
| 고지서 | `사용량`, `요금단가`, `청구금액`, `청구기간` | `totals.usage` … |

표는 `|`, 탭, 2칸 이상 공백 중 무엇으로 구분해도 됩니다. 라벨은 `:` 또는 `：` 뒤의 값을 씁니다. **읽지 못한 칸은 비워 두고 지적에 남깁니다** — 추측해서 채우지 않습니다.

## 3. 무엇을 검사하나

| 코드 | 심각도 | 조건 |
|---|---|---|
| `EF_RANGE` | error | 배출계수가 품목군 통상 범위를 벗어남 (예: 알루미늄 0.05~6 tCO2e/t) |
| `EF_UNIT_PER_KG` | warn | `tCO2e/kg` 표기를 톤 기준으로 환산함(×1,000) |
| `EF_DEFAULT_DEVIATION` | warn | 실측 계수가 EU 기본값의 ±50% 밖 |
| `AMOUNT_MISMATCH` | error | 수량 × 단가 ≠ 금액. 비율이 1,000배면 kg↔t 혼동으로 지목 |
| `WEIGHT_RATIO` | warn | 순중량(kg) ÷ 수량(톤)이 900~1,100 밖 |
| `HS_FORMAT` | error | HS/CN 코드 자릿수가 4·6·8·10이 아님 |
| `HS_NOT_CBAM` | warn | 카탈로그에 없는 코드(품목 판정 확인) |
| `UNIT_MISSING`·`UNIT_UNKNOWN` | warn | 단위가 없거나 해석 불가 |
| `UNIT_KG_CONVERTED` | info | kg을 톤으로 바꿔 읽었다는 사실 |
| `QTY_MISSING`·`QTY_NONPOSITIVE` | error | 수량 없음·0 이하 |
| `TOTAL_AMOUNT_MISMATCH`·`TOTAL_QTY_MISMATCH` | warn | 줄 합계와 표의 합계가 0.5% 넘게 다름 |
| `DOC_DATE_FUTURE`·`DOC_DATE_STALE` | warn·info | 발행일이 기준일보다 뒤·1년 초과 |
| `DOC_DUE_BEFORE_ISSUE` | error | 납기일 < 발행일 |
| `BIZNO_INVALID` | warn | 사업자등록번호 검증 숫자 불일치 |
| `BILL_AMOUNT_MISMATCH` | error | 사용량 × 단가 ≠ 청구금액 (kWh↔MWh는 1,000배 보정 후 계산) |
| `BILL_PERIOD_INVALID` | error | 청구기간 끝 < 시작 |
| `DOC_TYPE_UNKNOWN` | warn | 송품장·고지서 판별 실패 |
| `DOC_NUMBER_MISSING`·`DOC_DATE_MISSING` | warn | 문서번호·발행일 없음 |
| `CURRENCY_UNKNOWN` | warn | 통화를 ISO 3자리로 읽지 못함 |
| `HS_MISSING` | warn | HS/CN 코드 칸이 비어 있음 |
| `NO_LINES` | error | 송품장인데 품목줄이 0개 |
| `BILL_USAGE_MISSING`·`BILL_UNIT_UNKNOWN` | error·warn | 고지서 사용량 없음·단위 해석 불가 |

**error가 하나라도 있으면 인증서 비용을 계산하지 않습니다.** 틀린 단가로 계산한 금액은 없느니만 못하기 때문입니다. 검사는 `as_of`(기준일)를 받으므로 테스트가 달력에 흔들리지 않습니다.

## 4. 쓰는 법

### CLI

```bash
python3 -m aiextract analyze examples/ai-extract/invoice-steel-ko.txt
python3 -m aiextract analyze examples/ai-extract/invoice-steel-ko.pdf --year 2030 --price 85 --fx 1450
python3 -m aiextract extract examples/ai-extract/bill-power-ko.txt --compact > record.json
python3 -m aiextract validate record.json
python3 -m aiextract estimate steel_flat --tons 1000 --year 2026
python3 -m aiextract goods
python3 -m aiextract schema      # JSON·MCP 도구 정의
python3 -m aiextract serve       # MCP (stdio)
```

종료 코드: `0` 정상, `1` error 지적 있음, `2` 입력·실행 오류 — 셸 파이프라인에서 바로 쓸 수 있습니다.

### PDF

- 기본 `--pdf-backend auto`: PyMuPDF(`pymupdf`)나 `pypdf`가 있으면 그것을, 없으면 내장 추출기를 씁니다.
- 내장 추출기는 **표준 라이브러리만으로** FlateDecode·ASCII85 스트림, ToUnicode CMap(bfchar/bfrange), 1·2바이트 글꼴 코드를 읽습니다. 저장소의 예제 PDF(reportlab이 만든 한글 서브셋 폰트 문서)를 그대로 읽습니다 — `tests/test_aiextract.py`의 `PdfTest`.
- 읽지 못하는 것: 스캔 이미지 PDF(OCR 필요), 암호화 PDF, ToUnicode가 없는 폰트. 그때는 빈 결과와 이유를 돌려줍니다.

### MCP (에이전트에서 부르기)

`claude_desktop_config.json` 같은 stdio MCP 설정에:

```json
{
  "mcpServers": {
    "opencore-extract": {
      "command": "python3",
      "args": ["-m", "aiextract", "serve"],
      "cwd": "/path/to/korea-tax-calculators"
    }
  }
}
```

도구 5개:

| 도구 | 하는 일 |
|---|---|
| `extract_document` | 텍스트 → 레코드(문서·줄·합계) |
| `validate_document` | 레코드 → 지적 목록 |
| `analyze_document` | 추출·검증·산정을 한 번에. error면 `blocked: true` |
| `estimate_cbam` | 품목·물량·연도 → 인증서 수량·비용 |
| `list_cbam_goods` | 품목표(기본값·벤치마크) |

JSON-RPC 2.0 한 줄씩. `initialize` → `tools/list` → `tools/call`. 알림에는 응답하지 않고, 알 수 없는 method는 `-32601`, 깨진 JSON은 `-32700`으로 답합니다.

## 5. 레코드 스키마 (`opencore.extract/1`)

```json
{
  "schema": "opencore.extract/1",
  "source": {"kind": "pdf", "chars": 473, "sha256_16": "745fcd53785f42f7"},
  "document": {"type": "invoice", "number": "EX-2026-1112", "issued_at": "2026-11-20",
               "currency": "EUR", "supplier": "대한스틸 주식회사", "buyer": "Nordstahl GmbH",
               "business_no": "123-45-67891", "business_no_valid": true, "year": 2026},
  "lines": [{"no": 1, "description": "열연 코일", "hs_code": "7208 39 00",
             "quantity": 1000, "unit": "t", "quantity_t": 1000,
             "unit_price": 620, "amount": 620000, "net_weight_kg": 1000000,
             "emission_factor": 2.118, "emission_factor_unit": "per_t",
             "goods_key": "steel_flat", "sector": "steel", "line": 12}],
  "totals": {"quantity_t": 1250, "amount": 796250, "net_weight_kg": 1250000,
             "emissions_tco2e": 2693, "declared": {"amount": 796250}},
  "provenance": {"number": "line 2", "issued_at": "line 3"},
  "findings": []
}
```

`provenance`는 **어느 줄에서 읽었는지**입니다. 검증 인터뷰에서 "이 숫자 어디서 왔나"에 답하는 값이고, 특허 초안의 '출처 부착' 구성요소와 같은 역할을 합니다.

## 6. 한계 (먼저 말합니다)

- 표 머리글이 있는 문서만 읽습니다. 자유 서식·이미지·복잡한 다단 표는 못 읽습니다.
- 배출계수 범위는 **이 도구가 아는 품목군**(시멘트·철강·알루미늄·비료·수소) 기준입니다. 카탈로그에 없는 품목은 `HS_NOT_CBAM` 경고만 냅니다.
- EU 기본값·벤치마크·무상할당 계수는 `cbam.html`에 있는 값 그대로입니다. 규정이 바뀌면 그 페이지를 고치고 `python3 tools/sync_catalog.py`로 페이지 카탈로그를 맞춥니다(테스트가 어긋남을 잡습니다).
- 간접배출(전기·전구물질)과 제9조 탄소가격 공제는 `/cbam`과 같이 다루지 않습니다.
- 이 결과는 신고 근거가 아닙니다. 원본과 대조하고, 실측값은 제3자 검증을 전제로 합니다.

## 7. 검증하는 방법

```bash
python3 -m unittest discover -s tests -v     # 52 tests
python3 tools/sync_catalog.py --check        # 페이지 카탈로그가 cbam.html과 같은지
python3 tools/verify_page_js.py              # 페이지 JS == Python (dukpy 있을 때)
```

- `CatalogTest` — 상수가 `cbam.html`에서만 온다는 것, HS 접두사 일치, 품목군별 감시 범위 존재.
- `ParserTest` — 칸·줄·합계·출처, 고지서, 모르는 문서는 비워 둠.
- `PdfTest` — 내장 추출기로 한글 PDF를 읽고, PDF 경로와 텍스트 경로의 결과가 같음.
- `ValidationTest` — 8가지 이상치 유형, 결정성·정렬.
- `EstimateTest` — 특허 초안 실시예(994.05장·€81,830)와 일치, 2030년 상승.
- `McpTest` — stdio 왕복, 알림 무응답, 알 수 없는 도구·method, 깨진 JSON.
- `CliTest` — 종료 코드, JSON 출력, PDF 백엔드, 스키마.
- `PageConsistencyTest` — 페이지 카탈로그 == `cbam.html`, 외부 호출·트래커 없음.
- `PageScriptParityTest` — 페이지 JS가 Python과 같은 답(dukpy).

## 8. 특허와의 관계

`drafts/`에 별도 문서로 둔 특허 초안 2건의 구성요소와 이 프로토타입의 대응은 다음과 같습니다. **프로토타입을 먼저 공개하면 그 자체가 선행기술이 됩니다.** 출원 전 공개 금지 원칙은 두 문서에 적어 두었습니다.

| 초안 구성 | 이 코드 |
|---|---|
| 110 성적서 수집 모듈 | `aiextract/parser.py` + `pdftext.py` |
| 130 로트 연결부(신뢰도·보류) | *미구현* — 로트번호 매칭은 다음 단계 |
| 140 경계·할당 규칙 엔진 | *미구현* — 규칙 객체·버전은 다음 단계 |
| 150 배출량 산정부 | `catalog.estimate()`, `emit.estimate_record()` |
| 190 정합성 경보부 | `aiextract/validate.py` |
| 170 규정값 감시부 | `tools/sync_catalog.py` + 페이지 카탈로그 테스트(값 버전 일치 확인) |
| 180 증빙 패키지 | `source.sha256_16`, `provenance` (해시·출처) |

구현한 부분은 "문서에서 읽고, 규칙으로 검사하고, 같은 계수로 계산한다"까지입니다. 특허 초안의 핵심인 **로트 연결 신뢰도**와 **할당 규칙 버전**은 데이터 모델 설계가 더 필요해 이번 범위에서 뺐습니다.

## 9. 라이선스

MIT. 계산기와 같은 라이선스입니다. 상수(기본값·벤치마크·계수)는 EU 집행규정에서 온 공적 값이고, 코드는 이 저장소의 것입니다.
