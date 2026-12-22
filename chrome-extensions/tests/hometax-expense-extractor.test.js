/**
 * hometax-expense-extractor 단위 테스트 (Node 22 + jsdom)
 * 실행: NODE_PATH=/workspace/tmp/ext-test/node_modules node tests/hometax-expense-extractor.test.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const EXT = path.join(__dirname, '..', 'hometax-expense-extractor');
const rules = require(path.join(EXT, 'rules.js'));
const exporter = require(path.join(EXT, 'export.js'));
const license = require(path.join(EXT, 'license.js'));
const content = require(path.join(EXT, 'content.js'));

let pass = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { failures.push({ name, error: e }); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}
function group(n) { console.log('\n' + n); }

/* ------------------------------------------------------------------ */
group('1. 금액·날짜·사업자번호 정리');

test('금액 표기 정리', () => {
  assert.strictEqual(rules.normalizeAmount('1,200'), 1200);
  assert.strictEqual(rules.normalizeAmount('₩1,200원'), 1200);
  assert.strictEqual(rules.normalizeAmount(' 12 300 '), 12300);
  assert.strictEqual(rules.normalizeAmount('-1,200'), -1200);
  assert.strictEqual(rules.normalizeAmount('(1,200)'), -1200);
  assert.strictEqual(rules.normalizeAmount('1.200.000'), 1200000);
  assert.strictEqual(rules.normalizeAmount(''), 0);
  assert.strictEqual(rules.normalizeAmount('-'), 0);
  assert.strictEqual(rules.normalizeAmount(null), 0);
  assert.strictEqual(rules.normalizeAmount(5500), 5500);
});

test('날짜 표기 정리', () => {
  assert.strictEqual(rules.parseDate('2026-12-16'), '2026-12-16');
  assert.strictEqual(rules.parseDate('2026.12.16'), '2026-12-16');
  assert.strictEqual(rules.parseDate('2026년 12월 16일'), '2026-12-16');
  assert.strictEqual(rules.parseDate('26.12.16'), '2026-12-16');
  assert.strictEqual(rules.parseDate('20261216'), '2026-12-16');
  assert.strictEqual(rules.parseDate('12/16'), new Date().getFullYear() + '-12-16');
  assert.strictEqual(rules.parseDate(''), '');
});

test('사업자번호 체크섬', () => {
  const ok = rules.normalizeBizNo('220-81-62517');
  assert.strictEqual(ok.valid, true, JSON.stringify(ok));
  assert.strictEqual(ok.formatted, '220-81-62517');
  assert.strictEqual(rules.normalizeBizNo('2208162517').valid, true);
  assert.strictEqual(rules.normalizeBizNo('220-81-62518').valid, false);
  assert.strictEqual(rules.normalizeBizNo('123').valid, false);
  assert.strictEqual(rules.normalizeBizNo('').valid, false);
});

/* ------------------------------------------------------------------ */
group('2. 머리글 매핑');

test('홈택스 세금계산서 머리글', () => {
  const hm = rules.mapHeaders(['작성일자', '상호', '사업자등록번호', '공급가액', '세액', '합계금액']);
  assert.strictEqual(hm.map.date, 0);
  assert.strictEqual(hm.map.vendor, 1);
  assert.strictEqual(hm.map.bizNo, 2);
  assert.strictEqual(hm.map.supply, 3);
  assert.strictEqual(hm.map.tax, 4);
  assert.strictEqual(hm.map.total, 5);
});

test('카드사 이용내역 머리글', () => {
  const hm = rules.mapHeaders(['이용일', '가맹점명', '이용금액', '결제수단']);
  assert.strictEqual(hm.map.date, 0);
  assert.strictEqual(hm.map.vendor, 1);
  assert.strictEqual(hm.map.total, 2);
  assert.strictEqual(hm.map.card, 3);
});

test('"합계" 열이 두 개면 합계금액을 우선', () => {
  const hm = rules.mapHeaders(['거래일자', '가맹점', '합계', '부가세', '합계금액']);
  assert.strictEqual(hm.map.total, 4);
});

