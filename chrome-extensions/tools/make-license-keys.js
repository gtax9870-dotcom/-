#!/usr/bin/env node
/**
 * make-license-keys.js — Pro 라이선스 키 발급기
 *
 * 사용 예
 *   node tools/make-license-keys.js 10                 # 무작위 10개
 *   node tools/make-license-keys.js 3 order-2026-0001  # 시드 기반 3개
 *   node tools/make-license-keys.js --verify ACE-....   # 검증
 *
 * 만든 키는 지원하는 확장의 license.js(prefix 만 다름)에서 그대로 검증된다.
 */
'use strict';

const path = require('path');

const EXT = process.argv.includes('--product')
  ? process.argv[process.argv.indexOf('--product') + 1]
  : 'ai-chat-exporter';
const license = require(path.join(__dirname, '..', EXT, 'license.js'));

const args = process.argv.slice(2).filter((a) => a !== '--product' && a !== EXT);

if (args[0] === '--verify') {
  const key = args[1];
  const ok = license.offlineValid(key);
  console.log((ok ? '유효' : '무효') + ' : ' + (license.normalizeKey(key) || key));
  process.exit(ok ? 0 : 1);
}

const count = Math.max(1, parseInt(args[0], 10) || 1);
const seed = args[1] || 'seed';
const rows = [];
for (let i = 0; i < count; i++) {
  const key = license.makeKey(seed + '-' + i + '-' + Math.random().toString(36).slice(2, 8));
  rows.push({ key, valid: license.offlineValid(key) });
}
const bad = rows.filter((r) => !r.valid);
rows.forEach((r) => console.log(r.key + (r.valid ? '' : '  <-- 검증 실패')));
if (bad.length) {
  console.error('\n검증 실패한 키가 있습니다. license.js 를 확인하세요.');
  process.exit(1);
}
console.log('\n' + rows.length + '개 발급 · 모두 오프라인 체크섬 검증 통과 (' + license.CONFIG.productId + ')');
