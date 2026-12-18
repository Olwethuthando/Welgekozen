(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, h = UI.h;
  var D = null, view = 'dashboard', calMonth = null, drawer = null;
  var IDLE_MIN = 30, lastActive = Date.now();

  /* ---------- auth screens ---------- */
  function show(id) { ['loginView', 'mustChangeView', 'appView'].forEach(function (v) { $('#' + v).hidden = v !== id; }); }
  function gotoLogin(msg) {
    WK.admin.logout(); closeDrawer(); show('loginView');
    var al = $('#adminLogin .al'); UI.alert(al, msg ? 'info' : '', msg || '');
    $('#a-user').focus();
  }
  async function guard(fn) {
    lastActive = Date.now();
    try { return await fn(); }
    catch (e) { if (/session has expired/i.test(e.message)) gotoLogin(e.message); else throw e; }
  }

  /* ---------- data ---------- */
  async function reload() { D = await guard(function () { return WK.admin.data(); }); if (!D) return; if (D.mustChange) { show('mustChangeView'); return; } badges(); render(); }
  function badges() {
    var p = D.bookings.filter(function (b) { return b.status === 'pending'; }).length;
    var e = D.enquiries.filter(function (q) { return !q.read; }).length;
    var l = D.users.filter(function (u) { return u.locked; }).length;
    [['#badgePending', p], ['#badgeEnq', e], ['#badgeLocked', l]].forEach(function (x) { var b = $(x[0]); b.hidden = !x[1]; b.textContent = x[1]; });
  }
  function people(b) { return (Number(b.adults) || 0) + (Number(b.children) || 0); }
  function act(b) { return b.status === 'pending' || b.status === 'approved'; }
  function what(b) { return WK.TYPE_NAMES[b.type] + (b.roomType ? ' · ' + WK.ROOM_NAMES[b.roomType] : '') + (b.setting ? ' · ' + b.setting : '') + (b.eventType ? ' · ' + b.eventType : '') + (b.occasion ? ' · ' + b.occasion : ''); }
  function guestsText(b) { return b.guests ? b.guests + ' guests' : b.adults + 'A ' + b.children + 'C'; }
  function pill(b) { return h('span', { class: 'pill ' + b.status, text: UI.statusLabel(b) }); }

  /* ---------- layout ---------- */
  function top(title, actions) { return h('div', { class: 'adm-top' }, [h('h1', { text: title }), h('div', { class: 'actions' }, actions || [])]); }
  function render() {
    $$('.adm-nav button').forEach(function (b) { if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var m = $('#admMain'); m.textContent = '';
    ({ dashboard: vDashboard, bookings: vBookings, calendar: vCalendar, enquiries: vEnquiries, prices: vPrices, guests: vGuests, security: vSecurity })[view](m);
  }

  /* ---------- status actions ---------- */
  async function setStatus(b, status) {
    var note = '';
    if (status === 'declined' || status === 'cancelled') {
      note = prompt('Reason (optional, saved on the booking):', '') ; if (note === null) return;
    }
    try { await guard(function () { return WK.admin.setStatus(b.id, status, note); }); }
    catch (e) {
      if (e.overbook) {
        var n = prompt(e.message + '\n\nNote (required to override):', '');
        if (!n) return;
        await guard(function () { return WK.admin.setStatus(b.id, status, n); });
      } else { UI.toast(e.message); return; }
    }
    UI.toast(b.ref + ' ' + (status === 'approved' ? 'approved' : status));
    await reload(); if (drawer && drawer.id === b.id) openBooking(b.id);
  }
  function quickActions(b) {
    var a = h('div', { class: 'actions' });
    if (b.status === 'pending') {
      a.appendChild(h('button', { class: 'btn btn-gold btn-sm', text: (b.type === 'hall' || b.type === 'eventsroom') ? 'Confirmed on call' : 'Approve', onclick: function (e) { e.stopPropagation(); setStatus(b, 'approved'); } }));
      a.appendChild(h('button', { class: 'btn btn-line btn-sm', text: 'Decline', onclick: function (e) { e.stopPropagation(); setStatus(b, 'declined'); } }));
    } else if (b.status === 'approved') {
      a.appendChild(h('button', { class: 'btn btn-line btn-sm', text: 'Cancel', onclick: function (e) { e.stopPropagation(); setStatus(b, 'cancelled'); } }));
    } else {
      a.appendChild(h('button', { class: 'btn btn-line btn-sm', text: 'Reopen', onclick: function (e) { e.stopPropagation(); setStatus(b, 'pending'); } }));
    }
    return a;
  }
  function table(rows, cols) {
    if (!rows.length) return h('p', { class: 'empty', text: 'Nothing to show.' });
    var t = h('table', {}, [h('thead', {}, [h('tr', {}, cols.map(function (c) { return h('th', { text: c[0] }); }))])]), tb = h('tbody');
    rows.forEach(function (r) {
      var tr = h('tr', { class: r.__click ? 'clickable' : '' }, cols.map(function (c) { var v = c[1](r); return h('td', {}, [typeof v === 'string' ? document.createTextNode(v) : v]); }));
      if (r.__click) tr.addEventListener('click', r.__click);
      tb.appendChild(tr);
    });
    t.appendChild(tb); return h('div', { class: 'tbl-wrap' }, [t]);
  }
  var BK_COLS = [
    ['Ref', function (b) { return h('span', {}, [h('b', { text: b.ref }), h('span', { class: 'sub', text: b.source === 'phone' ? 'Phone' : 'Online' })]); }],
    ['Guest', function (b) { return h('span', {}, [document.createTextNode(b.name), h('span', { class: 'sub', text: b.phone })]); }],
    ['Booking', function (b) { return what(b); }],
    ['Date', function (b) { return UI.fmtDate(b.date) + (b.checkout ? ' → ' + UI.fmtDate(b.checkout) : ''); }],
    ['Guests', guestsText],
    ['Total', function (b) { return b.onRequest ? 'On request' : UI.money(b.total); }],
    ['Status', pill],
    ['', quickActions]
  ];
  function clickable(list) { return list.map(function (b) { var c = Object.assign({}, b); c.__click = function () { openBooking(b.id); }; return c; }); }

  /* ---------- views ---------- */
  function vDashboard(m) {
    var t = WK.today(), s = D.settings;
    var pending = D.bookings.filter(function (b) { return b.status === 'pending'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var dayToday = D.bookings.filter(function (b) { return act(b) && b.type === 'day' && b.date === t; }).reduce(function (n, b) { return n + people(b); }, 0);
    var picToday = D.bookings.filter(function (b) { return act(b) && b.type === 'picnic' && b.date === t; }).reduce(function (n, b) { return n + people(b); }, 0);
    var arrivals = D.bookings.filter(function (b) { return b.status === 'approved' && b.type === 'stay' && b.date === t; });
    var upcomingHall = D.bookings.filter(function (b) { return act(b) && b.type === 'hall' && b.date >= t; });
    var todayList = D.bookings.filter(function (b) { return b.status === 'approved' && (b.date === t || (b.type === 'stay' && b.date <= t && b.checkout > t)); });
    m.appendChild(top('Good ' + (new Date().getHours() < 12 ? 'morning' : 'afternoon'), [h('button', { class: 'btn btn-dark btn-sm', text: '+ Phone booking', onclick: phoneBooking })]));
    m.appendChild(h('div', { class: 'kpis' }, [
      kpi('Waiting for approval', pending.length, 'bookings'),
      kpi('Day visitors today', dayToday + ' / ' + s.capacity.day, (s.capacity.day - dayToday) + ' places left'),
      kpi('Picnic guests today', picToday + ' / ' + s.capacity.picnic, 'small events'),
      kpi('Upcoming hall events', upcomingHall.length, arrivals.length + ' room arrival(s) today')
    ]));
    m.appendChild(h('div', { class: 'box' }, [h('h2', { text: 'Needs your approval' }), table(clickable(pending), BK_COLS)]));
    m.appendChild(h('div', { class: 'box' }, [h('h2', { text: 'On site today' }), table(clickable(todayList), BK_COLS.slice(0, 7))]));
  }
  function kpi(label, val, sub) { return h('div', { class: 'kpi' }, [h('span', { text: label }), h('b', { text: String(val) }), h('small', { text: sub })]); }

  var F = { q: '', type: '', status: '', from: '', to: '' };
  function vBookings(m) {
    m.appendChild(top('Bookings', [h('button', { class: 'btn btn-dark btn-sm', text: '+ Phone booking', onclick: phoneBooking })]));
    var box = h('div', { class: 'box' }), res = h('div');
    function inp(attrs, key) { var e = h(attrs.tag || 'input', attrs.a); e.value = F[key]; e.addEventListener('input', function () { F[key] = e.value; draw(); }); return e; }
    function sel(key, opts) { var e = h('select', { 'aria-label': key }); opts.forEach(function (o) { e.appendChild(h('option', { value: o[0], text: o[1] })); }); e.value = F[key]; e.addEventListener('change', function () { F[key] = e.value; draw(); }); return e; }
    box.appendChild(h('div', { class: 'filters' }, [
      inp({ a: { type: 'search', placeholder: 'Search name, ref, phone…', 'aria-label': 'Search' } }, 'q'),
      sel('type', [['', 'All types'], ['day', 'Day visits'], ['picnic', 'Picnics'], ['stay', 'Stays'], ['eventsroom', 'Events room'], ['hall', 'Glass Hall']]),
      sel('status', [['', 'All statuses'], ['pending', 'Pending'], ['approved', 'Approved'], ['declined', 'Declined'], ['cancelled', 'Cancelled']]),
      inp({ a: { type: 'date', 'aria-label': 'From date' } }, 'from'), inp({ a: { type: 'date', 'aria-label': 'To date' } }, 'to')
    ]));
    box.appendChild(res); m.appendChild(box);
    function draw() {
      var q = F.q.toLowerCase();
      var list = D.bookings.filter(function (b) {
        return (!F.type || b.type === F.type) && (!F.status || b.status === F.status) && (!F.from || b.date >= F.from) && (!F.to || b.date <= F.to) &&
          (!q || (b.ref + ' ' + b.name + ' ' + b.email + ' ' + b.phone).toLowerCase().indexOf(q) >= 0);
      }).sort(function (a, b) { return a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? -1 : 1; });
      res.textContent = ''; res.appendChild(h('p', { class: 'note', text: list.length + ' booking(s)' })); res.appendChild(table(clickable(list), BK_COLS));
    }
    draw();
  }

  function vCalendar(m) {
    if (!calMonth) { var n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
    var label = calMonth.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
    m.appendChild(top('Availability', [
      h('button', { class: 'btn btn-line btn-sm', text: '‹', 'aria-label': 'Previous month', onclick: function () { calMonth.setMonth(calMonth.getMonth() - 1); render(); } }),
      h('strong', { text: label }),
      h('button', { class: 'btn btn-line btn-sm', text: '›', 'aria-label': 'Next month', onclick: function () { calMonth.setMonth(calMonth.getMonth() + 1); render(); } })
    ]));
    var box = h('div', { class: 'box' }), cal = h('div', { class: 'cal' });
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (d) { cal.appendChild(h('div', { class: 'dow', text: d })); });
    var start = new Date(calMonth); start.setDate(1 - ((start.getDay() + 6) % 7));
    var s = D.settings, t = WK.today();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var onDay = D.bookings.filter(function (b) { return act(b) && (b.date === iso || (b.type === 'stay' && b.date <= iso && b.checkout > iso)); });
      var dv = onDay.filter(function (b) { return b.type === 'day'; }).reduce(function (n, b) { return n + people(b); }, 0);
      var pc = onDay.filter(function (b) { return b.type === 'picnic'; }).reduce(function (n, b) { return n + people(b); }, 0);
      var hall = onDay.some(function (b) { return b.type === 'hall'; }), er = onDay.filter(function (b) { return b.type === 'eventsroom'; }).length;
      var rooms = onDay.filter(function (b) { return b.type === 'stay'; }).length, totalRooms = s.inventory.exec + s.inventory.studio + s.inventory.double;
      var blocks = D.blocks.filter(function (x) { return x.date === iso; });
      var cell = h('button', { class: 'day' + (d.getMonth() !== calMonth.getMonth() ? ' out' : '') + (iso === t ? ' today' : ''), 'aria-label': 'Details for ' + iso }, [h('span', { class: 'n', text: String(d.getDate()) })]);
      function chip(label, val, cls) { cell.appendChild(h('span', { class: 'chip ' + cls }, [h('span', { text: label }), h('span', { text: val })])); }
      chip('Day', dv + '/' + s.capacity.day, dv >= s.capacity.day ? 'full' : dv >= s.capacity.day * 0.7 ? 'busy' : 'ok');
      if (pc) chip('Picnic', pc + '/' + s.capacity.picnic, pc >= s.capacity.picnic ? 'full' : 'busy');
      if (rooms) chip('Rooms', rooms + '/' + totalRooms, rooms >= totalRooms ? 'full' : 'busy');
      if (hall) chip('Hall', '●', 'full');
      if (er) chip('Events', er, 'busy');
      if (blocks.length) chip('Closed', blocks.length, 'blk');
      (function (iso) { cell.addEventListener('click', function () { openDay(iso); }); })(iso);
      cal.appendChild(cell);
    }
    box.appendChild(cal);
    box.appendChild(h('p', { class: 'note', text: 'Pending and approved bookings both hold space. Click a day to see its bookings or close it for a private event.' }));
    m.appendChild(box);
  }

  function vEnquiries(m) {
    m.appendChild(top('Enquiries'));
    var box = h('div', { class: 'box' });
    box.appendChild(h('p', { class: 'note', text: 'Enquiries are also emailed to ' + D.settings.enquiryEmail + '.' }));
    var list = D.enquiries.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    if (!list.length) box.appendChild(h('p', { class: 'empty', text: 'No enquiries yet.' }));
    list.forEach(function (q) {
      var reply = 'mailto:' + encodeURIComponent(q.email) + '?subject=' + encodeURIComponent('Re: ' + q.subject + ' – Welgekozen Country Lodge');
      box.appendChild(h('div', { class: 'bk' }, [
        h('div', {}, [h('h4', { text: (q.read ? '' : '● ') + q.subject + ' – ' + q.name }), h('p', { text: UI.fmtDateTime(q.createdAt) + ' · ' + q.email + (q.phone ? ' · ' + q.phone : '') }), h('p', { class: 'msgtext', text: q.message })]),
        h('div', { class: 'actions' }, [
          h('a', { class: 'btn btn-dark btn-sm', href: reply, text: 'Reply' }),
          h('button', { class: 'btn btn-line btn-sm', text: q.read ? 'Mark unread' : 'Mark read', onclick: async function () { await guard(function () { return WK.admin.markEnquiry(q.id, !q.read); }); reload(); } }),
          h('button', { class: 'btn btn-line btn-sm', text: 'Delete', onclick: async function () { if (confirm('Delete this enquiry?')) { await guard(function () { return WK.admin.deleteEnquiry(q.id); }); reload(); } } })
        ])
      ]));
    });
    m.appendChild(box);
  }

  function vPrices(m) {
    var s = D.settings, p = s.prices;
    m.appendChild(top('Prices & settings'));
    function money(name, label, val, hint) { return h('div', { class: 'field' }, [h('label', { for: 'p-' + name, text: label }), h('div', { class: 'prefix' }, [h('input', { id: 'p-' + name, name: name, type: 'number', min: '0', step: '1', value: String(val), inputmode: 'numeric' })]), hint ? h('small', { class: 'note', text: hint }) : null]); }
    function num(name, label, val) { return h('div', { class: 'field' }, [h('label', { for: 'p-' + name, text: label }), h('input', { id: 'p-' + name, name: name, type: 'number', min: '0', step: '1', value: String(val) })]); }
    var form = h('form', { novalidate: true }, [
      h('div', { class: 'box' }, [h('h2', { text: 'Day visits & picnics (per person)' }), h('div', { class: 'price-grid' }, [
        money('dayAdult', 'Day visit – adult', p.dayAdult), money('dayChild', 'Day visit – child', p.dayChild), money('breakfast', 'Breakfast per person', p.breakfast),
        money('picnicAdult', 'Picnic – adult', p.picnicAdult), money('picnicChild', 'Picnic – child', p.picnicChild)])]),
      h('div', { class: 'box' }, [h('h2', { text: 'Rooms (per night)' }), h('div', { class: 'price-grid' }, [
        money('exec', 'Executive Suite', p.rooms.exec), money('studio', 'Studio with Garden View', p.rooms.studio), money('double', 'Double Room with Garden View', p.rooms.double),
        num('invExec', 'Number of Executive Suites', s.inventory.exec), num('invStudio', 'Number of Studios', s.inventory.studio), num('invDouble', 'Number of Double Rooms', s.inventory.double)])]),
      h('div', { class: 'box' }, [h('h2', { text: 'Venues' }), h('div', { class: 'price-grid' }, [
        money('hall', 'Glass Hall – from', p.hall, '0 shows “Price on request”'), money('eventsRoom', 'Events room – from', p.eventsRoom, '0 shows “Price on request”')])]),
      h('div', { class: 'box' }, [h('h2', { text: 'Capacity & approvals' }), h('div', { class: 'price-grid' }, [
        num('capDay', 'Day visit guests per day', s.capacity.day), num('capPicnic', 'Picnic guests per day', s.capacity.picnic),
        h('div', { class: 'field' }, [h('label', { for: 'p-email', text: 'Enquiry email' }), h('input', { id: 'p-email', name: 'enquiryEmail', type: 'email', value: s.enquiryEmail })])]),
        h('label', { class: 'check' }, [h('input', { type: 'checkbox', name: 'autoApproveDay', checked: s.autoApproveDay }), h('span', { text: 'Confirm day visits instantly when places are available (otherwise every day visit waits for your approval)' })])]),
      h('div', { class: 'form-actions' }, [h('button', { class: 'btn btn-dark', type: 'submit', text: 'Save changes' }), h('span', { class: 'note', text: 'New prices apply to new bookings. Existing bookings keep their quoted totals.' })]),
      h('div', { class: 'al', role: 'alert' })
    ]);
    form.addEventListener('submit', async function (e) {
      e.preventDefault(); var f = UI.formData(form);
      try {
        await guard(function () { return WK.admin.saveSettings({
          prices: { dayAdult: f.dayAdult, dayChild: f.dayChild, picnicAdult: f.picnicAdult, picnicChild: f.picnicChild, breakfast: f.breakfast,
            rooms: { exec: f.exec, studio: f.studio, double: f.double }, hall: f.hall, eventsRoom: f.eventsRoom },
          capacity: { day: f.capDay, picnic: f.capPicnic }, inventory: { exec: f.invExec, studio: f.invStudio, double: f.invDouble },
          enquiryEmail: f.enquiryEmail, autoApproveDay: f.autoApproveDay }); });
        UI.toast('Prices saved – the website is updated'); reload();
      } catch (err) { UI.alert($('.al', form), 'bad', err.message); }
    });
    m.appendChild(form);
  }

  function vGuests(m) {
    m.appendChild(top('Guest accounts'));
    var rows = D.users.slice().sort(function (a, b) { return (b.locked - a.locked) || (a.name < b.name ? -1 : 1); });
    m.appendChild(h('div', { class: 'box' }, [
      h('p', { class: 'note', text: 'Accounts lock automatically after 3 wrong passwords. Check the guest\'s identity (for example by phone) before unlocking. Passwords are stored hashed and can\'t be viewed by anyone.' }),
      table(rows, [
        ['Name', function (u) { return h('span', {}, [document.createTextNode(u.name), h('span', { class: 'sub', text: u.email })]); }],
        ['Phone', function (u) { return u.phone || '–'; }],
        ['Joined', function (u) { return UI.fmtDate(u.createdAt.slice(0, 10)); }],
        ['Last login', function (u) { return u.lastLogin ? UI.fmtDateTime(u.lastLogin) : '–'; }],
        ['Status', function (u) { return h('span', { class: 'pill ' + (u.locked ? 'locked' : 'active'), text: u.locked ? 'Locked' : u.failed ? 'Active (' + u.failed + ' failed)' : 'Active' }); }],
        ['', function (u) { return u.locked
          ? h('button', { class: 'btn btn-gold btn-sm', text: 'Unlock', onclick: async function () { await guard(function () { return WK.admin.unlockUser(u.id); }); UI.toast(u.name + ' unlocked'); reload(); } })
          : h('button', { class: 'btn btn-line btn-sm', text: 'Lock', onclick: async function () { if (confirm('Lock ' + u.name + '\'s account?')) { await guard(function () { return WK.admin.lockUser(u.id); }); reload(); } } }); }]
      ])
    ]));
  }

  function vSecurity(m) {
    m.appendChild(top('My password'));
    var form = pwForm(function () { UI.toast('Password changed'); });
    m.appendChild(h('div', { class: 'box' }, [h('h2', { text: 'Change admin password' }), form]));
    var data = h('div', { class: 'box' }, [h('h2', { text: 'Data' }),
      h('p', { class: 'note', text: 'Preview mode: bookings are stored in this browser only. Download a backup before clearing your browser data. On live hosting, everything is stored on the server.' }),
      h('div', { class: 'actions' }, [
        h('button', { class: 'btn btn-line btn-sm', text: 'Download backup (JSON)', onclick: async function () {
          var x = await guard(function () { return WK.admin.exportData(); });
          var url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' }));
          var a = h('a', { href: url, download: 'welgekozen-backup-' + WK.today() + '.json' }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        } }),
        h('button', { class: 'btn btn-line btn-sm', text: 'Clear all preview data', onclick: async function () {
          if (prompt('This deletes all bookings, enquiries, guest accounts and prices in this preview. Type DELETE to confirm.') !== 'DELETE') return;
          await guard(function () { return WK.admin.resetDemo(); }); UI.toast('Preview data cleared'); reload();
        } })
      ])]);
    m.appendChild(data);
  }
  function pwForm(done) {
    var form = h('form', { novalidate: true }, [h('div', { class: 'grid' }, [
      h('div', { class: 'field full' }, [h('label', { text: 'Current password', for: 's-cur' }), h('input', { id: 's-cur', type: 'password', name: 'current', autocomplete: 'current-password' })]),
      h('div', { class: 'field' }, [h('label', { text: 'New password', for: 's-new' }), h('input', { id: 's-new', type: 'password', name: 'next', autocomplete: 'new-password' })]),
      h('div', { class: 'field' }, [h('label', { text: 'Confirm new password', for: 's-new2' }), h('input', { id: 's-new2', type: 'password', name: 'confirm', autocomplete: 'new-password' })])]),
      h('p', { class: 'note', text: 'At least 10 characters with letters and a number.' }),
      h('div', { class: 'form-actions' }, [h('button', { class: 'btn btn-dark', type: 'submit', text: 'Update password' })]), h('div', { class: 'al', role: 'alert' })]);
    UI.pwToggles(form);
    form.addEventListener('submit', async function (e) {
      e.preventDefault(); var f = UI.formData(form);
      try { await guard(function () { return WK.admin.changePassword(f.current, f.next, f.confirm); }); form.reset(); UI.alert($('.al', form), 'ok', 'Password updated.'); done && done(); }
      catch (err) { UI.alert($('.al', form), 'bad', err.message); }
    });
    return form;
  }

  /* ---------- drawers ---------- */
  function closeDrawer() { if (drawer) { drawer.el.remove(); drawer = null; } }
  function openDrawer(kids, id) {
    closeDrawer();
    var el = h('div', { class: 'drawer', role: 'dialog', 'aria-modal': 'false' }, [h('button', { class: 'modal-close', 'aria-label': 'Close', text: '×', onclick: closeDrawer })].concat(kids));
    document.body.appendChild(el); drawer = { el: el, id: id };
    el.querySelector('.modal-close').focus();
  }
  function openBooking(id) {
    var b = D.bookings.find(function (x) { return x.id === id; }); if (!b) return;
    var rows = [['Reference', b.ref], ['Status', pill(b)], ['Booking', what(b)], ['Date', UI.fmtDate(b.date) + (b.checkout ? ' → ' + UI.fmtDate(b.checkout) + ' (' + WK.nights(b.date, b.checkout) + ' nights)' : '')],
      ['Guests', b.guests ? b.guests + ' guests' : b.adults + ' adults, ' + b.children + ' children'], ['Breakfast', b.breakfast ? 'Yes' : 'No'], ['Time', b.time || '–'],
      ['Estimate', b.onRequest ? 'Quote on call' : UI.money(b.total) + ' (pay on site)'], ['Name', b.name], ['Phone', h('a', { href: 'tel:' + b.phone, text: b.phone })],
      ['Email', h('a', { href: 'mailto:' + b.email, text: b.email })], ['Notes', b.notes || '–'], ['Source', b.source === 'phone' ? 'Captured by admin' : 'Online'], ['Created', UI.fmtDateTime(b.createdAt)]];
    var dl = h('dl', { class: 'dl' }); rows.forEach(function (r) { dl.appendChild(h('dt', { text: r[0] })); dl.appendChild(h('dd', {}, [typeof r[1] === 'string' ? document.createTextNode(r[1]) : r[1]])); });
    var hist = h('ul', { class: 'hist' }, b.history.slice().reverse().map(function (x) { return h('li', {}, [h('time', { text: UI.fmtDateTime(x.at) + ' · ' + x.by }), document.createTextNode(x.action)]); }));
    var note = h('input', { type: 'text', maxlength: '300', placeholder: 'Add a note…', 'aria-label': 'Add a note' });
    openDrawer([h('span', { class: 'eyebrow', text: WK.TYPE_NAMES[b.type] }), h('h2', { text: b.name }), quickActions(b), dl,
      h('div', { class: 'filters' }, [note, h('button', { class: 'btn btn-line btn-sm', text: 'Save note', onclick: async function () { if (!note.value.trim()) return; await guard(function () { return WK.admin.addNote(b.id, note.value); }); await reload(); openBooking(b.id); } })]),
      h('h3', { text: 'History' }), hist], b.id);
  }
  async function openDay(iso) {
    var onDay = D.bookings.filter(function (b) { return b.date === iso || (b.type === 'stay' && b.date <= iso && b.checkout > iso); });
    var res = [['day', 'Day visits'], ['picnic', 'Picnics'], ['eventsroom', 'Events room'], ['hall', 'Glass Hall'], ['stay', 'Rooms'], ['all', 'Everything']];
    var blk = h('div', { class: 'actions' });
    res.forEach(function (r) {
      var on = D.blocks.some(function (x) { return x.date === iso && x.resource === r[0]; });
      blk.appendChild(h('button', { class: 'btn btn-sm ' + (on ? 'btn-dark' : 'btn-line'), text: (on ? 'Reopen ' : 'Close ') + r[1], onclick: async function () {
        var reason = on ? '' : prompt('Reason (e.g. private function):', '') || '';
        await guard(function () { return WK.admin.toggleBlock(r[0], iso, reason); }); await reload(); openDay(iso);
      } }));
    });
    var a = await guard(function () { return WK.admin.availability('day', iso); });
    var p = await guard(function () { return WK.admin.availability('picnic', iso); });
    openDrawer([h('span', { class: 'eyebrow', text: 'Day details' }), h('h2', { text: UI.fmtDate(iso) }),
      h('p', { text: 'Day visits: ' + a.used + ' booked, ' + a.left + ' places left · Picnics: ' + p.used + ' booked, ' + p.left + ' left' }),
      h('h3', { text: 'Close for bookings' }), blk,
      h('h3', { text: 'Bookings' }), table(clickable(onDay), [BK_COLS[0], BK_COLS[1], BK_COLS[2], BK_COLS[4], BK_COLS[6]]),
      h('div', { class: 'form-actions' }, [h('button', { class: 'btn btn-dark btn-sm', text: '+ Phone booking for this day', onclick: function () { phoneBooking(iso); } })])]);
  }

  /* ---------- phone booking ---------- */
  function phoneBooking(date) {
    if (typeof date !== 'string') date = WK.today();
    var typeSel = h('select', { name: 'type', id: 'pb-type' }, [['day', 'Day visit'], ['picnic', 'Picnic / small event'], ['stay', 'Overnight stay'], ['eventsroom', 'Events room'], ['hall', 'Glass Hall']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    function fld(name, label, input, types) { var f = h('div', { class: 'field', 'data-for': types || '' }, [h('label', { text: label }), input, h('span', { class: 'msg' })]); return f; }
    var form = h('form', { novalidate: true }, [h('div', { class: 'grid' }, [
      fld('type', 'Type', typeSel),
      fld('date', 'Date / check-in', h('input', { type: 'date', name: 'date', value: date })),
      fld('checkout', 'Check-out', h('input', { type: 'date', name: 'checkout', value: WK.addDays(date, 1) }), 'stay'),
      fld('roomType', 'Room', h('select', { name: 'roomType' }, [['exec', 'Executive Suite'], ['studio', 'Studio with Garden View'], ['double', 'Double Room']].map(function (o) { return h('option', { value: o[0], text: o[1] }); })), 'stay'),
      fld('adults', 'Adults', h('input', { type: 'number', name: 'adults', min: '1', value: '2' }), 'day picnic stay'),
      fld('children', 'Children', h('input', { type: 'number', name: 'children', min: '0', value: '0' }), 'day picnic stay'),
      fld('guests', 'Guests', h('input', { type: 'number', name: 'guests', min: '1', value: '30' }), 'eventsroom hall'),
      fld('eventType', 'Event type', h('input', { type: 'text', name: 'eventType', maxlength: '60' }), 'eventsroom hall'),
      fld('setting', 'Setting', h('select', { name: 'setting' }, [h('option', { value: 'indoor', text: 'Indoor' }), h('option', { value: 'outdoor', text: 'Outdoor' })]), 'eventsroom'),
      fld('time', 'Time', h('input', { type: 'text', name: 'time', maxlength: '40' }), 'eventsroom hall'),
      fld('name', 'Guest name', h('input', { type: 'text', name: 'name', maxlength: '80' })),
      fld('phone', 'Phone', h('input', { type: 'tel', name: 'phone', maxlength: '20' })),
      fld('email', 'Email', h('input', { type: 'email', name: 'email', maxlength: '254' })),
      h('div', { class: 'field', 'data-for': 'day picnic stay' }, [h('label', { class: 'check' }, [h('input', { type: 'checkbox', name: 'breakfast' }), h('span', { text: 'Breakfast' })])]),
      h('div', { class: 'field full' }, [h('label', { text: 'Notes' }), h('textarea', { name: 'notes', maxlength: '600' })]),
      h('div', { class: 'field full' }, [h('label', { class: 'check' }, [h('input', { type: 'checkbox', name: 'approve', checked: true }), h('span', { text: 'Mark as approved now (confirmed on the call)' })])]),
      h('div', { class: 'field full' }, [h('label', { class: 'check' }, [h('input', { type: 'checkbox', name: 'override' }), h('span', { text: 'Allow even if the date is full (overbook)' })])])
    ]), h('div', { class: 'form-actions' }, [h('button', { class: 'btn btn-dark', type: 'submit', text: 'Save booking' })]), h('div', { class: 'al', role: 'alert' })]);
    function sync() { var t = typeSel.value; $$('[data-for]', form).forEach(function (f) { if (f.dataset.for) f.hidden = f.dataset.for.split(' ').indexOf(t) < 0; }); }
    typeSel.addEventListener('change', sync); sync();
    form.addEventListener('submit', async function (e) {
      e.preventDefault(); UI.clearErrors(form); var al = $('.al', form); UI.alert(al);
      var f = UI.formData(form);
      try {
        var b = await guard(function () { return WK.admin.createBooking(f, { status: f.approve ? 'approved' : 'pending', override: f.override }); });
        UI.toast('Saved ' + b.ref); closeDrawer(); await reload();
      } catch (err) { if (err.fields) UI.showErrors(form, err.fields); UI.alert(al, 'bad', err.message + (err.unavailable ? ' Tick “Allow even if the date is full” to overbook.' : '')); }
    });
    openDrawer([h('span', { class: 'eyebrow', text: 'Phone booking' }), h('h2', { text: 'Capture a booking' }), h('p', { class: 'note', text: 'For guests who call in. It is checked against the same availability as online bookings.' }), form]);
  }

  /* ---------- init ---------- */
  async function enterApp() {
    show('appView'); await reload();
  }
  function init() {
    UI.pwToggles(document);
    $('#adminLogin').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f), btn = $('button', f);
      UI.alert(al); btn.disabled = true;
      try {
        var r = await WK.admin.login(f.username.value, f.password.value); f.reset();
        if (r.mustChange) { show('mustChangeView'); $('#m-cur').focus(); } else enterApp();
      } catch (err) { f.password.value = ''; UI.alert(al, 'bad', err.message); }
      finally { btn.disabled = false; }
    });
    $('#mustChangeForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var f = e.target, al = $('.al', f);
      try { await guard(function () { return WK.admin.changePassword(f.current.value, f.next.value, f.confirm.value); }); f.reset(); UI.toast('Password set'); enterApp(); }
      catch (err) { UI.alert(al, 'bad', err.message); }
    });
    $$('.adm-nav button').forEach(function (b) { b.addEventListener('click', function () { view = b.dataset.view; closeDrawer(); reload(); }); });
    $('#adminLogout').addEventListener('click', function () { gotoLogin('You have been logged out.'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
    ['click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true }); });
    setInterval(function () { if (!$('#appView').hidden && Date.now() - lastActive > IDLE_MIN * 60000) gotoLogin('Logged out after ' + IDLE_MIN + ' minutes of inactivity.'); }, 30000);
    // refresh when another tab (e.g. the public site) adds a booking
    window.addEventListener('storage', function () { if (!$('#appView').hidden && !drawer) reload(); });
    if (WK.admin.session()) enterApp(); else show('loginView');
  }
  document.addEventListener('DOMContentLoaded', init);
})();