test('매핑 불가 머리글은 null', () => {
  assert.strictEqual(rules.detectField('비고사항'), 'memo');
  assert.strictEqual(rules.detectField('zzz'), null);
});

/* ------------------------------------------------------------------ */
group('3. 표 → 레코드');

test('행 변환·공급가/세액 역산·합계행 제외', () => {
  const headers = ['거래일자', '가맹점', '사업자번호', '공급가액', '부가세', '합계'];
  const rows = [
    ['2026-11-02', '주식회사 가나', '220-81-62517', '1,000,000', '100,000', '1,100,000'],
    ['2026-11-05', '스타벅스 강남점', '', '', '4,500', '4,500'],
    ['합계', '', '', '', '', '1,104,500'],
    ['', '', '', '', '', '']
  ];
  const recs = rules.mapRows(headers, rows, {});
  assert.strictEqual(recs.length, 2, JSON.stringify(recs));
  assert.strictEqual(recs[0].supply, 1000000);
  assert.strictEqual(recs[0].total, 1100000);
  assert.strictEqual(recs[0].bizValid, true);
  assert.strictEqual(recs[1].supply, 0); // 공급가 없음
  assert.strictEqual(recs[1].total, 4500);
  assert.strictEqual(recs[1].bizNo, '');
});

test('공급가+세액만 있으면 합계 계산', () => {
  const recs = rules.mapRows(['일자', '거래처', '공급가액', '부가세'], [['2026.12.01', 'A', '10000', '1000']]);
  assert.strictEqual(recs[0].total, 11000);
});

test('머리글 반복 행 제거', () => {
  const recs = rules.mapRows(['거래일자', '가맹점', '합계'], [
    ['2026-01-01', 'A', '1000'],
    ['거래일자', '가맹점', '합계']
  ]);
  assert.strictEqual(recs.length, 1);
});

/* ------------------------------------------------------------------ */
group('4. 계정과목·공제 분류');

function cls(vendor, memo, opts) {
  return rules.classify(Object.assign({ vendor, memo: memo || '', total: 11000, tax: 1000, supply: 10000 }, opts || {}));
}

test('주유소 → 차량유지비 (부가세 불공제)', () => {
  const c = cls('GS칼텍스 역삼주유소', '');
  assert.strictEqual(c.account, '차량유지비');
  assert.strictEqual(c.vat, 'non');
  assert.strictEqual(c.expense, 'check');
});

test('노래방 → 접대비', () => {
  const c = cls('서울노래방', '거래처 접대');
  assert.strictEqual(c.account, '접대비');
  assert.strictEqual(c.vat, 'deduct');
  assert.ok(c.note.includes('한도'));
});

test('직원 커피 → 복리후생비, 거래처 다과 → 접대비', () => {
  assert.strictEqual(cls('스타벅스', '직원 커피').account, '복리후생비');
  assert.strictEqual(cls('스타벅스', '거래처 미팅 다과').account, '접대비');
});

test('교보문고 → 도서인쇄비 (면세 → 불공제)', () => {
  const c = cls('교보문고 광화문', '도서 구입', { tax: 0 });
  assert.strictEqual(c.account, '도서인쇄비');
  assert.strictEqual(c.vat, 'non');
});

test('KT 통신요금 → 통신비', () => {
  const c = cls('KT', '인터넷 요금');
  assert.strictEqual(c.account, '통신비');
  assert.strictEqual(c.vat, 'deduct');
});

test('대한항공 → 여비교통비 (여객운송 면세)', () => {
  const c = cls('대한항공', '출장 항공권', { tax: 0 });
  assert.strictEqual(c.account, '여비교통비');
  assert.strictEqual(c.vat, 'non');
});

test('벌금·과태료 → 필요경비 불인정', () => {
  const c = cls('서울시', '주정차 과태료', { tax: 0 });
  assert.strictEqual(c.account, '세금과공과');
  assert.strictEqual(c.expense, 'no');
});

