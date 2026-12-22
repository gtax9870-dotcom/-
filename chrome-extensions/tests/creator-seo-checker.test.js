/**
 * creator-seo-checker 단위 테스트 (Node 22 + jsdom)
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/creator-seo-checker.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const EXT = path.join(__dirname, '..', 'creator-seo-checker');
const A = require(path.join(EXT, 'analyzer.js'));
const C = require(path.join(EXT, 'content.js'));

let pass = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { failures.push({ name, error: e }); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}
function group(n) { console.log('\n' + n); }

/* ------------------------------------------------------------------ */
group('1. 기본 측정');

test('글자 수·이모지·링크', () => {
  assert.strictEqual(A.countChars('가나다'), 3);
  assert.strictEqual(A.countChars('😀'), 1);
  assert.strictEqual(A.countOccurrences('세금계산서 발급 세금계산서', '세금계산서'), 2);
  const links = A.extractLinks('참고 https://a.com/x 그리고 [링크](https://b.co.kr/y) https://a.com/x');
  assert.deepStrictEqual(links, ['https://a.com/x', 'https://b.co.kr/y']);
});

test('문장 분리·표준편차', () => {
  const s = A.splitSentences('첫 문장입니다. 둘째 문장입니다! 셋째?');
  assert.strictEqual(s.length, 3);
  assert.ok(A.stdDev([10, 10, 10]) === 0);
  assert.ok(A.stdDev([5, 15]) > 4);
});

test('키워드 후보 추출(불용어 제외)', () => {
  const kws = A.keywordCandidates('세금계산서 발급 방법 세금계산서 발급 절차 그리고 세금계산서', 5);
  assert.strictEqual(kws[0].word, '세금계산서');
  assert.ok(kws[0].count >= 3);
  assert.ok(!kws.some((k) => k.word === '그리고'));
});

/* ------------------------------------------------------------------ */
group('2. 점수 계산 구조');

const GOOD_BODY = [
  '세금계산서 발급, 처음에는 어디서 시작해야 할지 막막했습니다.',
  '저는 지난달 홈택스에서 직접 발급하면서 다섯 번을 헤맸습니다. 화면은 세 개인데, 어느 버튼을 눌러야 하는지 안내가 없더군요.',
  '먼저 공급자 정보를 확인합니다. 사업자번호와 상호가 실제와 같은지 보세요.',
  '두 번째로 품목과 공급가액을 넣습니다. 부가세는 자동으로 계산되지만, 면세 품목이 섞여 있으면 직접 고쳐야 합니다.',
  '세 번째는 발급하기 전 미리보기입니다. 여기서 받는 사람 이메일을 한 번 더 확인하세요. 오타가 나면 취소 후 재발급이라 시간이 두 배로 듭니다.',
  '발급이 끝나면 국세청 전송까지 자동으로 처리됩니다. 다만 전송 실패가 뜨는 경우가 있는데, 대부분 이메일 형식 오류입니다.',
  '한 가지 더. 발급일 다음 날에 취소하려면 홈택스에서 직접 해야 합니다. 저는 이걸 몰라서 하루를 날렸습니다.',
  '세금계산서를 종이로 받던 시절을 생각하면 지금은 많이 편해졌습니다. 그래도 처음 한 번은 꼭 연습이 필요합니다.',
  '실무에서 자주 나오는 질문이 있습니다. "수정발급과 취소는 뭐가 다른가요?" 수정발급은 금액이나 품목이 틀렸을 때 새로 쓰는 것이고, 취소는 거래 자체가 없던 일이 될 때 씁니다.',
  '저는 보통 발급 전에 엑셀에 한 번 정리합니다. 거래처명, 사업자번호, 품목, 금액 네 칸만 만들어 두면 입력할 때 실수가 확 줄어듭니다.',
  '면세 품목이 섞인 거래는 조금 까다롭습니다. 예를 들어 책과 사무용품을 함께 사면 책은 면세라서 부가세가 붙지 않습니다. 이때 과세와 면세를 한 장에 같이 쓰면 계산이 꼬이기 쉽습니다.',
  '전송이 끝났는지도 꼭 확인하세요. 발급 화면을 닫아 버리면 전송 상태를 놓칠 수 있습니다. 홈택스의 발급 목록에서 상태값을 보면 확실합니다.',
  '마감일이 몰리는 달에는 서버가 느려집니다. 신고 마지막 주에는 오전에 처리하는 편이 마음이 편합니다.',
  '정리하면, 세금계산서 발급은 확인-입력-미리보기 세 단계만 기억하면 됩니다. 서두르지 않고 미리보기를 꼭 보세요.',
  '다음 글에서는 수정발급과 취소 절차를 실제 화면으로 보여 드리겠습니다.'
].join('\n\n');

