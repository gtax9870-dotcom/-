/*!
 * content.js — AI 대화 추출기 (Manifest V3 content script)
 * ChatGPT · Claude · Gemini · Grok 페이지에서 대화를 읽어 구조화된 메시지 배열로 돌려준다.
 *
 * 이 파일은 확장 컨텍스트와 테스트(Node + jsdom) 양쪽에서 쓰이도록
 * 순수 함수만 globalThis.ACEContent 로 내보내고, chrome 런타임 배선은 맨 아래에서만 한다.
 */
(function (root) {
  'use strict';

  if (root.__ACE_CONTENT_LOADED__) return;
  root.__ACE_CONTENT_LOADED__ = true;

  var VERSION = '1.0.0';

  var PLATFORMS = [
    { id: 'chatgpt', label: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'] },
    { id: 'claude', label: 'Claude', hosts: ['claude.ai'] },
    { id: 'gemini', label: 'Gemini', hosts: ['gemini.google.com'] },
    { id: 'grok', label: 'Grok', hosts: ['grok.com', 'x.com'] }
  ];

  var ROLE_LABEL = { user: '나', assistant: 'AI', system: '시스템', tool: '도구' };

  /* ------------------------------------------------------------------ *
   * 0. 공통 유틸
   * ------------------------------------------------------------------ */

  function platformForUrl(href) {
    var u;
    try {
      u = new URL(href);
    } catch (e) {
      return null;
    }
    var host = u.hostname.replace(/^www\./, '');
    for (var i = 0; i < PLATFORMS.length; i++) {
      var p = PLATFORMS[i];
      if (p.hosts.indexOf(host) === -1) continue;
      if (p.id === 'grok' && host === 'x.com' && u.pathname.indexOf('/i/grok') !== 0) return null;
      return { id: p.id, label: p.label, host: host };
    }
    return null;
  }

  function textOf(el) {
    if (!el) return '';
    var t = typeof el.innerText === 'string' && el.innerText ? el.innerText : el.textContent || '';
    return String(t).replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  }

  function hasText(el) {
    return !!(el && textOf(el));
  }

  function firstWithText(scope, selectors) {
    if (!scope) return null;
    for (var i = 0; i < selectors.length; i++) {
      var el = scope.querySelector(selectors[i]);
      if (hasText(el)) return el;
    }
    return null;
  }

  function classSignature(el) {
    var cn = (el.getAttribute && el.getAttribute('class')) || '';
    return cn.split(/\s+/).filter(Boolean).slice(0, 3).join('.');
  }

  function collapse(s) {
    return String(s || '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]+$/gm, '')
      .trim();
  }

  /* ------------------------------------------------------------------ *
   * 1. HTML → Markdown (목록·코드·표·인용을 살려서 옮긴다)
   * ------------------------------------------------------------------ */

  var BLOCK_TAGS = {
    P: 1, DIV: 1, SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1, MAIN: 1,
    UL: 1, OL: 1, LI: 1, PRE: 1, BLOCKQUOTE: 1, TABLE: 1, TR: 1,
    H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, HR: 1, DL: 1, DT: 1, DD: 1,
    FIGURE: 1, FIGCAPTION: 1
  };

  function inlineMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    var name = node.nodeName;
    var inner = function () {
      var out = '';
      for (var i = 0; i < node.childNodes.length; i++) out += inlineMarkdown(node.childNodes[i]);
      return out;
    };
    if (name === 'BR') return '\n';
    if (name === 'STRONG' || name === 'B') return '**' + inner().trim() + '**';
    if (name === 'EM' || name === 'I') return '*' + inner().trim() + '*';
    if (name === 'DEL' || name === 'S' || name === 'STRIKE') return '~~' + inner().trim() + '~~';
    if (name === 'CODE') {
      var code = textOf(node) || inner();
      return code.indexOf('`') === -1 ? '`' + code + '`' : '``' + code + '``';
    }
    if (name === 'A') {
      var label = (textOf(node) || inner()).trim();
      var href = node.getAttribute('href') || '';
      if (!href || href.indexOf('javascript:') === 0) return label;
      if (!label) return href;
      if (label === href) return href;
      return '[' + label + '](' + href + ')';
    }
    if (name === 'IMG') {
      var alt = node.getAttribute('alt') || '';
      var src = node.getAttribute('src') || '';
      if (!src || src.indexOf('data:') === 0) return alt ? '[' + alt + ']' : '';
      return '![' + alt + '](' + src + ')';
    }
    if (name === 'SUP' || name === 'SUB') return inner();
    if (name === 'SPAN' || name === 'MARK' || name === 'U' || name === 'FONT') return inner();
    if (BLOCK_TAGS[name]) return inner();
    return inner();
  }

  function tableToMarkdown(table) {
    var rows = Array.prototype.slice.call(table.querySelectorAll('tr'));
    if (!rows.length) return '';
    var grid = rows.map(function (tr) {
      var cells = Array.prototype.slice.call(tr.children).filter(function (c) {
        return /^(TD|TH)$/.test(c.nodeName);
      });
      return cells.map(function (c) {
        return collapse(inlineMarkdown(c)).replace(/\n+/g, ' ').replace(/\|/g, '\\|');
      });
    }).filter(function (r) { return r.length; });
    if (!grid.length) return '';
    var cols = Math.max.apply(null, grid.map(function (r) { return r.length; }));
    grid = grid.map(function (r) {
      while (r.length < cols) r.push('');
      return r;
    });
    var out = ['| ' + grid[0].join(' | ') + ' |', '| ' + new Array(cols + 1).join('--- | ')];
    for (var i = 1; i < grid.length; i++) out.push('| ' + grid[i].join(' | ') + ' |');
    return '\n\n' + out.join('\n') + '\n\n';
  }

  function listToMarkdown(list, depth) {
    var ordered = list.nodeName === 'OL';
    var items = Array.prototype.slice.call(list.children).filter(function (c) {
      return c.nodeName === 'LI';
    });
    var out = '';
    var n = 1;
    items.forEach(function (li) {
      var marker = ordered ? (n++) + '. ' : '- ';
      var nested = '';
      var body = '';
      for (var i = 0; i < li.childNodes.length; i++) {
        var child = li.childNodes[i];
        if (child.nodeType === 1 && (child.nodeName === 'UL' || child.nodeName === 'OL')) {
          nested += listToMarkdown(child, (depth || 0) + 1);
        } else if (child.nodeType === 1 && child.nodeName === 'P') {
          body += inlineMarkdown(child).trim() + ' ';
        } else {
          body += inlineMarkdown(child);
        }
      }
      body = body.replace(/\n+/g, ' ').trim();
      out += new Array((depth || 0) + 1).join('  ') + marker + body + '\n';
      if (nested) out += nested;
    });
    return out;
  }

  function nodeToMarkdown(node, depth) {
    depth = depth || 0;
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    for (var k = 0; k < node.childNodes.length; k++) {
      if (node.childNodes[k].nodeType === 8) node.removeChild(node.childNodes[k--]);
    }
    var name = node.nodeName;
    if (/^H[1-6]$/.test(name)) {
      var level = parseInt(name.charAt(1), 10);
      return '\n\n' + new Array(level + 1).join('#') + ' ' + collapse(inlineMarkdown(node)) + '\n\n';
    }
    if (name === 'P') return '\n\n' + collapse(inlineMarkdown(node)) + '\n\n';
    if (name === 'BR') return '\n';
    if (name === 'HR') return '\n\n---\n\n';
    if (name === 'PRE') {
      var codeText = node.textContent || '';
      var langEl = node.querySelector('code[class*="language-"], [class*="language-"]');
      var lang = '';
      if (langEl) {
        var m = (langEl.getAttribute('class') || '').match(/language-([\w+#-]+)/);
        if (m) lang = m[1];
      }
      codeText = codeText.replace(/^\n+|\n+$/g, '');
      return '\n\n```' + lang + '\n' + codeText + '\n```\n\n';
    }
    if (name === 'BLOCKQUOTE') {
      var q = '';
      for (var i = 0; i < node.childNodes.length; i++) q += nodeToMarkdown(node.childNodes[i], depth);
      q = collapse(q);
      return '\n\n' + q.split('\n').map(function (line) { return '> ' + line; }).join('\n') + '\n\n';
    }
    if (name === 'UL' || name === 'OL') return '\n\n' + listToMarkdown(node, depth) + '\n';
    if (name === 'TABLE') return tableToMarkdown(node);
    if (name === 'DL') {
      var dl = '';
      Array.prototype.forEach.call(node.children, function (c) {
        if (c.nodeName === 'DT') dl += '\n**' + collapse(inlineMarkdown(c)) + '**\n';
        else if (c.nodeName === 'DD') dl += collapse(inlineMarkdown(c)) + '\n';
      });
      return '\n\n' + dl.trim() + '\n\n';
    }
    if (name === 'LI') return listToMarkdown(node.parentNode && node.parentNode.nodeName === 'OL' ? node.parentNode : node, depth);
    if (BLOCK_TAGS[name]) {
      var out = '';
      for (var j = 0; j < node.childNodes.length; j++) out += nodeToMarkdown(node.childNodes[j], depth);
      return out;
    }
    return inlineMarkdown(node);
  }

  function htmlToMarkdown(el) {
    if (!el) return '';
    return collapse(nodeToMarkdown(el, 0));
  }

  /* ------------------------------------------------------------------ *
   * 2. 사이트별 대화 추출
   * ------------------------------------------------------------------ */

  var USER_TOKENS = ['user', 'human', 'query', 'mine', 'self', 'prompt', 'outgoing', 'you', 'author-user'];
  var AI_TOKENS = ['assistant', 'bot', 'model', 'ai', 'gpt', 'claude', 'gemini', 'grok', 'response', 'answer', 'incoming', 'agent'];

  /** class·data-* 문자열에서 역할을 읽는다. 토큰 단위로 봐서 'message'→'me' 같은 오탐을 막는다. */
  function normRole(raw) {
    var s = String(raw || '').toLowerCase().replace(/[_:]/g, '-');
    if (!s) return '';
    var tokens = s.split(/[^a-z0-9-]+/).filter(Boolean);
    var has = function (list) {
      for (var i = 0; i < tokens.length; i++) if (list.indexOf(tokens[i]) !== -1) return true;
      return false;
    };
    if (has(USER_TOKENS)) return 'user';
    if (has(AI_TOKENS)) return 'assistant';
    if (has(['system'])) return 'system';
    if (has(['tool', 'function', 'plugin'])) return 'tool';
    return '';
  }

  function message(role, mdText) {
    var text = collapse(mdText);
    return { role: role || 'assistant', text: text, chars: text.length };
  }

  function extractChatGPT(doc) {
    var turns = Array.prototype.slice.call(doc.querySelectorAll(
      'article[data-testid^="conversation-turn"], [data-testid^="conversation-turn"]'
    ));
    var out = [];
    turns.forEach(function (turn) {
      var roleEl = turn.querySelector('[data-message-author-role]');
      var role = roleEl ? normRole(roleEl.getAttribute('data-message-author-role')) : '';
      if (!role) {
        var t = (turn.getAttribute('data-testid') || '') + ' ' + (turn.className || '');
        role = normRole(t);
      }
      var content = firstWithText(roleEl || turn, [
        '.markdown', '.whitespace-pre-wrap', '[data-message-content]', '.prose'
      ]) || (roleEl ? roleEl : turn);
      var text = htmlToMarkdown(content);
      if (text) out.push(message(role, text));
    });
    return out;
  }

  function extractClaude(doc) {
    var nodes = Array.prototype.slice.call(doc.querySelectorAll(
      '[data-testid="user-message"], [data-testid="chat-message"], .font-claude-message, .font-claude-response, .font-user-message'
    ));
    var seen = new Set();
    var out = [];
    nodes.forEach(function (el) {
      // 자식으로 중복 선택된 경우 부모만 남긴다.
      if (el.querySelector('[data-testid="user-message"], .font-claude-message')) return;
      var key = (el.getAttribute('data-testid') || '') + '|' + textOf(el).slice(0, 80);
      if (seen.has(key)) return;
      seen.add(key);
      var role = '';
      if (el.getAttribute('data-testid') === 'user-message' ||
          /font-user-message/.test(el.className || '') ||
          el.closest('[data-testid="user-message"]')) {
        role = 'user';
      } else {
        role = 'assistant';
      }
      var target = firstWithText(el, ['.whitespace-pre-wrap', '.markdown', '.prose', '[dir="auto"]']) || el;
      var text = htmlToMarkdown(target);
      if (text) out.push(message(role, text));
    });
    return out;
  }

  function extractGemini(doc) {
    var nodes = Array.prototype.slice.call(doc.querySelectorAll('user-query, model-response, .conversation-container'));
    var out = [];
    nodes.forEach(function (el) {
      var name = el.nodeName;
      if (name === 'USER-QUERY') {
        var q = firstWithText(el, ['.query-text', '.query-content', '.user-query-content']) || el;
        var qt = htmlToMarkdown(q);
        if (qt) out.push(message('user', qt));
      } else if (name === 'MODEL-RESPONSE') {
        var a = firstWithText(el, ['message-content .markdown', '.markdown', 'message-content', '.response-content']) || el;
        var at = htmlToMarkdown(a);
        if (at) out.push(message('assistant', at));
      }
    });
    if (out.length) return out;
    // Gemini 가 구조를 바꾼 경우를 위한 완충: .query-text / .markdown 순서대로
    var blocks = Array.prototype.slice.call(doc.querySelectorAll('.query-text, message-content'));
    blocks.forEach(function (el) {
      var role = /query-text/.test(el.className || '') ? 'user' : 'assistant';
      var t = htmlToMarkdown(el);
      if (t) out.push(message(role, t));
    });
    return out;
  }

  function extractGrok(doc) {
    var nodes = Array.prototype.slice.call(doc.querySelectorAll(
      '[data-testid="message-bubble"], [data-testid^="message"], .message-bubble, .prose'
    ));
    var out = [];
    var lastRole = '';
    nodes.forEach(function (el) {
      if (el.querySelector('[data-testid="message-bubble"], .message-bubble')) return;
      var hint = ((el.getAttribute('data-testid') || '') + ' ' + (el.className || '')).toLowerCase();
      var role = normRole(hint);
      if (!role) {
        role = lastRole === 'user' ? 'assistant' : 'user';
      }
      lastRole = role;
      var t = htmlToMarkdown(el);
      if (t && t.length > 1) out.push(message(role, t));
    });
    return out;
  }

  /**
   * 알 수 없는 마크업에서도 작동하는 범용 추출기.
   * 반복되는 형제 블록이 가장 많은 컨테이너를 대화 영역으로 고른다.
   */
  function extractHeuristic(doc) {
    var body = doc.body || doc.documentElement;
    if (!body) return [];
    var best = null;
    var bestScore = 0;
    var candidates = Array.prototype.slice.call(body.querySelectorAll('main, div, section, ul, ol'));
    candidates.push(body);
    candidates.forEach(function (el) {
      var kids = Array.prototype.slice.call(el.children || []);
      if (kids.length < 2 || kids.length > 150) return;
      var good = kids.filter(function (k) {
        var len = textOf(k).length;
        return len >= 8 && len <= 40000;
      });
      if (good.length < 2) return;
      var coverage = good.length / kids.length;
      if (coverage < 0.5) return; // 대부분이 UI 잡동사니인 컨테이너는 제외
      // 반복되는 말풍선 수를 가장 중요하게 보고, UI 가 섞이지 않은 컨테이너를 고른다.
      var score = good.length * 1000 + Math.round(coverage * 100);
      var sigs = good.map(classSignature).filter(Boolean);
      var uniq = new Set(sigs);
      if (sigs.length && uniq.size <= Math.max(2, Math.ceil(good.length / 2))) score += 150;
      if (score > bestScore) { bestScore = score; best = el; }
    });
    if (!best) return [];
    var turns = Array.prototype.slice.call(best.children).filter(function (k) {
      var len = textOf(k).length;
      if (len < 8 || len > 40000) return false;
      if (/^(BUTTON|NAV|SCRIPT|STYLE|FORM|INPUT|TEXTAREA|SELECT)$/.test(k.nodeName)) return false;
      return true;
    });
    var out = [];
    var lastRole = '';
    turns.forEach(function (k) {
      var hint = ((k.getAttribute('data-testid') || '') + ' ' + (k.getAttribute('class') || '') + ' ' +
        (k.getAttribute('data-role') || '') + ' ' + (k.getAttribute('aria-label') || '')).toLowerCase();
      var role = normRole(hint);
      if (!role) role = lastRole === 'user' ? 'assistant' : 'user';
      lastRole = role;
      var t = htmlToMarkdown(k);
      if (t) out.push(message(role, t));
    });
    return out;
  }

  var EXTRACTORS = {
    chatgpt: extractChatGPT,
    claude: extractClaude,
    gemini: extractGemini,
    grok: extractGrok
  };

  function guessTitle(doc, platform, messages) {
    var raw = (doc.title || '').trim();
    var junk = /^(chatgpt|claude|gemini|grok|새 채팅|new chat)$/i;
    if (raw && !junk.test(raw)) return raw.replace(/\s*[|·-]\s*(ChatGPT|Claude|Gemini|Grok)\s*$/i, '').trim() || raw;
    var firstUser = (messages || []).filter(function (m) { return m.role === 'user'; })[0];
    if (firstUser) {
      var line = firstUser.text.split('\n')[0].replace(/[#>*`]/g, '').trim();
      return line.length > 48 ? line.slice(0, 48) + '…' : line;
    }
    return (platform ? platform.label : '대화') + ' ' + new Date().toISOString().slice(0, 10);
  }

  function extractCurrent(doc, href) {
    doc = doc || root.document;
    var url = href || (doc.location && doc.location.href) || '';
    var platform = platformForUrl(url);
    var messages = [];
    var used = 'none';
    if (platform && EXTRACTORS[platform.id]) {
      try { messages = EXTRACTORS[platform.id](doc) || []; } catch (e) { messages = []; }
      if (messages.length) used = platform.id;
    }
    if (!messages.length) {
      try { messages = extractHeuristic(doc) || []; } catch (e) { messages = []; }
      if (messages.length) used = 'heuristic';
    }
    messages = dedupeSequential(messages);
    var totalChars = messages.reduce(function (a, m) { return a + m.text.length; }, 0);
    return {
      platform: platform ? platform.id : 'unknown',
      platformLabel: platform ? platform.label : '기타 사이트',
      extractor: used,
      title: guessTitle(doc, platform, messages),
      url: url,
      messages: messages,
      messageCount: messages.length,
      charCount: totalChars,
      extractedAt: new Date().toISOString()
    };
  }

  function dedupeSequential(list) {
    var out = [];
    list.forEach(function (m) {
      if (!m || !m.text) return;
      var prev = out[out.length - 1];
      if (prev && prev.role === m.role && prev.text === m.text) return;
      if (prev && prev.text.length > 40 && m.text.indexOf(prev.text) === 0 && prev.role === m.role) {
        out[out.length - 1] = m; // 같은 말풍선이 중첩 선택된 경우
        return;
      }
      out.push(m);
    });
    return out;
  }

  /** 스크롤로 더 불러온 묶음을 기존 목록 뒤에 안전하게 합친다. */
  function mergeMessages(base, incoming) {
    if (!base || !base.length) return (incoming || []).slice();
    if (!incoming || !incoming.length) return base.slice();
    var out = base.slice();
    var tailKey = out[out.length - 1].text.slice(0, 120);
    var startIdx = -1;
    for (var i = 0; i < incoming.length; i++) {
      if (incoming[i].text.slice(0, 120) === tailKey) { startIdx = i; break; }
    }
    var add = startIdx >= 0 ? incoming.slice(startIdx + 1) : incoming.slice();
    add.forEach(function (m) {
      var prev = out[out.length - 1];
      if (prev && prev.role === m.role && prev.text === m.text) return;
      out.push(m);
    });
    return dedupeSequential(out);
  }

  /* ------------------------------------------------------------------ *
   * 3. 전체 대화 불러오기 (위로 스크롤하며 누적)
   * ------------------------------------------------------------------ */

  function findScroller(doc, win) {
    var best = null;
    var bestScore = 0;
    var nodes = doc.querySelectorAll('main, [role="main"], div, section');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var sh = el.scrollHeight || 0;
      var ch = el.clientHeight || 0;
      if (sh - ch < 120) continue;
      var style = null;
      try { style = win.getComputedStyle(el); } catch (e) { style = null; }
      var oy = style ? style.overflowY : '';
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      if (sh > bestScore) { bestScore = sh; best = el; }
    }
    return best || doc.scrollingElement || doc.documentElement;
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /**
   * @param {Document} doc
   * @param {Window} win
   * @param {{maxRounds?:number, delay?:number, onProgress?:Function}} opts
   */
  function loadEntireConversation(doc, win, opts) {
    opts = opts || {};
    var maxRounds = opts.maxRounds || 20;
    var delay = opts.delay || 420;
    doc = doc || root.document;
    win = win || root.window || root;
    var href = (doc.location && doc.location.href) || (win.location && win.location.href) || '';
    var scroller = findScroller(doc, win);
    var startScroll = scroller.scrollTop || 0;
    var merged = extractCurrent(doc, href).messages;
    var rounds = 0;
    var idle = 0;
    var seenCount = merged.length;

    function step() {
      if (rounds >= maxRounds || idle >= 3) {
        scroller.scrollTop = startScroll;
        var conv = extractCurrent(doc, href);
        conv.messages = merged;
        conv.messageCount = merged.length;
        conv.charCount = merged.reduce(function (a, m) { return a + m.text.length; }, 0);
        conv.loadedAll = idle >= 3;
        conv.rounds = rounds;
        return conv;
      }
      var before = merged.length;
      merged = mergeMessages(merged, extractCurrent(doc, href).messages);
      if (merged.length > seenCount) { seenCount = merged.length; idle = 0; } else { idle++; }
      rounds++;
      if (opts.onProgress) {
        try { opts.onProgress({ rounds: rounds, messages: merged.length }); } catch (e) {}
      }
      var jump = Math.max(240, Math.floor((scroller.clientHeight || 600) * 0.85));
      var top = scroller.scrollTop || 0;
      if (top <= 0 && before === merged.length) idle = Math.max(idle, 2);
      scroller.scrollTop = Math.max(0, top - jump);
      if (typeof scroller.dispatchEvent === 'function' && win.Event) {
        try { scroller.dispatchEvent(new win.Event('scroll', { bubbles: true })); } catch (e) {}
      }
      if (win.scrollBy && scroller === doc.scrollingElement) {
        try { win.scrollBy(0, -jump); } catch (e) {}
      }
      return sleep(delay).then(step);
    }
    return Promise.resolve().then(step);
  }

  /* ------------------------------------------------------------------ *
   * 4. 내보내기 (테스트/팝업 공용)
   * ------------------------------------------------------------------ */

  var API = {
    VERSION: VERSION,
    ROLE_LABEL: ROLE_LABEL,
    PLATFORMS: PLATFORMS,
    platformForUrl: platformForUrl,
    htmlToMarkdown: htmlToMarkdown,
    extractChatGPT: extractChatGPT,
    extractClaude: extractClaude,
    extractGemini: extractGemini,
    extractGrok: extractGrok,
    extractHeuristic: extractHeuristic,
    extractCurrent: extractCurrent,
    mergeMessages: mergeMessages,
    dedupeSequential: dedupeSequential,
    guessTitle: guessTitle,
    findScroller: findScroller,
    loadEntireConversation: loadEntireConversation
  };

  root.ACEContent = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  /* ------------------------------------------------------------------ *
   * 5. 확장 런타임 배선
   * ------------------------------------------------------------------ */

  var chromeApi = root.chrome;
  if (!chromeApi || !chromeApi.runtime || !chromeApi.runtime.onMessage) return;
  if (root.__ACE_WIRED__) return;
  root.__ACE_WIRED__ = true;

  chromeApi.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ACE_PING') {
      var p = platformForUrl(location.href);
      sendResponse({ ok: true, platform: p ? p.id : 'unknown', version: VERSION, url: location.href });
      return true;
    }
    if (msg.type === 'ACE_EXTRACT') {
      try {
        sendResponse({ ok: true, conv: extractCurrent(document, location.href) });
      } catch (e) {
        sendResponse({ ok: false, error: String(e && e.message || e) });
      }
      return true;
    }
    if (msg.type === 'ACE_EXTRACT_ALL') {
      loadEntireConversation(document, window, { maxRounds: msg.maxRounds || 20, delay: msg.delay || 420 })
        .then(function (conv) { sendResponse({ ok: true, conv: conv }); })
        .catch(function (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); });
      return true;
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
