/*!
 * license.js — 무료/Pro 권한 관리 (라이선스 키 훅)
 *
 * ┌ 구조 ────────────────────────────────────────────────────────────┐
 * │ 1) free  : FREE 에 적힌 한도만 쓸 수 있다.                        │
 * │ 2) pro   : 라이선스 키를 넣으면 전체 기능이 열린다.               │
 * │ 3) 검증  : Gumroad 라이선스 확인 API(POST)에 product_id 와 키를   │
 * │            보내 success === true 일 때만 저장한다. 상품 id 는     │
 * │            [이 상품, 번들] 순서로 확인한다. 실패하면 저장하지 않는다.│
 * └──────────────────────────────────────────────────────────────────┘
 *  키 형식: Gumroad 라이선스 키 6F0E4C97-B72A4E69-A11BF6C4-AF6517E7
 */
(function (root) {
  'use strict';

  var CONFIG = {
    productId: 'ai-chat-exporter',
    prefix: 'ACE',
    // 판매처: Gumroad 라이선스 확인 API
    verifyUrl: 'https://api.gumroad.com/v2/licenses/verify',
    // Gumroad product_id — [AI 대화 내보내기 Pro, 크롬 확장 Pro 번들] 순서로 확인한다.
    gumroadProductIds: ['leEOmuDg9vLwS9mkTLC9qg==', 'fTmYP9jA5duMlqTDHjC51w=='],
    // Gumroad 상품 페이지 (팝업의 「구매 페이지 열기」 링크)
    purchaseUrl: 'https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro',
    bundleUrl: 'https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle',
    storageKey: 'ace.license'
  };

  var FREE = {
    maxFolders: 2,        // 무료: 폴더 2개까지
    searchResults: 5,     // 무료: 검색 결과 5건까지
    formats: ['md-copy']  // 무료: Markdown 복사만
  };

  var PRO_FEATURES = [
    '폴더 무제한',
    '전체 대화 검색',
    'PDF · Word · Markdown · JSON 일괄 내보내기',
    '보관함 일괄 내보내기'
  ];

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O/1/I 제외 32자
  var SALT = CONFIG.prefix + '|v1|';                 // 체크섬 염김 — A 만 반복한 키를 막는다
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

  /** 오프라인 검증: 형식 + 체크섬 */
  function offlineValid(key) {
    var norm = normalizeKey(key);
    if (!norm) return false;
    var body = norm.replace(/-/g, '').slice(CONFIG.prefix.length, CONFIG.prefix.length + 14);
    var check = norm.replace(/-/g, '').slice(CONFIG.prefix.length + 14);
    var expect = checksumChars(body);
    return !!expect && expect === check;
  }

  /** 판매용 키 생성기 — 관리자가 오프라인 키를 만들 때만 쓴다. */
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

  function storageGet() {
    return new Promise(function (resolve) {
      try {
        if (!root.chrome || !root.chrome.storage) return resolve({});
        root.chrome.storage.local.get([CONFIG.storageKey], function (res) {
          resolve((res && res[CONFIG.storageKey]) || {});
        });
      } catch (e) { resolve({}); }
    });
  }

  function storageSet(value) {
    return new Promise(function (resolve) {
      try {
        if (!root.chrome || !root.chrome.storage) return resolve(false);
        var patch = {};
        patch[CONFIG.storageKey] = value;
        root.chrome.storage.local.set(patch, function () { resolve(true); });
      } catch (e) { resolve(false); }
    });
  }

  function getLicense() {
    return storageGet().then(function (lic) {
      return {
        pro: !!lic.pro,
        key: lic.key || '',
        activatedAt: lic.activatedAt || null,
        source: lic.source || null
      };
    });
  }

  function isPro() {
    return getLicense().then(function (l) { return l.pro; });
  }

  function savePro(key, source) {
    return storageSet({ key: key, pro: true, activatedAt: new Date().toISOString(), source: source })
      .then(function () { return { ok: true, message: 'Pro가 활성화되었습니다.' }; });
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
      return {
        ok: false,
        reason: 'network',
        message: '판매 서버에 연결하지 못했습니다. (' + String(err && err.message || err) + ')'
      };
    });
  }

  /**
   * @param {string} key  Gumroad 라이선스 키 (구매 메일·영수증에 표시)
   * @returns {Promise<{ok:boolean, reason?:string, message:string}>}
   */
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
    return storageSet({ key: '', pro: false, activatedAt: null, source: null })
      .then(function () { return { ok: true, message: 'Pro가 해제되었습니다.' }; });
  }

  var API = {
    CONFIG: CONFIG,
    FREE: FREE,
    PRO_FEATURES: PRO_FEATURES,
    normalizeKey: normalizeKey,
    offlineValid: offlineValid,
    makeKey: makeKey,
    maskKey: maskKey,
    getLicense: getLicense,
    isPro: isPro,
    activate: activate,
    deactivate: deactivate
  };

  root.ACELicense = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