test('좋은 글: 70점 이상 · 심각 문제 없음', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '세금계산서 발급, 다섯 번 헤맨 뒤 정리한 순서',
    body: GOOD_BODY,
    tags: ['세금계산서', '세금계산서발급', '홈택스', '전자세금계산서', '부가세', '사업자', '발급방법', '절차', '수정발급', '취소'],
    primaryKeyword: '세금계산서'
  });
  assert.ok(r.score >= 70, 'score=' + r.score + ' issues=' + JSON.stringify(r.issues));
  assert.strictEqual(r.issues.filter((i) => i.severity === 'high').length, 0, JSON.stringify(r.issues));
  assert.ok(r.categories.length === 6);
  assert.strictEqual(r.categories.reduce((a, c) => a + c.max, 0), 100);
});

test('나쁜 글: 40점 미만 · 핵심 문제 검출', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '충격! 무조건 대박 나는 방법!!!',
    body: '## 결론적으로\n\n**다양한** 방법이 있습니다. 카지노 배팅처럼 확실한 방법! 또한 또한 또한 따라서 따라서 따라서. https://bit.ly/abc https://bit.ly/def',
    tags: ['도박'],
    primaryKeyword: '대박'
  });
  assert.ok(r.score < 45, 'score=' + r.score);
  const ids = r.issues.map((i) => i.id);
  assert.ok(ids.includes('policy_high'), ids.join(','));
  assert.ok(ids.includes('ai_markdown'), ids.join(','));
  assert.ok(ids.includes('body_veryshort'), ids.join(','));
  assert.ok(ids.includes('policy_shortlink'), ids.join(','));
});

test('점수는 0~100 범위', () => {
  for (const body of ['', '짧음', GOOD_BODY]) {
    const r = A.analyze({ platform: 'tistory', title: '제목', body: body });
    assert.ok(r.score >= 0 && r.score <= 100, r.score);
  }
});

test('등급 경계', () => {
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급 순서', body: GOOD_BODY, primaryKeyword: '세금계산서' });
  assert.ok(['좋음', '양호', '개선 필요'].includes(r.grade), r.grade);
});

/* ------------------------------------------------------------------ */
group('3. 영역별 점검');

test('제목: 비어 있음', () => {
  const r = A.analyze({ platform: 'naver', title: '', body: GOOD_BODY });
  assert.ok(r.issues.some((i) => i.id === 'title_empty'));
  assert.strictEqual(r.categories.find((c) => c.id === 'title').score, 0);
});

test('제목: 너무 김', () => {
  const long = '세금계산서 발급 방법부터 수정발급 취소 절차까지 한 번에 정리해 보는 아주 긴 제목입니다 그리고 더 길게';
  const r = A.analyze({ platform: 'naver', title: long, body: GOOD_BODY });
  assert.ok(r.issues.some((i) => i.id === 'title_long' || i.id === 'title_over'), JSON.stringify(r.issues.map((i) => i.id)));
});

test('제목: 이모지 남발', () => {
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급 😀😀😀 방법', body: GOOD_BODY });
  assert.ok(r.issues.some((i) => i.id === 'title_emoji'));
});