test('4대보험 → 세금과공과', () => {
  const c = cls('국민건강보험공단', '건강보험료', { tax: 0 });
  assert.strictEqual(c.account, '세금과공과');
  assert.strictEqual(c.expense, 'yes');
});

test('배달앱 → 지급수수료', () => {
  const c = cls('배달의민족', '광고비 아님 배달 수수료');
  assert.strictEqual(c.account, '지급수수료');
});

test('택배 → 운반비', () => {
  assert.strictEqual(cls('CJ대한통운', '택배 발송').account, '운반비');
});

test('월세 → 임차료', () => {
  assert.strictEqual(cls('김사무실', '사무실 월세', { tax: 0 }).account, '임차료');
});

test('한국전력 → 수도광열비', () => {
  assert.strictEqual(cls('한국전력공사', '전기요금').account, '수도광열비');
});

test('광고 → 광고선전비', () => {
  assert.strictEqual(cls('네이버', '파워링크 광고').account, '광고선전비');
});

test('학원 → 교육훈련비 (교육용역 면세)', () => {
  const c = cls('한국세무학원', '직원 교육', { tax: 0 });
  assert.strictEqual(c.account, '교육훈련비');
  assert.strictEqual(c.vat, 'non');
});

test('키워드 없으면 기타(판단필요)·확인필요', () => {
  const c = rules.classify({ vendor: 'ZZZ상회', memo: '', total: 5000, tax: 500, supply: 4500 });
  assert.strictEqual(c.account, '기타(판단필요)');
  assert.strictEqual(c.vat, 'check');
  assert.strictEqual(c.expense, 'check');
  assert.strictEqual(c.confidence, '없음');
});

test('세액 0이면 공제 판정을 확인필요로', () => {
  const c = rules.classify({ vendor: '스타벅스', memo: '직원 다과', total: 5000, tax: 0, supply: 5000 });
  assert.strictEqual(c.vat, 'check');
  assert.ok(c.tags.includes('세액없음'));
});

test('접대비 3만원 초과 태그', () => {
  const c = rules.classify({ vendor: '한우식당', memo: '거래처 접대', total: 45000, tax: 4090, supply: 40910 });
  assert.strictEqual(c.account, '접대비');
  assert.ok(c.tags.includes('3만원초과'), JSON.stringify(c.tags));
  assert.ok(c.note.includes('적격증빙'));
});

test('사업자번호 체크섬 오류 태그', () => {
  const c = rules.classify({ vendor: '스타벅스', memo: '', total: 5000, tax: 500, supply: 4500, bizNoRaw: '123-45-67890' });
  assert.ok(c.tags.includes('사업자번호오류'), JSON.stringify(c.tags));
});

test('분류 신뢰도 단계', () => {
  assert.strictEqual(cls('GS칼텍스', '').confidence, '높음');
  assert.ok(['보통', '낮음'].includes(rules.classify({ vendor: '어떤가게', memo: '수수료', total: 1000, tax: 100 }).confidence));
});

/* ------------------------------------------------------------------ */
group('5. 요약');

const sampleRecords = rules.classifyAll(rules.mapRows(
  ['거래일자', '가맹점', '공급가액', '부가세', '합계'],
  [
    ['2026-10-02', 'GS칼텍스', '30000', '3000', '33000'],
    ['2026-10-15', '서울노래방', '100000', '10000', '110000'],
    ['2026-11-03', '교보문고', '20000', '0', '20000'],
    ['2026-11-20', 'KT', '50000', '5000', '55000']
  ]
));

test('총계·계정과목별·월별', () => {
  const s = rules.summarize(sampleRecords);
  assert.strictEqual(s.totals.count, 4);
  assert.strictEqual(s.totals.total, 218000);
  assert.strictEqual(s.byAccount[0].total >= s.byAccount[s.byAccount.length - 1].total, true);
  assert.strictEqual(s.byMonth.length, 2);
  assert.strictEqual(s.byMonth[0].month, '2026-10');
  assert.strictEqual(s.byMonth[0].total, 143000);
});

