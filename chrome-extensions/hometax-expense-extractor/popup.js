/*!
 * popup.js — 경비 내역 추출 팝업
 * 페이지의 표를 읽어(content.js) → 표준 필드로 매핑·분류(rules.js) → CSV/리포트(export.js)
 */
(function (root) {
  'use strict';

  var R = root.HXEERules;
  var E = root.HXEEExport;
  var L = root.HXEELicense;

  var S = {
    license: { pro: false, key: '' },
    usage: { month: '', scans: 0 },
    tables: [],
    selected: 0,
    records: [],
    summary: null,
    pageMeta: {},
    tabId: null,
    limitNotice: '',
    allowed: { detailCsv: false }
  };

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function won(n) { return (Math.round(n || 0)).toLocaleString('ko-KR'); }

  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 2800);
  }

  function setTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.panel'), function (p) {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
  }

  /* ---------------- chrome 래퍼 ---------------- */

  function storageGet(keys) {
    return new Promise(function (resolve) {
      chrome.storage.local.get(keys, function (res) { resolve(res || {}); });
    });
  }

  function queryActiveTab() {
    return new Promise(function (resolve) {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        resolve(tabs && tabs[0] ? tabs[0] : null);
      });
    });
  }

  function injectContent(tabId, allFrames) {
    return new Promise(function (resolve) {
      chrome.scripting.executeScript(
        { target: { tabId: tabId, allFrames: !!allFrames }, files: ['content.js'] },
        function () { resolve(!chrome.runtime.lastError); }
      );
    });
  }

  function runScan(tabId, allFrames) {
    return new Promise(function (resolve) {
      chrome.scripting.executeScript({
        target: { tabId: tabId, allFrames: !!allFrames },
        func: function () {
          try {
            if (typeof window.__HXEE_SCAN__ === 'function') return window.__HXEE_SCAN__();
            return { ok: false, error: 'scanner missing' };
          } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
        }
      }, function (results) {
        if (chrome.runtime.lastError) {
          return resolve({ ok: false, results: [], error: chrome.runtime.lastError.message });
        }
        resolve({ ok: true, results: results || [] });
      });
    });
  }

  /* ---------------- 표 읽기 ---------------- */

  function inferEvidence(text) {
    var t = String(text || '');
    if (/전자세금계산서|세금계산서/.test(t)) return '세금계산서';
    if (/현금영수증/.test(t)) return '현금영수증';
    if (/신용카드|카드매출|카드내역|카드/.test(t)) return '카드매출전표';
    if (/계산서/.test(t)) return '계산서';
    if (/은행|계좌|이체/.test(t)) return '계좌이체';
    return '';
  }

  function scoreTable(t) {
    var hm = R.mapHeaders(t.headers || []);
    var keyFields = ['date', 'vendor', 'total'];
    var hits = keyFields.filter(function (f) { return hm.map[f] != null; }).length;
    return hits * 1000 + hm.matched * 100 + Math.min(t.rowCount || 0, 500);
  }

  function takeTables(results) {
    var tables = [];
    (results || []).forEach(function (entry) {
      var r = entry && entry.result;
      if (!r || !r.ok || !r.tables || !r.tables.length) return;
      r.tables.forEach(function (t) {
        tables.push({
          kind: t.kind,
          headers: t.headers || [],
          rows: t.rows || [],
          rowCount: t.rowCount || (t.rows || []).length,
          colCount: t.colCount || 0,
          contextText: t.contextText || '',
          truncated: !!t.truncated,
          frameId: entry.frameId,
          url: r.url,
          pageTitle: r.title,
          pageHeading: r.heading,
          score: 0
        });
      });
    });
    tables.forEach(function (t) { t.score = scoreTable(t); });
    tables.sort(function (a, b) { return b.score - a.score; });
    return tables;
  }

  async function doScan() {
    var gate = await L.canScan();
    S.license = await L.getLicense();
    if (!gate.ok) {
      toast('무료 버전은 이번 달 3회까지 읽을 수 있습니다. Pro에서 무제한입니다.', 'bad');
      setTab('pro');
      return;
    }
    var tab = await queryActiveTab();
    if (!tab) { toast('탭 정보를 읽지 못했습니다.', 'bad'); return; }
    S.tabId = tab.id;
    var allFrames = $('opt-all-frames').checked;

    var btn = $('btn-scan');
    btn.disabled = true;
    btn.textContent = '읽는 중…';
    try {
      var injected = await injectContent(tab.id, allFrames);
      if (!injected) {
        toast('이 페이지에서는 실행할 수 없습니다. chrome:// 페이지는 지원하지 않습니다.', 'bad');
        return;
      }
      var res = await runScan(tab.id, allFrames);
      var tables = takeTables(res.results);
      if (!tables.length) {
        renderEmpty(tab.url);
        toast('읽을 만한 표를 찾지 못했습니다. 이용내역 목록이 보이는 화면에서 시도해 주세요.', 'bad');
        return;
      }
      S.tables = tables;
      S.selected = 0;
      S.pageMeta = { url: tables[0].url || tab.url, title: tables[0].pageTitle || tab.title };
      S.usage = await L.recordScan();
      renderUsage();
      renderTablePicker();
      applyTable(0);
      toast('표 ' + tables.length + '개를 찾았습니다. ' + (tables[0].rowCount) + '행을 읽었습니다.', 'good');
    } catch (e) {
      toast('읽는 중 오류: ' + (e && e.message || e), 'bad');
    } finally {
      btn.disabled = false;
      btn.textContent = '표 읽기';
    }
  }

  function renderEmpty(url) {
    $('pick-card').hidden = true;
    $('result-card').hidden = true;
    $('page-title').textContent = url || '표를 찾지 못했습니다.';
    $('scan-hint').className = 'hint warn';
    $('scan-hint').textContent = '이용내역(세금계산서·현금영수증·카드매입) 목록이 보이는 화면에서 다시 시도해 주세요. ' +
      '홈택스는 조회 결과가 별도 프레임에 있을 수 있어 「숨은 프레임까지 포함」을 켜 두는 것이 좋습니다.';
  }

  function renderTablePicker() {
    var sel = $('table-select');
    sel.innerHTML = '';
    S.tables.forEach(function (t, i) {
      var o = document.createElement('option');
      o.value = String(i);
      var head = (t.headers || []).slice(0, 3).join(' / ') || (t.rows[0] || []).slice(0, 3).join(' / ');
      o.textContent = (i + 1) + '. ' + t.rowCount + '행 · 열 ' + t.colCount + ' · ' + head.slice(0, 42);
      sel.appendChild(o);
    });
    sel.value = String(S.selected);
    $('pick-card').hidden = false;
    $('table-count').textContent = S.tables.length + '개';
  }

  function applyTable(index) {
    S.selected = index;
    var t = S.tables[index];
    if (!t) return;
    var evidence = inferEvidence(t.contextText + ' ' + (t.pageHeading || '') + ' ' + (t.pageTitle || ''));
    var records = R.mapRows(t.headers, t.rows, { source: t.url, evidenceDefault: evidence });
    S.records = R.classifyAll(records);
    $('table-info').textContent = [
      '행 ' + t.rowCount + '개',
      '열 ' + t.colCount + '개',
      evidence ? '증빙 추정: ' + evidence : '증빙 미확인',
      t.contextText ? '표 설명: ' + t.contextText.slice(0, 60) : '',
      t.truncated ? '※ 3,000행까지만 읽었습니다' : ''
    ].filter(Boolean).join(' · ');
    renderResult();
  }

  /* ---------------- 결과 ---------------- */

  function visibleRecords() {
    if (S.license.pro) return S.records;
    return S.records.slice(0, L.FREE.previewRows);
  }

  function renderResult() {
    var list = visibleRecords();
    var total = 0, tax = 0, supply = 0;
    S.records.forEach(function (r) { total += r.total || 0; tax += r.tax || 0; supply += r.supply || 0; });

    $('stat-count').textContent = S.records.length + '건';
    $('stat-total').textContent = won(total) + '원';
    $('stat-tax').textContent = won(tax) + '원';

    var byVat = { deduct: 0, non: 0, check: 0 };
    S.records.forEach(function (r) { byVat[r.vat] = (byVat[r.vat] || 0) + (r.total || 0); });
    $('vat-chips').innerHTML =
      '<span class="chip good">공제 ' + won(byVat.deduct) + '원</span>' +
      '<span class="chip bad">불공제 ' + won(byVat.non) + '원</span>' +
      '<span class="chip warn">확인 ' + won(byVat.check) + '원</span>';

    var tbody = $('preview').querySelector('tbody');
    tbody.innerHTML = '';
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      if ((r.tags || []).length) tr.className = 'flagged';
      tr.appendChild(td(r.date || r.dateRaw || '—'));
      tr.appendChild(td(r.vendor || '(없음)'));
      tr.appendChild(td(won(r.total) + '원', 'num'));
      var acctTd = document.createElement('td');
      var sel = document.createElement('select');
      sel.className = 'acct';
      R.ACCOUNTS.forEach(function (a) {
        var o = document.createElement('option');
        o.value = a;
        o.textContent = a;
        if (a === r.account) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        r.account = sel.value;
        r.note = '사용자가 직접 지정';
        r.tags = (r.tags || []).filter(function (t) { return t !== '자동분류'; });
        renderSummary();
      });
      acctTd.appendChild(sel);
      tr.appendChild(acctTd);
      var vatTd = document.createElement('td');
      vatTd.className = 'vat-' + r.vat;
      vatTd.textContent = R.VAT_LABEL[r.vat];
      vatTd.title = r.note || '';
      tr.appendChild(vatTd);
      var expTd = document.createElement('td');
      expTd.textContent = R.EXPENSE_LABEL[r.expense];
      expTd.title = r.note || '';
      tr.appendChild(expTd);
      tbody.appendChild(tr);
    });

    var hidden = S.records.length - list.length;
    $('preview-note').className = hidden ? 'hint warn' : 'hint';
    $('preview-note').textContent = hidden
      ? '무료 버전은 ' + L.FREE.previewRows + '행까지만 미리보기·저장합니다. (남은 ' + hidden + '행은 Pro)'
      : '모든 행을 표시했습니다. 계정과목은 표에서 바로 고칠 수 있습니다.';

    $('result-card').hidden = false;
    applyLocks();
    renderSummary();
    $('sum-count').textContent = S.records.length ? '(' + S.records.length + ')' : '';
  }

  function td(text, cls) {
    var el = document.createElement('td');
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  }

  function renderSummary() {
    var list = visibleRecords();
    var summary = R.summarize(list);
    S.summary = summary;
    $('sum-total').textContent = won(summary.totals.total) + '원';

    var max = summary.byAccount.reduce(function (a, b) { return Math.max(a, b.total); }, 0) || 1;
    var bars = $('account-bars');
    bars.innerHTML = '';
    if (!summary.byAccount.length) {
      bars.innerHTML = '<div class="empty">아직 읽은 표가 없습니다.</div>';
    } else {
      summary.byAccount.forEach(function (a) {
        var row = document.createElement('div');
        row.className = 'bar-row';
        row.innerHTML = '<span title="' + esc(a.account) + '">' + esc(a.account) + '</span>' +
          '<span class="bar"><i style="width:' + Math.max(3, Math.round(a.total / max * 100)) + '%"></i></span>' +
          '<span class="n">' + won(a.total) + '원</span>';
        bars.appendChild(row);
      });
    }

    $('sum-deduct').textContent = won(summary.byVat.deduct.total) + '원';
    $('sum-non').textContent = won(summary.byVat.non.total) + '원';
    $('sum-check').textContent = won(summary.byVat.check.total) + '원';
    $('expense-line').textContent = '필요경비 인정 ' + summary.byExpense.yes.count + '건 · 불인정 ' +
      summary.byExpense.no.count + '건 · 확인필요 ' + summary.byExpense.check.count + '건';

    var flags = $('flag-list');
    flags.innerHTML = '';
    $('flag-count').textContent = summary.flagged.length + '건';
    if (!summary.flagged.length) {
      flags.innerHTML = '<li class="empty">확인이 필요한 거래가 없습니다.</li>';
    } else {
      summary.flagged.slice(0, 30).forEach(function (r) {
        var li = document.createElement('li');
        li.className = 'bar-row';
        li.style.gridTemplateColumns = '1fr 84px';
        li.innerHTML = '<span>' + esc((r.date || '날짜미상') + ' · ' + (r.vendor || '(가맹점 없음)')) +
          '</span><span class="n">' + won(r.total) + '원</span>';
        li.title = (r.tags || []).join(', ') + (r.note ? ' — ' + r.note : '');
        flags.appendChild(li);
      });
    }
  }

  function applyLocks() {
    var pro = S.license.pro;
    $('btn-summary-csv').classList.toggle('lock', !pro);
    $('btn-report').classList.toggle('lock', !pro);
    $('btn-tsv').classList.toggle('lock', !pro);
  }

  /* ---------------- 다운로드 ---------------- */

  function download(filename, mime, text) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 60000);
  }

  function stamp() {
    var d = new Date();
    return '' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) +
      '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2);
  }

  function requirePro(label) {
    if (S.license.pro) return true;
    toast('「' + label + '」은(는) Pro 기능입니다.', 'bad');
    setTab('pro');
    return false;
  }

  function meta() {
    return {
      generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      source: S.pageMeta.url || '',
      pageTitle: S.pageMeta.title || ''
    };
  }

  function onDetailCsv() {
    var list = visibleRecords();
    if (!list.length) { toast('먼저 표를 읽어 주세요.', 'bad'); return; }
    download('경비명세_' + stamp() + '.csv', 'text/csv', E.toDetailCsv(list));
    toast('명세 CSV를 저장했습니다. 엑셀에서 바로 열립니다.', 'good');
  }

  function onSummaryCsv() {
    if (!requirePro('요약 CSV')) return;
    if (!S.summary) { toast('먼저 표를 읽어 주세요.', 'bad'); return; }
    download('경비요약_' + stamp() + '.csv', 'text/csv', E.toSummaryCsv(S.summary, visibleRecords()));
    toast('요약 CSV를 저장했습니다.', 'good');
  }

  function onReport() {
    if (!requirePro('리포트')) return;
    if (!S.summary) { toast('먼저 표를 읽어 주세요.', 'bad'); return; }
    download('경비리포트_' + stamp() + '.html', 'text/html', E.toReportHtml(S.summary, visibleRecords(), meta()));
    toast('리포트(HTML)를 저장했습니다. 브라우저에서 열어 인쇄할 수 있습니다.', 'good');
  }

  function onTsv() {
    if (!requirePro('엑셀 붙여넣기')) return;
    var text = E.toTsv(visibleRecords());
    var done = function (ok) {
      toast(ok ? '표를 클립보드에 복사했습니다. 엑셀에서 붙여넣으세요.' : '복사하지 못했습니다.', ok ? 'good' : 'bad');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        done(ok);
      });
    } else {
      done(false);
    }
  }

  /* ---------------- 렌더 ---------------- */

  function renderUsage() {
    var used = S.usage.scans || 0;
    $('usage-line').textContent = S.license.pro
      ? 'Pro · 이번 달 ' + used + '회'
      : '이번 달 ' + used + ' / ' + L.FREE.scansPerMonth + '회';
    $('plan-badge').textContent = S.license.pro ? 'PRO' : 'FREE';
    $('plan-badge').className = 'badge' + (S.license.pro ? '' : ' free');
    $('license-state').textContent = S.license.pro
      ? '현재: Pro · 키 ' + (S.license.key ? L.maskKey(S.license.key) : '(이 브라우저)')
      : '현재: 무료 버전';
    $('btn-deactivate').disabled = !S.license.pro;
    if (L.CONFIG.purchaseUrl) {
      var a = $('purchase-link');
      a.href = L.CONFIG.purchaseUrl;
      a.style.display = '';
    }
    $('btn-scan').classList.toggle('lock', !S.license.pro && used >= L.FREE.scansPerMonth);
  }

  /* ---------------- 라이선스 ---------------- */

  async function onActivate() {
    var res = await L.activate($('license-input').value);
    if (!res.ok) { toast(res.message, 'bad'); return; }
    S.license = await L.getLicense();
    $('license-input').value = '';
    renderUsage();
    renderResult();
    toast(res.message, 'good');
  }

  async function onDeactivate() {
    await L.deactivate();
    S.license = await L.getLicense();
    renderUsage();
    renderResult();
    toast('Pro를 해제했습니다. 무료 한도가 적용됩니다.');
  }

  /* ---------------- 이벤트 ---------------- */

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    $('btn-scan').addEventListener('click', doScan);
    $('btn-rescan').addEventListener('click', doScan);
    $('table-select').addEventListener('change', function (e) {
      applyTable(parseInt(e.target.value, 10) || 0);
    });
    $('btn-detail-csv').addEventListener('click', onDetailCsv);
    $('btn-summary-csv').addEventListener('click', onSummaryCsv);
    $('btn-report').addEventListener('click', onReport);
    $('btn-tsv').addEventListener('click', onTsv);
    $('btn-activate').addEventListener('click', onActivate);
    $('btn-deactivate').addEventListener('click', onDeactivate);
    $('license-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') onActivate(); });
  }

  async function init() {
    bind();
    S.license = await L.getLicense();
    S.usage = await L.getUsage();
    renderUsage();
    $('pro-features').innerHTML = L.PRO_FEATURES.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var tab = await queryActiveTab();
    if (tab) {
      $('page-line').textContent = (function () {
        try { return new URL(tab.url).hostname.replace(/^www\./, ''); } catch (e) { return '지원 페이지'; }
      })();
      $('page-title').textContent = tab.title || '';
    }
    renderSummary();
  }

  root.__HXEE_POPUP__ = {
    S: S,
    init: init,
    doScan: doScan,
    applyTable: applyTable,
    takeTables: takeTables,
    visibleRecords: visibleRecords,
    renderUsage: renderUsage,
    renderResult: renderResult,
    renderSummary: renderSummary,
    onDetailCsv: onDetailCsv,
    onSummaryCsv: onSummaryCsv,
    onReport: onReport,
    inferEvidence: inferEvidence,
    requirePro: requirePro,
    setTab: setTab
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
