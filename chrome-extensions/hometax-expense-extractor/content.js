/*!
 * content.js — 페이지의 표를 읽어 행·열 텍스트로 바꾼다.
 * (분류는 팝업에서 rules.js 로 한다. 이 파일은 읽기만 한다.)
 */
(function (root) {
  'use strict';

  if (root.__HXEE_CONTENT_LOADED__) return;
  root.__HXEE_CONTENT_LOADED__ = true;

  var MAX_TABLES = 30;
  var MAX_ROWS_PER_TABLE = 3000;

  function cellText(el) {
    if (!el) return '';
    var t = typeof el.innerText === 'string' && el.innerText ? el.innerText : el.textContent || '';
    return String(t).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function contextTextFor(table) {
    var parts = [];
    try {
      if (table.caption) parts.push(cellText(table.caption));
      var label = table.getAttribute('aria-label') || table.getAttribute('summary') || '';
      if (label) parts.push(label);
      var prev = table.previousElementSibling;
      var hops = 0;
      while (prev && hops < 3) {
        var t = cellText(prev);
        if (t && t.length <= 120) { parts.push(t); break; }
        prev = prev.previousElementSibling;
        hops++;
      }
      var parent = table.parentElement;
      var ph = parent && parent.previousElementSibling ? cellText(parent.previousElementSibling) : '';
      if (ph && ph.length <= 120) parts.push(ph);
    } catch (e) { /* ignore */ }
    return parts.join(' | ').slice(0, 200);
  }

  function tableToGrid(table) {
    var rows = [];
    var headerRow = null;
    var head = table.tHead;
    var bodyRows = [];
    if (head && head.rows && head.rows.length) {
      headerRow = head.rows[0];
      bodyRows = Array.prototype.slice.call(table.tBodies || []).reduce(function (acc, tb) {
        return acc.concat(Array.prototype.slice.call(tb.rows));
      }, []);
      if (!bodyRows.length) {
        bodyRows = Array.prototype.slice.call(table.rows).filter(function (r) { return r !== headerRow; });
      }
    } else {
      bodyRows = Array.prototype.slice.call(table.rows);
      // 첫 행이 th 로만 차 있으면 머리글로 본다.
      if (bodyRows.length && bodyRows[0].cells.length) {
        var thCount = Array.prototype.filter.call(bodyRows[0].cells, function (c) { return c.nodeName === 'TH'; }).length;
        if (thCount >= Math.max(1, bodyRows[0].cells.length - 1)) headerRow = bodyRows.shift();
      }
    }
    var headers = headerRow
      ? Array.prototype.map.call(headerRow.cells, cellText)
      : [];
    bodyRows.forEach(function (tr) {
      if (rows.length >= MAX_ROWS_PER_TABLE) return;
      var cells = Array.prototype.map.call(tr.cells, cellText);
      if (!cells.join('').trim()) return;
      rows.push(cells);
    });
    return { headers: headers, rows: rows };
  }

  /** div 로 만든 grid (role="row"/"gridcell") 대응 */
  function roleGrids(doc) {
    var out = [];
    var grids = doc.querySelectorAll('[role="grid"], [role="table"], [role="treegrid"]');
    Array.prototype.forEach.call(grids, function (g) {
      var rowEls = Array.prototype.slice.call(g.querySelectorAll('[role="row"]'));
      if (rowEls.length < 2) return;
      var headers = [];
      var rows = [];
      rowEls.forEach(function (rowEl, idx) {
        var cells = Array.prototype.slice.call(rowEl.querySelectorAll('[role="gridcell"], [role="cell"], [role="columnheader"], [role="rowheader"]'));
        var texts = cells.map(cellText);
        if (!texts.join('').trim()) return;
        var isHeader = cells.some(function (c) { return c.getAttribute('role') === 'columnheader'; });
        if (isHeader && !headers.length) { headers = texts; return; }
        if (rows.length < MAX_ROWS_PER_TABLE) rows.push(texts);
      });
      if (rows.length) out.push({ headers: headers, rows: rows, kind: 'grid' });
    });
    return out;
  }

  function scan(doc) {
    doc = doc || root.document;
    var out = [];
    var tables = doc.querySelectorAll('table');
    Array.prototype.forEach.call(tables, function (t) {
      if (out.length >= MAX_TABLES) return;
      var grid = tableToGrid(t);
      if (!grid.rows.length) return;
      var filled = grid.rows.filter(function (r) { return r.filter(Boolean).length >= 2; });
      if (!filled.length) return;
      out.push({
        kind: 'table',
        headers: grid.headers,
        rows: filled,
        rowCount: filled.length,
        colCount: filled[0] ? filled[0].length : 0,
        contextText: contextTextFor(t),
        truncated: grid.rows.length >= MAX_ROWS_PER_TABLE
      });
    });
    roleGrids(doc).forEach(function (g) {
      if (out.length >= MAX_TABLES) return;
      out.push({
        kind: 'grid',
        headers: g.headers,
        rows: g.rows,
        rowCount: g.rows.length,
        colCount: g.rows[0] ? g.rows[0].length : 0,
        contextText: '',
        truncated: g.rows.length >= MAX_ROWS_PER_TABLE
      });
    });
    return {
      ok: true,
      url: (doc.location && doc.location.href) || '',
      title: doc.title || '',
      heading: (doc.querySelector('h1, h2') ? cellText(doc.querySelector('h1, h2')) : ''),
      tables: out,
      scannedAt: new Date().toISOString()
    };
  }

  var API = { scan: scan, tableToGrid: tableToGrid, cellText: cellText };
  root.HXEEContent = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  root.__HXEE_SCAN__ = scan;
})(typeof globalThis !== 'undefined' ? globalThis : this);