test('부가세·필요경비 집계', () => {
  const s = rules.summarize(sampleRecords);
  assert.strictEqual(s.byVat.non.count, 2);   // 주유 + 도서
  assert.strictEqual(s.byVat.deduct.count, 2); // 접대 + 통신
  assert.strictEqual(s.byExpense.yes.count + s.byExpense.check.count, 4);
});

test('확인 필요 거래 모음', () => {
  const s = rules.summarize(sampleRecords);
  assert.ok(s.flagged.length >= 1);
  assert.strictEqual(s.flaggedCount, s.flagged.length);
});

/* ------------------------------------------------------------------ */
group('6. CSV · 리포트');

test('명세 CSV: BOM + CRLF + 한글 머리글', () => {
  const csv = exporter.toDetailCsv(sampleRecords);
  assert.ok(csv.startsWith('\ufeff'), 'BOM 없음');
  assert.ok(csv.includes('거래일자,가맹점(거래처),사업자번호'));
  assert.ok(csv.includes('\r\n'));
  assert.ok(csv.includes('차량유지비'));
  assert.ok(csv.split('\r\n')[0].startsWith('\ufeffNo,'));
});

test('쉼표·따옴표 이스케이프', () => {
  const csv = exporter.toDetailCsv([{
    date: '2026-12-01', vendor: '가게, "본점"', total: 1000, account: '소모품비', vat: 'deduct', expense: 'yes', tags: [], memo: 'a,b'
  }]);
  assert.ok(csv.includes('"가게, ""본점"""'), csv);
});

test('CSV 수식 주입 방어', () => {
  const csv = exporter.toDetailCsv([{ vendor: '=HYPERLINK("http://x")', total: 1, account: 'x', vat: 'check', expense: 'check' }]);
  assert.ok(csv.includes("'=HYPERLINK"), csv);
});

test('요약 CSV: 구역 머리글', () => {
  const s = rules.summarize(sampleRecords);
  const csv = exporter.toSummaryCsv(s, sampleRecords);
  assert.ok(csv.startsWith('\ufeff'));
  ['요약', '부가세 매입세액', '필요경비', '월별'].forEach((k) => {
    assert.ok(csv.includes(k), k);
  });
  assert.ok(csv.includes('불공제'));
});

test('텍스트 리포트: 총괄·면책 문구', () => {
  const s = rules.summarize(sampleRecords);
  const txt = exporter.toReportText(s, sampleRecords, { generatedAt: '2026-12-16 09:00', source: 'hometax.go.kr' });
  assert.ok(txt.includes('경비 내역 분류 요약 리포트'));
  assert.ok(txt.includes('합계금액: 218,000원'));
  assert.ok(txt.includes('[계정과목별]'));
  assert.ok(txt.includes('참고용') || txt.includes('검토하세요'));
});

test('HTML 리포트: 표·이스케이프', () => {
  const s = rules.summarize(sampleRecords);
  const html = exporter.toReportHtml(s, sampleRecords, { generatedAt: '2026-12-16 09:00', source: 'x' });
  assert.ok(html.includes('<table>'));
  assert.ok(html.includes('차량유지비'));
  assert.ok(html.includes('@page'));
  const evil = exporter.toReportHtml(s, [{ vendor: '<script>x</script>', total: 1, account: 'a', vat: 'check', expense: 'check' }], {});
  assert.ok(!evil.includes('<script>x</script>'));
});

test('엑셀용 TSV', () => {
  const tsv = exporter.toTsv(sampleRecords);
  assert.strictEqual(tsv.split('\r\n').length, sampleRecords.length + 1);
  assert.ok(tsv.includes('\t'));
});

/* ------------------------------------------------------------------ */
group('7. 페이지 표 파싱 (jsdom)');

function scanHtml(body) {
  const dom = new JSDOM('<!doctype html><html><head><title>세금계산서 조회</title></head><body>' + body + '</body></html>',
    { url: 'https://hometax.go.kr/websquare' });
  return content.scan(dom.window.document);
}

