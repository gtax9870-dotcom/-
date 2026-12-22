/*!
 * content.js — 현재 화면의 제목·본문·태그 읽기 (네이버 블로그 · 티스토리 · 유튜브 스튜디오)
 *
 *  · 에디터(작성 중)와 발행된 글/영상 화면을 모두 읽는다.
 *  · iframe 안쪽 에디터도 읽도록 all_frames 로 주입된다.
 *  · 프레임마다 결과를 팝업으로 보내고, 팝업이 가장 내용이 많은 프레임을 고른다.
 */
(function (root) {
  'use strict';

  if (root.__CSCC_CONTENT_LOADED__) return;
  root.__CSCC_CONTENT_LOADED__ = true;

  function textOf(el) {
    if (!el) return '';
    if (el.nodeName === 'INPUT' || el.nodeName === 'TEXTAREA') {
      return String(el.value || '').trim();
    }
    var t = typeof el.innerText === 'string' && el.innerText ? el.innerText : el.textContent || '';
    return String(t).replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  }

  function firstText(doc, selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var el = doc.querySelector(selectors[i]);
      var t = textOf(el);
      if (t) return t;
    }
    return '';
  }

  function joinAll(doc, selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var els = doc.querySelectorAll(selectors[i]);
      if (!els.length) continue;
      var parts = Array.prototype.map.call(els, textOf).filter(Boolean);
      if (parts.length) return parts.join('\n');
    }
    return '';
  }

  function tagsFrom(doc, selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var els = doc.querySelectorAll(selectors[i]);
      if (!els.length) continue;
      var out = [];
      Array.prototype.forEach.call(els, function (el) {
        var v = el.value != null && el.value !== '' ? el.value : textOf(el);
        v = String(v || '').trim().replace(/^#/, '');
        if (!v) return;
        v.split(/[,\s#]+/).forEach(function (piece) {
          piece = piece.trim();
          if (piece && out.indexOf(piece) === -1) out.push(piece);
        });
      });
      if (out.length) return out;
    }
    return [];
  }

  function platformOf(href) {
    var u;
    try { u = new URL(href); } catch (e) { return null; }
    var host = u.hostname.replace(/^www\./, '');
    if (host === 'blog.naver.com' || host.endsWith('.blog.naver.com') || host.endsWith('blog.me')) return 'naver';
    if (host.endsWith('.tistory.com') || host === 'tistory.com') return 'tistory';
    if (host === 'studio.youtube.com') return 'youtube';
    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') return 'youtube';
    return null;
  }

  /* ---------------- 네이버 블로그 ---------------- */

  function extractNaver(doc) {
    var title = firstText(doc, [
      '.se-title-text',
      '.se-title-text .se-text-paragraph',
      '.se-documentTitle .se-text-paragraph',
      '#postTitle',
      '.pcol1',
      '.tit_h3',
      'input[name="subject"]',
      '#subject'
    ]);
    var body = joinAll(doc, [
      '.se-component-content .se-text-paragraph',
      '.se-component.se-text .se-text-paragraph',
      '.se-main-container .se-text-paragraph'
    ]);
    if (!body) {
      body = firstText(doc, ['.se-main-container', '#postViewArea', '.post-view', '.se-content', '#content']);
    }
    var tags = tagsFrom(doc, [
      '.se-tag .item',
      '.se-tag-area .item',
      '.se-tag a',
      '.__tag_item',
      '.tag_item'
    ]);
    return { title: title, body: body, tags: tags };
  }

  /* ---------------- 티스토리 ---------------- */

  function extractTistory(doc) {
    var title = firstText(doc, [
      '#post-title-inp',
      'input[name="title"]',
      '.tit-input',
      '.editor-title input',
      '.tit-entry',
      'h1.entry-title',
      '.entry-title'
    ]);
    var body = joinAll(doc, [
      '.ProseMirror p',
      '.ProseMirror',
      '.mce-content-body p',
      '.contents_style p',
      '.tt_article_useless_p_margin p',
      '.article-view p'
    ]);
    if (!body) {
      body = firstText(doc, ['.ProseMirror', '#tinymce', '.mce-content-body', '.contents_style', '.tt_article_useless_p_margin', '.article-view']);
    }
    var tags = tagsFrom(doc, [
      '.tag-list .tag',
      '#tagText',
      '.tag-input input',
      '.entry-tags a',
      'input[name="tag"]'
    ]);
    return { title: title, body: body, tags: tags };
  }

  /* ---------------- 유튜브 스튜디오 / 시청 페이지 ---------------- */

  function extractYoutube(doc) {
    var title = '';
    var description = '';
    var boxes = Array.prototype.slice.call(doc.querySelectorAll('#textbox[contenteditable="true"], ytcp-social-suggestions-textbox #textbox, #textbox'));
    if (boxes.length) {
      var labeled = boxes.map(function (b) {
        var label = (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('placeholder') || '');
        return { el: b, label: label, text: textOf(b) };
      });
      var titleBox = labeled.filter(function (b) { return /제목|title/i.test(b.label); })[0];
      var descBox = labeled.filter(function (b) { return /설명|description/i.test(b.label); })[0];
      title = (titleBox || labeled[0] || {}).text || '';
      description = (descBox || labeled[1] || {}).text || '';
    }
    if (!title) {
      title = firstText(doc, ['h1.ytd-watch-metadata yt-formatted-string', 'h1.ytd-watch-metadata', '#title h1']);
    }
    if (!description) {
      description = firstText(doc, ['#description-inline-expander', '#description', 'ytd-text-inline-expander']);
    }
    var tags = tagsFrom(doc, [
      '#tags-container input',
      'ytcp-chip-bar input',
      'input[aria-label*="태그"]',
      'input[aria-label*="Tags"]'
    ]);
    return { title: title, description: description, body: description, tags: tags };
  }

  /* ---------------- 범용 ---------------- */

  function extractGeneric(doc) {
    var title = firstText(doc, ['meta[property="og:title"]', 'h1', 'title']);
    if (doc.querySelector('meta[property="og:title"]')) {
      title = doc.querySelector('meta[property="og:title"]').getAttribute('content') || title;
    }
    if (doc.querySelector('meta[name="title"]')) {
      title = doc.querySelector('meta[name="title"]').getAttribute('content') || title;
    }
    var description = '';
    var md = doc.querySelector('meta[name="description"], meta[property="og:description"]');
    if (md) description = md.getAttribute('content') || '';
    var body = firstText(doc, ['article', 'main', '[role="main"]', '.post', '.entry-content', 'body']);
    return { title: title, body: body, description: description, tags: [] };
  }

  function scan(doc, href) {
    doc = doc || root.document;
    var url = href || (doc.location && doc.location.href) || '';
    var platform = platformOf(url);
    var data;
    try {
      if (platform === 'naver') data = extractNaver(doc);
      else if (platform === 'tistory') data = extractTistory(doc);
      else if (platform === 'youtube') data = extractYoutube(doc);
      else data = extractGeneric(doc);
    } catch (e) {
      data = { title: '', body: '', tags: [] };
    }
    if (!data.title && !data.body) data = extractGeneric(doc);

    var title = String(data.title || '').trim();
    var body = String(data.body || '').trim();
    var description = String(data.description || '').trim();
    var tags = data.tags || [];

    var pageType = 'view';
    if (platform === 'naver' && /PostWriteForm|postwrite|editor/i.test(url)) pageType = 'editor';
    if (platform === 'tistory' && /\/manage\//.test(url)) pageType = 'editor';
    if (platform === 'youtube' && /studio\.youtube\.com/.test(url)) pageType = 'editor';

    var score = title.length * 2 + body.length + tags.length * 10;
    return {
      ok: true,
      platform: platform || 'unknown',
      pageType: pageType,
      url: url,
      title: title,
      body: body,
      description: description,
      tags: tags,
      confidence: score,
      scannedAt: new Date().toISOString()
    };
  }

  var API = {
    scan: scan,
    platformOf: platformOf,
    extractNaver: extractNaver,
    extractTistory: extractTistory,
    extractYoutube: extractYoutube,
    extractGeneric: extractGeneric
  };
  root.CSCCContent = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  /* ---------------- 확장 런타임 ---------------- */

  var chromeApi = root.chrome;
  if (!chromeApi || !chromeApi.runtime || !chromeApi.runtime.onMessage) return;

  chromeApi.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== 'CSCC_SCAN') return;
    var result;
    try {
      result = scan(document, location.href);
    } catch (e) {
      result = { ok: false, error: String(e && e.message || e) };
    }
    // 요청에 대한 직접 응답(가장 먼저 답한 프레임)과 별개로, 모든 프레임이 결과를 알린다.
    try {
      sendResponse({ ok: true, ack: true, confidence: result.confidence || 0 });
    } catch (e) { /* 무시 */ }
    try {
      chromeApi.runtime.sendMessage({ type: 'CSCC_FRAME_RESULT', payload: result });
    } catch (e) { /* 팝업이 닫혔으면 실패 — 무시 */ }
    return true;
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
