/*!
 * popup.js — 크리에이터 SEO 점검 팝업
 * 페이지의 제목·본문·태그를 읽고(content.js) → 점수·문제·수정안(analyzer.js)을 그린다.
 */
(function (root) {
  'use strict';

  var A = root.CSCCAnalyzer;

  var S = {
    tabId: null,
    pageUrl: '',
    data: null,
    result: null,
    primaryKeyword: '',
    keywordAuto: true,
    busy: false
  };

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 2600);
  }

  function setTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.panel'), function (p) {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------------- 수집 ---------------- */

  function queryActiveTab() {
    return new Promise(function (resolve) {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        resolve(tabs && tabs[0] ? tabs[0] : null);
      });
    });
  }

  function sendToTab(tabId, msg) {
    return new Promise(function (resolve) {
      try {
        chrome.tabs.sendMessage(tabId, msg, function (res) {
          resolve({ ok: !chrome.runtime.lastError, error: chrome.runtime.lastError && chrome.runtime.lastError.message });
        });
      } catch (e) { resolve({ ok: false, error: String(e && e.message || e) }); }
    });
  }

  function inject(tabId) {
    return new Promise(function (resolve) {
      if (!chrome.scripting) return resolve(false);
      chrome.scripting.executeScript({
        target: { tabId: tabId, allFrames: true },
        files: ['analyzer.js', 'content.js']
      }, function () { resolve(!chrome.runtime.lastError); });
    });
  }

  /**
   * 모든 프레임에 점검 요청을 보내고, 프레임들이 runtime.sendMessage 로 알려 준 결과를 모은다.
   * (content script 가 없는 사이트면 직접 주입해 한 번 더 시도한다)
   */
  async function collectFrames() {
    var tab = await queryActiveTab();
    if (!tab) return { frames: [], tab: null };
    S.tabId = tab.id;
    S.pageUrl = tab.url || '';

    var gathered = [];
    var listener = function (msg) {
      if (msg && msg.type === 'CSCC_FRAME_RESULT' && msg.payload) gathered.push(msg.payload);
    };
    chrome.runtime.onMessage.addListener(listener);
    try {
      await sendToTab(tab.id, { type: 'CSCC_SCAN' });
      await sleep(380);
      if (!gathered.length) {
        var ok = await inject(tab.id);
        if (ok) {
          await sleep(120);
          await sendToTab(tab.id, { type: 'CSCC_SCAN' });
          await sleep(420);
        }
      }
    } finally {
      chrome.runtime.onMessage.removeListener(listener);
    }
    return { frames: dedupeFrames(gathered), tab: tab };
  }

  function dedupeFrames(frames) {
    var out = [];
    frames.forEach(function (f) {
      if (!f || !f.ok) return;
      var key = (f.title || '').slice(0, 40) + '|' + (f.body || '').length;
      var dup = out.some(function (o) {
        return (o.title || '').slice(0, 40) === (f.title || '').slice(0, 40) && (o.body || '').length === (f.body || '').length;
      });
      if (!dup) out.push(f);
    });
    return out;
  }

  function pickBest(frames, tab) {
    if (!frames.length) return null;
    var best = frames[0];
    frames.forEach(function (f) {
      if ((f.confidence || 0) > (best.confidence || 0)) best = f;
    });
    // 플랫폼을 못 알아낸 프레임이면 탭 URL 로 보완
    if ((!best.platform || best.platform === 'unknown') && tab && tab.url) {
      var p = root.CSCCContent && root.CSCCContent.platformOf ? root.CSCCContent.platformOf(tab.url) : null;
      if (p) best.platform = p;
    }
    if (!best.url && tab) best.url = tab.url;
    return best;
  }

  async function gather() {
    if (S.busy) return;
    S.busy = true;
    $('score-line').textContent = '페이지를 읽는 중…';
    $('score-line').className = 'line';
    try {
      var packed = await collectFrames();
      var best = pickBest(packed.frames, packed.tab);
      if (!best) {
        renderUnsupported(packed.tab);
        return;
      }
      S.data = best;
      S.primaryKeyword = '';
      S.keywordAuto = true;
      renderAll();
      var kind = best.pageType === 'editor' ? '작성 중' : '발행 화면';
      $('page-type').textContent = (A.PROFILES[best.platform] ? A.PROFILES[best.platform].label : '기타') + ' · ' + kind;
      if (!best.title && !best.body) {
        toast('제목·본문을 찾지 못했습니다. 글 편집 화면을 한 번 클릭한 뒤 다시 읽어 보세요.', 'bad');
      }
    } catch (e) {
      toast('읽는 중 오류: ' + (e && e.message || e), 'bad');
    } finally {
      S.busy = false;
    }
  }

  function renderUnsupported(tab) {
    var host = '';
    try { host = new URL((tab && tab.url) || '').hostname; } catch (e) { host = ''; }
    $('page-line').textContent = host || '지원하지 않는 페이지';
    $('page-type').textContent = '—';
    $('grade').textContent = '지원하지 않는 페이지';
    $('grade').className = 'grade warn';
    $('score-line').textContent = '네이버 블로그 · 티스토리 · 유튜브(스튜디오) 화면에서 열어 주세요.';
    $('detected-line').textContent = '';
    $('issues').innerHTML = '<div class="empty">지원 사이트에서 글을 연 뒤 다시 시도해 주세요.</div>';
    $('cats').innerHTML = '';
    $('ring').style.setProperty('--p', 0);
    $('score-num').innerHTML = '0<small>점</small>';
    renderSuggestions([]);
  }

  /* ---------------- 렌더 ---------------- */

  function currentResult() {
    if (!S.data) return null;
    return A.analyze({
      platform: S.data.platform,
      title: S.data.title,
      body: S.data.body,
      description: S.data.description,
      tags: S.data.tags,
      url: S.data.url,
      primaryKeyword: S.primaryKeyword || undefined
    });
  }

  function gradeClass(score) {
    if (score >= 85) return 'good';
    if (score >= 70) return 'ok';
    if (score >= 50) return 'warn';
    return 'bad';
  }

  function ringColor(score) {
    if (score >= 85) return '#15803d';
    if (score >= 70) return '#65a30d';
    if (score >= 50) return '#b45309';
    return '#be123c';
  }

  function renderAll() {
    if (!S.data) return;
    var res = currentResult();
    S.result = res;
    if (S.keywordAuto && !S.primaryKeyword && res.stats.primaryKeyword) {
      S.primaryKeyword = res.stats.primaryKeyword;
      res = currentResult();
      S.result = res;
    }

    // 점수
    $('score-num').innerHTML = res.score + '<small>점</small>';
    $('ring').style.setProperty('--p', res.score);
    $('ring').style.setProperty('--ring-color', ringColor(res.score));
    $('grade').textContent = res.grade;
    $('grade').className = 'grade ' + gradeClass(res.score);
    var high = res.issues.filter(function (i) { return i.severity === 'high'; }).length;
    var med = res.issues.filter(function (i) { return i.severity === 'medium' || i.severity === 'med'; }).length;
    $('score-line').textContent = '심각 ' + high + ' · 주의 ' + med + ' · 권장 ' +
      (res.issues.length - high - med) + ' / 100점 만점';
    $('score-line').className = 'line';
    $('detected-line').textContent = res.platformLabel + ' 기준 · 제목 ' + res.stats.titleChars +
      '자 · 본문 ' + res.stats.bodyChars.toLocaleString('ko-KR') + '자(공백 포함) · 태그 ' + res.stats.tags + '개';

    // 영역별
    var cats = $('cats');
    cats.innerHTML = '';
    res.categories.forEach(function (c) {
      var ratio = c.max ? c.score / c.max : 1;
      var cls = ratio >= 0.85 ? 'full' : ratio >= 0.5 ? 'half' : 'low';
      var el = document.createElement('div');
      el.className = 'cat ' + cls;
      el.innerHTML = '<span>' + esc(c.label) + '</span>' +
        '<span class="bar"><i style="width:' + Math.max(3, Math.round(ratio * 100)) + '%"></i></span>' +
        '<span class="v">' + c.score + '/' + c.max + '</span>';
      cats.appendChild(el);
    });

    // 키워드
    $('kw-hint').textContent = res.stats.keywordAuto
      ? '자동 추정 · 1,000자당 ' + res.stats.keywordDensity + '회'
      : '1,000자당 ' + res.stats.keywordDensity + '회 · ' + res.stats.keywordCount + '회';
    $('kw-input').value = S.primaryKeyword || '';
    var kws = $('kw-suggest');
    kws.innerHTML = '';
    res.stats.keywords.slice(0, 6).forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'kw';
      b.textContent = k.word + ' ' + k.count;
      b.addEventListener('click', function () {
        S.primaryKeyword = k.word;
        S.keywordAuto = false;
        renderAll();
      });
      kws.appendChild(b);
    });

    // 문제
    var issues = $('issues');
    issues.innerHTML = '';
    $('issue-count').textContent = res.issues.length + '건';
    if (!res.issues.length) {
      issues.innerHTML = '<div class="empty">막힐 곳이 없습니다. 이대로 발행해도 좋습니다.</div>';
    } else {
      var order = { high: 0, medium: 1, med: 1, low: 2 };
      res.issues.slice().sort(function (a, b) { return (order[a.severity] || 2) - (order[b.severity] || 2); })
        .forEach(function (i) {
          var sev = i.severity === 'high' ? '심각' : (i.severity === 'medium' || i.severity === 'med') ? '주의' : '권장';
          var el = document.createElement('div');
          el.className = 'issue ' + (i.severity === 'high' ? 'high' : (i.severity === 'low' ? 'low' : 'med'));
          el.innerHTML = '<span class="sev">' + sev + '</span>' +
            '<span class="msg">' + esc(i.message) + '</span>' +
            (i.fix ? '<span class="fix">→ ' + esc(i.fix) + '</span>' : '');
          issues.appendChild(el);
        });
    }

    renderSuggestions(res.suggestions);
    $('fix-count').textContent = res.suggestions.length;

    // 통계
    var stats = res.stats;
    var grid = [
      ['제목', stats.titleChars + '자'],
      ['본문(공백 포함)', stats.bodyChars.toLocaleString('ko-KR') + '자'],
      ['문단', stats.paragraphs + '개'],
      ['문장', stats.sentences + '개'],
      ['평균 문장', stats.avgSentenceLength + '자'],
      ['키워드(1,000자)', stats.keywordDensity + '회'],
      ['태그', stats.tags + '개'],
      ['링크', stats.links + '개'],
      ['이모지', stats.emoji + '개']
    ];
    $('stat-grid').innerHTML = grid.map(function (g) {
      return '<div class="stat"><div class="k">' + g[0] + '</div><div class="v sm">' + esc(g[1]) + '</div></div>';
    }).join('');

    var cloud = $('word-cloud');
    cloud.innerHTML = '';
    stats.keywords.forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'kw';
      b.textContent = k.word + ' ·' + k.count;
      b.addEventListener('click', function () {
        S.primaryKeyword = k.word;
        S.keywordAuto = false;
        setTab('check');
        renderAll();
      });
      cloud.appendChild(b);
    });
    if (!stats.keywords.length) cloud.innerHTML = '<span class="hint">본문이 짧아 단어를 세지 못했습니다.</span>';

    $('preview-title').textContent = S.data.title || '(제목 없음)';
    $('preview-body').textContent = (S.data.body || '').slice(0, 600) || '(본문 없음)';
    $('preview-tags').textContent = (S.data.tags || []).length
      ? '태그: ' + S.data.tags.map(function (t) { return '#' + t; }).join(' ')
      : '태그 없음';
    $('page-line').textContent = res.platformLabel + ' 화면을 읽었습니다';
  }

  function renderSuggestions(list) {
    var wrap = $('suggestions');
    wrap.innerHTML = '';
    if (!list || !list.length) {
      wrap.innerHTML = '<div class="empty">지금은 제안할 수정 문구가 없습니다.</div>';
      return;
    }
    list.forEach(function (s) {
      var el = document.createElement('div');
      el.className = 'suggest';
      var head = document.createElement('div');
      head.className = 'head';
      var title = document.createElement('b');
      title.textContent = s.label;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn small';
      btn.textContent = '복사';
      btn.addEventListener('click', function () { copyText(s.text); });
      head.appendChild(title);
      head.appendChild(btn);
      var pre = document.createElement('pre');
      pre.textContent = s.text;
      el.appendChild(head);
      el.appendChild(pre);
      wrap.appendChild(el);
    });
  }

  /* ---------------- 클립보드 ---------------- */

  function copyText(text) {
    var done = function (ok) {
      toast(ok ? '복사했습니다.' : '복사하지 못했습니다.', ok ? 'good' : 'bad');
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

  /* ---------------- 이벤트 ---------------- */

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    $('btn-rescan').addEventListener('click', gather);
    $('btn-recheck').addEventListener('click', function () {
      S.primaryKeyword = $('kw-input').value.trim();
      S.keywordAuto = !S.primaryKeyword;
      if (!S.data) { gather(); return; }
      renderAll();
      toast('「' + (S.primaryKeyword || '자동 키워드') + '」 기준으로 다시 점검했습니다.');
    });
    $('kw-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('btn-recheck').click();
    });
    $('btn-copy-body').addEventListener('click', function () {
      if (!S.data) return;
      copyText(A.cleanMarkdown(S.data.body));
    });
    $('btn-copy-tags').addEventListener('click', function () {
      if (!S.data) return;
      var tags = (S.data.tags || []).slice(0, A.PROFILES[S.data.platform] ? A.PROFILES[S.data.platform].tagMax : 15);
      copyText(tags.map(function (t) { return '#' + t; }).join(' '));
    });
    $('btn-all-fix').addEventListener('click', function () {
      if (!S.result) return;
      var lines = ['[' + S.result.platformLabel + ' 점검 결과 ' + S.result.score + '점 · ' + S.result.grade + ']', ''];
      S.result.issues.forEach(function (i) {
        var sev = i.severity === 'high' ? '심각' : (i.severity === 'medium' || i.severity === 'med') ? '주의' : '권장';
        lines.push('· [' + sev + '] ' + i.message + (i.fix ? '\n   → ' + i.fix : ''));
      });
      if (S.result.suggestions.length) {
        lines.push('', '[수정 문구]');
        S.result.suggestions.forEach(function (s) {
          lines.push('· ' + s.label, s.text, '');
        });
      }
      copyText(lines.join('\n'));
    });
  }

  async function init() {
    bind();
    await gather();
  }

  root.__CSCC_POPUP__ = {
    S: S,
    init: init,
    gather: gather,
    renderAll: renderAll,
    renderUnsupported: renderUnsupported,
    currentResult: currentResult,
    collectFrames: collectFrames,
    pickBest: pickBest,
    setTab: setTab
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
