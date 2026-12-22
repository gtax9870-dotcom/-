/**
 * creator-seo-checker 팝업 테스트 (jsdom + chrome 스텁)
 * 여러 프레임 응답 수집, 점수 렌더, 키워드 재점검, 수정 제안 복사까지 실제 popup.js 로 확인한다.
 *
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/creator-seo-checker.popup.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const EXT = path.join(__dirname, '..', 'creator-seo-checker');
const POPUP = path.join(EXT, 'popup.html');

let pass = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { failures.push({ name, error: e }); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}

function waitFor(fn, timeout) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function tick() {
      let v;
      try { v = fn(); } catch (e) { v = false; }
      if (v) return resolve(v);
      if (Date.now() - start > (timeout || 4000)) return reject(new Error('시간 초과'));
      setTimeout(tick, 20);
    })();
  });
}

const BODY = [
  '세금계산서 발급, 처음에는 어디서 시작해야 할지 막막했습니다.',
  '저는 지난달 홈택스에서 직접 발급하면서 다섯 번을 헤맸습니다. 화면은 세 개인데, 어느 버튼을 눌러야 하는지 안내가 없더군요.',
  '먼저 공급자 정보를 확인합니다. 사업자번호와 상호가 실제와 같은지 보세요.',
  '두 번째로 품목과 공급가액을 넣습니다. 부가세는 자동으로 계산되지만, 면세 품목이 섞여 있으면 직접 고쳐야 합니다.',
  '세 번째는 발급하기 전 미리보기입니다. 여기서 받는 사람 이메일을 한 번 더 확인하세요.',
  '발급이 끝나면 국세청 전송까지 자동으로 처리됩니다. 다만 전송 실패가 뜨는 경우가 있는데, 대부분 이메일 형식 오류입니다.',
  '한 가지 더. 발급일 다음 날에 취소하려면 홈택스에서 직접 해야 합니다. 저는 이걸 몰라서 하루를 날렸습니다.',
  '정리하면, 세금계산서 발급은 확인-입력-미리보기 세 단계만 기억하면 됩니다.',
  '다음 글에서는 수정발급과 취소 절차를 실제 화면으로 보여 드리겠습니다.'
].join('\n\n');

const FRAME_OK = {
  ok: true,
  platform: 'naver',
  pageType: 'view',
  url: 'https://blog.naver.com/abc/2233445566',
  title: '**세금계산서** 발급, 다섯 번 헤맨 뒤 정리한 순서',
  body: BODY,
  description: '',
  tags: ['세금계산서', '세금계산서발급', '홈택스', '전자세금계산서', '부가세', '사업자', '발급방법', '절차'],
  confidence: 3000
};

const FRAME_TINY = {
  ok: true,
  platform: 'naver',
  pageType: 'view',
  url: 'https://blog.naver.com/abc/2233445566',
  title: '',
  body: '',
  tags: [],
  confidence: 5
};

let clipboard = [];
function makeChrome(store, frames) {
  const runtimeListeners = [];
  return {
    __frames: frames,
    storage: {
      local: {
        get(k, cb) { const o = {}; (Array.isArray(k) ? k : [k]).forEach((x) => { if (x in store) o[x] = store[x]; }); setTimeout(() => cb(o), 0); },
        set(o, cb) { Object.assign(store, o); setTimeout(() => cb && cb(), 0); }
      }
    },
    tabs: {
      query(_q, cb) { setTimeout(() => cb([{ id: 21, url: 'https://blog.naver.com/abc/2233445566', title: '블로그' }]), 0); },
      sendMessage(_id, msg, cb) {
        if (msg && msg.type === 'CSCC_SCAN') {
          setTimeout(() => {
            runtimeListeners.forEach((fn) => frames.forEach((f) => fn({ type: 'CSCC_FRAME_RESULT', payload: f }, {}, () => {})));
            cb && cb({ ok: true });
          }, 5);
        } else if (cb) setTimeout(() => cb({ ok: true }), 0);
      }
    },
    runtime: {
      lastError: null,
      onMessage: {
        addListener(fn) { runtimeListeners.push(fn); },
        removeListener(fn) { const i = runtimeListeners.indexOf(fn); if (i >= 0) runtimeListeners.splice(i, 1); }
      },
      sendMessage(_m, cb) { if (cb) cb({ ok: true }); },
      getURL: (p) => p
    },
    scripting: { executeScript(_o, cb) { if (cb) setTimeout(() => cb([{ frameId: 0, result: null }]), 0); } }
  };
}

async function boot(frames, tabUrl) {
  const store = {};
  const chromeStub = makeChrome(store, frames);
  if (tabUrl) chromeStub.tabs.query = (_q, cb) => setTimeout(() => cb([{ id: 21, url: tabUrl, title: '페이지' }]), 0);
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/Could not load/.test(String(e && e.message))) console.error('[jsdom]', e && e.message); });
  const dom = await JSDOM.fromFile(POPUP, {
    runScripts: 'dangerously',
    resources: 'usable',
    virtualConsole: vc,
    beforeParse(win) {
      win.chrome = chromeStub;
      win.URL.createObjectURL = () => 'blob:stub';
      win.HTMLElement.prototype.scrollIntoView = () => {};
      Object.defineProperty(win.navigator, 'clipboard', {
        value: { writeText: (t) => { clipboard.push(t); return Promise.resolve(); } },
        configurable: true
      });
    }
  });
  await waitFor(() => dom.window.__CSCC_POPUP__, 4000);
  await waitFor(() => {
    const grade = dom.window.document.getElementById('grade').textContent;
    return dom.window.__CSCC_POPUP__.S.data !== null || grade.indexOf('점검 전') === -1;
  }, 5000);
  await new Promise((r) => setTimeout(r, 60));
  return { dom, win: dom.window, doc: dom.window.document, chromeStub, store };
}

(async function main() {
  console.log('\n1. 프레임 수집과 점수');
  const ctx = await boot([FRAME_TINY, FRAME_OK]);
  const P = ctx.win.__CSCC_POPUP__;
  const doc = ctx.doc;

  await test('여러 프레임 중 내용이 많은 프레임을 고른다', () => {
    assert.ok(P.S.data, 'data 없음');
    assert.strictEqual(P.S.data.title, FRAME_OK.title);
    assert.ok(P.S.data.body.length > 300, String(P.S.data.body.length));
  });

  await test('점수·등급·영역 막대 표시', () => {
    const score = Number(doc.getElementById('score-num').textContent.replace(/[^0-9]/g, ''));
    assert.ok(score > 0 && score <= 100, String(score));
    assert.ok(doc.getElementById('grade').textContent.length > 0);
    assert.strictEqual(doc.querySelectorAll('#cats .cat').length, 6);
    assert.strictEqual(doc.getElementById('ring').style.getPropertyValue('--p'), String(score));
  });

  await test('플랫폼·페이지 종류 표시', () => {
    assert.ok(doc.getElementById('page-type').textContent.includes('네이버 블로그'), doc.getElementById('page-type').textContent);
    assert.ok(doc.getElementById('detected-line').textContent.includes('태그 8개'), doc.getElementById('detected-line').textContent);
  });

  await test('마크다운 잔여 기호를 잡아낸다 (제목의 **)', () => {
    const text = doc.getElementById('issues').textContent;
    assert.ok(text.includes('마크다운'), text.slice(0, 200));
  });

  await test('문제 개수 표시가 목록과 일치', () => {
    const n = Number(doc.getElementById('issue-count').textContent.replace(/[^0-9]/g, ''));
    assert.strictEqual(doc.querySelectorAll('#issues .issue').length, n);
  });

  console.log('\n2. 키워드 재점검');
  await test('자동 추정 키워드를 표시', () => {
    assert.ok(P.S.primaryKeyword.length > 0);
    assert.strictEqual(doc.getElementById('kw-input').value, P.S.primaryKeyword);
  });

  await test('추천 단어를 누르면 그 키워드로 다시 점검', () => {
    const first = doc.querySelector('#kw-suggest .kw');
    assert.ok(first, '추천 단어 없음');
    const word = first.textContent.split(' ')[0];
    first.dispatchEvent(new ctx.win.Event('click'));
    assert.strictEqual(P.S.primaryKeyword, word);
    assert.strictEqual(doc.getElementById('kw-input').value, word);
  });

  await test('직접 입력 후 다시 점검', () => {
    doc.getElementById('kw-input').value = '세금계산서';
    doc.getElementById('btn-recheck').dispatchEvent(new ctx.win.Event('click'));
    assert.strictEqual(P.S.primaryKeyword, '세금계산서');
    assert.ok(doc.getElementById('kw-hint').textContent.includes('1,000자당'), doc.getElementById('kw-hint').textContent);
  });

  console.log('\n3. 수정 제안 · 통계');
  await test('수정 탭에 제안 목록', () => {
    P.setTab('fix');
    const items = doc.querySelectorAll('#suggestions .suggest');
    assert.ok(items.length >= 1, '제안 없음');
    assert.ok(doc.getElementById('fix-count').textContent !== '0');
  });

  await test('제안 복사 버튼이 클립보드로 보낸다', async () => {
    clipboard = [];
    const btn = doc.querySelector('#suggestions .suggest .btn');
    btn.dispatchEvent(new ctx.win.Event('click'));
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(clipboard.length, 1, '클립보드 호출 없음');
    assert.ok(clipboard[0].length > 0);
  });

  await test('전체 수정 제안 복사', async () => {
    clipboard = [];
    doc.getElementById('btn-all-fix').dispatchEvent(new ctx.win.Event('click'));
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(clipboard.length, 1);
    assert.ok(clipboard[0].includes('점검 결과'), clipboard[0].slice(0, 80));
  });

  await test('통계 탭: 9개 지표 + 단어 목록', () => {
    P.setTab('stat');
    assert.strictEqual(doc.querySelectorAll('#stat-grid .stat').length, 9);
    assert.ok(doc.querySelectorAll('#word-cloud .kw').length > 0);
    assert.ok(doc.getElementById('preview-title').textContent.includes('세금계산서'));
  });

  await test('정리한 본문 복사는 마크다운을 지운다', async () => {
    clipboard = [];
    doc.getElementById('btn-copy-body').dispatchEvent(new ctx.win.Event('click'));
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(clipboard[0].indexOf('**') === -1, clipboard[0].slice(0, 80));
  });

  console.log('\n4. 지원하지 않는 페이지');
  const ctx2 = await boot([], 'https://example.com/post');
  const P2 = ctx2.win.__CSCC_POPUP__;
  await test('안내 문구와 0점 표시', () => {
    assert.strictEqual(P2.S.data, null);
    assert.ok(ctx2.doc.getElementById('grade').textContent.includes('지원하지 않는'), ctx2.doc.getElementById('grade').textContent);
    assert.ok(ctx2.doc.getElementById('issues').textContent.includes('지원 사이트'));
  });

  console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
  if (failures.length) {
    failures.forEach((f) => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
    process.exit(1);
  }
  process.exit(0);
})();
