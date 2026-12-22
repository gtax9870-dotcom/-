# 크롬 웹 스토어 등록 문구 — 경비 내역 추출

---

## 1. 한국어

### 이름 (45자 이내)
```
경비 내역 추출 - 세금계산서·카드내역 CSV
```
(23자)

> 정부 서비스명(홈택스)과 카드사 상호는 **이름에 쓰지 않습니다**(상표·오인 방지).
> 설명에서 "홈택스 조회 화면"처럼 용도 설명으로만 언급합니다.

### 요약 (132자 이내)
```
세금계산서·현금영수증·카드·은행 이용내역 표를 한 번에 읽어 계정과목과 부가세 공제 여부를 붙이고, 한글 안 깨지는 엑셀 CSV로 저장합니다.
```
(81자)

### 상세 설명
```
경비 정리, 표에서 엑셀로 옮겨 적는 일부터 줄이세요.

「경비 내역 추출」은 화면에 보이는 이용내역 표를 그대로 읽어
계정과목과 부가세 공제 여부를 자동으로 붙이고, 엑셀에서 바로 열리는 CSV로 저장합니다.

■ 이렇게 씁니다
1. 홈택스의 세금계산서·현금영수증 조회 화면이나 카드사·은행 이용내역 페이지를 엽니다.
2. 확장 아이콘 → 「표 읽기」.
3. 인식한 표 중 거래 표를 고르고, 필요하면 계정과목을 표에서 바로 고칩니다.
4. 명세 CSV · 요약 CSV · 리포트 · 엑셀 붙여넣기 중 필요한 것을 저장합니다.

■ 자동 분류
가맹점·품목·증빙 종류의 키워드로 다음을 붙입니다.
· 계정과목: 접대비, 복리후생비, 여비교통비, 차량유지비, 통신비, 소모품비, 도서인쇄비,
  교육훈련비, 광고선전비, 임차료, 수도광열비, 지급수수료, 운반비, 수선비, 세금과공과,
  보험료, 급여, 상품·원재료매입
· 부가세 매입세액: 공제 / 불공제 / 확인필요
  (비영업용 승용차, 면세 거래, 세액 미기재 등은 불공제·확인으로 표시)
· 필요경비: 인정 / 불인정 / 확인필요
  (벌금·과태료·가산세는 불인정)

문맥도 봅니다. 직원 대상 지출은 복리후생비로, 거래처·고객 대상은 접대비로 바꾸고,
접대비 3만원 초과는 적격증빙 확인 태그를 붙입니다. 사업자번호는 국세청 체크섬으로 검증합니다.

■ 엑셀에서 한글이 깨지지 않습니다
UTF-8 BOM + CRLF 로 저장하고, 쉼표·줄바꿈·따옴표를 자동으로 감쌉니다.
=, +, -, @ 로 시작하는 값은 수식 주입을 막도록 앞에 ' 를 붙입니다.

■ 개인정보
· 표 내용은 브라우저에서만 처리하고 저장하지 않습니다.
· 서버 전송·계정 로그인·광고·추적이 없습니다.
· 원격 코드를 불러오지 않습니다.

■ 무료와 Pro
무료: 월 3회 표 읽기, 20행 미리보기·명세 CSV
Pro: 무제한 읽기, 전체 행, 요약 CSV·리포트(HTML)·엑셀 붙여넣기

■ 꼭 알아 두세요
자동 분류는 키워드 기반 참고 결과입니다. 업종·증빙 종류·사업 형태에 따라 달라질 수 있으므로
신고 전에 검토해야 합니다. 이 확장은 국세청·카드사와 무관한 민간 도구이며,
부가세 신고서 작성이나 세무 자문을 대신하지 않습니다.
```

### 카테고리
생산성(Productivity)

### 스크린샷(1280×800)
1. 표 읽기 결과 — 통계 3칸 + 부가세 칩
2. 미리보기 표 — 계정과목 드롭다운이 보이게
3. 요약 탭 — 계정과목 막대 + 확인 필요 목록
4. 엑셀에 붙여넣은 CSV 화면(한글 정상 표시)
5. Pro 안내

### 프로모션 문구(440×280)
남색·청록 배경 + 표 아이콘 확대 + 카피: `표는 그대로, 엑셀은 바로`

---

## 2. English

### Name (≤45 chars)
```
Expense Extractor - Tax Invoice & Card CSV
```
(44자)

