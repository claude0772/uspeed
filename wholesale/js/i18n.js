/* Language switch (English / Simplified Chinese), shared by both sites.
 * The pages are written in English. In Chinese mode this script swaps visible text using the
 * dictionary in window.I18N_ZH (exact strings) and window.I18N_ZH_PATTERNS (strings with numbers).
 * A string with no dictionary entry simply stays in English. */
(function () {
  'use strict';
  var DICT = window.I18N_ZH || {};
  var PATS = window.I18N_ZH_PATTERNS || [];
  var KEY = 'uspeed-lang';
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CANVAS: 1, NOSCRIPT: 1 };
  var lang = 'en';
  try {
    lang = localStorage.getItem(KEY) || '';
  } catch (e) { lang = ''; }
  if (lang !== 'zh' && lang !== 'en') {
    lang = ((navigator.language || '') + '').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
  }
  var saved = new WeakMap();   /* text node -> { en, zh } */

  function lookup(s) {
    var k = s.replace(/\s+/g, ' ').trim();
    if (!k) { return null; }
    if (Object.prototype.hasOwnProperty.call(DICT, k)) { return DICT[k]; }
    for (var i = 0; i < PATS.length; i++) {
      var m = k.match(PATS[i][0]);
      if (m) { return PATS[i][1](m, frag); }
    }
    return null;
  }
  /* translate a fragment if we can, otherwise keep it as written */
  function frag(s) { var z = lookup(s); return z === null ? s : z; }

  function doText(node) {
    var s = node.nodeValue;
    if (!s || !/\S/.test(s)) { return; }
    var rec = saved.get(node);
    if (rec && rec.zh === s) { return; }
    var z = lookup(s);
    if (z === null) { return; }
    var par = node.parentNode;
    /* a form keeps sending the English choice, whatever language is on screen */
    if (par && par.tagName === 'OPTION' && !par.hasAttribute('value')) { par.setAttribute('value', s.trim()); }
    var lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    var out = lead + z + trail;
    saved.set(node, { en: s, zh: out });
    node.nodeValue = out;
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (!v) { continue; }
      var keep = 'data-en-' + a;
      if (el.getAttribute(keep) !== null && el.getAttribute('data-zh-' + a) === v) { continue; }
      var z = lookup(v);
      if (z === null) { continue; }
      el.setAttribute(keep, v);
      el.setAttribute('data-zh-' + a, z);
      el.setAttribute(a, z);
    }
  }
  function skipped(el) {
    for (; el && el.nodeType === 1; el = el.parentNode) {
      if (SKIP[el.tagName] || el.hasAttribute('data-no-i18n')) { return true; }
    }
    return false;
  }
  function walk(root) {
    if (!root) { return; }
    if (root.nodeType === 3) { if (!skipped(root.parentNode)) { doText(root); } return; }
    if (root.nodeType !== 1 || skipped(root)) { return; }
    doAttrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          if (n.hasAttribute('data-no-i18n')) { return NodeFilter.FILTER_REJECT; }
          /* what a visitor typed in a text box is never touched, but its hint text is */
          if (n.tagName === 'TEXTAREA') { doAttrs(n); }
          return SKIP[n.tagName] ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) { doText(n); } else { doAttrs(n); } }
  }
  function restore(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) {
        var rec = saved.get(n);
        if (rec && n.nodeValue === rec.zh) { n.nodeValue = rec.en; }
        saved.delete(n);
      } else {
        for (var i = 0; i < ATTRS.length; i++) {
          var a = ATTRS[i], en = n.getAttribute('data-en-' + a);
          if (en !== null) { n.setAttribute(a, en); n.removeAttribute('data-en-' + a); n.removeAttribute('data-zh-' + a); }
        }
      }
    }
  }
  function paintToggles() {
    var list = document.querySelectorAll('[data-lang-toggle]');
    for (var i = 0; i < list.length; i++) {
      list[i].textContent = lang === 'zh' ? 'English' : '中文';
      list[i].setAttribute('lang', lang === 'zh' ? 'en' : 'zh-CN');
      list[i].setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文');
    }
  }
  function apply() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    if (document.body) {
      if (lang === 'zh') { walk(document.body); } else { restore(document.body); }
    }
    paintToggles();
  }
  function setLang(next) {
    if (next !== 'zh' && next !== 'en') { return; }
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) { /* choice lasts for this visit only */ }
    apply();
    document.dispatchEvent(new CustomEvent('uspeed:lang', { detail: { lang: lang } }));
  }

  var obs = new MutationObserver(function (list) {
    if (lang !== 'zh') { return; }
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') { walk(m.target); }
      else if (m.type === 'attributes') { if (!skipped(m.target)) { doAttrs(m.target); } }
      else { for (var j = 0; j < m.addedNodes.length; j++) { walk(m.addedNodes[j]); } }
    }
  });
  function start() {
    apply();
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-lang-toggle]') : null;
    if (b) { e.preventDefault(); setLang(lang === 'zh' ? 'en' : 'zh'); }
  });
  if (document.body) { start(); } else { document.addEventListener('DOMContentLoaded', start); }
  document.addEventListener('DOMContentLoaded', apply);

  window.USPEED_I18N = {
    lang: function () { return lang; },
    set: setLang,
    /* for text drawn outside the page's HTML, such as chart labels */
    t: function (s) { return lang === 'zh' ? frag(s) : s; }
  };
})();
