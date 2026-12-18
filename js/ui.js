/* Shared UI helpers. All dynamic text goes in through textContent or WK.esc(). */
(function () {
  'use strict';
  var UI = {};
  UI.$ = function (s, r) { return (r || document).querySelector(s); };
  UI.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  UI.money = function (n) { return 'R' + Math.round(n || 0).toLocaleString('en-ZA').replace(/,/g, ' '); };
  UI.fmtDate = function (iso) {
    if (!iso) return '';
    var d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    return d.toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };
  UI.fmtDateTime = function (iso) { var d = new Date(iso); return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' }); };

  /* Build an element: UI.h('div', {class:'x', text:'hi'}, [children]) */
  UI.h = function (tag, attrs, kids) {
    var e = document.createElement(tag);
    attrs = attrs || {};
    for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c == null) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  };

  UI.toast = function (msg) {
    var t = UI.h('div', { class: 'toast', role: 'status', text: msg });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  };

  UI.modal = function (content, opts) {
    opts = opts || {};
    var last = document.activeElement;
    var close = UI.h('button', { class: 'modal-close', 'aria-label': 'Close', text: '×' });
    var card = UI.h('div', { class: 'modal-card', role: 'dialog', 'aria-modal': 'true' }, [close].concat(content));
    var m = UI.h('div', { class: 'modal' }, [card]);
    function done() { m.remove(); document.removeEventListener('keydown', key); if (last && last.focus) last.focus(); if (opts.onClose) opts.onClose(); }
    function key(e) { if (e.key === 'Escape') done(); }
    close.addEventListener('click', done);
    m.addEventListener('click', function (e) { if (e.target === m) done(); });
    document.addEventListener('keydown', key);
    document.body.appendChild(m);
    close.focus();
    return { close: done, el: card };
  };

  UI.lightbox = function (list, start) {
    var i = start || 0, last = document.activeElement;
    var img = UI.h('img', { alt: '' });
    var count = UI.h('div', { class: 'lb-count' });
    function show() { img.src = list[i].src; img.alt = list[i].alt || ''; count.textContent = (i + 1) + ' / ' + list.length; }
    function go(n) { i = (i + n + list.length) % list.length; show(); }
    var box = UI.h('div', { class: 'modal lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo viewer' }, [
      img,
      UI.h('button', { class: 'lb-btn lb-prev', 'aria-label': 'Previous photo', text: '‹', onclick: function (e) { e.stopPropagation(); go(-1); } }),
      UI.h('button', { class: 'lb-btn lb-next', 'aria-label': 'Next photo', text: '›', onclick: function (e) { e.stopPropagation(); go(1); } }),
      UI.h('button', { class: 'lb-close', 'aria-label': 'Close', text: '×', onclick: done }),
      count
    ]);
    function done() { box.remove(); document.removeEventListener('keydown', key); if (last && last.focus) last.focus(); }
    function key(e) { if (e.key === 'Escape') done(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }
    box.addEventListener('click', function (e) { if (e.target === box) done(); });
    var sx = null;
    box.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); sx = null; });
    document.addEventListener('keydown', key);
    document.body.appendChild(box); show();
    box.querySelector('.lb-close').focus();
  };

  UI.clearErrors = function (form) {
    UI.$$('.field.err', form).forEach(function (f) { f.classList.remove('err'); var m = UI.$('.msg', f); if (m) m.textContent = ''; });
    UI.$$('[aria-invalid]', form).forEach(function (i) { i.removeAttribute('aria-invalid'); });
  };
  UI.showErrors = function (form, fields) {
    var first = null;
    Object.keys(fields || {}).forEach(function (name) {
      var input = form.querySelector('[name="' + name + '"]');
      if (!input) return;
      var f = input.closest('.field'); if (!f) return;
      f.classList.add('err'); input.setAttribute('aria-invalid', 'true');
      var m = UI.$('.msg', f); if (m) m.textContent = fields[name];
      if (!first && f.offsetParent) first = input;
    });
    if (first) first.focus();
  };
  UI.alert = function (box, type, msg) {
    box.textContent = '';
    if (!msg) return;
    box.appendChild(UI.h('div', { class: 'alert ' + type, text: msg }));
  };

  /* Show / hide password buttons */
  UI.pwToggles = function (root) {
    UI.$$('input[type="password"]', root).forEach(function (inp) {
      if (inp.parentNode.classList.contains('pw-wrap')) return;
      var wrap = UI.h('div', { class: 'pw-wrap' });
      inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
      var b = UI.h('button', { type: 'button', class: 'pw-toggle', 'aria-label': 'Show password', text: 'Show' });
      b.addEventListener('click', function () {
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.textContent = show ? 'Hide' : 'Show';
        b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
      wrap.appendChild(b);
      // never keep the password visible when the form is submitted
      if (inp.form) inp.form.addEventListener('submit', function () { inp.type = 'password'; b.textContent = 'Show'; });
    });
  };

  UI.formData = function (form) {
    var o = {};
    UI.$$('input,select,textarea', form).forEach(function (i) {
      if (!i.name) return;
      if (i.type === 'checkbox') o[i.name] = i.checked;
      else if (i.type === 'radio') { if (i.checked) o[i.name] = i.value; }
      else o[i.name] = i.value;
    });
    return o;
  };

  /* Fill contact details from config */
  UI.fillConfig = function () {
    var c = window.WK_CONFIG || {};
    UI.$$('[data-cfg]').forEach(function (el) {
      var k = el.getAttribute('data-cfg');
      if (k === 'phone') { el.textContent = c.phone; el.href = 'tel:' + String(c.phone).replace(/[^\d+]/g, ''); }
      else if (k === 'email') { el.textContent = c.email; el.href = 'mailto:' + c.email; }
      else if (k === 'whatsapp') { el.href = 'https://wa.me/' + String(c.whatsapp).replace(/\D/g, ''); }
      else el.textContent = c[k] || '';
    });
    var y = UI.$('#yr'); if (y) y.textContent = new Date().getFullYear();
  };

  UI.statusLabel = function (b) {
    if (b.status === 'pending' && (b.type === 'hall' || b.type === 'eventsroom')) return 'Awaiting call';
    return { pending: 'Pending approval', approved: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' }[b.status] || b.status;
  };

  /* Mobile menu – every public page */
  document.addEventListener('DOMContentLoaded', function () {
    var mb = UI.$('#menuBtn'), nav = UI.$('#nav'); if (!mb || !nav) return;
    function set(o) { nav.classList.toggle('open', o); mb.setAttribute('aria-expanded', o ? 'true' : 'false'); mb.setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); }
    mb.addEventListener('click', function () { set(!nav.classList.contains('open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
    document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target) && !mb.contains(e.target)) set(false); });
  });

  window.UI = UI;
})();