### Summary (≤132 chars)
```
Read tax invoice, cash receipt, card and bank statement tables in one click, tag accounts and VAT deduction, export Excel-safe Korean CSV.
```
(131자)

### Detailed description
```
Stop retyping expense tables into Excel.

Expense Extractor reads the transaction table already on your screen and turns it into
a clean spreadsheet - with an account category, VAT deduction status and deductible-expense
flag attached to every row.

HOW IT WORKS
1. Open your tax-invoice, cash-receipt or card / bank statement page.
2. Click the extension icon and press "Read table" (표 읽기).
3. Pick the transaction table if several were found. Fix any category from the dropdown.
4. Download the detail CSV, the summary CSV, an HTML report, or copy TSV straight into Excel.

WHAT IT TAGS (Korean tax practice)
- Account: entertainment, employee welfare, travel & transport, vehicle running cost,
  communication, consumables, books & printing, training, advertising, rent, utilities,
  service fees, freight, repairs, taxes & dues, insurance, payroll, purchases.
- Input VAT: deductible / not deductible / needs review.
  Non-business passenger cars, exempt supplies and rows without VAT amount are flagged.
- Deductible expense: yes / no / needs review. Fines and penalties are marked as not deductible.
- Context rules: staff spending becomes employee welfare, client spending becomes entertainment,
  entertainment over KRW 30,000 gets an "adequate evidence required" tag,
  and business registration numbers are verified with the national checksum.

EXCEL-SAFE OUTPUT
UTF-8 with BOM and CRLF so Korean text is not mangled. Commas, quotes and line breaks are
quoted, and cell values starting with =, +, - or @ are prefixed to prevent formula injection.

PRIVACY
Everything runs in your browser. Table contents are never stored or uploaded.
No account, no ads, no analytics, no remote code.
Only the tab you invoke the extension from is read (plus the Hometax frames, if you are on that site).

FREE VS PRO
Free: 3 reads per month, 20-row preview and detail CSV.
Pro: unlimited reads, all rows, summary CSV, HTML report and Excel clipboard.

PLEASE NOTE
Automatic categorisation is keyword based and for reference only. Results depend on your industry,
evidence type and business form - review before filing. This extension is an independent tool,
not affiliated with the Korean National Tax Service or any card issuer, and it does not provide
tax filing or tax advice.
```

---

## 3. 심사용 정리

### Single purpose
```
이용내역 표를 읽어 계정과목·부가세 공제 여부를 태깅하고 엑셀용 CSV·리포트로 내보내는 것.
```

### Permission justification (영문)
| Permission | Justification |
|---|---|
| `activeTab` | Reads the transaction table only in the tab where the user opened the popup. |
| `scripting` | Injects the table reader into that tab (and its frames) at the user's click. |
| `storage` | Stores only the licence key and the monthly free-scan counter. No table data. |
| `clipboardWrite` | Copies the classified rows as TSV so the user can paste into Excel. |
| Host (`*://*.hometax.go.kr/*`) | The Hometax search result is rendered in nested frames; host access lets the reader reach those frames. |

- Remote code: **No.**
- Data collected: **none**.
- `downloads` permission not requested (uses `<a download>`).

### Privacy practices 설문
- 사용자 콘텐츠 수집: 아니오 (브라우저 밖으로 나가지 않음)
- 웹 기록: 아니오
- 제3자 판매·전송: 없음

### 개인정보처리방침(최소본)
```
경비 내역 추출 개인정보처리방침

1. 수집 항목: 없음.
2. 처리 위치: 모든 처리는 사용자의 브라우저에서 이루어지며 표 내용은 저장되지 않습니다.
3. 저장 항목: 라이선스 키, 월 사용 횟수(브라우저 로컬 저장소).
4. 제3자 제공: 없음.
5. 문의: (지원 이메일)
시행일: 2026-12-16
```

---

## 4. 가격 메모

- 무료: 월 3회 · 20행 — "한 번 써 보고 결제" 흐름
- Pro: **$9 (1회 구매, Gumroad)** — https://gtaxplorer.gumroad.com/l/hometax-expense-extractor-pro (월 3회 이상 쓰는 실무자는 1주일이면 한도 소진 → 전환율 높음)
- 번들(AI 대화 내보내기 Pro + 경비 내역 추출 Pro): **$12.99** — https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle
- 라이선스는 Gumroad 라이선스 키로 검증합니다(Chrome 웹 스토어 인앱결제 미사용).
