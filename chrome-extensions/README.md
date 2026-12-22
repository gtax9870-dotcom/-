# 크롬 확장 3종 — 제임스의 노트

AI 대화, 경비 내역, 블로그·유튜브 글을 다루는 **Manifest V3** 크롬 확장 세 개입니다.
무료 버전은 이 저장소에서 내려받아 바로 쓰고, Pro 기능은 **Gumroad 라이선스 키**로 엽니다.

| # | 확장 | 하는 일 | 무료 | Pro |
|---|---|---|---|---|
| 1 | **AI 대화 내보내기** | ChatGPT·Claude·Gemini·Grok 대화를 폴더로 정리·검색하고 한국어 조판 PDF/Word/Markdown/JSON으로 내보내기 | 현재 대화 저장, 폴더 2개, 검색 5건, Markdown 복사 | **[$7.99 · Gumroad](https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro)** — 폴더 무제한, 전체 대화 검색, PDF·Word·Markdown·JSON 일괄 내보내기 |
| 2 | **경비 내역 추출** | 홈택스·카드사·은행 이용내역 표를 읽어 계정과목·부가세 공제 여부를 태깅하고 엑셀용 CSV·리포트로 저장 | 월 3회, 20행, 명세 CSV | **[$9 · Gumroad](https://gtaxplorer.gumroad.com/l/hometax-expense-extractor-pro)** — 무제한 스캔, 전체 행 일괄 분류, 명세·요약 CSV, HTML 리포트, 엑셀 붙여넣기(TSV) |
| 3 | **크리에이터 SEO 점검** | 네이버·티스토리·유튜브 글의 제목·본문·태그를 100점으로 점검하고 수정 문구 제안 | 전부 무료 | — |

**Pro 번들** — 두 Pro 라이선스를 한 번에: **[$12.99 · Gumroad](https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle)** (개별 구매 $16.99)

---

## 설치

### 1. Release ZIP으로 설치 (권장)

1. [Releases](https://github.com/gtax9870-dotcom/-/releases) 페이지에서 원하는 확장의 ZIP을 받습니다.
   - `ai-chat-exporter-1.0.1.zip`
   - `hometax-expense-extractor-1.0.1.zip`
   - `creator-seo-checker-1.0.1.zip`
2. ZIP의 압축을 풉니다.
3. 크롬 주소창에 `chrome://extensions` 입력 → 오른쪽 위 **개발자 모드** 켜기
4. **압축해제된 확장 프로그램을 로드합니다** → 압축을 푼 폴더를 선택합니다 (`manifest.json`이 들어 있는 폴더)

### 2. 소스에서 바로 로드

```bash
git clone https://github.com/gtax9870-dotcom/-.git
# chrome://extensions → 개발자 모드 → 압축해제된 확장 프로그램을 로드
# → chrome-extensions/ai-chat-exporter (또는 다른 두 폴더) 선택
```

| 확장 | 단축키 |
|---|---|
| AI 대화 내보내기 | `Alt+Shift+A` |
| 경비 내역 추출 | `Alt+Shift+E` |
| 크리에이터 SEO 점검 | `Alt+Shift+S` |

---

## Pro 라이선스

1. 위 Gumroad 링크에서 Pro(또는 번들)를 구매합니다.
2. 구매 메일·영수증 또는 [Gumroad 라이브러리](https://gtaxplorer.gumroad.com/library)에 표시되는 **License key**(`6F0E4C97-B72A4E69-A11BF6C4-AF6517E7` 형식)를 복사합니다.
3. 확장 팝업 → **Pro** 탭 → 라이선스 키 칸에 붙여넣고 **활성화**를 누릅니다.
4. 배지가 `FREE` → `PRO`로 바뀌면 끝입니다.

- **번들 키 하나로 두 확장**(AI 대화 내보내기, 경비 내역 추출)이 모두 열립니다.
- 활성화할 때 `POST https://api.gumroad.com/v2/licenses/verify` 로 키의 유효 여부만 확인합니다(`increment_uses_count=false`). 키는 이 브라우저(`chrome.storage.local`)에만 저장되며, 해제하거나 확장을 지우면 삭제됩니다.
- 환불·분쟁이 접수된 구매(`refunded`/`disputed`)의 키는 거부합니다.
- 판매 상품: [AI 대화 내보내기 Pro](https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro) · [경비 내역 추출 Pro](https://gtaxplorer.gumroad.com/l/hometax-expense-extractor-pro) · [크롬 확장 Pro 번들](https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle)

---

## 개인정보

- 세 확장 모두 **사용자 브라우저 안에서만** 동작합니다. 계정 로그인, 광고, 추적, 대화·표 내용의 외부 전송이 없습니다.
- 유일한 네트워크 요청은 두 유료 확장의 **Pro 라이선스 활성화 때 Gumroad에 라이선스 키의 유효 여부를 확인**하는 것뿐입니다.
- 자세한 내용은 [privacy/](privacy/)의 정책 문서(한/영)를 참고하세요.

### 읽는 범위와 권한

| 확장 | 일반 권한 | 호스트 권한 |
|---|---|---|
| AI 대화 내보내기 | `storage`, `activeTab`, `scripting`, `clipboardWrite`, `unlimitedStorage` | `chatgpt.com`, `chat.openai.com`, `claude.ai`, `gemini.google.com`, `grok.com`, `x.com/i/grok`, `api.gumroad.com` |
| 경비 내역 추출 | `activeTab`, `scripting`, `storage`, `clipboardWrite` | `*.hometax.go.kr`, `api.gumroad.com` |
| 크리에이터 SEO 점검 | `storage`, `activeTab`, `scripting`, `clipboardWrite` | `blog.naver.com`, `m.blog.naver.com`, `*.blog.me`, `*.tistory.com`, `studio.youtube.com`, `www.youtube.com` |

- `<all_urls>` 를 쓰지 않습니다. 카드사·은행 등 나머지 사이트는 사용자가 아이콘을 누른 탭만(`activeTab`) 읽습니다.
- 원격 코드 없음(`eval`·`new Function`·외부 스크립트 미사용). 모든 로직은 설치된 파일 안에 있습니다.
- `downloads` 권한 없이 `<a download>` 로 파일을 저장합니다.

---

## 저장소 구조

```
chrome-extensions/
├─ ai-chat-exporter/           ① 대화 저장·검색·PDF/Word/Markdown/JSON 내보내기 (Pro: Gumroad 라이선스)
├─ hometax-expense-extractor/  ② 경비 표 → 계정과목·부가세 공제 태깅 → CSV·리포트 (Pro: Gumroad 라이선스)
├─ creator-seo-checker/        ③ 제목·본문·태그 100점 SEO 점검 (전부 무료)
├─ privacy/                    개인정보처리방침 (한/영)
├─ tests/                      단위 3 + 팝업 3 (Node 22 + jsdom)
└─ tools/
   ├─ validate_manifests.py    manifest·권한·참조 파일·아이콘·금지 문구 검증
   ├─ package.py               Release ZIP 생성 + 무결성 검증
   ├─ run-tests.sh             문법 → 테스트 → manifest → 패키징 한 번에
   ├─ make-license-keys.js     체크섬 키 생성기(테스트용)
   └─ build_icons.py           icon.svg → 16·32·48·128 PNG
```

---

## 개발·테스트

테스트에는 Node 22 + jsdom 이 필요합니다(`NODE_PATH`로 jsdom 위치를 지정).

```bash
cd chrome-extensions
NODE_PATH=/path/to/node_modules bash tools/run-tests.sh
```

| 단계 | 내용 |
|---|---|
| JS 문법 | 모든 `.js` 에 `node --check` |
| 단위·팝업 테스트 | **6개 파일 / 174개 검증항목 통과** — 무료 한도, Pro 게이팅(jsdom에서 Gumroad 확인 API 스텁), PDF·CSV 생성, XSS·수식 주입 방어, 분류 룰, SEO 점수 |
| manifest 검증 | MV3, 이름 45자·설명 132자, 권한, `<all_urls>` 금지, 아이콘 실측 크기, 금지 문구 |
| 패키징 | zip 무결성, zip 루트 `manifest.json`, 참조 파일 포함 |

각 확장의 상세 문서는 `ai-chat-exporter/README.md`, `hometax-expense-extractor/README.md`, `creator-seo-checker/README.md`에 있습니다.
Chrome 웹 스토어 등록 문구는 각 `STORE_LISTING.md`(한/영)에 준비되어 있습니다.

---

## 라이선스

- 코드: [MIT](LICENSE) — 포크해서 고쳐 쓰셔도 됩니다.
- Pro 라이선스: Gumroad에서 판매하는 유료 키(위 링크). 라이선스 키가 없으면 무료 한도로 동작합니다.

## 면책

경비 내역 추출의 계정과목·부가세 공제 표시와 크리에이터 SEO 점수는 **참고 지표**입니다. 세무 신고·정책 판단을 대체하지 않습니다.
AI 사이트·홈택스·네이버·유튜브는 화면 구조를 자주 바꾸므로, 바뀐 화면에서는 선택자 보수가 필요할 수 있습니다.

문의: gtax9870@gmail.com · Gumroad 스토어: https://gtaxplorer.gumroad.com
