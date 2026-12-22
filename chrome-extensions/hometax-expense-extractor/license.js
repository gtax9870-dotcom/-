/*!
 * license.js — 무료/Pro 권한과 월 사용량 관리
 *
 *  free : 월 3회 스캔, 미리보기 20행
 *  pro  : 무제한 스캔·전체 행·일괄 분류
 *  키   : Gumroad 라이선스 키 (예: 6F0E4C97-B72A4E69-A11BF6C4-AF6517E7)
 *         Gumroad 라이선스 확인 API 에 product_id 와 키를 보내 success === true 일 때만 저장한다.
 *         상품 id 는 [이 상품, 번들] 순서로 확인한다.
 */
(function (root) {
  'use strict';

  var CONFIG = {
    productId: 'hometax-expense-extractor',
    prefix: 'HXE',
    // 판매처: Gumroad 라이선스 확인 API
    verifyUrl: 'https://api.gumroad.com/v2/licenses/verify',
    // Gumroad product_id — [경비 내역 추출 Pro, 크롬 확장 Pro 번들] 순서로 확인한다.
    gumroadProductIds: ['NyS2h_tjKwyfBPn9vh6Abw==', 'fTmYP9jA5duMlqTDHjC51w=='],
    // Gumroad 상품 페이지 (팝업의 「구매 페이지 열기」 링크)
    purchaseUrl: 'https://gtaxplorer.gumroad.com/l/hometax-expense-extractor-pro',
    bundleUrl: 'https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle',
    storageKey: 'hxe.license',
    usageKey: 'hxe.usage'
  };

  var FREE = {
    scansPerMonth: 3,
    previewRows: 20,
    formats: ['csv-preview']
  };

  var PRO_FEATURES = [
    '월 스캔 횟수 무제한',
    '전체 행 미리보기·일괄 분류',
    '명세 CSV · 요약 CSV · 리포트',
    '엑셀 붙여넣기(TSV)'
  ];

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var SALT = CONFIG.prefix + '|v1|';
  // Gumroad 라이선스 키: 8자 4묶음(예: 6F0E4C97-B72A4E69-A11BF6C4-AF6517E7)
  var GUMROAD_RE = /^[A-Za-z0-9]{8}(?:-[A-Za-z0-9]{8}){3}$/;
  var GUMROAD_LOOSE_RE = /^[A-Za-z0-9][A-Za-z0-9-]{14,62}[A-Za-z0-9]$/;

  function normalizeKey(input) {
    var raw = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.indexOf(CONFIG.prefix) === 0) raw = raw.slice(CONFIG.prefix.length);
    if (raw.length !== 16) return null;
    return CONFIG.prefix + '-' + raw.match(/.{4}/g).join('-');
  }

  function checksumChars(body) {
    var a = 0, b = 0;
    var s = SALT + body;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var c = ALPHABET.indexOf(ch);
      if (c < 0) c = ch.charCodeAt(0) % 32;
      a += (i + 1) * c;
      b += (i + 1) * (i + 1) * c;
    }
    return ALPHABET.charAt(a % 32) + ALPHABET.charAt(b % 32);
  }

  function offlineValid(key) {
    var norm = normalizeKey(key);
    if (!norm) return false;
    var flat = norm.replace(/-/g, '');
    var body = flat.slice(CONFIG.prefix.length, CONFIG.prefix.length + 14);
    var check = flat.slice(CONFIG.prefix.length + 14);
    var expect = checksumChars(body);
    return !!expect && expect === check;
  }

  function makeKey(seed) {
    var body = '';
    var s = String(seed || Date.now());
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    while (body.length < 14) {
      h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
      body += ALPHABET.charAt(h % 32);
    }
    return normalizeKey(body + checksumChars(body));
  }

  function maskKey(key) {
    var raw = String(key == null ? '' : key).trim();
    var norm = normalizeKey(raw);
    if (!norm) {
      // Gumroad 키는 앞 4자·뒤 4자만 보인다.
      var flat = raw.replace(/[^A-Za-z0-9]/g, '');
      if (flat.length <= 8) return '****';
      return flat.slice(0, 4) + '-****-****-' + flat.slice(-4);
    }
    return norm.replace(/-/g, '').replace(/^(.{3})(.{5})(.{5})(.*)$/, '$1-$2-****-$4');
  }

  function get(keys) {
    return new Promise(function (resolve) {
      try {
        if (!root.chrome || !root.chrome.storage) return resolve({});
        root.chrome.storage.local.get(keys, function (res) { resolve(res || {}); });
      } catch (e) { resolve({}); }
    });
  }

  function set(obj) {
    return new Promise(function (resolve) {
      try {
        if (!root.chrome || !root.chrome.storage) return resolve(false);
        root.chrome.storage.local.set(obj, function () { resolve(true); });
      } catch (e) { resolve(false); }
    });
  }

  function currentMonth() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }

  function getLicense() {
    return get([CONFIG.storageKey]).then(function (res) {
      var lic = res[CONFIG.storageKey] || {};
      return { pro: !!lic.pro, key: lic.key || '', activatedAt: lic.activatedAt || null, source: lic.source || null };
    });
  }

  function isPro() {
    return getLicense().then(function (l) { return l.pro; });
  }

  function getUsage() {
    return get([CONFIG.usageKey]).then(function (res) {
      var u = res[CONFIG.usageKey] || {};
      var month = currentMonth();
      if (u.month !== month) return { month: month, scans: 0 };
      return { month: month, scans: u.scans || 0 };
    });
  }

  function canScan() {
    return Promise.all([isPro(), getUsage()]).then(function (r) {
      var pro = r[0], usage = r[1];
      if (pro) return { ok: true, pro: true, remaining: Infinity, used: usage.scans, month: usage.month };
      var remaining = Math.max(0, FREE.scansPerMonth - usage.scans);
      return { ok: remaining > 0, pro: false, remaining: remaining, used: usage.scans, month: usage.month };
    });
  }

  function recordScan() {
    return getUsage().then(function (usage) {
      var next = {};
      next[CONFIG.usageKey] = { month: usage.month, scans: (usage.scans || 0) + 1 };
      return set(next).then(function () { return next[CONFIG.usageKey]; });
    });
  }

  function resetUsage() {
    var next = {};
    next[CONFIG.usageKey] = { month: currentMonth(), scans: 0 };
    return set(next).then(function () { return next[CONFIG.usageKey]; });
  }

  function savePro(key, source) {
    var patch = {};
    patch[CONFIG.storageKey] = { key: key, pro: true, activatedAt: new Date().toISOString(), source: source };
    return set(patch).then(function () { return { ok: true, message: 'Pro가 활성화되었습니다.' }; });
  }

  /**
   * Gumroad 라이선스 확인.
   * CONFIG.gumroadProductIds 를 차례대로 확인해 이 상품 또는 번들 상품의 키면 Pro를 연다.
   * (POST https://api.gumroad.com/v2/licenses/verify — 그 상품의 키가 아니면 404)
   */
  function verifyGumroad(key) {
    var ids = (CONFIG.gumroadProductIds || []).filter(Boolean);
    if (!CONFIG.verifyUrl || !ids.length || typeof fetch !== 'function') {
      return Promise.resolve({ ok: false, reason: 'server', message: '판매 서버에 연결할 수 없습니다.' });
    }
    var i = 0;
    function attempt() {
      if (i >= ids.length) {
        return Promise.resolve({ ok: false, reason: 'server', message: '판매처에서 유효하지 않은 키로 확인되었습니다. 구매 메일의 라이선스 키를 다시 확인해 주세요.' });
      }
      var body = new URLSearchParams();
      body.set('product_id', ids[i++]);
      body.set('license_key', key);
      body.set('increment_uses_count', 'false');
      return fetch(CONFIG.verifyUrl, { method: 'POST', body: body }).then(function (res) {
        if (res.status === 404) return attempt();
        return res.json().then(function (data) {
          if (!data || data.success !== true) {
            return { ok: false, reason: 'server', message: '판매처에서 유효하지 않은 키로 확인되었습니다. 구매 메일의 라이선스 키를 다시 확인해 주세요.' };
          }
          var p = data.purchase || {};
          if (p.refunded || p.disputed) {
            return { ok: false, reason: 'refunded', message: '환불 또는 분쟁이 접수된 구매의 키입니다.' };
          }
          return savePro(key, 'gumroad');
        });
      });
    }
    return attempt().catch(function (err) {
      return { ok: false, reason: 'network', message: '판매 서버에 연결하지 못했습니다. (' + String(err && err.message || err) + ')' };
    });
  }

  function activate(key) {
    var raw = String(key == null ? '' : key).trim();
    if (!raw) {
      return Promise.resolve({ ok: false, reason: 'format', message: '라이선스 키를 입력해 주세요.' });
    }
    var norm = normalizeKey(raw);
    if (norm) {
      if (!offlineValid(norm)) {
        return Promise.resolve({ ok: false, reason: 'checksum', message: '등록되지 않은 키입니다. 구매 메일의 라이선스 키를 다시 확인해 주세요.' });
      }
      return Promise.resolve({ ok: false, reason: 'retired', message: '이 키는 더 이상 사용할 수 없습니다. Gumroad 구매 메일의 라이선스 키를 입력해 주세요.' });
    }
    if (!GUMROAD_RE.test(raw) && !GUMROAD_LOOSE_RE.test(raw)) {
      return Promise.resolve({ ok: false, reason: 'format', message: '키 형식이 맞지 않습니다. Gumroad 구매 메일의 라이선스 키를 붙여넣어 주세요.' });
    }
    return verifyGumroad(raw);
  }

  function deactivate() {
    return set({ [CONFIG.storageKey]: { key: '', pro: false, activatedAt: null, source: null } })
      .then(function () { return { ok: true, message: 'Pro가 해제되었습니다.' }; });
  }

  var API = {
    CONFIG: CONFIG,
    FREE: FREE,
    PRO_FEATURES: PRO_FEATURES,
    currentMonth: currentMonth,
    normalizeKey: normalizeKey,
    offlineValid: offlineValid,
    makeKey: makeKey,
    maskKey: maskKey,
    getLicense: getLicense,
    isPro: isPro,
    getUsage: getUsage,
    canScan: canScan,
    recordScan: recordScan,
    resetUsage: resetUsage,
    activate: activate,
    deactivate: deactivate
  };

  root.HXEELicense = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