test('thead/tbody 표 읽기', () => {
  const res = scanHtml(`
    <h1>전자세금계산서 목록</h1>
    <table summary="매입세금계산서">
      <thead><tr><th>작성일자</th><th>상호</th><th>사업자등록번호</th><th>공급가액</th><th>세액</th></tr></thead>
      <tbody>
        <tr><td>2026-11-02</td><td>가나상사</td><td>220-81-62517</td><td>1,000,000</td><td>100,000</td></tr>
        <tr><td>2026-11-09</td><td>다라상회</td><td>123-45-67890</td><td>500,000</td><td>50,000</td></tr>
      </tbody>
    </table>`);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.tables.length, 1);
  assert.deepStrictEqual(res.tables[0].headers.slice(0, 3), ['작성일자', '상호', '사업자등록번호']);
  assert.strictEqual(res.tables[0].rowCount, 2);
  assert.ok(res.tables[0].contextText.includes('매입세금계산서'), res.tables[0].contextText);
});

test('th 만 있는 첫 행을 머리글로', () => {
  const res = scanHtml(`
    <table>
      <tr><th>거래일자</th><th>가맹점</th><th>금액</th></tr>
      <tr><td>2026.12.01</td><td>스타벅스</td><td>4,500</td></tr>
    </table>`);
  assert.deepStrictEqual(res.tables[0].headers, ['거래일자', '가맹점', '금액']);
  assert.strictEqual(res.tables[0].rows.length, 1);
});

test('빈 행·1열 표는 제외', () => {
  const res = scanHtml('<table><tr><td></td><td></td></tr><tr><td>한 칸</td></tr></table>');
  assert.strictEqual(res.tables.length, 0);
});

test('role=grid 파싱', () => {
  const res = scanHtml(`
    <div role="grid">
      <div role="row"><div role="columnheader">이용일</div><div role="columnheader">가맹점</div><div role="columnheader">이용금액</div></div>
      <div role="row"><div role="gridcell">2026-12-05</div><div role="gridcell">이마트</div><div role="gridcell">35,000</div></div>
    </div>`);
  assert.strictEqual(res.tables.length, 1);
  assert.strictEqual(res.tables[0].kind, 'grid');
  assert.deepStrictEqual(res.tables[0].headers, ['이용일', '가맹점', '이용금액']);
  assert.strictEqual(res.tables[0].rows.length, 1);
});

test('표가 없으면 빈 배열', () => {
  const res = scanHtml('<div>표가 없는 화면</div>');
  assert.strictEqual(res.tables.length, 0);
  assert.strictEqual(res.ok, true);
});

test('페이지 표 → CSV 전체 파이프라인', () => {
  const res = scanHtml(`
    <table><thead><tr><th>승인일자</th><th>가맹점명</th><th>승인금액</th></tr></thead>
      <tbody>
        <tr><td>2026-12-01</td><td>GS칼텍스</td><td>60,000</td></tr>
        <tr><td>2026-12-02</td><td>교보문고</td><td>18,000</td></tr>
      </tbody></table>`);
  const records = rules.classifyAll(rules.mapRows(res.tables[0].headers, res.tables[0].rows, { evidenceDefault: '카드매출전표' }));
  assert.strictEqual(records.length, 2);
  assert.strictEqual(records[0].account, '차량유지비');
  assert.strictEqual(records[1].account, '도서인쇄비');
  const csv = exporter.toDetailCsv(records);
  assert.ok(csv.includes('차량유지비'));
  assert.ok(csv.includes('카드매출전표'));
});

/* ------------------------------------------------------------------ */
group('8. 라이선스 · 월 사용량');

test('키 발급·검증', () => {
  const key = license.makeKey('order-777');
  assert.ok(/^HXE(-[A-Z2-9]{4}){4}$/.test(key), key);
  assert.strictEqual(license.offlineValid(key), true);
  assert.strictEqual(license.offlineValid('HXE-AAAA-AAAA-AAAA-AAAA'), false);
});

