(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, h = UI.h;

  function bookingCard(b, opts) {
    var when = UI.fmtDate(b.date) + (b.checkout ? ' → ' + UI.fmtDate(b.checkout) : '');
    var what = WK.TYPE_NAMES[b.type] + (b.roomType ? ' · ' + WK.ROOM_NAMES[b.roomType] : '') + (b.setting ? ' · ' + b.setting : '');
    var right = h('div', { class: 'actions' }, [h('span', { class: 'pill ' + b.status, text: UI.statusLabel(b) })]);
    if ((b.status === 'pending' || b.status === 'approved') && b.date > WK.today()) {
      right.appendChild(h('button', { class: 'btn btn-line btn-sm', text: 'Cancel', onclick: async function () {
        if (!confirm('Cancel booking ' + b.ref + '? This cannot be undone online.')) return;
        try { await WK.cancelOwnBooking(b.id, opts && opts.email); UI.toast('Booking cancelled'); opts && opts.after ? opts.after() : null; }
        catch (e) { UI.toast(e.message); }
      } }));
    }
    return h('div', { class: 'bk' }, [h('div', {}, [
      h('h4', { text: b.ref + ' – ' + what }),
      h('p', { text: when + ' · ' + (b.guests ? b.guests + ' guests' : b.adults + ' adult(s), ' + b.children + ' child(ren)') + (b.breakfast ? ' · breakfast' : '') }),
      h('p', { text: b.onRequest ? 'Quote on call' : 'Estimate ' + UI.money(b.total) + ', payable at the lodge' })
    ]), right]);
  }

  async function showMe() {
    var g = await WK.currentGuest();
    $('#authView').hidden = !!g; $('#meView').hidden = !g;
    if (!g) { $('#pageTitle').textContent = 'My bookings'; return; }
    $('#pageTitle').textContent = 'Hello, ' + g.name.split(' ')[0];
    $('#pageLead').textContent = 'Your reservations at Welgekozen. Approval updates show here.';
    var list = $('#myList'); list.textContent = '';
    var items = await WK.myBookings();
    if (!items.length) list.appendChild(h('p', { class: 'empty', text: 'No bookings yet.' }));
    items.forEach(function (b) { list.appendChild(bookingCard(b, { after: showMe })); });
  }

  function init() {
    UI.fillConfig(); UI.pwToggles(document);
    $$('[data-auth]').forEach(function (t) { t.addEventListener('click', function () {
      $$('[data-auth]').forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      $('#loginForm').hidden = t.dataset.auth !== 'login'; $('#regForm').hidden = t.dataset.auth !== 'register';
    }); });

    $('#loginForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f), btn = $('button[type=submit]', f);
      UI.alert(al); btn.disabled = true;
      try { await WK.login(f.email.value, f.password.value); f.reset(); await showMe(); }
      catch (err) { f.password.value = ''; UI.alert(al, 'bad', err.message); }
      finally { btn.disabled = false; }
    });
    $('#regForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f);
      UI.clearErrors(f); UI.alert(al);
      try { await WK.register(UI.formData(f)); f.reset(); UI.toast('Account created'); await showMe(); }
      catch (err) { if (err.fields) UI.showErrors(f, err.fields); UI.alert(al, 'bad', err.message); }
    });
    $('#pwForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f);
      UI.alert(al);
      try { await WK.changePassword(f.current.value, f.next.value, f.confirm.value); f.reset(); UI.alert(al, 'ok', 'Your password has been changed.'); }
      catch (err) { UI.alert(al, 'bad', err.message); }
    });
    $('#lookupForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f), out = $('#lookupResult');
      UI.alert(al); out.textContent = '';
      var b = await WK.findBooking(f.ref.value, f.email.value);
      if (!b) { UI.alert(al, 'bad', 'No booking matches that reference and email.'); return; }
      var email = f.email.value;
      out.appendChild(bookingCard(b, { email: email, after: function () { f.dispatchEvent(new Event('submit', { cancelable: true })); } }));
    });
    $('#logoutBtn').addEventListener('click', function () { WK.logout(); $('[data-auth=login]').click(); showMe(); });
    showMe();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
