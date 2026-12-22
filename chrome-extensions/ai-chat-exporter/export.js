/*!
 * export.js — 대화 → Markdown / JSON / Word(.doc) / 인쇄용 PDF HTML 변환기
 * 확장 페이지와 테스트(Node)에서 함께 쓴다.
 */
(function (root) {
  'use strict';

  var ROLE_LABEL = { user: '나', assistant: 'AI', system: '시스템', tool: '도구' };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDate(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function stamp(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
      pad(d.getHours()) + pad(d.getMinutes());
  }

  /** 파일 이름으로 쓸 수 없는 문자만 걸러낸다. 한글은 그대로 살린다. */
  function slugify(title, maxLen) {
    var t = String(title || '대화')
      .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) t = '대화';
    maxLen = maxLen || 60;
    if (t.length > maxLen) t = t.slice(0, maxLen).trim();
    return t.replace(/[. ]+$/, '');
  }

  function fileName(conv, ext) {
    return slugify(conv.title) + '_' + (conv.platformLabel || conv.platform || 'AI') +
      '_' + stamp(conv.savedAt || conv.extractedAt) + '.' + ext;
  }

  function roleLabel(role) {
    return ROLE_LABEL[role] || role || 'AI';
  }

  /* ---------------- Markdown ---------------- */

  function toMarkdown(convs) {
    var list = Array.isArray(convs) ? convs : [convs];
    var out = [];
    list.forEach(function (conv, idx) {
      var chars = (conv.messages || []).reduce(function (a, m) { return a + (m.text || '').length; }, 0);
      out.push('---');
      out.push('title: "' + String(conv.title || '').replace(/"/g, '\\"') + '"');
      out.push('platform: ' + (conv.platformLabel || conv.platform || ''));
      out.push('url: ' + (conv.url || ''));
      out.push('saved: ' + formatDate(conv.savedAt || conv.extractedAt));
      out.push('messages: ' + (conv.messages || []).length);
      out.push('characters: ' + chars);
      out.push('---');
      out.push('');
      out.push('# ' + (conv.title || '대화'));
      out.push('');
      (conv.messages || []).forEach(function (m, i) {
        out.push('### ' + roleLabel(m.role) + (list.length > 1 ? '' : '') + ' (' + (i + 1) + ')');
        out.push('');
        out.push(String(m.text || '').trim());
        out.push('');
      });
      if (idx < list.length - 1) out.push('\n---\n');
    });
    return out.join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
  }

  /* ---------------- JSON ---------------- */

  function toJSON(convs) {
    var list = Array.isArray(convs) ? convs : [convs];
    return JSON.stringify({
      app: 'ai-chat-exporter',
      version: 1,
      exportedAt: new Date().toISOString(),
      count: list.length,
      conversations: list.map(function (c) {
        return {
          id: c.id || null,
          title: c.title || '',
          platform: c.platform || '',
          platformLabel: c.platformLabel || '',
          url: c.url || '',
          savedAt: c.savedAt || c.extractedAt || null,
          folderId: c.folderId || null,
          messages: (c.messages || []).map(function (m) {
            return { role: m.role, text: m.text };
          })
        };
      })
    }, null, 2);
  }

  /* ---------------- Markdown-lite → HTML (Word/PDF 공용) ---------------- */

  function mdToHtml(md) {
    var text = String(md || '').replace(/\r\n/g, '\n');
    var lines = text.split('\n');
    var html = [];
    var inCode = false;
    var codeBuf = [];
    var listBuf = [];
    var listTag = '';

    function flushList() {
      if (listBuf.length) {
        html.push('<' + listTag + '>' + listBuf.map(function (li) {
          return '<li>' + inline(li) + '</li>';
        }).join('') + '</' + listTag + '>');
        listBuf = [];
        listTag = '';
      }
    }
    function flushCode() {
      if (codeBuf.length) {
        html.push('<pre class="code"><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
        codeBuf = [];
      }
    }
    function inline(s) {
      var out = escapeHtml(s);
      out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
      out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a href="$2">$1</a>');
      return out;
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^```/.test(line)) {
        if (inCode) { inCode = false; flushCode(); } else { inCode = true; flushList(); }
        continue;
      }
      if (inCode) { codeBuf.push(line); continue; }
      if (/^\s*$/.test(line)) { flushList(); continue; }
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        flushList();
        var lv = h[1].length;
        html.push('<h' + lv + '>' + inline(h[2]) + '</h' + lv + '>');
        continue;
      }
      if (/^>\s?/.test(line)) {
        flushList();
        html.push('<blockquote>' + inline(line.replace(/^>\s?/, '')) + '</blockquote>');
        continue;
      }
      if (/^\s*([-*+])\s+/.test(line)) {
        if (listTag !== 'ul') { flushList(); listTag = 'ul'; }
        listBuf.push(line.replace(/^\s*([-*+])\s+/, ''));
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        if (listTag !== 'ol') { flushList(); listTag = 'ol'; }
        listBuf.push(line.replace(/^\s*\d+[.)]\s+/, ''));
        continue;
      }
      if (/^\s*\|\s?/.test(line) && /\|\s*$/.test(line)) {
        flushList();
        html.push('<div class="tablerow">' + inline(line.replace(/^\||\|$/g, '').split('|').join(' │ ')) + '</div>');
        continue;
      }
      if (/^\s*---+\s*$/.test(line)) { flushList(); html.push('<hr>'); continue; }
      flushList();
      html.push('<p>' + inline(line) + '</p>');
    }
    flushList();
    flushCode();
    return html.join('\n');
  }

  /* ---------------- Word(.doc) ---------------- */

  var WORD_CSS = [
    '@page { size: A4; margin: 20mm 18mm 18mm 18mm; }',
    'body { font-family: "Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif;',
    '  font-size: 10.5pt; line-height: 1.75; color: #111; word-break: keep-all; }',
    'h1.doc-title { font-size: 20pt; margin: 0 0 6pt 0; letter-spacing: -0.5pt; }',
    'table.meta { border-collapse: collapse; margin: 0 0 14pt 0; font-size: 9.5pt; }',
    'table.meta td { border: 0.5pt solid #d5d5d5; padding: 4pt 8pt; color: #444; }',
    'table.meta td.k { background: #f4f4f5; font-weight: bold; width: 26mm; }',
    'div.msg { margin: 0 0 12pt 0; page-break-inside: avoid; }',
    'div.role { font-weight: bold; font-size: 9.5pt; color: #4338ca; margin-bottom: 2pt; }',
    'div.role.user { color: #0f766e; }',
    'div.body p { margin: 0 0 6pt 0; }',
    'pre.code { font-family: "D2Coding", Consolas, monospace; font-size: 9pt;',
    '  background: #f6f6f7; border: 0.5pt solid #e4e4e7; padding: 6pt; white-space: pre-wrap; word-break: break-all; }',
    'blockquote { margin: 4pt 0; padding: 2pt 8pt; border-left: 2pt solid #ddd; color: #444; }',
    'hr { border: 0; border-top: 0.5pt solid #ddd; margin: 12pt 0; }',
    'a { color: #1d4ed8; text-decoration: underline; }',
    'div.gap { page-break-before: always; height: 0; }'
  ].join('\n');

  function toWordHtml(convs) {
    var list = Array.isArray(convs) ? convs : [convs];
    var parts = [];
    list.forEach(function (conv, idx) {
      if (idx > 0) parts.push('<div class="gap"></div>');
      parts.push('<h1 class="doc-title">' + escapeHtml(conv.title || '대화') + '</h1>');
      parts.push('<table class="meta"><tr><td class="k">플랫폼</td><td>' +
        escapeHtml(conv.platformLabel || conv.platform || '') + '</td>' +
        '<td class="k">저장일</td><td>' + escapeHtml(formatDate(conv.savedAt || conv.extractedAt)) + '</td></tr>' +
        '<tr><td class="k">원본 주소</td><td colspan="3">' + escapeHtml(conv.url || '-') + '</td></tr>' +
        '<tr><td class="k">메시지</td><td>' + (conv.messages || []).length + '개</td>' +
        '<td class="k">글자 수</td><td>' +
        (conv.messages || []).reduce(function (a, m) { return a + (m.text || '').length; }, 0).toLocaleString('ko-KR') +
        '자</td></tr></table>');
      (conv.messages || []).forEach(function (m) {
        parts.push('<div class="msg"><div class="role ' + escapeHtml(m.role) + '">' +
          escapeHtml(roleLabel(m.role)) + '</div><div class="body">' + mdToHtml(m.text) + '</div></div>');
      });
    });
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" ' +
      'xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + escapeHtml(list[0] && list[0].title || '대화 내보내기') + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View>' +
      '<w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
      '<style>' + WORD_CSS + '</style></head><body>' + parts.join('\n') + '</body></html>';
  }

  /* ---------------- 인쇄용(PDF) HTML ---------------- */

  var PRINT_CSS = [
    '@page { size: A4; margin: 18mm 16mm 16mm 16mm; }',
    '* { box-sizing: border-box; }',
    'body { margin: 0; padding: 0 4mm; background: #fff; color: #18181b;',
    '  font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", "NanumGothic", sans-serif;',
    '  font-size: 10.5pt; line-height: 1.78; word-break: keep-all; overflow-wrap: anywhere;',
    '  -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
    'header.doc-head { border-bottom: 2px solid #4338ca; padding-bottom: 6mm; margin-bottom: 7mm; }',
    'header.doc-head .kicker { font-size: 8.5pt; letter-spacing: 1.5pt; color: #4338ca; font-weight: 700; }',
    'header.doc-head h1 { font-size: 21pt; line-height: 1.35; margin: 2mm 0 3mm; letter-spacing: -0.6pt; }',
    'header.doc-head .sub { font-size: 9pt; color: #52525b; }',
    'h1.conv-title { font-size: 17pt; line-height: 1.4; margin: 0 0 3mm; letter-spacing: -0.4pt; }',
    'div.summary { background: #f5f5ff; border: 1px solid #e0e0f5; border-radius: 3mm;',
    '  padding: 4mm 5mm; margin: 0 0 7mm; font-size: 9.5pt; color: #3730a3; }',
    'div.summary b { color: #312e81; }',
    'table.meta { width: 100%; border-collapse: collapse; margin: 0 0 7mm; font-size: 9pt; }',
    'table.meta td { border: 1px solid #e4e4e7; padding: 2.2mm 3mm; vertical-align: top; }',
    'table.meta td.k { background: #fafafa; color: #52525b; font-weight: 700; width: 24mm; white-space: nowrap; }',
    'section.msg { margin: 0 0 5mm; page-break-inside: avoid; break-inside: avoid; }',
    'div.role { font-size: 9pt; font-weight: 700; letter-spacing: 0.4pt; color: #4338ca;',
    '  border-left: 3px solid #4338ca; padding-left: 2.5mm; margin-bottom: 1.5mm; }',
    'section.msg.user div.role { color: #0f766e; border-left-color: #0f766e; }',
    'div.body p { margin: 0 0 2.4mm; }',
    'div.body h1, div.body h2, div.body h3, div.body h4 { margin: 3mm 0 1.6mm; line-height: 1.45; }',
    'div.body h1 { font-size: 13pt; } div.body h2 { font-size: 12pt; } div.body h3 { font-size: 11pt; }',
    'div.body ul, div.body ol { margin: 0 0 2.4mm; padding-left: 6mm; }',
    'div.body li { margin: 0.6mm 0; }',
    'pre.code { font-family: "D2Coding", "Consolas", "Menlo", monospace; font-size: 8.8pt; line-height: 1.55;',
    '  background: #f7f7f8; border: 1px solid #e4e4e7; border-radius: 1.5mm; padding: 3mm;',
    '  white-space: pre-wrap; word-break: break-word; margin: 0 0 2.4mm; }',
    'code { font-family: "D2Coding", Consolas, monospace; font-size: 9pt; background: #f4f4f5;',
    '  padding: 0.3mm 1mm; border-radius: 1mm; word-break: break-word; }',
    'blockquote { margin: 2mm 0; padding: 1mm 0 1mm 3mm; border-left: 2px solid #d4d4d8; color: #3f3f46; }',
    'div.tablerow { font-family: "D2Coding", monospace; font-size: 8.8pt; color: #3f3f46; }',
    'hr { border: 0; border-top: 1px solid #e4e4e7; margin: 5mm 0; }',
    'a { color: #1d4ed8; text-decoration: none; }',
    'footer.doc-foot { margin-top: 8mm; border-top: 1px solid #e4e4e7; padding-top: 3mm;',
    '  font-size: 8pt; color: #71717a; text-align: center; }',
    'article.conv { page-break-before: always; break-before: page; }',
    'article.conv:first-of-type { page-break-before: auto; break-before: auto; }',
    '@media screen { body { max-width: 190mm; margin: 0 auto; padding: 10mm 0 20mm; }',
    '  div.toolbar { position: sticky; top: 0; background: #fff; padding: 4mm 0;',
    '   border-bottom: 1px solid #e4e4e7; z-index: 9; }',
    '  div.toolbar button { font: inherit; font-size: 10pt; font-weight: 700; color: #fff;',
    '   background: #4338ca; border: 0; border-radius: 2mm; padding: 2.4mm 5mm; cursor: pointer; }',
    '  div.toolbar span { font-size: 9pt; color: #71717a; margin-left: 3mm; } }',
    '@media print { div.toolbar { display: none !important; } }'
  ].join('\n');

  function toPrintHtml(convs, opts) {
    opts = opts || {};
    var list = Array.isArray(convs) ? convs : [convs];
    var totalMsgs = 0;
    var totalChars = 0;
    list.forEach(function (c) {
      (c.messages || []).forEach(function (m) {
        totalMsgs++;
        totalChars += (m.text || '').length;
      });
    });
    var head = '<header class="doc-head">' +
      '<div class="kicker">AI CONVERSATION ARCHIVE</div>' +
      '<h1>' + escapeHtml(opts.docTitle || (list.length === 1 ? (list[0].title || '대화') : 'AI 대화 모음')) + '</h1>' +
      '<div class="sub">' + escapeHtml(formatDate()) + ' 인쇄 · 대화 ' + list.length + '건 · 메시지 ' +
      totalMsgs.toLocaleString('ko-KR') + '개 · ' + totalChars.toLocaleString('ko-KR') + '자</div>' +
      '</header>';
    var body = list.map(function (conv) {
      var chars = (conv.messages || []).reduce(function (a, m) { return a + (m.text || '').length; }, 0);
      return '<article class="conv">' +
        (list.length > 1 ? '<h1 class="conv-title">' + escapeHtml(conv.title || '대화') + '</h1>' : '') +
        '<table class="meta">' +
        '<tr><td class="k">플랫폼</td><td>' + escapeHtml(conv.platformLabel || conv.platform || '-') + '</td>' +
        '<td class="k">저장일</td><td>' + escapeHtml(formatDate(conv.savedAt || conv.extractedAt)) + '</td></tr>' +
        '<tr><td class="k">메시지</td><td>' + (conv.messages || []).length + '개</td>' +
        '<td class="k">분량</td><td>' + chars.toLocaleString('ko-KR') + '자</td></tr>' +
        '<tr><td class="k">원본</td><td colspan="3">' + escapeHtml(conv.url || '-') + '</td></tr>' +
        '</table>' +
        (conv.messages || []).map(function (m) {
          return '<section class="msg ' + escapeHtml(m.role) + '">' +
            '<div class="role">' + escapeHtml(roleLabel(m.role)) + '</div>' +
            '<div class="body">' + mdToHtml(m.text) + '</div></section>';
        }).join('\n') +
        '<footer class="doc-foot">' + escapeHtml(conv.platformLabel || '') + ' · ' +
        escapeHtml(conv.title || '') + '</footer>' +
        '</article>';
    }).join('\n');
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8">' +
      '<title>' + escapeHtml(opts.docTitle || 'AI 대화 내보내기') + '</title>' +
      '<style>' + PRINT_CSS + '</style></head><body>' +
      '<div class="toolbar"><button id="do-print" type="button">PDF로 저장 / 인쇄</button>' +
      '<span>인쇄 대화상자에서 「대상: PDF로 저장」을 고르세요.</span></div>' +
      head + body + '</body></html>';
  }

  function previewText(conv, maxChars) {
    var body = (conv.messages || []).map(function (m) { return m.text || ''; }).join('\n');
    body = body.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*`_|]/g, ' ').replace(/\s+/g, ' ').trim();
    maxChars = maxChars || 120;
    return body.length > maxChars ? body.slice(0, maxChars) + '…' : body;
  }

  var API = {
    escapeHtml: escapeHtml,
    formatDate: formatDate,
    stamp: stamp,
    slugify: slugify,
    fileName: fileName,
    roleLabel: roleLabel,
    mdToHtml: mdToHtml,
    toMarkdown: toMarkdown,
    toJSON: toJSON,
    toWordHtml: toWordHtml,
    toPrintHtml: toPrintHtml,
    previewText: previewText
  };

  root.ACEExport = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
