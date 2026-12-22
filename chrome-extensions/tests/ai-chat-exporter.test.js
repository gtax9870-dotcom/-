/**
 * ai-chat-exporter 단위 테스트 (Node 22 + jsdom)
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/ai-chat-exporter.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const EXT = path.join(__dirname, '..', 'ai-chat-exporter');
const content = require(path.join(EXT, 'content.js'));
const exporter = require(path.join(EXT, 'export.js'));
const license = require(path.join(EXT, 'license.js'));

let pass = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    pass++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failures.push({ name, error: e });
    console.log('  ✗ ' + name + '\n      ' + (e && e.message));
  }
}
function group(name) { console.log('\n' + name); }

function dom(html, url) {
  return new JSDOM('<!doctype html><html><head><title>' + (html.title || 'Chat') + '</title></head><body>' +
    html.body + '</body></html>', { url: url || 'https://chatgpt.com/c/abc' });
}

/* ------------------------------------------------------------------ */
group('1. 플랫폼 판별');
test('chatgpt.com', () => {
  assert.strictEqual(content.platformForUrl('https://chatgpt.com/c/123').id, 'chatgpt');
  assert.strictEqual(content.platformForUrl('https://chat.openai.com/c/1').label, 'ChatGPT');
});
test('claude.ai / gemini / grok.com', () => {
  assert.strictEqual(content.platformForUrl('https://claude.ai/chat/x').id, 'claude');
  assert.strictEqual(content.platformForUrl('https://gemini.google.com/app/1').id, 'gemini');
  assert.strictEqual(content.platformForUrl('https://grok.com/chat/9').id, 'grok');
});
test('x.com/i/grok 만 grok 으로 인식', () => {
  assert.strictEqual(content.platformForUrl('https://x.com/i/grok?conversation=1').id, 'grok');
  assert.strictEqual(content.platformForUrl('https://x.com/home'), null);
});
test('지원하지 않는 사이트', () => {
  assert.strictEqual(content.platformForUrl('https://example.com'), null);
  assert.strictEqual(content.platformForUrl('not a url'), null);
});

/* ------------------------------------------------------------------ */
group('2. HTML → Markdown 변환');
function md(html) {
  const d = dom({ body: '<div id="root">' + html + '</div>' });
  return content.htmlToMarkdown(d.window.document.getElementById('root'));
}
test('제목/문단/굵게', () => {
  const out = md('<h2>요약</h2><p><strong>핵심</strong>은 <em>이것</em></p>');
  assert.ok(out.includes('## 요약'), out);
  assert.ok(out.includes('**핵심**'), out);
  assert.ok(out.includes('*이것*'), out);
});
test('중첩 목록', () => {
  const out = md('<ul><li>가<ul><li>가-1</li></ul></li><li>나</li></ul>');
  assert.ok(/- 가/.test(out), out);
  assert.ok(/- 가-1/.test(out), out);
  assert.ok(/- 나/.test(out), out);
});
test('순서 목록', () => {
  const out = md('<ol><li>첫째</li><li>둘째</li></ol>');
  assert.ok(/1\. 첫째/.test(out), out);
  assert.ok(/2\. 둘째/.test(out), out);
});
test('코드 블록 언어 유지', () => {
  const out = md('<pre><code class="language-python">print(1)\nprint(2)</code></pre>');
  assert.ok(out.includes('```python'), out);
  assert.ok(out.includes('print(1)'), out);
});
test('표 → 마크다운 표', () => {
  const out = md('<table><tr><th>항목</th><th>금액</th></tr><tr><td>임차료</td><td>500,000</td></tr></table>');
  assert.ok(out.includes('| 항목 | 금액 |'), out);
  assert.ok(out.includes('| --- | --- |'), out);
  assert.ok(out.includes('| 임차료 | 500,000 |'), out);
});
test('링크와 이미지', () => {
  const out = md('<p><a href="https://example.com">예시</a> <img src="https://x.test/a.png" alt="그림"></p>');
  assert.ok(out.includes('[예시](https://example.com)'), out);
  assert.ok(out.includes('![그림](https://x.test/a.png)'), out);
});
test('인용문', () => {
  const out = md('<blockquote><p>인용된 문장</p></blockquote>');
  assert.ok(out.includes('> 인용된 문장'), out);
});
test('빈 입력 방어', () => {
  assert.strictEqual(content.htmlToMarkdown(null), '');
  assert.strictEqual(md(''), '');
});

