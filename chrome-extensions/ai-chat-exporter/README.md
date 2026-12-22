# AI 대화 내보내기 — 폴더 · 검색 · 한국어 PDF

ChatGPT · Claude · Gemini · Grok 에서 나눈 대화를 **한 곳에 모아 폴더로 정리하고, 검색하고,
한국어에 맞춘 PDF · Word · Markdown · JSON 으로 내보내는** 크롬 확장 프로그램(Manifest V3)입니다.

> 모든 처리는 브라우저 안에서 끝납니다. 대화 내용이 외부 서버로 전송되지 않습니다.

---

## 1. 무엇을 하는가

| 기능 | 무료 | Pro |
|---|---|---|
| 현재 대화 저장 | 무제한 | 무제한 |
| 폴더 분류 | 2개 | 무제한 |
| 보관함 검색 | 최근 5건 | 전체 |
| Markdown 복사 | 지원 | 지원 |
| PDF(인쇄) · Word(.doc) · Markdown · JSON 파일 내보내기 | – | 지원 |
| 보관함 일괄 내보내기 | – | 지원 |
| 배지에 보관 개수 표시 | 지원 | 지원 |

- 지원 사이트: `chatgpt.com`, `chat.openai.com`, `claude.ai`, `gemini.google.com`,
  `grok.com`, `x.com/i/grok`
- 한국어 조판: A4 · `word-break: keep-all` · 줄간격 1.78 · Pretendard/Apple SD Gothic Neo/맑은 고딕 우선,
  코드 블록은 `D2Coding`/Consolas, 표는 넘칠 때 자동 줄바꿈, 메시지 단위 페이지 나눔(`break-inside: avoid`).
- Word 파일은 `.doc`(HTML 기반) 형식이라 한글·MS 워드에서 바로 열립니다.

## 2. 설치 (개발자 모드)

1. `chrome://extensions` → 오른쪽 위 **개발자 모드** 켜기
2. **압축해제된 확장 프로그램을 로드합니다** → 이 폴더(`ai-chat-exporter`) 선택
3. 툴바의 확장 아이콘을 누르거나 `Alt + Shift + A`

스토어 배포용 zip 은 `downloads/chrome-extensions/ai-chat-exporter-1.0.1.zip` 입니다.
(zip 안에는 `README.md`, `STORE_LISTING.md` 도 포함되며 심사에는 영향이 없습니다.)

## 3. 사용법

1. ChatGPT 등에서 대화를 연 상태에서 아이콘을 클릭
2. **현재 대화 저장** — 지금 화면에 렌더링된 메시지를 저장
   긴 대화는 **끝까지 불러와 저장** — 위로 자동 스크롤하며 메시지를 누적 수집(최대 24회, 약 10초)
3. **보관함** 탭에서 폴더를 만들고 대화를 분류
4. **검색** 탭에서 제목·본문 검색
5. **Pro** 탭에서 라이선스 키 등록 → PDF/Word/Markdown/JSON 내보내기

### PDF 만드는 방법
`PDF` 버튼 → 새 탭의 인쇄 화면 → 인쇄 대화상자에서 **대상: PDF로 저장** → 저장.
파일 이름은 `대화제목_ChatGPT_20261216-0910.pdf` 형태로 미리 채워집니다.

## 4. 권한과 그 이유

| 권한 | 쓰임 |
|---|---|
| `storage` · `unlimitedStorage` | 저장한 대화·폴더·라이선스 키를 이 브라우저에 보관(대화가 10MB를 넘을 수 있어 저장 한도 해제) |
| `activeTab` | 사용자가 아이콘을 눌렀을 때 그 탭의 대화만 읽기 |
| `scripting` | 사이트 구조가 바뀌어 content script 가 없을 때 1회 재주입 |
| `clipboardWrite` | Markdown 복사 |
| `host_permissions` (6개 사이트) | 해당 대화 페이지만 읽기 |

- `<all_urls>` 를 쓰지 않습니다. 위 6개 호스트 외에는 어떤 페이지도 읽지 않습니다.
- `downloads` 권한 없이 `<a download>` 로 저장합니다(브라우저 기본 다운로드 폴더).
- 원격 코드를 불러오지 않습니다(MV3 정책 준수). 모든 로직은 패키지 안에 있습니다.

