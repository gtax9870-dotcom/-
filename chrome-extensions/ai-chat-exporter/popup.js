/*!
 * popup.js — AI 대화 내보내기 팝업
 * 저장·폴더·검색·내보내기·라이선스를 한 화면에서 처리한다.
 */
(function (root) {
  'use strict';

  var L = root.ACELicense;
  var X = root.ACEExport;

  var SUPPORTED = {
    chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', grok: 'Grok'
  };

  var S = {
    convs: {},
    folders: [],
    license: { key: '', pro: false },
    settings: {},
    sel: new Set(),
    tab: 'current',
    folder: 'all',
    current: null,
    tabId: null,
    pageUrl: '',
    searchQuery: ''
  };

  function $(id) { return document.getElementById(id); }

  function uid(prefix) {
    return (prefix || 'c') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------------- 저장소 ---------------- */

  function storageGet(keys) {
    return new Promise(function (resolve) {
      chrome.storage.local.get(keys, function (res) { resolve(res || {}); });
    });
  }

  function storageSet(obj) {
    return new Promise(function (resolve) {
      chrome.storage.local.set(obj, function () { resolve(true); });
    });
  }

  function persistConvs() {
    var patch = {};
    patch['ace.convs'] = S.convs;
    return storageSet(patch);
  }

  function persistFolders() {
    var patch = {};
    patch['ace.folders'] = S.folders;
    return storageSet(patch);
  }

  /* ---------------- UI 유틸 ---------------- */

  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 2600);
  }

  function fmtDate(iso) {
    return X.formatDate(iso);
  }

  function num(n) {
    return (n || 0).toLocaleString('ko-KR');
  }

  function esc(s) {
    return X.escapeHtml(s == null ? '' : s);
  }

  function setTab(name) {
    S.tab = name;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.panel'), function (p) {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
    if (name === 'library') renderLibrary();
    if (name === 'search') renderSearch();
    if (name === 'pro') renderPro();
  }

  function folderName(id) {
    for (var i = 0; i < S.folders.length; i++) if (S.folders[i].id === id) return S.folders[i].name;
    return null;
  }

  /* ---------------- 페이지에서 대화 읽기 ---------------- */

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
          if (chrome.runtime.lastError) return resolve({ ok: false, error: chrome.runtime.lastError.message });
          resolve(res || { ok: false, error: 'no response' });
        });
      } catch (e) {
        resolve({ ok: false, error: String(e && e.message || e) });
      }
    });
  }

  function injectContent(tabId) {
    return new Promise(function (resolve) {
      if (!chrome.scripting || !chrome.scripting.executeScript) return resolve(false);
      chrome.scripting.executeScript({ target: { tabId: tabId }, files: ['content.js'] }, function () {
        resolve(!chrome.runtime.lastError);
      });
    });
  }

  async function requestExtract(loadAll) {
    if (S.tabId == null) return { ok: false, error: '탭을 찾지 못했습니다.' };
    var type = loadAll ? 'ACE_EXTRACT_ALL' : 'ACE_EXTRACT';
    var res = await sendToTab(S.tabId, { type: type, maxRounds: 24, delay: 420 });
    if (res && res.ok) return res;
    // 선언된 content script 가 없던 페이지(예: 사이트 개편)면 직접 주입해 한 번 더 시도
    var injected = await injectContent(S.tabId);
    if (!injected) return res || { ok: false, error: '이 페이지에서는 실행할 수 없습니다.' };
    return await sendToTab(S.tabId, { type: type, maxRounds: 24, delay: 420 });
  }

  async function loadCurrent() {
    var tab = await queryActiveTab();
    if (!tab) return;
    S.tabId = tab.id;
    S.pageUrl = tab.url || '';
    var host = '';
    try { host = new URL(S.pageUrl || '').hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    var label = SUPPORTED[(root.ACEContent && root.ACEContent.platformForUrl(S.pageUrl) || {}).id] || null;
    $('page-line').textContent = label ? label + ' 대화를 읽을 수 있습니다' : (host || '지원하지 않는 페이지');
    $('cur-url').textContent = host || '';
    setCurrentBusy('대화를 읽는 중…');
    var res = await requestExtract(false);
    if (!res || !res.ok || !res.conv) {
      S.current = null;
      renderCurrent('unsupported', res && res.error);
      return;
    }
    S.current = res.conv;
    renderCurrent();
  }

  function setCurrentBusy(text) {
    $('cur-title').textContent = text;
    $('cur-count').textContent = '—';
    $('btn-save').disabled = true;
    $('btn-save-all').disabled = true;
    $('btn-copy-md').disabled = true;
    $('btn-export-now').disabled = true;
  }

  function renderCurrent(kind, detail) {
    var c = S.current;
    if (!c) {
      $('cur-platform').textContent = '지원하지 않는 페이지';
      $('cur-platform').className = 'chip gray';
      $('cur-title').textContent = 'AI 대화 페이지를 먼저 열어 주세요';
      $('cur-count').textContent = '—';
      $('cur-hint').className = 'hint warn';
      $('cur-hint').textContent = 'ChatGPT · Claude · Gemini · Grok 대화 화면에서 다시 열어 주세요.' +
        (detail ? ' (' + detail + ')' : '');
      ['btn-save', 'btn-save-all', 'btn-copy-md', 'btn-export-now'].forEach(function (id) { $(id).disabled = true; });
      return;
    }
    $('cur-platform').textContent = c.platformLabel || c.platform;
    $('cur-platform').className = 'chip';
    $('cur-title').textContent = c.title || '(제목 없음)';
    $('cur-count').textContent = num(c.messageCount) + '개 메시지 · ' + num(c.charCount) + '자';
    $('cur-hint').className = 'hint';
    $('cur-hint').innerHTML = c.messageCount
      ? '지금 화면에 있는 대화를 읽었습니다. 내용이 비어 있으면 페이지를 한 번 스크롤한 뒤 다시 열어 주세요.'
      : '메시지를 찾지 못했습니다. 대화 화면이 완전히 열린 뒤 다시 시도해 주세요.';
    ['btn-save', 'btn-save-all', 'btn-copy-md', 'btn-export-now'].forEach(function (id) {
      $(id).disabled = !c.messageCount;
    });
    $('btn-export-now').classList.toggle('lock', !S.license.pro);
  }

  /* ---------------- 저장 ---------------- */

  function saveConv(conv, folderId) {
    var id = uid('conv');
    var saved = {
      id: id,
      platform: conv.platform,
      platformLabel: conv.platformLabel,
      title: conv.title,
      url: conv.url,
      savedAt: new Date().toISOString(),
      folderId: folderId || null,
      messages: (conv.messages || []).map(function (m) {
        return { role: m.role, text: m.text };
      }),
      charCount: conv.messages.reduce(function (a, m) { return a + m.text.length; }, 0)
    };
    S.convs[id] = saved;
    return persistConvs().then(function () {
      renderAll();
      return saved;
    });
  }

  async function onSaveCurrent(loadAll) {
    if (!S.current || !S.current.messageCount) return;
    var btn = loadAll ? $('btn-save-all') : $('btn-save');
    btn.disabled = true;
    btn.textContent = loadAll ? '불러오는 중…' : '저장 중…';
    try {
      var conv = S.current;
      if (loadAll) {
        var res = await requestExtract(true);
        if (res && res.ok && res.conv) conv = res.conv;
        S.current = conv;
      }
      var folderId = $('cur-folder').value || null;
      var saved = await saveConv(conv, folderId);
      renderCurrent();
      toast('「' + saved.title + '」 ' + num(saved.messages.length) + '개 메시지를 저장했습니다.', 'good');
    } catch (e) {
      toast('저장하지 못했습니다: ' + (e && e.message || e), 'bad');
    } finally {
      btn.disabled = false;
      btn.textContent = loadAll ? '끝까지 불러와 저장' : '현재 대화 저장';
    }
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
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 60000);
  }

  var MAX_PRINT_BYTES = 6200000; // 확장 저장소에 넣을 수 있는 안전 한도(약 6MB)

  function openPrint(list) {
    var docTitle = list.length === 1 ? X.slugify(list[0].title) : 'AI_대화_' + X.stamp();
    var html = X.toPrintHtml(list, { docTitle: docTitle });
    if (html.length > MAX_PRINT_BYTES) {
      toast('한 번에 인쇄하기에 분량이 너무 큽니다. 대화를 나눠서 내보내 주세요.', 'bad');
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage({
          type: 'ACE_OPEN_PRINT',
          html: html,
          title: docTitle + '.pdf'
        }, function (res) {
          if (chrome.runtime.lastError || !res || !res.ok) {
            storageSet({ 'ace.printJob': {
              id: 'print-' + Date.now(),
              createdAt: new Date().toISOString(),
              html: html,
              title: docTitle + '.pdf'
            } }).then(function () {
              chrome.tabs.create({ url: chrome.runtime.getURL('print.html') });
              resolve(true);
            });
            return;
          }
          resolve(true);
        });
      } catch (e) {
        resolve(false);
      }
    });
  }

  function requirePro(label) {
    if (S.license.pro) return true;
    toast('「' + label + '」은(는) Pro 기능입니다. Pro 탭에서 라이선스 키를 등록해 주세요.', 'bad');
    setTab('pro');
    return false;
  }

  async function exportList(list, format) {
    if (!list.length) {
      toast('내보낼 대화를 먼저 선택해 주세요.', 'bad');
      return;
    }
    var label = { pdf: 'PDF', doc: 'Word', md: 'Markdown', json: 'JSON' }[format] || format;
    if (!requirePro(label + ' 내보내기')) return;
    var base = list.length === 1
      ? X.slugify(list[0].title)
      : (S.folder === 'all' ? 'AI_대화' : X.slugify(folderName(S.folder) || 'AI_대화')) + '_' + X.stamp();

    if (format === 'pdf') {
      await openPrint(list);
      toast('인쇄 창에서 「PDF로 저장」을 선택하세요.', 'good');
      return;
    }
    if (format === 'doc') {
      download(base + '.doc', 'application/msword', X.toWordHtml(list));
    } else if (format === 'md') {
      download(base + '.md', 'text/markdown', X.toMarkdown(list));
    } else if (format === 'json') {
      download(base + '.json', 'application/json', X.toJSON(list));
    }
    toast(label + ' 파일을 내려받았습니다.', 'good');
  }

  function copyText(text) {
    return new Promise(function (resolve) {
      var done = function (ok) {
        if (ok) return resolve(true);
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok2 = false;
        try { ok2 = document.execCommand('copy'); } catch (e) { ok2 = false; }
        document.body.removeChild(ta);
        resolve(ok2);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  }

  async function onCopyCurrent() {
    if (!S.current) return;
    var ok = await copyText(X.toMarkdown(S.current));
    toast(ok ? 'Markdown을 클립보드에 복사했습니다.' : '복사하지 못했습니다.', ok ? 'good' : 'bad');
  }

  /* ---------------- 폴더 ---------------- */

  function maxFolders() {
    return S.license.pro ? Infinity : L.FREE.maxFolders;
  }

  async function addFolder(name) {
    name = String(name || '').trim();
    if (!name) { toast('폴더 이름을 입력해 주세요.', 'bad'); return null; }
    if (S.folders.length >= maxFolders()) {
      if (!S.license.pro) {
        requirePro('폴더 무제한');
        return null;
      }
      toast('폴더를 더 만들 수 없습니다.', 'bad');
      return null;
    }
    if (S.folders.some(function (f) { return f.name === name; })) {
      toast('같은 이름의 폴더가 이미 있습니다.', 'bad');
      return null;
    }
    var folder = { id: uid('f'), name: name, createdAt: new Date().toISOString() };
    S.folders.push(folder);
    await persistFolders();
    renderAll();
    toast('폴더 「' + name + '」을(를) 만들었습니다.', 'good');
    return folder;
  }

  async function removeFolder(id) {
    S.folders = S.folders.filter(function (f) { return f.id !== id; });
    Object.keys(S.convs).forEach(function (k) {
      if (S.convs[k].folderId === id) S.convs[k].folderId = null;
    });
    if (S.folder === id) S.folder = 'all';
    await Promise.all([persistFolders(), persistConvs()]);
    renderAll();
    toast('폴더를 삭제했습니다. 대화는 보관함에 그대로 남습니다.');
  }

  async function assignFolder(convId, folderId) {
    if (!S.convs[convId]) return;
    S.convs[convId].folderId = folderId || null;
    await persistConvs();
    renderLibrary();
    renderSearch();
  }

  /* ---------------- 렌더 ---------------- */

  function renderFolders() {
    var wrap = $('folder-chips');
    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'fchip' + (S.folder === 'all' ? ' active' : '');
    all.innerHTML = '전체 <span class="tiny">' + Object.keys(S.convs).length + '</span>';
    all.addEventListener('click', function () { S.folder = 'all'; renderLibrary(); });
    wrap.innerHTML = '';
    wrap.appendChild(all);
    S.folders.forEach(function (f) {
      var n = Object.keys(S.convs).filter(function (k) { return S.convs[k].folderId === f.id; }).length;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fchip' + (S.folder === f.id ? ' active' : '');
      b.innerHTML = esc(f.name) + ' <span class="tiny">' + n + '</span>';
      b.addEventListener('click', function () { S.folder = f.id; renderLibrary(); });
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'x';
      x.textContent = '✕';
      x.title = '폴더 삭제';
      x.addEventListener('click', function (ev) {
        ev.stopPropagation();
        removeFolder(f.id);
      });
      b.appendChild(x);
      wrap.appendChild(b);
    });
    var limit = maxFolders();
    $('folder-limit').textContent = S.folders.length + ' / ' + (limit === Infinity ? '∞' : limit);
  }

  function convList() {
    var list = Object.keys(S.convs).map(function (k) { return S.convs[k]; });
    if (S.folder !== 'all') list = list.filter(function (c) { return c.folderId === S.folder; });
    return list.sort(function (a, b) {
      return String(b.savedAt).localeCompare(String(a.savedAt));
    });
  }

  function itemEl(conv, opts) {
    opts = opts || {};
    var li = document.createElement('li');
    li.className = 'item';

    if (opts.selectable) {
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = S.sel.has(conv.id);
      cb.addEventListener('change', function () {
        if (cb.checked) S.sel.add(conv.id); else S.sel.delete(conv.id);
        $('sel-count').textContent = S.sel.size + '개 선택';
      });
      li.appendChild(cb);
    }

    var meta = document.createElement('div');
    meta.className = 'meta';
    var title = document.createElement('div');
    title.className = 'title';
    title.textContent = conv.title || '(제목 없음)';
    title.title = conv.title || '';
    var sub = document.createElement('div');
    sub.className = 'sub';
    var parts = [conv.platformLabel || conv.platform, fmtDate(conv.savedAt), (conv.messages || []).length + '개'];
    var fname = folderName(conv.folderId);
    if (fname) parts.push('📁 ' + fname);
    sub.textContent = parts.join(' · ');
    meta.appendChild(title);
    meta.appendChild(sub);
    li.appendChild(meta);

    var ops = document.createElement('div');
    ops.className = 'ops';

    if (opts.folderPicker) {
      var sel = document.createElement('select');
      sel.style.width = 'auto';
      sel.style.fontSize = '11px';
      sel.style.padding = '2px 4px';
      sel.title = '폴더 지정';
      var opt0 = document.createElement('option');
      opt0.value = '';
      opt0.textContent = '폴더 없음';
      sel.appendChild(opt0);
      S.folders.forEach(function (f) {
        var o = document.createElement('option');
        o.value = f.id;
        o.textContent = f.name;
        sel.appendChild(o);
      });
      sel.value = conv.folderId || '';
      sel.addEventListener('change', function () { assignFolder(conv.id, sel.value); });
      ops.appendChild(sel);
    }

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'icon-btn';
    copyBtn.title = 'Markdown 복사';
    copyBtn.textContent = '⧉';
    copyBtn.addEventListener('click', async function () {
      var ok = await copyText(X.toMarkdown(conv));
      toast(ok ? 'Markdown을 복사했습니다.' : '복사하지 못했습니다.', ok ? 'good' : 'bad');
    });
    ops.appendChild(copyBtn);

    if (opts.deletable) {
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn';
      del.title = '삭제';
      del.textContent = '✕';
      del.addEventListener('click', function () { deleteConvs([conv.id]); });
      ops.appendChild(del);
    }
    li.appendChild(ops);
    return li;
  }

  function renderLibrary() {
    renderFolders();
    var list = convList();
    var ul = $('conv-list');
    ul.innerHTML = '';
    if (!list.length) {
      var d = document.createElement('div');
      d.className = 'empty';
      d.textContent = S.folder === 'all'
        ? '아직 저장한 대화가 없습니다. 「현재 대화」 탭에서 저장해 보세요.'
        : '이 폴더에 담긴 대화가 없습니다.';
      ul.appendChild(d);
    } else {
      list.forEach(function (c) {
        ul.appendChild(itemEl(c, { selectable: true, folderPicker: true, deletable: true }));
      });
    }
    $('lib-count').textContent = Object.keys(S.convs).length;
    $('sel-count').textContent = S.sel.size + '개 선택';
    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (b) {
      b.classList.toggle('lock', !S.license.pro);
    });
  }

  function renderFolderSelect() {
    var sel = $('cur-folder');
    var prev = sel.value;
    sel.innerHTML = '';
    var opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = '폴더 없음';
    sel.appendChild(opt0);
    S.folders.forEach(function (f) {
      var o = document.createElement('option');
      o.value = f.id;
      o.textContent = f.name;
      sel.appendChild(o);
    });
    if (S.folder !== 'all' && S.folders.some(function (f) { return f.id === S.folder; })) sel.value = S.folder;
    else if (prev) sel.value = prev;
  }

  function searchConvs(query) {
    var q = String(query || '').trim().toLowerCase();
    var all = Object.keys(S.convs).map(function (k) { return S.convs[k]; })
      .sort(function (a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
    if (!q) return { hits: all, total: all.length, truncated: false };
    var hits = all.filter(function (c) {
      if ((c.title || '').toLowerCase().indexOf(q) !== -1) return true;
      return (c.messages || []).some(function (m) {
        return (m.text || '').toLowerCase().indexOf(q) !== -1;
      });
    });
    var limited = S.license.pro ? hits : hits.slice(0, L.FREE.searchResults);
    return { hits: limited, total: hits.length, truncated: limited.length < hits.length };
  }

  function renderSearch() {
    var q = $('search-input').value || '';
    S.searchQuery = q;
    var res = searchConvs(q);
    var ul = $('search-list');
    ul.innerHTML = '';
    if (!res.hits.length) {
      var d = document.createElement('div');
      d.className = 'empty';
      d.textContent = Object.keys(S.convs).length ? '검색 결과가 없습니다.' : '저장된 대화가 없습니다.';
      ul.appendChild(d);
    } else {
      res.hits.forEach(function (c) { ul.appendChild(itemEl(c, {})); });
    }
    $('search-count').textContent = '저장된 대화 ' + Object.keys(S.convs).length + '건 · 결과 ' + res.total + '건';
    $('search-limit').textContent = S.license.pro ? 'Pro · 전체 검색' : '무료 ' + L.FREE.searchResults + '건';
    $('search-limit').className = 'chip' + (S.license.pro ? ' good' : ' gray');
    if (res.truncated) {
      $('search-limit').title = '무료 버전은 최근 ' + L.FREE.searchResults + '건까지만 표시합니다.';
    }
  }

  function renderPro() {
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
    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (b) {
      b.classList.toggle('lock', !S.license.pro);
    });
    $('btn-export-now').classList.toggle('lock', !S.license.pro);
  }

  function renderAll() {
    renderFolderSelect();
    renderLibrary();
    renderSearch();
    renderPro();
    renderCurrent();
  }

  async function deleteConvs(ids) {
    ids.forEach(function (id) { delete S.convs[id]; S.sel.delete(id); });
    await persistConvs();
    renderAll();
    toast('대화 ' + ids.length + '건을 삭제했습니다.');
  }

  /* ---------------- 라이선스 ---------------- */

  async function onActivate() {
    var key = $('license-input').value;
    var res = await L.activate(key);
    if (!res.ok) { toast(res.message, 'bad'); return; }
    S.license = await L.getLicense();
    $('license-input').value = '';
    renderAll();
    toast(res.message, 'good');
  }

  async function onDeactivate() {
    await L.deactivate();
    S.license = await L.getLicense();
    renderAll();
    toast('Pro를 해제했습니다. 무료 한도가 적용됩니다.');
  }

  /* ---------------- 이벤트 ---------------- */

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    $('btn-save').addEventListener('click', function () { onSaveCurrent(false); });
    $('btn-save-all').addEventListener('click', function () { onSaveCurrent(true); });
    $('btn-copy-md').addEventListener('click', onCopyCurrent);
    $('btn-export-now').addEventListener('click', function () {
      if (!S.current) return;
      exportList([S.current], 'pdf');
    });
    $('btn-add-folder').addEventListener('click', async function () {
      var f = await addFolder($('new-folder').value);
      if (f) $('new-folder').value = '';
    });
    $('new-folder').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('btn-add-folder').click();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (b) {
      b.addEventListener('click', function () {
        var ids = Array.from(S.sel);
        var list = ids.length
          ? ids.map(function (id) { return S.convs[id]; }).filter(Boolean)
          : convList();
        exportList(list, b.getAttribute('data-export'));
      });
    });
    $('btn-select-all').addEventListener('click', function () {
      var list = convList();
      var allSelected = list.every(function (c) { return S.sel.has(c.id); });
      list.forEach(function (c) { if (allSelected) S.sel.delete(c.id); else S.sel.add(c.id); });
      renderLibrary();
    });
    $('btn-del-selected').addEventListener('click', function () {
      if (!S.sel.size) { toast('삭제할 대화를 선택해 주세요.', 'bad'); return; }
      deleteConvs(Array.from(S.sel));
    });
    $('search-input').addEventListener('input', renderSearch);
    $('btn-activate').addEventListener('click', onActivate);
    $('btn-deactivate').addEventListener('click', onDeactivate);
    $('license-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') onActivate();
    });
  }

  async function init() {
    bind();
    var st = await storageGet(['ace.convs', 'ace.folders', 'ace.license', 'ace.settings']);
    S.convs = st['ace.convs'] || {};
    S.folders = st['ace.folders'] || [];
    S.license = await L.getLicense();
    S.settings = st['ace.settings'] || {};
    renderAll();
    await loadCurrent();
  }

  root.__ACE_POPUP__ = {
    S: S,
    init: init,
    saveConv: saveConv,
    addFolder: addFolder,
    removeFolder: removeFolder,
    assignFolder: assignFolder,
    searchConvs: searchConvs,
    exportList: exportList,
    openPrint: openPrint,
    requirePro: requirePro,
    renderAll: renderAll,
    setTab: setTab
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