/* ------------------------------------------------------------------ */
group('3. 사이트별 대화 추출');
test('ChatGPT: 2턴', () => {
  const d = dom({ body: `
    <main>
      <article data-testid="conversation-turn-1">
        <div data-message-author-role="user"><div class="whitespace-pre-wrap">세금계산서 발급은 어떻게 하나요?</div></div>
      </article>
      <article data-testid="conversation-turn-2">
        <div data-message-author-role="assistant"><div class="markdown"><p>홈택스에서 발급합니다.</p><ul><li>전자세금계산서</li></ul></div></div>
      </article>
    </main>` });
  const msgs = content.extractChatGPT(d.window.document);
  assert.strictEqual(msgs.length, 2);
  assert.strictEqual(msgs[0].role, 'user');
  assert.strictEqual(msgs[1].role, 'assistant');
  assert.ok(msgs[1].text.includes('- 전자세금계산서'), msgs[1].text);
});
test('Claude: user-message + font-claude-message', () => {
  const d = dom({ body: `
    <div>
      <div data-testid="user-message"><p>계약서 검토 부탁해</p></div>
      <div class="font-claude-message"><p>조항 3을 보세요.</p></div>
    </div>`, url: 'https://claude.ai/chat/1' });
  const msgs = content.extractClaude(d.window.document);
  assert.strictEqual(msgs.length, 2, JSON.stringify(msgs));
  assert.strictEqual(msgs[0].role, 'user');
  assert.strictEqual(msgs[1].role, 'assistant');
});
test('Gemini: user-query / model-response', () => {
  const d = dom({ body: `
    <div>
      <user-query><div class="query-text">부가세 신고 기한은?</div></user-query>
      <model-response><message-content><div class="markdown"><p>다음 달 25일입니다.</p></div></message-content></model-response>
    </div>`, url: 'https://gemini.google.com/app/1' });
  const msgs = content.extractGemini(d.window.document);
  assert.strictEqual(msgs.length, 2, JSON.stringify(msgs));
  assert.strictEqual(msgs[0].role, 'user');
  assert.ok(msgs[0].text.includes('부가세 신고 기한'), msgs[0].text);
  assert.ok(msgs[1].text.includes('25일'), msgs[1].text);
});
test('Grok: 역할 힌트가 없으면 교대 배정', () => {
  const d = dom({ body: '<div><div class="message-bubble">첫 질문입니다 충분히 긴 문장</div><div class="message-bubble">첫 답변입니다 충분히 긴 문장</div></div>', url: 'https://grok.com/chat/1' });
  const msgs = content.extractGrok(d.window.document);
  assert.strictEqual(msgs.length, 2);
  assert.strictEqual(msgs[0].role, 'user');
  assert.strictEqual(msgs[1].role, 'assistant');
});
test('범용 추출기: 마크업이 바뀐 사이트', () => {
  const d = dom({ body: `
    <div class="shell">
      <div class="thread">
        <div class="turn user"><span>안녕하세요, 홈택스 사용법을 알려주세요.</span></div>
        <div class="turn ai"><span>네, 먼저 로그인을 하시면 됩니다.</span></div>
        <div class="turn user"><span>로그인은 어디서 하나요?</span></div>
      </div>
      <aside class="rail"><button>새 대화</button></aside>
    </div>`, url: 'https://grok.com/chat/2' });
  const msgs = content.extractHeuristic(d.window.document);
  assert.ok(msgs.length >= 2, JSON.stringify(msgs));
  const all = msgs.map(m => m.text).join(' ');
  assert.ok(all.includes('홈택스'), all);
});