## 5. 저장되는 데이터

`chrome.storage.local` 에만 저장됩니다.
`ace.convs`(대화), `ace.folders`(폴더), `ace.license`(키 상태), `ace.printJob`(인쇄용 임시 데이터, 10분 뒤 자동 삭제).
서버 전송·계정 로그인·광고·추적은 없습니다.

## 6. 라이선스(Pro) 연결 — Gumroad

`license.js` 상단의 `CONFIG` 에 Gumroad 상품이 연결되어 있습니다.

```js
var CONFIG = {
  productId: 'ai-chat-exporter',
  prefix: 'ACE',
  verifyUrl: 'https://api.gumroad.com/v2/licenses/verify',
  gumroadProductIds: ['<AI 대화 내보내기 Pro>', '<크롬 확장 Pro 번들>'], // 순서대로 확인
  purchaseUrl: 'https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro',
  bundleUrl: 'https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle'
};
```

- 판매: Gumroad [AI 대화 내보내기 Pro — $7.99](https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro) · [크롬 확장 Pro 번들 — $12.99](https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle)
- 구매 메일·영수증에 표시되는 Gumroad 라이선스 키(`6F0E4C97-B72A4E69-A11BF6C4-AF6517E7` 형식)를 Pro 탭에 붙여넣으면, `POST https://api.gumroad.com/v2/licenses/verify` 로 `product_id`·`license_key`(`increment_uses_count=false`)를 보내 `success === true` 일 때만 Pro 로 저장합니다. 상품 id 는 이 상품 → 번들 순서로 확인합니다.
- 환불·분쟁(`purchase.refunded`/`disputed`)된 구매의 키는 거부합니다.
- `makeKey`·`offlineValid` 체크섬 함수는 테스트용으로만 남아 있고, 판매 오픈 후의 `ACE-…` 키는 활성화에 쓸 수 없습니다.

## 7. 테스트

```bash
cd work/chrome-extensions
NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/ai-chat-exporter.test.js
NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/ai-chat-exporter.popup.test.js
```

- `ai-chat-exporter.test.js` 37개: 플랫폼 판별, HTML→Markdown(목록·표·코드·인용), 4개 사이트 추출기,
  범용 추출기, 제목 추론, 중복 제거, 스크롤 병합, 4가지 내보내기 형식, XSS 방어, 파일명, 라이선스 체크섬.
- `ai-chat-exporter.popup.test.js` 14개: popup.html 을 jsdom 으로 띄우고 chrome API 를 스텁해
  무료 한도(폴더 2·검색 5), Pro 게이팅, PDF 전달, 다운로드 시작, 폴더 삭제 시 대화 보존, 키 활성화까지 확인.

## 8. 알려진 한계

- AI 사이트는 마크업을 자주 바꿉니다. 사이트별 선택자가 모두 빗나가면 **범용 추출기**가
  반복되는 말풍선 블록을 찾아 대신 읽습니다(역할은 user/assistant 교대로 추정).
- ChatGPT 처럼 화면 밖 메시지를 DOM 에서 제거하는 사이트는 「끝까지 불러와 저장」이 필요합니다.
- PDF 는 브라우저 인쇄 엔진을 사용합니다(별도 PDF 라이브러리 미포함 → 패키지가 가볍고 한국어 폰트가 깨지지 않음).
- 이미지·첨부파일은 텍스트 링크로만 남습니다(파일 자체 저장은 하지 않음).

## 9. 파일 구성

```
manifest.json      MV3 설정(권한 최소화)
content.js         사이트별 대화 추출 + HTML→Markdown + 스크롤 수집
export.js          Markdown/JSON/Word/인쇄(PDF) HTML 생성
license.js         무료 한도 · Pro 키 검증 훅
background.js      서비스 워커(기본값, 배지, 인쇄 작업 정리)
popup.html/js      UI
styles.css         팝업 스타일
print.html/js      인쇄(PDF) 페이지
icons/             icon.svg 원본 + 16·32·48·128 PNG
```

## 10. 버전

- 1.0.0 (2026-12-16) 최초 릴리스
