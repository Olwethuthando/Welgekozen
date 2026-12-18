/* Page behaviour for the public Welgekozen pages. Each block only runs if its elements exist on the page. */
(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, h = UI.h;
  var settings = null;

  var ICON = {
    pin: '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2c2.9.2 5.5 2.6 5.5 5.8"/>',
    bed: '<path d="M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3h-7v1"/><circle cx="7" cy="11" r="1.8"/>'
  };
  function icon(name) { // static, trusted SVG markup only
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[name]; return s;
  }

  var ROOMS = [
    { key: 'exec', name: 'Executive Suite', kicker: 'Modern luxury', cover: 'exec-headboard',
      text: 'Our newest suites, with a tall upholstered headboard, a glass walk-in wardrobe and a marble bathroom with a sculpted basin and rain shower. Gowns and branded toiletries are provided.',
      feats: ['King-size bed', 'Marble en-suite', 'Rain shower', 'Glass wardrobe', 'Bar fridge', 'Gowns & toiletries', 'Air-conditioning', 'Free Wi-Fi'],
      imgs: ['exec-bed-2', 'exec-headboard', 'exec-bath-2', 'exec-vanity', 'exec-bed-1', 'exec-bed-3', 'exec-headboard-2', 'exec-wardrobe', 'exec-seat', 'exec-gown', 'exec-amenities', 'exec-bath-1', 'exec-bath-3', 'exec-bath-4', 'exec-shower', 'exec-fridge', 'exec-wardrobe-2'] },
    { key: 'studio', name: 'Studio with Garden View', kicker: 'Space to spread out', cover: 'studio-lounge-2',
      text: 'A self-contained studio with a separate lounge, a full kitchen with a breakfast counter, and a bathroom with both a bath and a shower. A good choice for longer stays.',
      feats: ['Queen-size bed', 'Separate lounge', 'Full kitchen', 'Bath & shower', 'Flat-screen TV', 'Air-conditioning', 'Garden view', 'Free Wi-Fi'],
      imgs: ['studio-lounge-2', 'studio-bed', 'studio-kitchen', 'studio-lounge', 'studio-bath'] },
    { key: 'double', name: 'Double Room with Garden View', kicker: 'Classic & cosy', cover: 'double-bed',
      text: 'A warm, classic room that opens onto the pillared garden walkway. It has a sitting area, a work desk, a kitchenette with a kettle and microwave, and a walk-in shower.',
      feats: ['Double bed', 'Sitting area', 'Kitchenette', 'Shower', 'Flat-screen TV', 'Work desk', 'Garden veranda', 'Free Wi-Fi'],
      imgs: ['double-bed', 'double-lounge', 'double-kitchenette', 'double-sitting', 'double-desk', 'studio-entrance', 'double-bath', 'garden-rooms'] }
  ];
  function alt(k) { return k.replace(/-\d$/, '').replace(/-/g, ' '); }

  /* ---------- shared page bits ---------- */
  function setupHeader() {
    var mb = $('#menuBtn'), nav = $('#nav'); if (!mb) return;
    mb.addEventListener('click', function () { var o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { nav.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); } });
  }
  function setupReveal() {
    if (!('IntersectionObserver' in window)) { $$('.reveal').forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { threshold: 0.1 });
    $$('.reveal').forEach(function (e) { io.observe(e); });
  }
  function fillPrices() {
    $$('[data-price]').forEach(function (e) { e.textContent = settings.prices[e.getAttribute('data-price')]; });
    $$('[data-cap]').forEach(function (e) { e.textContent = settings.capacity[e.getAttribute('data-cap')]; });
  }

  /* ---------- home: room cards ---------- */
  function roomCards() {
    var box = $('#roomCards'); if (!box) return;
    ROOMS.slice().reverse().forEach(function (r) {
      var cap = h('div', { class: 'cap' }, [h('small', {}, [icon('pin'), document.createTextNode('Piet Retief')]), h('strong', { text: r.name })]);
      var img = h('div', { class: 'img' }, [h('img', { src: 'img/' + r.cover + '.jpg', alt: r.name, loading: 'lazy' }), cap]);
      var meta = h('div', { class: 'meta' }, [
        h('span', {}, [h('span', { class: 'ic' }, [icon('users'), document.createTextNode('2')]), h('span', { class: 'ic' }, [icon('bed'), document.createTextNode('1')])]),
        h('span', {}, [h('b', { text: UI.money(settings.prices.rooms[r.key]) }), document.createTextNode(' / night')])
      ]);
      box.appendChild(h('a', { class: 'rcard reveal', href: 'rooms.html#' + r.key, 'aria-label': r.name + ', sleeps 2, ' + UI.money(settings.prices.rooms[r.key]) + ' per night' }, [img, meta]));
    });
  }

  /* ---------- rooms page ---------- */
  function roomDetails() {
    var list = $('#roomList'); if (!list) return;
    ROOMS.forEach(function (r) {
      var photos = r.imgs.map(function (k) { return { src: 'img/' + k + '.jpg', alt: r.name + ' – ' + alt(k) }; });
      var gal = h('div', { class: 'room-gal' });
      photos.slice(0, 3).forEach(function (p, i) {
        var b = h('button', { type: 'button', 'aria-label': 'View ' + photos.length + ' photos of the ' + r.name }, [h('img', { src: p.src, alt: p.alt, loading: i ? 'lazy' : null })]);
        if (i === 2 && photos.length > 3) b.appendChild(h('span', { class: 'more', text: '+' + (photos.length - 3) + ' photos' }));
        b.addEventListener('click', function () { UI.lightbox(photos, i); });
        gal.appendChild(b);
      });
      var info = h('div', { class: 'room-info' }, [
        h('span', { class: 'kicker', text: r.kicker }), h('h2', { text: r.name }),
        h('p', { class: 'muted' }, [h('span', { class: 'ic' }, [icon('users'), document.createTextNode(' Sleeps 2 · ')]), h('span', { class: 'ic' }, [icon('bed'), document.createTextNode(' 1 bed')])]),
        h('p', { text: r.text }),
        h('ul', { class: 'checks cols-2 facts-list' }, r.feats.map(function (f) { return h('li', { text: f }); })),
        h('div', { class: 'rate' }, [h('div', {}, [h('b', { text: UI.money(settings.prices.rooms[r.key]) }), h('span', { text: 'per room, per night · breakfast extra' })]),
          h('a', { class: 'btn btn-gold', href: 'book.html?type=stay&room=' + r.key, text: 'Check availability' })])
      ]);
      list.appendChild(h('article', { class: 'room-detail', id: r.key }, [gal, info]));
    });
  }

  /* ---------- gallery page ---------- */
  var GALLERY = [
    ['lounge-main', 'lodge'], ['exec-vanity', 'rooms'], ['bar-1', 'dining'], ['garden', 'garden'], ['lounge-white', 'lodge'], ['exec-bed-1', 'rooms'],
    ['art', 'lodge'], ['dining', 'dining'], ['studio-lounge', 'rooms'], ['venue-hero', 'venue'], ['exec-gown', 'rooms'], ['garden-rooms', 'garden'],
    ['bar-2', 'dining'], ['exec-seat', 'rooms'], ['front', 'lodge'], ['double-lounge', 'rooms'], ['exec-amenities', 'rooms'], ['pool-night', 'garden'],
    ['exec-headboard-2', 'rooms'], ['studio-bed', 'rooms'], ['exec-bath-2', 'rooms'], ['double-bed', 'rooms'], ['exec-bed-3', 'rooms']
  ];
  function gallery() {
    var g = $('#gallery-grid'); if (!g) return;
    var cats = [['all', 'All'], ['rooms', 'Rooms'], ['lodge', 'Lodge & lounges'], ['dining', 'Dining & bar'], ['garden', 'Garden & pool'], ['venue', 'Venue']];
    var bar = $('#galFilters'), current = 'all';
    function draw() {
      g.textContent = '';
      var list = GALLERY.filter(function (x) { return current === 'all' || x[1] === current; }).map(function (x) { return { src: 'img/' + x[0] + '.jpg', alt: alt(x[0]) }; });
      list.forEach(function (p, i) {
        var b = h('button', { type: 'button', 'aria-label': 'Open photo: ' + p.alt }, [h('img', { src: p.src, alt: p.alt, loading: 'lazy' })]);
        b.addEventListener('click', function () { UI.lightbox(list, i); });
        g.appendChild(b);
      });
    }
    cats.forEach(function (c) {
      var b = h('button', { type: 'button', class: 'chipbtn', 'aria-pressed': c[0] === current ? 'true' : 'false', text: c[1] });
      b.addEventListener('click', function () { current = c[0]; $$('.chipbtn', bar).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); draw(); });
      bar.appendChild(b);
    });
    draw();
  }

  /* ---------- venue video ---------- */
  function video() {
    var v = $('#venueVid'), b = $('#vidCtrl'); if (!v) return;
    var userPaused = false, reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function sync() { b.textContent = v.paused ? '►' : '❚❚'; b.setAttribute('aria-label', v.paused ? 'Play video' : 'Pause video'); }
    b.addEventListener('click', function () { if (v.paused) { userPaused = false; v.play(); } else { userPaused = true; v.pause(); } });
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (x) {
      if (x.isIntersecting && !userPaused && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () { }); } else if (!x.isIntersecting) v.pause();
    }); }, { threshold: 0.3 }).observe(v);
    sync();
  }

  /* ---------- home quick availability ---------- */
  function quick() {
    var f = $('#quickForm'); if (!f) return;
    var t = WK.today(); $('#qDate').min = t; $('#qDate').value = WK.addDays(t, 1);
  }

  /* ---------- contact: map & enquiry ---------- */
  function contact() {
    var wrap = $('#mapWrap'); if (!wrap) return;
    var q = (window.WK_CONFIG || {}).mapQuery || (window.WK_CONFIG || {}).address, e = encodeURIComponent(q);
    var fr = h('iframe', { title: 'Map showing Welgekozen Country Lodge, Ermelo Road, Piet Retief', loading: 'lazy', referrerpolicy: 'no-referrer-when-downgrade', allowfullscreen: true,
      src: 'https://maps.google.com/maps?q=' + e + '&z=15&output=embed' });
    wrap.appendChild(fr);
    fr.addEventListener('load', function () { var fb = $('.map-fallback', wrap); if (fb) fb.remove(); });
    $('#dirGoogle').href = 'https://www.google.com/maps/dir/?api=1&destination=' + e + '&travelmode=driving';
    $('#dirWaze').href = 'https://waze.com/ul?q=' + e + '&navigate=yes';
    $('#dirApple').href = 'https://maps.apple.com/?daddr=' + e + '&dirflg=d';
  }
  function enquiryForm() {
    var form = $('#enquiryForm'); if (!form) return;
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault(); var al = $('.al', form), btn = $('button[type=submit]', form);
      UI.clearErrors(form); UI.alert(al); btn.disabled = true;
      try {
        var f = UI.formData(form); await WK.sendEnquiry(f);
        form.reset(); UI.alert(al, 'ok', 'Thank you, your message has been sent. We\'ll reply to ' + f.email + ' soon.');
      } catch (err) { if (err.fields) UI.showErrors(form, err.fields); UI.alert(al, 'bad', err.message); }
      finally { btn.disabled = false; }
    });
  }

  /* ---------- booking page ---------- */
  var EVENTS = {
    hall: ['Wedding', 'Wedding reception', '21st birthday', 'Milestone birthday', 'Year-end function', 'Conference / launch', 'Gala / awards', 'Family celebration', 'Other'],
    eventsroom: ['Meeting', 'Workshop / training', 'Birthday party', 'Baby or bridal shower', 'Private lunch / dinner', 'Family gathering', 'Other']
  };
  var COPY = {
    day: ['Reserve a day visit', 'Pool, lawns and picnics. We take a maximum of {day} guests per day, and reservations are approved while places are available. Payment on arrival.', 'Request reservation', 'Anything we should know?'],
    picnic: ['Book a picnic or small celebration', 'For groups of up to {picnic} people, charged per person like a day visit. Tell us the occasion and we\'ll prepare a spot in the garden.', 'Request reservation', 'Décor, cake, dietary needs…'],
    stay: ['Book an overnight stay', 'Check-in {in}, check-out {out}. Each room sleeps 2 guests. Payment on arrival.', 'Request booking', 'Arrival time, special requests…'],
    eventsroom: ['Request the events room', 'Meetings and private celebrations, indoors or outdoors. Send your request and we\'ll call you to confirm the details.', 'Send request', 'Set-up, catering, equipment needed…'],
    hall: ['Check a date for the Glass Hall', 'One event per day. If your date is free, we hold it for you and call to plan the rest.', 'Request this date', 'Tell us about your event'],
    enquiry: ['Send us an enquiry', 'Questions, quotes or special requests. We\'ll reply by email or phone.', 'Send enquiry', 'Your message']
  };
  var current = 'day', timer = null;

  function openTab(t) {
    if (!COPY[t]) t = 'day';
    current = t;
    var cfg = window.WK_CONFIG || {};
    $$('.tab').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === t ? 'true' : 'false'); });
    var c = COPY[t];
    $('#formTitle').textContent = c[0];
    $('#formNote').textContent = c[1].replace('{day}', settings.capacity.day).replace('{picnic}', settings.capacity.picnic).replace('{in}', cfg.checkIn).replace('{out}', cfg.checkOut);
    $('#submitBtn').textContent = c[2];
    $('#notesLabel').textContent = c[3];
    $$('#bookForm [data-for]').forEach(function (f) { f.hidden = f.dataset.for.split(' ').indexOf(t) < 0; });
    $('#f-phone').closest('.field').querySelector('label').textContent = t === 'enquiry' ? 'Mobile number (optional)' : 'Mobile number';
    $('#dateLabel').textContent = t === 'stay' ? 'Check-in' : t === 'hall' || t === 'eventsroom' ? 'Event date' : 'Date of visit';
    var chLabel = $('label[for="f-children"]'); if (chLabel) chLabel.textContent = 'Children (under 18)';
    if (EVENTS[t]) { var s = $('#f-event'); s.textContent = ''; EVENTS[t].forEach(function (x) { s.appendChild(h('option', { text: x })); }); }
    var max = t === 'day' ? settings.capacity.day : t === 'picnic' ? settings.capacity.picnic : 2;
    $('#f-adults').max = max; $('#f-children').max = t === 'stay' ? 1 : max;
    if (t === 'stay') { if (Number($('#f-adults').value) > 2) $('#f-adults').value = 2; if (Number($('#f-adults').value) + Number($('#f-children').value) > 2) $('#f-children').value = 0; }
    $('#f-guests').max = t === 'hall' ? 500 : 80;
    UI.clearErrors($('#bookForm')); UI.alert($('#formAlert'));
    try { history.replaceState(null, '', 'book.html?type=' + t); } catch (e) { }
    refresh();
  }
  function refresh() { clearTimeout(timer); timer = setTimeout(updateSummary, 120); }
  async function updateSummary() {
    var f = UI.formData($('#bookForm')); f.type = current;
    var av = $('#sumAvail'), lines = $('#sumLines'), tot = $('#sumTotal'), foot = $('#sumFoot');
    lines.textContent = ''; av.textContent = '';
    var dot = h('span', { class: 'dot' }), txt = h('div'); av.appendChild(dot); av.appendChild(txt);
    $('#sumTitle').textContent = current === 'enquiry' ? 'Talk to us' : (WK.TYPE_NAMES[current] || 'Your reservation');
    if (current === 'enquiry') {
      av.hidden = true; tot.parentNode.hidden = true;
      var c = window.WK_CONFIG;
      lines.appendChild(h('div', { class: 'row' }, [h('span', { text: 'Phone' }), h('span', { text: c.phone })]));
      lines.appendChild(h('div', { class: 'row' }, [h('span', { text: 'Email' }), h('span', { text: settings.enquiryEmail })]));
      foot.textContent = 'We usually reply within one working day.'; return;
    }
    av.hidden = false; tot.parentNode.hidden = false;
    $('#bfNights').textContent = current === 'stay' ? ' per night' : '';
    if (!f.date) txt.textContent = 'Choose a date to check availability';
    else if (current === 'stay' && (!f.checkout || f.checkout <= f.date)) txt.textContent = 'Choose a check-out date after check-in';
    else {
      var a = await WK.availability(current, f.date, { roomType: f.roomType, checkout: f.checkout, date: f.date, setting: f.setting });
      if (!a) txt.textContent = 'Choose a valid date';
      else if (current === 'day' || current === 'picnic') {
        var want = (Number(f.adults) || 0) + (Number(f.children) || 0);
        dot.className = 'dot ' + (a.blocked || a.left === 0 || a.left < want ? 'full' : a.left <= 5 ? 'low' : 'ok');
        txt.appendChild(h('div', { text: a.blocked ? 'Closed for bookings on this date' : a.left === 0 ? 'Fully booked on this date' : a.left + ' of ' + a.capacity + ' places left' + (a.left < want ? ' (not enough for ' + want + ')' : '') }));
        var m = h('div', { class: 'meter' }), bar = h('i'); m.appendChild(bar); txt.appendChild(m);
        bar.style.width = Math.min(100, (a.used / a.capacity) * 100) + '%';
      } else if (current === 'stay') {
        dot.className = 'dot ' + (a.left ? (a.left === 1 ? 'low' : 'ok') : 'full');
        txt.textContent = a.left ? a.left + ' room' + (a.left > 1 ? 's' : '') + ' of this type free for your dates' : 'Fully booked for these dates. Try other dates or another room.';
      } else {
        dot.className = 'dot ' + (a.available ? 'ok' : 'full');
        txt.textContent = a.available ? 'This date is open' : 'This date is already reserved. Please choose another.';
      }
    }
    var q = await WK.quote(f);
    q.lines.forEach(function (l) { lines.appendChild(h('div', { class: 'row' }, [h('span', { text: l.label }), h('span', { text: UI.money(l.amount) })])); });
    tot.textContent = q.onRequest ? 'On request' : UI.money(q.total);
    foot.textContent = (current === 'hall' || current === 'eventsroom')
      ? 'We hold the date and call you to confirm the details and quote. Nothing is payable online.'
      : 'Payment is made at the lodge on arrival. Your booking is held once the lodge approves it' + (current === 'day' && settings.autoApproveDay ? ' (day visits are confirmed instantly when space is available).' : '.');
  }
  async function submitBooking(e) {
    e.preventDefault();
    var form = e.target, btn = $('#submitBtn'), alertBox = $('#formAlert');
    UI.clearErrors(form); UI.alert(alertBox);
    var f = UI.formData(form); f.type = current;
    if (current !== 'enquiry' && !f.phone) { UI.showErrors(form, { phone: 'A phone number is needed so we can confirm.' }); return; }
    btn.disabled = true; var label = btn.textContent; btn.textContent = 'Sending…';
    try {
      if (current === 'enquiry') {
        f.message = f.notes; await WK.sendEnquiry(f);
        UI.modal([h('h3', { text: 'Thank you, ' + f.name.split(' ')[0] + '.' }), h('p', { text: 'Your message has been sent to the lodge. We\'ll be in touch at ' + f.email + (f.phone ? ' or ' + f.phone : '') + ' soon.' })]);
        form.reset(); openTab('enquiry'); return;
      }
      var b = await WK.createBooking(f), conf = b.status === 'approved';
      var msg = conf ? 'Your reservation is confirmed. Please show this reference when you arrive.'
        : (b.type === 'hall' || b.type === 'eventsroom') ? 'Your date is being held. We\'ll call you on ' + b.phone + ' to confirm the details.'
        : 'Your request is with the lodge for approval. You can check the status at any time under My bookings.';
      var dl = h('dl', { class: 'dl' }, [
        h('dt', { text: 'Booking' }), h('dd', { text: WK.TYPE_NAMES[b.type] + (b.roomType ? ' – ' + WK.ROOM_NAMES[b.roomType] : '') }),
        h('dt', { text: 'Date' }), h('dd', { text: UI.fmtDate(b.date) + (b.checkout ? ' → ' + UI.fmtDate(b.checkout) : '') }),
        h('dt', { text: 'Guests' }), h('dd', { text: b.guests ? b.guests + ' guests' : b.adults + ' adult(s), ' + b.children + ' child(ren)' }),
        h('dt', { text: 'Estimate' }), h('dd', { text: b.onRequest ? 'Quoted on call' : UI.money(b.total) + ' – pay on arrival' }),
        h('dt', { text: 'Status' }), h('dd', {}, [h('span', { class: 'pill ' + b.status, text: UI.statusLabel(b) })])
      ]);
      UI.modal([h('span', { class: 'kicker', text: conf ? 'Confirmed' : 'Request received' }), h('h3', { text: 'Thank you, ' + b.name.split(' ')[0] + '!' }),
        h('p', { text: 'Your reference number:' }), h('div', { class: 'ref', text: b.ref }), h('p', { text: msg }), dl,
        h('a', { class: 'btn btn-gold btn-sm', href: 'account.html#lookup', text: 'View my booking' })]);
      ['notes', 'occasion', 'time'].forEach(function (n) { var i = form.querySelector('[name="' + n + '"]'); if (i) i.value = ''; });
      refresh();
    } catch (err) {
      if (err.fields) UI.showErrors(form, err.fields);
      UI.alert(alertBox, 'bad', err.message || 'Something went wrong. Please try again or call us.');
      if (err.unavailable) refresh();
    } finally { btn.disabled = false; btn.textContent = label; }
  }
  async function bookingPage() {
    var form = $('#bookForm'); if (!form) return;
    var t = WK.today(), p = new URLSearchParams(location.search);
    $('#f-date').min = t; $('#f-checkout').min = WK.addDays(t, 1);
    var d = p.get('date'); d = /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= t ? d : WK.addDays(t, 1);
    $('#f-date').value = d; $('#f-checkout').value = WK.addDays(d, 1);
    $('#f-date').addEventListener('change', function () {
      var v = $('#f-date').value; if (!v) return;
      $('#f-checkout').min = WK.addDays(v, 1);
      if (current === 'stay' && (!$('#f-checkout').value || $('#f-checkout').value <= v)) $('#f-checkout').value = WK.addDays(v, 1);
    });
    var room = p.get('room'); if (['exec', 'studio', 'double'].indexOf(room) >= 0) $('#f-room').value = room;
    var type = p.get('type') || 'day', g = parseInt(p.get('guests'), 10);
    if (g > 0) {
      if (type === 'stay') $('#f-adults').value = Math.min(2, g);
      else if (type === 'hall' || type === 'eventsroom') $('#f-guests').value = Math.min(500, g);
      else $('#f-adults').value = Math.min(settings.capacity[type] || 20, g);
    }
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { openTab(b.dataset.tab); }); });
    form.addEventListener('input', refresh); form.addEventListener('change', refresh);
    form.addEventListener('submit', submitBooking);
    var guest = await WK.currentGuest();
    if (guest) { $('#f-name').value = guest.name; $('#f-email').value = guest.email; if (guest.phone) $('#f-phone').value = guest.phone;
      $('#accountHint').textContent = 'Logged in as ' + guest.name + '. This booking will appear under My bookings.'; }
    openTab(type);
  }

  async function init() {
    UI.fillConfig();
    settings = await WK.getSettings();
    fillPrices(); roomCards(); roomDetails(); gallery(); video(); quick(); contact(); enquiryForm();
    await bookingPage();
    setupReveal();
    if (location.hash) { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
