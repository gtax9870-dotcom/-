/*!
 * export.js — CSV(BOM) · 요약 CSV · 요약 리포트 생성
 * 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM 과 CRLF 를 쓴다.
 */
(function (root) {
  'use strict';

  var BOM = '\ufeff';

  function cell(value) {
    var s = value == null ? '' : String(value);
    if (/^[=+\-@]/.test(s) && !/^-?\d+$/.test(s)) s = "'" + s; // CSV 수식 주입 방어
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function rowsToCsv(rows) {
    return BOM + rows.map(function (row) {
      return row.map(cell).join(',');
    }).join('\r\n') + '\r\n';
  }

  var VAT_LABEL = { deduct: '공제', non: '불공제', check: '확인필요' };
  var EXPENSE_LABEL = { yes: '인정', no: '불인정', check: '확인필요' };

  var DETAIL_HEADERS = [
    'No', '거래일자', '가맹점(거래처)', '사업자번호', '공급가액', '부가세', '합계금액',
    '증빙종류', '계정과목', '부가세공제', '필요경비', '판단근거', '분류신뢰도', '태그', '비고'
  ];

  function detailRow(r, i) {
    return [
      i + 1,
      r.date || r.dateRaw || '',
      r.vendor || '',
      r.bizNo || '',
      r.supply || 0,
      r.tax || 0,
      r.total || 0,
      r.evidence || '',
      r.account || '',
      VAT_LABEL[r.vat] || '',
      EXPENSE_LABEL[r.expense] || '',
      r.note || '',
      r.confidence || '',
      (r.tags || []).join(' '),
      r.memo || ''
    ];
  }

  function toDetailCsv(records) {
    var rows = [DETAIL_HEADERS];
    (records || []).forEach(function (r, i) { rows.push(detailRow(r, i)); });
    return rowsToCsv(rows);
  }

  function toSummaryCsv(summary, records) {
    var rows = [];
    rows.push(['요약', '건수', '공급가액', '부가세', '합계']);
    (summary.byAccount || []).forEach(function (a) {
      rows.push([a.account, a.count, a.supply, a.tax, a.total]);
    });
    rows.push(['합계', summary.totals.count, summary.totals.supply, summary.totals.tax, summary.totals.total]);
    rows.push([]);
    rows.push(['부가세 매입세액', '건수', '합계금액', '세액']);
    ['deduct', 'non', 'check'].forEach(function (k) {
      var v = summary.byVat[k];
      rows.push([VAT_LABEL[k], v.count, v.total, v.tax]);
    });
    rows.push([]);
    rows.push(['필요경비', '건수', '합계금액']);
    ['yes', 'no', 'check'].forEach(function (k) {
      var e = summary.byExpense[k];
      rows.push([EXPENSE_LABEL[k], e.count, e.total]);
    });
    rows.push([]);
    rows.push(['월별', '건수', '합계금액', '세액']);
    (summary.byMonth || []).forEach(function (m) {
      rows.push([m.month, m.count, m.total, m.tax]);
    });
    // 확인이 필요한 건은 따로 모아 준다.
    if (summary.flagged && summary.flagged.length) {
      rows.push([]);
      rows.push(['확인이 필요한 거래', 'No', '거래일자', '가맹점', '합계', '계정과목', '태그']);
      summary.flagged.forEach(function (r) {
        rows.push(['', r.index, r.date || '', r.vendor || '', r.total || 0, r.account || '', (r.tags || []).join(' ')]);
      });
    }
    return rowsToCsv(rows);
  }

  function won(n) {
    return (Math.round(n || 0)).toLocaleString('ko-KR');
  }

  function toReportText(summary, records, meta) {
    meta = meta || {};
    var L = [];
    L.push('경비 내역 분류 요약 리포트');
    L.push('생성일시: ' + (meta.generatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ')));
    if (meta.source) L.push('출처: ' + meta.source);
    if (meta.pageTitle) L.push('페이지: ' + meta.pageTitle);
    L.push('분류 기준: 국내 세무 실무 키워드 룰 (참고용)');
    L.push('');
    L.push('[총괄]');
    L.push('  거래 건수: ' + summary.totals.count + '건');
    L.push('  공급가액 합계: ' + won(summary.totals.supply) + '원');
    L.push('  부가세 합계: ' + won(summary.totals.tax) + '원');
    L.push('  합계금액: ' + won(summary.totals.total) + '원');
    L.push('');
    L.push('[계정과목별]');
    (summary.byAccount || []).forEach(function (a) {
      L.push('  - ' + a.account + ': ' + a.count + '건 / ' + won(a.total) + '원 (부가세 ' + won(a.tax) + '원)');
    });
    L.push('');
    L.push('[부가세 매입세액]');
    ['deduct', 'non', 'check'].forEach(function (k) {
      var v = summary.byVat[k];
      L.push('  - ' + VAT_LABEL[k] + ': ' + v.count + '건 / ' + won(v.total) + '원 (세액 ' + won(v.tax) + '원)');
    });
    L.push('');
    L.push('[필요경비]');
    ['yes', 'no', 'check'].forEach(function (k) {
      var e = summary.byExpense[k];
      L.push('  - ' + EXPENSE_LABEL[k] + ': ' + e.count + '건 / ' + won(e.total) + '원');
    });
    if (summary.byMonth && summary.byMonth.length) {
      L.push('');
      L.push('[월별]');
      summary.byMonth.forEach(function (m) {
        L.push('  - ' + m.month + ': ' + m.count + '건 / ' + won(m.total) + '원');
      });
    }
    if (summary.flagged && summary.flagged.length) {
      L.push('');
      L.push('[확인이 필요한 거래 ' + summary.flagged.length + '건]');
      summary.flagged.forEach(function (r) {
        L.push('  - ' + (r.date || '날짜미상') + ' ' + (r.vendor || '(가맹점 없음)') + ' ' +
          won(r.total) + '원 → ' + r.account + ' [' + (r.tags || []).join(', ') + ']');
      });
    }
    L.push('');
    L.push('※ 이 리포트는 키워드 기반 자동 분류 결과입니다. 증빙 종류·업종·사업 형태에 따라');
    L.push('   계정과목과 공제 여부가 달라질 수 있으므로 신고 전에 반드시 검토하세요.');
    return L.join('\r\n') + '\r\n';
  }

  function toReportHtml(summary, records, meta) {
    meta = meta || {};
    function esc(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    var rows = (records || []).map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.vendor) +
        '</td><td>' + esc(r.bizNo) + '</td><td class="n">' + won(r.supply) + '</td>' +
        '<td class="n">' + won(r.tax) + '</td><td class="n">' + won(r.total) + '</td>' +
        '<td>' + esc(r.evidence) + '</td><td>' + esc(r.account) + '</td>' +
        '<td>' + esc(VAT_LABEL[r.vat]) + '</td><td>' + esc(EXPENSE_LABEL[r.expense]) + '</td>' +
        '<td class="note">' + esc(r.note) + '</td></tr>';
    }).join('');
    var acctRows = (summary.byAccount || []).map(function (a) {
      return '<tr><td>' + esc(a.account) + '</td><td class="n">' + a.count + '</td><td class="n">' +
        won(a.supply) + '</td><td class="n">' + won(a.tax) + '</td><td class="n">' + won(a.total) + '</td></tr>';
    }).join('');
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>경비 분류 리포트</title><style>' +
      '@page{size:A4;margin:16mm}body{font-family:"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo",sans-serif;' +
      'font-size:10pt;line-height:1.6;color:#111;word-break:keep-all}' +
      'h1{font-size:17pt;margin:0 0 3mm}h2{font-size:12pt;margin:7mm 0 2mm;border-left:3px solid #0f766e;padding-left:3mm}' +
      'table{border-collapse:collapse;width:100%;font-size:8.6pt}td,th{border:1px solid #ddd;padding:1.6mm 2mm;vertical-align:top}' +
      'th{background:#f2f7f6;font-weight:700}td.n{text-align:right;white-space:nowrap}td.note{font-size:8pt;color:#444}' +
      '.k{color:#555}.sum{background:#f0fdfa;border:1px solid #cdeee7;border-radius:2mm;padding:3mm 4mm;margin:0 0 4mm}' +
      '.foot{margin-top:6mm;font-size:8pt;color:#666}</style></head><body>' +
      '<h1>경비 내역 분류 리포트</h1>' +
      '<div class="sum"><span class="k">생성</span> ' + esc(meta.generatedAt || '') +
      ' &nbsp;·&nbsp; <span class="k">출처</span> ' + esc(meta.source || '') +
      ' &nbsp;·&nbsp; <span class="k">건수</span> ' + summary.totals.count +
      ' &nbsp;·&nbsp; <span class="k">합계</span> ' + won(summary.totals.total) + '원</div>' +
      '<h2>계정과목별</h2><table><tr><th>계정과목</th><th>건수</th><th>공급가액</th><th>부가세</th><th>합계</th></tr>' +
      acctRows + '</table>' +
      '<h2>부가세 매입세액</h2><table><tr><th>구분</th><th>건수</th><th>합계금액</th><th>세액</th></tr>' +
      ['deduct', 'non', 'check'].map(function (k) {
        var v = summary.byVat[k];
        return '<tr><td>' + VAT_LABEL[k] + '</td><td class="n">' + v.count + '</td><td class="n">' +
          won(v.total) + '</td><td class="n">' + won(v.tax) + '</td></tr>';
      }).join('') + '</table>' +
      '<h2>명세</h2><table><tr><th>No</th><th>거래일자</th><th>가맹점</th><th>사업자번호</th><th>공급가액</th>' +
      '<th>부가세</th><th>합계</th><th>증빙</th><th>계정과목</th><th>부가세</th><th>필요경비</th><th>판단근거</th></tr>' +
      rows + '</table>' +
      '<div class="foot">※ 키워드 기반 자동 분류 결과입니다. 증빙 종류·업종·사업 형태에 따라 달라질 수 있으므로 신고 전 검토가 필요합니다.</div>' +
      '</body></html>';
  }

  /** 엑셀에 바로 붙여넣기 (탭 구분) */
  function toTsv(records) {
    var rows = [DETAIL_HEADERS];
    (records || []).forEach(function (r, i) { rows.push(detailRow(r, i)); });
    return rows.map(function (row) {
      return row.map(function (v) { return String(v == null ? '' : v).replace(/\t/g, ' '); }).join('\t');
    }).join('\r\n');
  }

  var API = {
    BOM: BOM,
    DETAIL_HEADERS: DETAIL_HEADERS,
    VAT_LABEL: VAT_LABEL,
    EXPENSE_LABEL: EXPENSE_LABEL,
    rowsToCsv: rowsToCsv,
    toDetailCsv: toDetailCsv,
    toSummaryCsv: toSummaryCsv,
    toReportText: toReportText,
    toReportHtml: toReportHtml,
    toTsv: toTsv
  };

  root.HXEEExport = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