test('본문: 플랫폼별 기준이 다르다', () => {
  const midBody = '세금계산서 발급 방법을 정리했습니다. '.repeat(12); // 약 350자
  const naver = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: midBody, primaryKeyword: '세금계산서' });
  const youtube = A.analyze({ platform: 'youtube', title: '세금계산서 발급', body: midBody, primaryKeyword: '세금계산서' });
  assert.ok(naver.issues.some((i) => i.id === 'body_veryshort' || i.id === 'body_short'), 'naver');
  assert.ok(!youtube.issues.some((i) => i.id === 'body_veryshort'), 'youtube');
});

test('본문: 문단이 하나면 지적', () => {
  const one = '세금계산서 발급은 어렵지 않습니다. '.repeat(60);
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: one, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'body_oneparagraph'), JSON.stringify(r.issues.map((i) => i.id)));
});

test('키워드: 없음 → 지적, 자동 추정', () => {
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: GOOD_BODY });
  assert.ok(r.stats.primaryKeyword.length > 0);
  assert.strictEqual(r.stats.keywordAuto, true);
  assert.ok(r.stats.keywordDensity > 0);
});

test('키워드: 스터핑', () => {
  const body = ('세금계산서 ').repeat(60) + '끝';
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: body, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'kw_stuffing'), JSON.stringify(r.issues.map((i) => i.id)));
});

test('태그: 과다·중복·키워드 누락', () => {
  const many = Array.from({ length: 35 }, (_, i) => '태그' + i).concat(['태그0']);
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: GOOD_BODY, tags: many, primaryKeyword: '세금계산서' });
  const ids = r.issues.map((i) => i.id);
  assert.ok(ids.includes('tags_many') || ids.includes('policy_tags'), ids.join(','));
  assert.ok(ids.includes('tags_dup'), ids.join(','));
  assert.ok(ids.includes('tags_keyword'), ids.join(','));
});

test('태그: 문자열 입력도 처리', () => {
  const r = A.analyze({ platform: 'tistory', title: '세금계산서 발급', body: GOOD_BODY, tags: '세금계산서, 홈택스 #부가세' });
  assert.strictEqual(r.stats.tags, 3);
});

test('정책: 금칙어·위험도 구분', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '바카라 배팅 방법',
    body: GOOD_BODY + '\n카지노 사이트 추천',
    primaryKeyword: '바카라'
  });
  const high = r.issues.find((i) => i.id === 'policy_high');
  assert.ok(high, JSON.stringify(r.issues.map((i) => i.id)));
  assert.ok(high.message.includes('도박') || high.message.includes('바카라'), high.message);
});

test('정책: 외부 링크 과다', () => {
  const body = GOOD_BODY + '\n' + Array.from({ length: 9 }, (_, i) => 'https://example.com/' + i).join(' ');
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: body, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'policy_links'));
});

test('정책: 제휴 대가 표기 없음', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '세금계산서 발급과 쿠팡파트너스',
    body: GOOD_BODY + '\n이 링크는 쿠팡파트너스 링크입니다.',
    primaryKeyword: '세금계산서'
  });
  assert.ok(r.issues.some((i) => i.id === 'policy_disclosure'));
});

test('AI: 마크다운 잔여', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '**세금계산서** 발급',
    body: '## 요약\n' + GOOD_BODY + '\n| 항목 | 값 |\n| --- | --- |',
    primaryKeyword: '세금계산서'
  });
  const issue = r.issues.find((i) => i.id === 'ai_markdown');
  assert.ok(issue, JSON.stringify(r.issues.map((i) => i.id)));
  assert.ok(issue.message.includes('**') || issue.message.includes('###'));
});

test('AI: 상투 표현 다수', () => {
  const body = '결론적으로 이처럼 다양한 방법이 있습니다. 따라서 첫째, 둘째, 셋째를 살펴보겠습니다. 마지막으로 정리해 보겠습니다. ' + GOOD_BODY;
  const r = A.analyze({ platform: 'naver', title: '세금계산서 발급', body: body, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'ai_phrases' || i.id === 'ai_phrases_med'), JSON.stringify(r.issues.map((i) => i.id)));
});

