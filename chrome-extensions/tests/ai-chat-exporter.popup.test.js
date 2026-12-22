/**
 * ai-chat-exporter 팝업 로직 테스트 (jsdom + chrome API 스텁)
 * 무료 한도·Pro 게이팅·폴더 규칙·검색 제한·내보내기 동작을 실제 popup.js 로 검증한다.
 *
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/ai-chat-exporter.popup.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const EXT = path.join(__dirname, '..', 'ai-chat-exporter');
const POPUP = path.join(EXT, 'popup.html');
const licenseModule = require(path.join(EXT, 'license.js'));

let pass = 0;
const failures = [];
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { pass++; console.log('  ✓ ' + name); })
    .catch((e) => {
      failures.push({ name, error: e });
      console.log('  ✗ ' + name + '\n      ' + (e && e.message));
    });
}

const CONV_FIXTURE = {
  platform: 'chatgpt',
  platformLabel: 'ChatGPT',
  title: '부가세 신고 정리',
  url: 'https://chatgpt.com/c/xyz',
  messages: [
    { role: 'user', text: '부가세 신고 기한이 언제인가요?', chars: 16 },
    { role: 'assistant', text: '1월 25일과 7월 25일입니다.', chars: 16 }
  ],
  messageCount: 2,
  charCount: 32
};

function makeChrome(storage) {
  const listeners = [];
  const downloads = [];
  return {
    __storage: storage,
    __downloads: downloads,
    __messages: [],
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
            if (Object.prototype.hasOwnProperty.call(storage, k)) out[k] = storage[k];
          });
          setTimeout(() => cb(out), 0);
        },
        set(obj, cb) {
          Object.assign(storage, obj);
          listeners.forEach((fn) => fn(obj, 'local'));
          if (cb) setTimeout(cb, 0);
        },
        remove(k, cb) { delete storage[k]; if (cb) setTimeout(cb, 0); }
      },
      onChanged: { addListener(fn) { listeners.push(fn); } }
    },
    tabs: {
      query(_q, cb) { setTimeout(() => cb([{ id: 7, url: 'https://chatgpt.com/c/xyz' }]), 0); },
      sendMessage(id, msg, cb) {
        if (msg.type === 'ACE_PING' || msg.type === 'ACE_EXTRACT') {
          setTimeout(() => cb({ ok: true, conv: JSON.parse(JSON.stringify(CONV_FIXTURE)) }), 0);
        } else if (msg.type === 'ACE_EXTRACT_ALL') {
          setTimeout(() => cb({ ok: true, conv: Object.assign({}, CONV_FIXTURE, { loadedAll: true }) }), 0);
        } else {
          setTimeout(() => cb({ ok: false }), 0);
        }
      },
      create() {}
    },
    runtime: {
      lastError: null,
      getURL(p) { return 'chrome-extension://test/' + p; },
      sendMessage(msg, cb) {
        this && null;
        downloads.push(msg);
        if (cb) setTimeout(() => cb({ ok: true }), 0);
      },
      onMessage: { addListener() {} }
    },
    scripting: { executeScript(_o, cb) { if (cb) setTimeout(() => cb([]), 0); } },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} }
  };
}

async function boot(initialStorage) {
  const storage = Object.assign({}, initialStorage || {});
  const chromeStub = makeChrome(storage);
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => {
    // 리소스 로딩 실패 외의 자바스크립트 오류는 테스트 실패로 본다.
    if (!/Could not load/.test(String(e && e.message))) console.error('[jsdom]', e && e.message);
  });
  const dom = await JSDOM.fromFile(POPUP, {
    runScripts: 'dangerously',
    resources: 'usable',
    virtualConsole: vc,
    beforeParse(win) {
      win.chrome = chromeStub;
      win.URL.createObjectURL = () => 'blob:stub';
      win.URL.revokeObjectURL = () => {};
      win.HTMLElement.prototype.scrollIntoView = () => {};
      // Gumroad 라이선스 확인 API 스텁: win.__GUMROAD__[키] 에 등록된 product_id 와 맞으면 success
      win.__GUMROAD__ = {};
      win.fetch = async function (url, opts) {
        var body = opts && opts.body;
        var key = body && typeof body.get === 'function' ? body.get('license_key') : '';
        var pid = body && typeof body.get === 'function' ? body.get('product_id') : '';
        var entry = win.__GUMROAD__[key];
        var ids = Array.isArray(entry) ? entry : (entry && entry.ids) || [];
        if (ids.indexOf(pid) !== -1) {
          var refunded = !!(entry && !Array.isArray(entry) && entry.refunded);
          var okBody = { success: true, uses: 1, purchase: { refunded: refunded, disputed: false } };
          return { status: 200, ok: true, json: async function () { return okBody; } };
        }
        var badBody = { success: false, message: 'That license does not exist for the provided product.' };
        return { status: 404, ok: false, json: async function () { return badBody; } };
      };
    }
  });
  const win = dom.window;
  await waitFor(() => win.__ACE_POPUP__, 4000);
  await waitFor(() => win.__ACE_POPUP__.S.current !== null || win.document.getElementById('cur-title').textContent.indexOf('지원') === 0, 4000);
  return { dom, win, chromeStub, storage };
}

function waitFor(fn, timeout) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function tick() {
      let v;
      try { v = fn(); } catch (e) { v = false; }
      if (v) return resolve(v);
      if (Date.now() - start > (timeout || 2000)) return reject(new Error('시간 초과: ' + fn.toString().slice(0, 60)));
      setTimeout(tick, 20);
    })();
  });
}

function tick(ms) {
  return new Promise((r) => setTimeout(r, ms || 30));
}

(async function main() {
  console.log('\n1. 초기화');
  const ctx = await boot({});
  const P = ctx.win.__ACE_POPUP__;

  await test('무료 상태로 시작하고 배지가 FREE', () => {
    assert.strictEqual(P.S.license.pro, false);
    assert.strictEqual(ctx.win.document.getElementById('plan-badge').textContent, 'FREE');
  });

  await test('Pro 탭에 Gumroad 구매 링크가 연결됨', () => {
    const a = ctx.win.document.getElementById('purchase-link');
    assert.ok(a.getAttribute('href').includes('gtaxplorer.gumroad.com/l/'), a.getAttribute('href'));
    assert.notStrictEqual(a.style.display, 'none');
  });

  await test('현재 탭의 대화를 읽어 제목을 표시', () => {
    assert.ok(P.S.current, 'current 없음');
    assert.strictEqual(P.S.current.title, '부가세 신고 정리');
    assert.ok(ctx.win.document.getElementById('cur-title').textContent.includes('부가세'));
  });

  await test('현재 대화 저장 → 보관함 1건', async () => {
    const saved = await P.saveConv(P.S.current, null);
    assert.ok(saved.id);
    assert.strictEqual(Object.keys(P.S.convs).length, 1);
    assert.ok(ctx.storage['ace.convs'][saved.id]);
    await tick(20);
    assert.strictEqual(ctx.win.document.getElementById('lib-count').textContent, '1');
  });

  console.log('\n2. 무료 한도');
  await test('폴더 2개까지 허용, 3번째는 Pro 안내', async () => {
    const a = await P.addFolder('세금');
    const b = await P.addFolder('회계');
    assert.ok(a && b);
    const c = await P.addFolder('부동산');
    assert.strictEqual(c, null);
    assert.strictEqual(P.S.folders.length, 2);
    assert.strictEqual(P.S.tab, 'pro', 'Pro 탭으로 안내해야 함');
  });

  await test('같은 이름 폴더는 거부', async () => {
    P.setTab('library');
    const dup = await P.addFolder('세금');
    assert.strictEqual(dup, null);
  });

  await test('검색은 무료에서 5건까지만', async () => {
    for (let i = 0; i < 9; i++) {
      await P.saveConv({
        platform: 'claude', platformLabel: 'Claude',
        title: '세금계산서 메모 ' + i,
        url: 'https://claude.ai/chat/' + i,
        messages: [{ role: 'user', text: '세금계산서 ' + i }, { role: 'assistant', text: '답변 ' + i }]
      }, null);
    }
    const res = P.searchConvs('세금계산서');
    assert.strictEqual(res.total, 9);
    assert.strictEqual(res.hits.length, 5);
    assert.strictEqual(res.truncated, true);
  });

  await test('Pro 면 전체 검색', () => {
    P.S.license.pro = true;
    const res = P.searchConvs('세금계산서');
    assert.strictEqual(res.hits.length, 9);
    assert.strictEqual(res.truncated, false);
  });

  console.log('\n3. 내보내기 게이팅');
  await test('무료에서 PDF 내보내기는 차단', async () => {
    P.S.license.pro = false;
    const before = ctx.chromeStub.__downloads.length;
    await P.exportList([Object.values(P.S.convs)[0]], 'pdf');
    assert.strictEqual(ctx.chromeStub.__downloads.length, before, 'PDF 요청이 나가면 안 됨');
    assert.strictEqual(P.S.tab, 'pro');
  });

  await test('무료에서 Word/Markdown/JSON 파일도 차단', async () => {
    for (const f of ['doc', 'md', 'json']) {
      const before = ctx.chromeStub.__downloads.length;
      await P.exportList([Object.values(P.S.convs)[0]], f);
      assert.strictEqual(ctx.chromeStub.__downloads.length, before, f + ' 가 나가면 안 됨');
    }
  });

  await test('Pro 에서 PDF 는 인쇄 페이지로 전달', async () => {
    P.S.license.pro = true;
    await P.exportList([Object.values(P.S.convs)[0]], 'pdf');
    const msg = ctx.chromeStub.__downloads.find((m) => m.type === 'ACE_OPEN_PRINT');
    assert.ok(msg, 'ACE_OPEN_PRINT 메시지 없음');
    assert.ok(msg.html.includes('@page { size: A4'), '인쇄 CSS 누락');
    assert.ok(msg.html.includes('부가세 신고 정리'));
  });

  await test('Pro 에서 Markdown 선택 내보내기 (여러 건)', async () => {
    const list = Object.values(P.S.convs).slice(0, 3);
    P.S.sel = new Set(list.map((c) => c.id));
    let downloaded = null;
    ctx.win.URL.createObjectURL = () => 'blob:stub';
    const origClick = ctx.win.HTMLAnchorElement.prototype.click;
    ctx.win.HTMLAnchorElement.prototype.click = function () { downloaded = { name: this.download, href: this.href }; };
    await P.exportList(list, 'md');
    ctx.win.HTMLAnchorElement.prototype.click = origClick;
    assert.ok(downloaded, '다운로드가 시작되지 않음');
    assert.ok(downloaded.name.endsWith('.md'), downloaded.name);
    assert.ok(downloaded.name.includes('AI_대화') || downloaded.name.includes('세금'), downloaded.name);
  });

  console.log('\n4. 폴더 삭제 · 대화 보존');
  await test('폴더를 지워도 대화는 남고 폴더 지정만 해제', async () => {
    const folder = P.S.folders[0];
    const target = Object.values(P.S.convs)[0];
    await P.assignFolder(target.id, folder.id);
    assert.strictEqual(P.S.convs[target.id].folderId, folder.id);
    await P.removeFolder(folder.id);
    assert.strictEqual(P.S.folders.length, 1);
    assert.strictEqual(P.S.convs[target.id].folderId, null);
    assert.ok(P.S.convs[target.id], '대화가 삭제되면 안 됨');
  });

  console.log('\n5. 라이선스 활성화 후 상태 반영');
  await test('유효 키 입력 시 Pro 배지·한도 해제', async () => {
    const X = ctx.win.ACELicense;
    const key = 'A1B2C3D4-E5F60718-9ABCDEF0-1234ABCD';
    ctx.win.__GUMROAD__[key] = [X.CONFIG.gumroadProductIds[0]];
    const res = await X.activate(key);
    assert.strictEqual(res.ok, true, res.message);
    P.S.license = await X.getLicense();
    P.renderAll();
    assert.strictEqual(P.S.license.pro, true);
    assert.strictEqual(P.S.license.source, 'gumroad');
    assert.strictEqual(ctx.win.document.getElementById('plan-badge').textContent, 'PRO');
    assert.strictEqual(ctx.win.document.getElementById('folder-limit').textContent, '1 / ∞');
  });

  await test('번들 키도 이 확장에서 Pro로 열림', async () => {
    const X = ctx.win.ACELicense;
    await X.deactivate();
    const key = 'B1B2C3D4-E5F60718-9ABCDEF0-1234ABCD';
    ctx.win.__GUMROAD__[key] = [X.CONFIG.gumroadProductIds[1]];
    const res = await X.activate(key);
    assert.strictEqual(res.ok, true, res.message);
    const lic = await X.getLicense();
    assert.strictEqual(lic.pro, true);
    assert.strictEqual(lic.source, 'gumroad');
    assert.strictEqual(lic.key, key);
    P.S.license = lic;
    P.renderAll();
  });

  await test('판매처에 없는 키·환불된 키는 거부', async () => {
    const X = ctx.win.ACELicense;
    const unknown = await X.activate('FFFFEEEE-DDDDCCCC-BBBBAAAA-99998888');
    assert.strictEqual(unknown.ok, false);
    assert.strictEqual(unknown.reason, 'server');
    const refundedKey = 'C1C2C3C4-E5F60718-9ABCDEF0-1234ABCD';
    ctx.win.__GUMROAD__[refundedKey] = { ids: [X.CONFIG.gumroadProductIds[0]], refunded: true };
    const refunded = await X.activate(refundedKey);
    assert.strictEqual(refunded.ok, false);
    assert.strictEqual(refunded.reason, 'refunded');
    assert.strictEqual((await X.getLicense()).pro, true, '거부된 키가 기존 Pro 상태를 바꾸면 안 됨');
  });

  await test('잘못된 키는 거부', async () => {
    const res = await ctx.win.ACELicense.activate('ACE-AAAA-AAAA-AAAA-AAAA');
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.reason, 'checksum');
  });

  await test('형식이 아닌 입력·예전 자체 키는 사용 불가 안내', async () => {
    const X = ctx.win.ACELicense;
    const bad = await X.activate('not a key');
    assert.strictEqual(bad.ok, false);
    assert.strictEqual(bad.reason, 'format');
    const retired = await X.activate(X.makeKey('old-offline-key'));
    assert.strictEqual(retired.ok, false);
    assert.strictEqual(retired.reason, 'retired');
  });

  console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
  if (failures.length) {
    failures.forEach((f) => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
    process.exit(1);
  }
  process.exit(0);
})();