test('무료 한도 상수', () => {
  assert.strictEqual(license.FREE.scansPerMonth, 3);
  assert.strictEqual(license.FREE.previewRows, 20);
});

test('Gumroad 키 마스킹·형식 검사', () => {
  const key = 'F1F2F3F4-E5F60718-9ABCDEF0-1234ABCD';
  const masked = license.maskKey(key);
  assert.ok(masked.includes('****'), masked);
  assert.ok(!masked.includes('E5F60718'), masked);
  assert.ok(masked.startsWith('F1F2-'), masked);
  assert.ok(license.CONFIG.verifyUrl.includes('gumroad.com'), license.CONFIG.verifyUrl);
  assert.ok(license.CONFIG.gumroadProductIds.length >= 1);
});

// license.js 는 chrome.storage 를 호출 시점에 읽으므로 가짜를 끼워 넣는다.
const store = {};
globalThis.chrome = {
  storage: {
    local: {
      get(keys, cb) {
        const out = {};
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = store[k]; });
        setTimeout(() => cb(out), 0);
      },
      set(obj, cb) { Object.assign(store, obj); setTimeout(() => cb && cb(), 0); }
    }
  }
};

(async function asyncTests() {
  group('9. 비동기 한도 검사');
  const check = (name, fn) => test(name, fn);

  await new Promise((resolve) => {
    (async () => {
      const first = await license.canScan();
      check('처음에는 3회 남음', () => {
        assert.strictEqual(first.ok, true);
        assert.strictEqual(first.remaining, 3);
      });
      await license.recordScan();
      await license.recordScan();
      const after2 = await license.canScan();
      check('2회 사용 후 1회 남음', () => {
        assert.strictEqual(after2.remaining, 1);
        assert.strictEqual(after2.used, 2);
      });
      await license.recordScan();
      const after3 = await license.canScan();
      check('3회 사용 후 차단', () => {
        assert.strictEqual(after3.ok, false);
        assert.strictEqual(after3.remaining, 0);
      });
      const GUMROAD_KEY = 'F1F2F3F4-E5F60718-9ABCDEF0-1234ABCD';
      globalThis.fetch = async (url, opts) => {
        const key = opts && opts.body && typeof opts.body.get === 'function' ? opts.body.get('license_key') : '';
        const pid = opts && opts.body && typeof opts.body.get === 'function' ? opts.body.get('product_id') : '';
        if (key === GUMROAD_KEY && pid === license.CONFIG.gumroadProductIds[0]) {
          return { status: 200, ok: true, json: async () => ({ success: true, uses: 1, purchase: { refunded: false } }) };
        }
        return { status: 404, ok: false, json: async () => ({ success: false, message: 'That license does not exist for the provided product.' }) };
      };
      const rejected = await license.activate('FFFFEEEE-DDDDCCCC-BBBBAAAA-99998888');
      check('판매처에 없는 키는 거부', () => {
        assert.strictEqual(rejected.ok, false);
        assert.strictEqual(rejected.reason, 'server');
      });
      const activated = await license.activate(GUMROAD_KEY);
      const proGate = await license.canScan();
      check('Pro 활성화하면 무제한', () => {
        assert.strictEqual(activated.ok, true, activated.message);
        assert.strictEqual(proGate.ok, true);
        assert.strictEqual(proGate.pro, true);
        assert.strictEqual(proGate.remaining, Infinity);
      });
      await license.deactivate();
      store['hxe.usage'] = { month: license.currentMonth(), scans: 0 };
      const reset = await license.canScan();
      check('사용량 리셋 후 다시 3회', () => {
        assert.strictEqual(reset.ok, true);
        assert.strictEqual(reset.remaining, 3);
      });
      resolve();
    })();
  });

  console.log('\n결과: ' + pass + '개 통과 / ' + failures.length + '개 실패');
  if (failures.length) {
    failures.forEach((f) => console.log('\n실패: ' + f.name + '\n' + (f.error && f.error.stack)));
    process.exit(1);
  }
})();