/* ------------------------------------------------------------------ */
group('4. extractCurrent 메타데이터');
test('제목·메시지 수·글자 수', () => {
  const d = dom({ title: '부가세 신고 정리', body: `
    <article data-testid="conversation-turn-1"><div data-message-author-role="user"><div class="markdown">질문입니다</div></div></article>
    <article data-testid="conversation-turn-2"><div data-message-author-role="assistant"><div class="markdown">답변입니다</div></div></article>` });
  const conv = content.extractCurrent(d.window.document, 'https://chatgpt.com/c/xyz');
  assert.strictEqual(conv.platform, 'chatgpt');
  assert.strictEqual(conv.title, '부가세 신고 정리');
  assert.strictEqual(conv.messageCount, 2);
  assert.strictEqual(conv.charCount, '질문입니다'.length + '답변입니다'.length);
  assert.ok(conv.extractedAt);
});
test('제목이 사이트 이름뿐이면 첫 질문으로 대체', () => {
  const d = dom({ title: 'Gemini', body: `
    <user-query><div class="query-text">2027년 세무사 시험 일정 알려줘</div></user-query>
    <model-response><message-content><div class="markdown">4월입니다.</div></message-content></model-response>`,
    url: 'https://gemini.google.com/app/2' });
  const conv = content.extractCurrent(d.window.document, 'https://gemini.google.com/app/2');
  assert.strictEqual(conv.platform, 'gemini');
  assert.ok(conv.title.indexOf('2027년 세무사 시험 일정') === 0, conv.title);
});
test('중첩 중복 메시지 제거', () => {
  const d = dom({ body: `
    <article data-testid="conversation-turn-1"><div data-message-author-role="user"><div class="markdown">같은 질문</div></div></article>
    <article data-testid="conversation-turn-1b"><div data-message-author-role="user"><div class="markdown">같은 질문</div></div></article>` });
  const conv = content.extractCurrent(d.window.document, 'https://chatgpt.com/c/dup');
  assert.strictEqual(conv.messages.length, 1, JSON.stringify(conv.messages));
});
test('역할 힌트 토큰: message-bubble 은 역할 없음', () => {
  const d = dom({ body: '<div><div class="message-bubble">첫 질문입니다 충분히 긴 문장</div><div class="message-bubble">첫 답변입니다 충분히 긴 문장</div></div>', url: 'https://grok.com/chat/1' });
  const msgs = content.extractGrok(d.window.document);
  assert.deepStrictEqual(msgs.map(m => m.role), ['user', 'assistant']);
});

/* ------------------------------------------------------------------ */
group('5. 스크롤 병합');
test('겹치는 구간은 이어 붙인다', () => {
  const base = [{ role: 'user', text: 'A' }, { role: 'assistant', text: 'B' }];
  const incoming = [{ role: 'user', text: 'Z' }, { role: 'assistant', text: 'B' }, { role: 'user', text: 'C' }];
  const merged = content.mergeMessages(base, incoming);
  assert.deepStrictEqual(merged.map(m => m.text), ['A', 'B', 'C']);
});
test('겹침이 없으면 뒤에 추가', () => {
  const merged = content.mergeMessages([{ role: 'user', text: 'A' }], [{ role: 'assistant', text: 'B' }]);
  assert.deepStrictEqual(merged.map(m => m.text), ['A', 'B']);
});

/* ------------------------------------------------------------------ */
group('6. 내보내기 형식');
const conv = {
  id: 'c1', platform: 'chatgpt', platformLabel: 'ChatGPT',
  title: '부가세 신고 정리', url: 'https://chatgpt.com/c/xyz',
  savedAt: '2026-12-16T09:10:00.000Z',
  messages: [
    { role: 'user', text: '부가세 신고 기한이 언제인가요?' },
    { role: 'assistant', text: '## 답변\n\n- 1기: 1월 25일\n- 2기: 7월 25일\n\n```java\nint a = 1;\n```' }
  ]
};

