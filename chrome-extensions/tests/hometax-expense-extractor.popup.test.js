/**
 * hometax-expense-extractor 팝업 테스트 (jsdom + chrome.scripting 스텁)
 * 표 읽기 → 자동 분류 → 미리보기 → 무료/Pro 게이팅 → CSV 다운로드까지 실제 popup.js 로 확인한다.
 *
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/hometax-expense-extractor.popup.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const EXT = path.join(__dirname, '..', 'hometax-expense-extractor');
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
      if (Date.now() - start > (timeout || 3000)) return reject(new Error('시간 초과'));
      setTimeout(tick, 20);
    })();
  });
}

const ROWS_25 = Array.from({ length: 25 }, (_, i) => {
  const vendors = ['GS칼텍스', '교보문고', 'KT', '서울노래방', '배달의민족'];
  return ['2026-12-' + String((i % 28) + 1).padStart(2, '0'), vendors[i % 5] + ' ' + (i + 1), '10000', '1000', '11000'];
});

const SCAN_RESULT = {
  ok: true,
  url: 'https://hometax.go.kr/websquare',
  title: '세금계산서 조회',
  heading: '전자세금계산서 목록',
  tables: [
    {
      kind: 'table',
      headers: ['구분', '값'],
      rows: [['합계', '275000']],
      rowCount: 1,
      colCount: 2,
      contextText: '요약'
    },
    {
      kind: 'table',
      headers: ['작성일자', '상호', '사업자등록번호', '공급가액', '세액', '합계금액'],
      rows: ROWS_25.map((r) => [r[0], r[1], '220-81-62517', r[2], r[3], r[4]]),
      rowCount: ROWS_25.length,
      colCount: 6,
      contextText: '매입 전자세금계산서'
    }
  ]
};

function makeChrome(store) {
  const downloads = [];
  return {
    __store: store,
    __downloads: downloads,
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = store[k]; });
          setTimeout(() => cb(out), 0);
        },
        set(obj, cb) { Object.assign(store, obj); setTimeout(() => cb && cb(), 0); }
      }
    },
    tabs: {
      query(_q, cb) { setTimeout(() => cb([{ id: 11, url: 'https://hometax.go.kr/websquare', title: '세금계산서 조회' }]), 0); }
    },
    scripting: {
      executeScript(opts, cb) {
        if (opts.files) return setTimeout(() => cb([{ frameId: 0, result: null }]), 0);
        return setTimeout(() => cb([{ frameId: 0, result: SCAN_RESULT }, { frameId: 3, result: { ok: false } }]), 0);
      }
    },
    runtime: { lastError: null, sendMessage(m, cb) { downloads.push(m); if (cb) cb({ ok: true }); }, getURL: (p) => p },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} }
  };
}

async function boot(store) {
  const chromeStub = makeChrome(store);
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/Could not load/.test(String(e && e.message))) console.error('[jsdom]', e && e.message); });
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
  await waitFor(() => dom.window.__HXEE_POPUP__, 4000);
  await new Promise((r) => setTimeout(r, 60));
  return { dom, win: dom.window, chromeStub, store };
}

(async function main() {
  const store = {};
  const ctx = await boot(store);
  const P = ctx.win.__HXEE_POPUP__;
  const doc = ctx.win.document;

  console.log('\n1. 초기 상태');
  await test('무료 배지 · 사용량 0/3', () => {
    assert.strictEqual(doc.getElementById('plan-badge').textContent, 'FREE');
    assert.ok(doc.getElementById('usage-line').textContent.includes('0 / 3'), doc.getElementById('usage-line').textContent);
  });

  await test('Pro 탭에 Gumroad 구매 링크가 연결됨', () => {
    const a = doc.getElementById('purchase-link');
    assert.ok(a.getAttribute('href').includes('gtaxplorer.gumroad.com/l/'), a.getAttribute('href'));
    assert.notStrictEqual(a.style.display, 'none');
  });

  console.log('\n2. 표 읽기');
  await test('여러 표 중 거래 표를 골라 25행을 읽는다', async () => {
    await P.doScan();
    assert.strictEqual(P.S.tables.length, 2);
    assert.strictEqual(P.S.selected, 0);
    const t = P.S.tables[0];
    assert.ok(t.headers.includes('작성일자'), JSON.stringify(t.headers));
    assert.strictEqual(P.S.records.length, 25);
  });

  await test('계정과목 자동 분류가 적용된다', () => {
    const accounts = P.S.records.map((r) => r.account);
    assert.ok(accounts.includes('차량유지비'), accounts.join(','));
    assert.ok(accounts.includes('도서인쇄비'), accounts.join(','));
    assert.ok(accounts.includes('통신비'), accounts.join(','));
    assert.ok(accounts.includes('접대비'), accounts.join(','));
  });

  await test('통계·부가세 칩 표시', () => {
    assert.strictEqual(doc.getElementById('stat-count').textContent, '25건');
    assert.ok(doc.getElementById('stat-total').textContent.includes('275,000'));
    assert.ok(doc.getElementById('vat-chips').textContent.includes('공제'));
  });

  await test('미리보기 표에 20행만 그린다', () => {
    const rows = doc.querySelectorAll('#preview tbody tr');
    assert.strictEqual(rows.length, 20);
    assert.ok(doc.getElementById('preview-note').textContent.includes('20행'));
  });

  await test('사용량 1회 기록', () => {
    assert.strictEqual(store['hxe.usage'].scans, 1);
  });

  await test('계정과목을 바꾸면 요약이 갱신된다', () => {
    const sel = doc.querySelector('#preview tbody select.acct');
    assert.ok(sel, '계정과목 select 없음');
    sel.value = '임차료';
    sel.dispatchEvent(new ctx.win.Event('change'));
    assert.strictEqual(P.S.records[0].account, '임차료');
    assert.ok(doc.getElementById('account-bars').textContent.includes('임차료'));
  });

  console.log('\n3. 다운로드 게이팅');
  await test('무료에서 명세 CSV는 20행으로 저장', async () => {
    let got = null;
    const orig = ctx.win.HTMLAnchorElement.prototype.click;
    ctx.win.HTMLAnchorElement.prototype.click = function () { got = { name: this.download, href: this.href }; };
    P.onDetailCsv();
    ctx.win.HTMLAnchorElement.prototype.click = orig;
    assert.ok(got, '다운로드 없음');
    assert.ok(got.name.endsWith('.csv'), got.name);
    assert.ok(got.name.startsWith('경비명세_'), got.name);
  });

  await test('무료에서 요약 CSV·리포트는 Pro 안내', () => {
    P.onSummaryCsv();
    assert.ok(doc.getElementById('panel-pro').classList.contains('active'), 'Pro 탭으로 안내해야 함');
    P.setTab('scan');
  });

  console.log('\n4. Pro 활성화');
  const HX_GOOD_KEY = 'D1D2D3D4-E5F60718-9ABCDEF0-1234ABCD';
  ctx.win.__GUMROAD__[HX_GOOD_KEY] = [ctx.win.HXEELicense.CONFIG.gumroadProductIds[0]];

  await test('유효 키로 Pro 전환', async () => {
    P.setTab('scan');
    const L = ctx.win.HXEELicense;
    const res = await L.activate(HX_GOOD_KEY);
    assert.strictEqual(res.ok, true, res.message);
    P.S.license = await L.getLicense();
    assert.strictEqual(P.S.license.source, 'gumroad');
    P.renderUsage();
    P.renderResult();
    assert.strictEqual(doc.getElementById('plan-badge').textContent, 'PRO');
  });

  await test('번들 키도 Pro로 열리고, 잘못된 키는 거부', async () => {
    const L = ctx.win.HXEELicense;
    const bundleKey = 'E1E2E3E4-E5F60718-9ABCDEF0-1234ABCD';
    ctx.win.__GUMROAD__[bundleKey] = [L.CONFIG.gumroadProductIds[1]];
    const before = await L.getLicense();
    const bad = await L.activate('FFFFEEEE-DDDDCCCC-BBBBAAAA-99998888');
    assert.strictEqual(bad.ok, false);
    assert.strictEqual(bad.reason, 'server');
    assert.strictEqual((await L.getLicense()).key, before.key, '실패한 키가 저장되면 안 됨');
    const res = await L.activate(bundleKey);
    assert.strictEqual(res.ok, true, res.message);
    assert.strictEqual((await L.getLicense()).key, bundleKey);
    // 원래 키로 되돌려 이후 테스트 상태를 맞춘다
    await L.activate(HX_GOOD_KEY);
  });

  await test('Pro 에서는 전체 25행 표시', () => {
    assert.strictEqual(P.visibleRecords().length, 25);
    assert.strictEqual(doc.querySelectorAll('#preview tbody tr').length, 25);
  });

  await test('Pro 에서 요약 CSV 저장', () => {
    let got = null;
    const orig = ctx.win.HTMLAnchorElement.prototype.click;
    ctx.win.HTMLAnchorElement.prototype.click = function () { got = this.download; };
    P.onSummaryCsv();
    ctx.win.HTMLAnchorElement.prototype.click = orig;
    assert.ok(got && got.startsWith('경비요약_'), String(got));
  });

  await test('Pro 에서 HTML 리포트 저장', () => {
    let got = null;
    const orig = ctx.win.HTMLAnchorElement.prototype.click;
    ctx.win.HTMLAnchorElement.prototype.click = function () { got = this.download; };
    P.onReport();
    ctx.win.HTMLAnchorElement.prototype.click = orig;
    assert.ok(got && got.endsWith('.html'), String(got));
  });

  console.log('\n5. 무료 한도 소진');
  await test('월 3회를 넘으면 차단하고 Pro 탭으로', async () => {
    const L = ctx.win.HXEELicense;
    await L.deactivate();
    store['hxe.usage'] = { month: L.currentMonth(), scans: 3 };
    P.S.license = await L.getLicense();
    P.S.usage = await L.getUsage();
    P.renderUsage();
    P.setTab('scan');
    await P.doScan();
    assert.ok(doc.getElementById('panel-pro').classList.contains('active'), 'Pro 탭으로 안내해야 함');
    assert.strictEqual(store['hxe.usage'].scans, 3, '차단된 스캔이 사용량을 올리면 안 됨');
  });

  console.log('\n6. 표 선택 변경');
  await test('다른 표를 고르면 그 표로 다시 분류', async () => {
    const L = ctx.win.HXEELicense;
    const again = await L.activate(HX_GOOD_KEY);
    assert.strictEqual(again.ok, true, again.message);
    P.S.license = await L.getLicense();
    P.setTab('scan');
    await P.doScan();
    assert.ok(P.S.tables.length >= 1);
    P.applyTable(1); // 요약용 2열 표(합계 행만 있음) → 기록 없음
    assert.strictEqual(P.S.selected, 1);
    assert.strictEqual(P.S.records.length, 0);
    assert.ok(doc.getElementById('table-info').textContent.includes('행'));
    P.applyTable(0);
    assert.strictEqual(P.S.records.length, 25);
  });

  console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
  if (failures.length) {
    failures.forEach((f) => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
    process.exit(1);
  }
  process.exit(0);
})();
