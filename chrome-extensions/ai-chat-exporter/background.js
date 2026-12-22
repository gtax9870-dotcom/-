/*!
 * background.js — 서비스 워커
 *  · 첫 설치 시 기본 상태를 만든다.
 *  · 보관함 개수를 배지(1~99+)로 보여 준다.
 *  · 인쇄(PDF) 페이지를 열고, 남은 인쇄 작업 데이터를 정리한다.
 */
'use strict';

var STATE_KEYS = ['ace.convs', 'ace.folders', 'ace.license', 'ace.settings', 'ace.printJob'];

function ensureDefaults() {
  chrome.storage.local.get(STATE_KEYS, function (res) {
    var patch = {};
    if (!res['ace.convs']) patch['ace.convs'] = {};
    if (!res['ace.folders']) patch['ace.folders'] = [];
    if (!res['ace.settings']) {
      patch['ace.settings'] = {
        includeMeta: true,
        includeTimestamps: false,
        printFontSize: 'normal',
        installedAt: new Date().toISOString()
      };
    }
    if (!res['ace.license']) {
      patch['ace.license'] = { key: '', pro: false, activatedAt: null, source: null };
    }
    if (Object.keys(patch).length) chrome.storage.local.set(patch);
    updateBadge(res['ace.convs'] || patch['ace.convs'] || {});
  });
}

function updateBadge(convs) {
  try {
    var n = convs && typeof convs === 'object' ? Object.keys(convs).length : 0;
    chrome.action.setBadgeBackgroundColor({ color: '#4338CA' });
    chrome.action.setBadgeText({ text: n > 0 ? (n > 99 ? '99+' : String(n)) : '' });
  } catch (e) { /* 배지는 부가 기능이므로 실패해도 무시 */ }
}

function cleanupPrintJobs() {
  chrome.storage.local.get(['ace.printJob'], function (res) {
    var job = res['ace.printJob'];
    if (!job || !job.createdAt) return;
    var age = Date.now() - new Date(job.createdAt).getTime();
    if (age > 10 * 60 * 1000) chrome.storage.local.remove('ace.printJob');
  });
}

chrome.runtime.onInstalled.addListener(function (details) {
  ensureDefaults();
  if (details.reason === 'install') {
    chrome.storage.local.set({ 'ace.settings': {
      includeMeta: true,
      includeTimestamps: false,
      printFontSize: 'normal',
      installedAt: new Date().toISOString()
    } });
  }
});

chrome.runtime.onStartup.addListener(function () {
  ensureDefaults();
  cleanupPrintJobs();
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== 'local') return;
  if (changes['ace.convs']) updateBadge(changes['ace.convs'].newValue || {});
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ACE_OPEN_PRINT') {
    chrome.storage.local.set({ 'ace.printJob': {
      id: 'print-' + Date.now(),
      createdAt: new Date().toISOString(),
      html: msg.html,
      title: msg.title || 'AI 대화 내보내기'
    } }, function () {
      chrome.tabs.create({ url: chrome.runtime.getURL('print.html') });
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg.type === 'ACE_COUNT') {
    chrome.storage.local.get(['ace.convs'], function (res) {
      var convs = res['ace.convs'] || {};
      sendResponse({ ok: true, count: Object.keys(convs).length });
    });
    return true;
  }
});