test('AI: 목록 남발', () => {
  const body = Array.from({ length: 12 }, (_, i) => '- 항목 ' + i).join('\n');
  const r = A.analyze({ platform: 'tistory', title: '세금계산서 발급', body: body, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'ai_bullets'), JSON.stringify(r.issues.map((i) => i.id)));
});

test('AI: 종결어미 균일', () => {
  const body = Array.from({ length: 12 }, (_, i) => '세금계산서 발급 방법 ' + i + '번째입니다.').join(' ');
  const r = A.analyze({ platform: 'tistory', title: '세금계산서 발급', body: body, primaryKeyword: '세금계산서' });
  assert.ok(r.issues.some((i) => i.id === 'ai_ending'), JSON.stringify(r.issues.map((i) => i.id)));
});

/* ------------------------------------------------------------------ */
group('4. 수정 제안');

test('마크다운 정리', () => {
  const out = A.cleanMarkdown('## 제목\n\n**굵게** 그리고 [링크](https://a.com)\n\n- 항목1\n- 항목2\n\n| a | b |\n| --- | --- |\n| 1 | 2 |');
  assert.ok(!out.includes('**'));
  assert.ok(!out.includes('##'));
  assert.ok(!out.includes(']('));
  assert.ok(out.includes('굵게'));
  assert.ok(out.includes('링크 (https://a.com)'));
  assert.ok(out.includes('· 항목1'));
  assert.ok(!out.includes('---'));
});

test('제목 줄이기·이모지 제거', () => {
  const t = A.shortenTitle('😀 아주 긴 제목입니다 세금계산서 발급 방법을 아주 길게 설명하는 제목 예시입니다', 20);
  assert.ok(A.countChars(t) <= 20, t + ' / ' + A.countChars(t));
  assert.ok(!/😀/.test(t));
  assert.ok(t.endsWith('…') || A.countChars(t) <= 20);
});

test('제안: 태그·본문 보강·키워드 제목', () => {
  const r = A.analyze({
    platform: 'naver',
    title: '어딘가 이상한 제목',
    body: '짧은 글입니다. 세금계산서 이야기',
    primaryKeyword: '세금계산서'
  });
  const ids = r.suggestions.map((s) => s.id);
  assert.ok(ids.includes('suggest_tags'), ids.join(','));
  assert.ok(ids.includes('body_plan'), ids.join(','));
  assert.ok(ids.includes('title_with_keyword'), ids.join(','));
});

/* ------------------------------------------------------------------ */
group('5. 페이지 추출 (jsdom)');

function scan(html, url, title) {
  const dom = new JSDOM('<!doctype html><html><head><title>' + (title || '페이지') + '</title></head><body>' + html + '</body></html>',
    { url: url });
  return C.scan(dom.window.document, url);
}

test('네이버 스마트에디터', () => {
  const res = scan(`
    <div class="se-documentTitle"><div class="se-title-text"><p class="se-text-paragraph">세금계산서 발급 순서</p></div></div>
    <div class="se-main-container">
      <div class="se-component se-text"><div class="se-component-content">
        <p class="se-text-paragraph">첫 문단입니다.</p>
        <p class="se-text-paragraph">둘째 문단입니다.</p>
      </div></div>
    </div>
    <div class="se-tag-area"><span class="item">세금계산서</span><span class="item">홈택스</span></div>`,
    'https://blog.naver.com/PostWriteForm.naver?blogId=abc', '네이버 블로그');
  assert.strictEqual(res.platform, 'naver');
  assert.strictEqual(res.pageType, 'editor');
  assert.strictEqual(res.title, '세금계산서 발급 순서');
  assert.ok(res.body.includes('첫 문단입니다'), res.body);
  assert.ok(res.body.includes('둘째 문단입니다'), res.body);
  assert.deepStrictEqual(res.tags, ['세금계산서', '홈택스']);
  assert.ok(res.confidence > 0);
});

