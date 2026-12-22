/*!
 * print.js — 인쇄(PDF) 페이지
 * popup/background 가 chrome.storage.local['ace.printJob'] 에 넣어 둔 HTML 을 iframe 에 넣고
 * 인쇄 대화상자를 연다. 「대상: PDF로 저장」을 고르면 한국어 조판이 그대로 유지된 PDF 가 된다.
 */
(function () {
  'use strict';

  var frame = document.getElementById('doc');
  var empty = document.getElementById('empty');
  var titleLine = document.getElementById('title-line');
  var btn = document.getElementById('btn-print');
  var job = null;

  function doPrint() {
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {
      titleLine.textContent = '인쇄 창을 열지 못했습니다. Ctrl/⌘ + P 를 눌러 주세요.';
    }
  }

  function load() {
    chrome.storage.local.get(['ace.printJob'], function (res) {
      job = res && res['ace.printJob'];
      if (!job || !job.html) {
        empty.hidden = false;
        return;
      }
      titleLine.textContent = job.title || '';
      document.title = job.title || 'AI 대화 출력';
      frame.hidden = false;
      frame.addEventListener('load', function () {
        setTimeout(doPrint, 350);
      }, { once: true });
      frame.srcdoc = job.html;
    });
  }

  btn.addEventListener('click', doPrint);
  load();
})();