test('Markdown: frontmatter + 제목 + 역할', () => {
  const out = exporter.toMarkdown([conv]);
  assert.ok(out.startsWith('---'), out.slice(0, 20));
  assert.ok(out.includes('title: "부가세 신고 정리"'));
  assert.ok(out.includes('# 부가세 신고 정리'));
  assert.ok(out.includes('### 나 (1)'));
  assert.ok(out.includes('### AI (2)'));
  assert.ok(out.includes('int a = 1;'));
});
test('JSON: 구조 유지', () => {
  const data = JSON.parse(exporter.toJSON([conv]));
  assert.strictEqual(data.count, 1);
  assert.strictEqual(data.conversations[0].messages.length, 2);
  assert.strictEqual(data.conversations[0].platformLabel, 'ChatGPT');
});
test('Word(.doc): mso 헤더와 표', () => {
  const out = exporter.toWordHtml([conv]);
  assert.ok(out.includes('urn:schemas-microsoft-com:office:word'));
  assert.ok(out.includes('@page'));
  assert.ok(out.includes('Malgun Gothic'));
  assert.ok(out.includes('<table class="meta">'));
});
test('PDF 인쇄 HTML: A4·한국어 조판·페이지 나눔 규칙', () => {
  const out = exporter.toPrintHtml([conv, conv]);
  assert.ok(out.includes('@page { size: A4'));
  assert.ok(out.includes('word-break: keep-all'));
  assert.ok(out.includes('page-break-before: always'));
  assert.ok(out.includes('Apple SD Gothic Neo'));
  assert.ok(out.includes('id="do-print"'));
  assert.ok(out.includes('PDF로 저장'));
});
test('XSS 방어: 제목의 태그는 이스케이프', () => {
  const evil = Object.assign({}, conv, { title: '<script>alert(1)</script>' });
  const html = exporter.toPrintHtml([evil]);
  assert.ok(!html.includes('<script>alert(1)</script>'), '스크립트가 그대로 들어감');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
test('Markdown-lite: javascript: 링크 차단', () => {
  const html = exporter.mdToHtml('[클릭](javascript:alert(1))');
  assert.ok(!html.includes('href="javascript:'), html);
});
test('파일명: 한글 유지 · 금지 문자 제거', () => {
  const name = exporter.fileName({ title: '세금계산서/정리 *최종*', platformLabel: 'ChatGPT', savedAt: '2026-12-16T09:10:00' }, 'md');
  assert.ok(!/[\\/:*?"<>|]/.test(name), name);
  assert.ok(name.indexOf('세금계산서 정리') === 0, name);
  assert.ok(name.endsWith('.md'));
});
test('escapeHtml', () => {
  assert.strictEqual(exporter.escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});

/* ------------------------------------------------------------------ */
group('7. 라이선스');
test('생성한 키는 오프라인 검증 통과', () => {
  for (const seed of ['a', 'order-1234', 'kim', 'zzz']) {
    const key = license.makeKey(seed);
    assert.ok(/^ACE(-[A-Z2-9]{4}){4}$/.test(key), key);
    assert.strictEqual(license.offlineValid(key), true, key);
  }
});
test('한 글자만 바꿔도 실패', () => {
  const key = license.makeKey('order-1234');
  const chars = key.replace(/-/g, '').split('');
  const idx = 4;
  chars[idx] = chars[idx] === 'A' ? 'B' : 'A';
  const tampered = 'ACE-' + chars.join('').slice(3).match(/.{4}/g).join('-');
  assert.strictEqual(license.offlineValid(tampered), false, tampered);
});
test('형식 오류', () => {
  assert.strictEqual(license.normalizeKey('hello'), null);
  assert.strictEqual(license.offlineValid('ACE-0000-0000-0000-0000'), false);
});
test('소문자·구분자 무시', () => {
  const key = license.makeKey('abc');
  const messy = key.toLowerCase().replace(/-/g, ' ');
  assert.strictEqual(license.offlineValid(messy), true);
  assert.strictEqual(license.normalizeKey(messy), key);
});
test('마스킹', () => {
  const masked = license.maskKey(license.makeKey('x'));
  assert.ok(masked.includes('****'), masked);
  assert.ok(!masked.includes(license.makeKey('x')));
});
test('Gumroad 키 마스킹과 판매 설정', () => {
  const key = 'A1B2C3D4-E5F60718-9ABCDEF0-1234ABCD';
  const masked = license.maskKey(key);
  assert.ok(masked.includes('****'), masked);
  assert.ok(!masked.includes('E5F60718'), masked);
  assert.ok(masked.startsWith('A1B2-'), masked);
  assert.strictEqual(license.CONFIG.verifyUrl, 'https://api.gumroad.com/v2/licenses/verify');
  assert.strictEqual(license.CONFIG.gumroadProductIds.length, 2);
  assert.ok(license.CONFIG.purchaseUrl.includes('gtaxplorer.gumroad.com'));
});
test('무료 한도 상수', () => {
  assert.strictEqual(license.FREE.maxFolders, 2);
  assert.strictEqual(license.FREE.searchResults, 5);
  assert.deepStrictEqual(license.FREE.formats, ['md-copy']);
});

/* ------------------------------------------------------------------ */
console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
if (failures.length) {
  failures.forEach(f => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
  process.exit(1);
}