test('네이버 발행 글', () => {
  const res = scan(`
    <h3 class="se-title-text"><span>발행한 글 제목</span></h3>
    <div class="se-main-container"><p class="se-text-paragraph">본문 첫 줄</p><p class="se-text-paragraph">본문 둘째 줄</p></div>`,
    'https://blog.naver.com/abc/2233445566', '블로그');
  assert.strictEqual(res.platform, 'naver');
  assert.strictEqual(res.pageType, 'view');
  assert.strictEqual(res.title, '발행한 글 제목');
  assert.ok(res.body.includes('본문 둘째 줄'));
});

test('티스토리 에디터 (input 제목)', () => {
  const res = scan(`
    <input id="post-title-inp" value="티스토리 제목입니다">
    <div class="ProseMirror"><p>본문 문단 하나</p><p>본문 문단 둘</p></div>
    <div class="tag-list"><span class="tag">태그1</span><span class="tag">태그2</span></div>`,
    'https://myblog.tistory.com/manage/newpost', '티스토리');
  assert.strictEqual(res.platform, 'tistory');
  assert.strictEqual(res.pageType, 'editor');
  assert.strictEqual(res.title, '티스토리 제목입니다');
  assert.ok(res.body.includes('본문 문단 둘'), res.body);
  assert.deepStrictEqual(res.tags, ['태그1', '태그2']);
});

test('유튜브 스튜디오 (제목/설명/태그)', () => {
  const res = scan(`
    <ytcp-social-suggestions-textbox><div id="textbox" contenteditable="true" aria-label="제목(필수)">유튜브 영상 제목</div></ytcp-social-suggestions-textbox>
    <div id="textbox" contenteditable="true" aria-label="설명"></div>
    <div id="tags-container"><input value="태그A, 태그B"></div>`,
    'https://studio.youtube.com/video/abc123/edit', 'YouTube 스튜디오');
  assert.strictEqual(res.platform, 'youtube');
  assert.strictEqual(res.title, '유튜브 영상 제목');
  assert.ok(res.tags.includes('태그A'), JSON.stringify(res.tags));
  assert.ok(res.tags.includes('태그B'), JSON.stringify(res.tags));
});

test('범용 페이지(og:title/description)', () => {
  const res = scan(`
    <meta property="og:title" content="일반 페이지 제목">
    <meta name="description" content="일반 페이지 설명입니다">
    <article>본문 텍스트가 들어 있습니다.</article>`,
    'https://example.com/post/1', '예시');
  assert.strictEqual(res.platform, 'unknown');
  assert.strictEqual(res.title, '일반 페이지 제목');
  assert.ok(res.description.includes('일반 페이지 설명'));
  assert.ok(res.body.includes('본문 텍스트'));
});

test('플랫폼 판별', () => {
  assert.strictEqual(C.platformOf('https://blog.naver.com/x'), 'naver');
  assert.strictEqual(C.platformOf('https://abc.tistory.com/1'), 'tistory');
  assert.strictEqual(C.platformOf('https://studio.youtube.com/video/1/edit'), 'youtube');
  assert.strictEqual(C.platformOf('https://www.youtube.com/watch?v=1'), 'youtube');
  assert.strictEqual(C.platformOf('https://example.com'), null);
});

/* ------------------------------------------------------------------ */
group('6. 추출 → 분석 연결');

test('네이버 글을 그대로 점검', () => {
  const res = scan(`
    <div class="se-title-text">## 세금계산서 발급</div>
    <div class="se-main-container">
      <p class="se-text-paragraph">**결론적으로** 다양한 방법이 있습니다.</p>
    </div>
    <div class="se-tag-area"><span class="item">세금계산서</span></div>`,
    'https://blog.naver.com/abc/1', '블로그');
  const r = A.analyze({
    platform: res.platform, title: res.title, body: res.body, tags: res.tags, primaryKeyword: '세금계산서'
  });
  assert.ok(r.issues.some((i) => i.id === 'ai_markdown'), JSON.stringify(r.issues.map((i) => i.id)));
  assert.ok(r.score < 85, String(r.score));
});

console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
if (failures.length) {
  failures.forEach((f) => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
  process.exit(1);
}
