/* Welgekozen data layer.
   Demo mode: data lives in this browser's localStorage so the site works on GitHub Pages.
   Every public function is async and returns plain objects, so moving to a live server
   means replacing the bodies of these functions with fetch() calls to the API. */
(function () {
  'use strict';
  var KEY = 'wk_data_v1';
  var SESSION = 'wk_session_v1';
  var MAX_ATTEMPTS = 3;
  var ADMIN_LOCK_MIN = 15;
  var SESSION_MIN = { admin: 30, guest: 120 };
  var ACTIVE = ['pending', 'approved'];

  var DEFAULTS = {
    settings: {
      prices: {
        dayAdult: 120, dayChild: 80,
        picnicAdult: 120, picnicChild: 80,
        breakfast: 150,
        rooms: { exec: 2412, studio: 2193, double: 1645 },
        hall: 0, eventsRoom: 0          // 0 = "price on request"
      },
      capacity: { day: 20, picnic: 25 },
      inventory: { exec: 4, studio: 2, double: 4 },
      enquiryEmail: 'info@welgekozencountrylodge.co.za',
      autoApproveDay: false
    },
    bookings: [], enquiries: [], users: [], blocks: [],
    admin: null
  };

  var ROOM_NAMES = { exec: 'Executive Suite', studio: 'Studio with Garden View', double: 'Double Room with Garden View' };
  var TYPE_NAMES = { day: 'Day visit', picnic: 'Picnic / small celebration', stay: 'Overnight stay', eventsroom: 'Events room', hall: 'Glass Hall event' };

  /* ---------- helpers ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { }
    var d = raw ? safeParse(raw) : null;
    if (!d) d = clone(DEFAULTS);
    // fill any keys added in later versions
    for (var k in DEFAULTS) if (!(k in d)) d[k] = clone(DEFAULTS[k]);
    d.settings = merge(clone(DEFAULTS.settings), d.settings);
    // migrate old preview placeholders to the lodge's real details
    if (d.settings.enquiryEmail === 'info@foloyi.co.za') d.settings.enquiryEmail = DEFAULTS.settings.enquiryEmail;
    var r = d.settings.prices.rooms;
    if (r.exec === 1450 && r.studio === 1250 && r.double === 950) d.settings.prices.rooms = clone(DEFAULTS.settings.prices.rooms);
    return d;
  }
  function merge(a, b) {
    for (var k in b) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') a[k] = merge(a[k], b[k]);
      else a[k] = b[k];
    }
    return a;
  }
  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { throw new Error('Could not save. Browser storage may be full or disabled.'); } }
  function uid() { var a = new Uint8Array(8); crypto.getRandomValues(a); return Array.from(a, function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  function ref(prefix) {
    var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint8Array(6), s = '';
    crypto.getRandomValues(a); for (var i = 0; i < 6; i++) s += c[a[i] % c.length];
    return 'WK-' + prefix + '-' + s;
  }
  function now() { return new Date().toISOString(); }
  function today() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function nights(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }

  /* ---------- sanitising & validation ---------- */
  function clean(s, max) {
    if (s == null) return '';
    s = String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[<>]/g, '').trim();
    return s.slice(0, max || 200);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"'`=\/]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;', '=': '&#61;', '/': '&#47;' }[c];
    });
  }
  var RX = {
    name: /^[A-Za-zÀ-ÿ' .\-]{2,80}$/,
    email: /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[A-Za-z]{2,}$/,
    phone: /^(\+27|0)[1-9][0-9]{8}$/,
    date: /^\d{4}-\d{2}-\d{2}$/
  };
  function normPhone(p) { return String(p || '').replace(/[\s()\-]/g, ''); }
  function intIn(v, lo, hi) { var n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi; }
  function validDate(d, allowPast) {
    if (!RX.date.test(d) || isNaN(new Date(d + 'T12:00:00'))) return false;
    if (!allowPast && d < today()) return false;
    return d <= addDays(today(), 730);
  }
  function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters.';
    if (pw.length > 128) return 'Use at most 128 characters.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use letters and at least one number.';
    return null;
  }

  /* ---------- password hashing (PBKDF2-SHA256) ---------- */
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  async function hashPw(pw, saltB64) {
    var salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: 150000 }, key, 256);
    return { salt: b64(salt), hash: b64(bits) };
  }
  function sameHash(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
  async function verifyPw(pw, rec) { var h = await hashPw(pw, rec.salt); return sameHash(h.hash, rec.hash); }

  /* ---------- admin bootstrap ---------- */
  var DEFAULT_ADMIN_PW = 'Welgekozen2026';
  async function ensureAdmin() {
    var d = load();
    if (!d.admin) {
      var h = await hashPw(DEFAULT_ADMIN_PW);
      d.admin = { username: 'admin', salt: h.salt, hash: h.hash, mustChange: true, failed: 0, lockedUntil: null };
      save(d);
    }
  }

  /* ---------- sessions ---------- */
  function setSession(role, id) {
    var s = { role: role, id: id, token: uid() + uid(), exp: Date.now() + SESSION_MIN[role] * 60000 };
    try { sessionStorage.setItem(SESSION + '_' + role, JSON.stringify(s)); } catch (e) { }
    return s;
  }
  function getSession(role) {
    var s = null;
    try { s = safeParse(sessionStorage.getItem(SESSION + '_' + role)); } catch (e) { }
    if (!s || s.exp < Date.now()) { endSession(role); return null; }
    s.exp = Date.now() + SESSION_MIN[role] * 60000; // sliding expiry
    try { sessionStorage.setItem(SESSION + '_' + role, JSON.stringify(s)); } catch (e) { }
    return s;
  }
  function endSession(role) { try { sessionStorage.removeItem(SESSION + '_' + role); } catch (e) { } }
  function requireAdmin() { var s = getSession('admin'); if (!s) throw new Error('Your admin session has expired. Please log in again.'); return s; }

  /* ---------- availability ---------- */
  function active(b) { return ACTIVE.indexOf(b.status) >= 0; }
  function people(b) { return (Number(b.adults) || 0) + (Number(b.children) || 0); }
  function isBlocked(d, resource, date) {
    return d.blocks.some(function (x) { return x.date === date && (x.resource === resource || x.resource === 'all'); });
  }
  function availabilityFor(d, type, date, opts, ignoreId) {
    opts = opts || {};
    var list = d.bookings.filter(function (b) { return active(b) && b.id !== ignoreId; });
    var s = d.settings;
    if (type === 'day' || type === 'picnic') {
      var cap = s.capacity[type];
      var used = list.filter(function (b) { return b.type === type && b.date === date; }).reduce(function (t, b) { return t + people(b); }, 0);
      var blocked = isBlocked(d, type, date);
      return { capacity: cap, used: used, left: blocked ? 0 : Math.max(0, cap - used), blocked: blocked };
    }
    if (type === 'hall') {
      var taken = list.some(function (b) { return b.type === 'hall' && b.date === date; }) || isBlocked(d, 'hall', date);
      return { available: !taken };
    }
    if (type === 'eventsroom') {
      var set = opts.setting || 'indoor';
      var t2 = list.some(function (b) { return b.type === 'eventsroom' && b.date === date && b.setting === set; }) || isBlocked(d, 'eventsroom', date);
      return { available: !t2 };
    }
    if (type === 'stay') {
      var inv = s.inventory[opts.roomType] || 0, maxUsed = 0;
      for (var n = opts.date; n < opts.checkout; n = addDays(n, 1)) {
        var c = list.filter(function (b) { return b.type === 'stay' && b.roomType === opts.roomType && b.date <= n && b.checkout > n; }).length;
        if (isBlocked(d, 'stay', n)) c = inv;
        if (c > maxUsed) maxUsed = c;
      }
      return { inventory: inv, left: Math.max(0, inv - maxUsed) };
    }
    return {};
  }

  /* ---------- pricing ---------- */
  function quote(s, b) {
    var p = s.prices, a = Number(b.adults) || 0, c = Number(b.children) || 0, lines = [], total = 0;
    function add(label, amt) { lines.push({ label: label, amount: amt }); total += amt; }
    if (b.type === 'day' || b.type === 'picnic') {
      var pa = b.type === 'day' ? p.dayAdult : p.picnicAdult, pc = b.type === 'day' ? p.dayChild : p.picnicChild;
      if (a) add(a + ' adult' + (a > 1 ? 's' : '') + ' × R' + pa, a * pa);
      if (c) add(c + ' child' + (c > 1 ? 'ren' : '') + ' × R' + pc, c * pc);
      if (b.breakfast) add((a + c) + ' breakfast × R' + p.breakfast, (a + c) * p.breakfast);
    } else if (b.type === 'stay') {
      var n = nights(b.date, b.checkout), r = p.rooms[b.roomType] || 0;
      add(n + ' night' + (n > 1 ? 's' : '') + ' × R' + r, n * r);
      if (b.breakfast) add((a + c) + ' guests × ' + n + ' breakfast' + (n > 1 ? 's' : '') + ' × R' + p.breakfast, (a + c) * n * p.breakfast);
    } else {
      var fixed = b.type === 'hall' ? p.hall : p.eventsRoom;
      if (fixed) add('Venue hire', fixed); else return { lines: [], total: 0, onRequest: true };
    }
    return { lines: lines, total: total, onRequest: false };
  }

  /* ---------- booking validation ---------- */
  function validateBooking(d, input, isAdmin) {
    var e = {}, b = {};
    b.type = ['day', 'picnic', 'stay', 'eventsroom', 'hall'].indexOf(input.type) >= 0 ? input.type : null;
    if (!b.type) throw new Error('Unknown booking type.');
    b.name = clean(input.name, 80); if (!RX.name.test(b.name)) e.name = 'Enter your full name (letters only).';
    b.email = clean(input.email, 254).toLowerCase(); if (!RX.email.test(b.email)) e.email = 'Enter a valid email address.';
    b.phone = normPhone(clean(input.phone, 20)); if (!RX.phone.test(b.phone)) e.phone = 'Enter a valid SA number, e.g. 082 123 4567.';
    b.date = clean(input.date, 10); if (!validDate(b.date, isAdmin)) e.date = 'Choose a date from today onwards.';
    b.notes = clean(input.notes, 600);
    b.adults = Number(input.adults || 0); b.children = Number(input.children || 0);
    b.breakfast = !!input.breakfast;
    var s = d.settings;
    if (b.type === 'day' || b.type === 'picnic') {
      var cap = s.capacity[b.type];
      if (!intIn(b.adults, 1, cap)) e.adults = 'At least 1 adult is required.';
      if (!intIn(b.children, 0, cap)) e.children = 'Enter a valid number of children.';
      if (!e.adults && !e.children && b.adults + b.children > cap) e.adults = 'Maximum ' + cap + ' people for this booking.';
      if (b.type === 'picnic') b.occasion = clean(input.occasion, 80);
    }
    if (b.type === 'stay') {
      b.roomType = ['exec', 'studio', 'double'].indexOf(input.roomType) >= 0 ? input.roomType : null;
      if (!b.roomType) e.roomType = 'Choose a room.';
      b.checkout = clean(input.checkout, 10);
      if (!validDate(b.checkout, isAdmin) || (b.date && b.checkout <= b.date)) e.checkout = 'Check-out must be after check-in.';
      else if (nights(b.date, b.checkout) > 30) e.checkout = 'For stays longer than 30 nights please enquire.';
      if (!intIn(b.adults, 1, 2)) e.adults = 'Each room sleeps 2 guests.';
      if (!intIn(b.children, 0, 1)) e.children = 'Each room sleeps 2 guests.';
      if (!e.adults && !e.children && b.adults + b.children > 2) e.adults = 'Each room sleeps 2 guests (no extra beds). Book a second room for more guests.';
    }
    if (b.type === 'eventsroom' || b.type === 'hall') {
      b.guests = Number(input.guests || 0);
      var maxG = b.type === 'hall' ? 500 : 80;
      if (!intIn(b.guests, 1, maxG)) e.guests = 'Enter the expected number of guests (1–' + maxG + ').';
      b.adults = b.guests; b.children = 0;
      b.eventType = clean(input.eventType, 60); if (!b.eventType) e.eventType = 'Tell us what the event is.';
      b.time = clean(input.time, 40);
      if (b.type === 'eventsroom') { b.setting = input.setting === 'outdoor' ? 'outdoor' : 'indoor'; }
    }
    return { booking: b, errors: e };
  }

  /* ---------- email relay (FormSubmit) ---------- */
  function relay(subject, fields) {
    var cfg = window.WK_CONFIG || {};
    if (!cfg.emailRelay) return Promise.resolve(false);
    var d = load(), to = d.settings.enquiryEmail || cfg.email;
    var body = { _subject: subject, _template: 'table', _captcha: 'false' };
    for (var k in fields) body[k] = String(fields[k] == null ? '' : fields[k]).slice(0, 1000);
    return fetch('https://formsubmit.co/ajax/' + encodeURIComponent(to), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  /* ---------- rate limit for public forms (spam guard) ---------- */
  var lastSubmit = 0;
  function throttle() { if (Date.now() - lastSubmit < 4000) throw new Error('Please wait a moment before submitting again.'); }
  function stamp() { lastSubmit = Date.now(); }

  /* ================= PUBLIC API ================= */
  var API = {
    ROOM_NAMES: ROOM_NAMES, TYPE_NAMES: TYPE_NAMES,
    esc: esc, today: today, addDays: addDays, nights: nights, checkPassword: checkPassword,

    async getSettings() { return clone(load().settings); },

    async availability(type, date, opts) {
      if (!validDate(date, true)) return null;
      return availabilityFor(load(), type, date, opts);
    },

    async quote(b) { return quote(load().settings, b); },

    async createBooking(input, opts) {
      opts = opts || {};
      var isAdmin = !!opts.admin;
      if (isAdmin) requireAdmin(); else throttle();
      if (!isAdmin && input.website) throw new Error('Submission rejected.'); // honeypot
      var d = load();
      var v = validateBooking(d, input, isAdmin);
      if (Object.keys(v.errors).length) { var err = new Error('Please check the highlighted fields.'); err.fields = v.errors; throw err; }
      var b = v.booking;
      var av = availabilityFor(d, b.type, b.date, b);
      var full = false, msg = '';
      if (b.type === 'day' || b.type === 'picnic') { if (av.blocked) { full = true; msg = 'This date is closed for bookings.'; } else if (people(b) > av.left) { full = true; msg = av.left ? 'Only ' + av.left + ' place' + (av.left > 1 ? 's' : '') + ' left on this date.' : 'This date is fully booked.'; } }
      else if (b.type === 'stay') { if (av.left < 1) { full = true; msg = 'No ' + ROOM_NAMES[b.roomType] + ' is free for those dates.'; } }
      else if (!av.available) { full = true; msg = 'This date is already reserved.'; }
      if (full && !(isAdmin && opts.override)) { var e2 = new Error(msg); e2.unavailable = true; throw e2; }

      var q = quote(d.settings, b);
      b.id = uid();
      b.ref = ref({ day: 'DV', picnic: 'PN', stay: 'ST', eventsroom: 'ER', hall: 'GH' }[b.type]);
      b.total = q.total; b.onRequest = q.onRequest;
      b.source = isAdmin ? 'phone' : 'online';
      b.createdAt = now();
      var gs = getSession('guest'); b.userId = !isAdmin && gs ? gs.id : null;
      b.status = isAdmin ? (opts.status === 'approved' ? 'approved' : 'pending') : 'pending';
      if (!isAdmin && b.type === 'day' && d.settings.autoApproveDay) b.status = 'approved';
      b.history = [{ at: now(), by: isAdmin ? 'admin' : 'guest', action: isAdmin ? 'Captured by admin (phone booking)' : 'Requested online' }];
      if (b.status === 'approved') b.history.push({ at: now(), by: isAdmin ? 'admin' : 'system', action: 'Approved' });
      d.bookings.push(b); save(d); if (!isAdmin) stamp();
      if (!isAdmin) relay('New ' + TYPE_NAMES[b.type] + ' request ' + b.ref, {
        Reference: b.ref, Type: TYPE_NAMES[b.type], Date: b.date + (b.checkout ? ' to ' + b.checkout : ''),
        Room: b.roomType ? ROOM_NAMES[b.roomType] : '', Guests: b.type === 'hall' || b.type === 'eventsroom' ? b.guests : b.adults + ' adults, ' + b.children + ' children',
        Name: b.name, Email: b.email, Phone: b.phone, Notes: b.notes, Estimate: b.onRequest ? 'On request' : 'R' + b.total
      });
      return clone(b);
    },

    async findBooking(refNo, email) {
      refNo = clean(refNo, 20).toUpperCase(); email = clean(email, 254).toLowerCase();
      var b = load().bookings.find(function (x) { return x.ref === refNo && x.email === email; });
      return b ? clone(b) : null;
    },

    async cancelOwnBooking(id, email) {
      var d = load(), b = d.bookings.find(function (x) { return x.id === id; });
      var gs = getSession('guest');
      if (!b || !((gs && b.userId === gs.id) || (email && b.email === clean(email, 254).toLowerCase()))) throw new Error('Booking not found.');
      if (b.status !== 'pending' && b.status !== 'approved') throw new Error('This booking can no longer be cancelled online.');
      if (b.date <= today()) throw new Error('Same-day cancellations must be done by phone.');
      b.status = 'cancelled'; b.history.push({ at: now(), by: 'guest', action: 'Cancelled by guest' }); save(d);
      return clone(b);
    },

    async sendEnquiry(input) {
      throttle();
      if (input.website) throw new Error('Submission rejected.');
      var e = {}, q = {};
      q.name = clean(input.name, 80); if (!RX.name.test(q.name)) e.name = 'Enter your name.';
      q.email = clean(input.email, 254).toLowerCase(); if (!RX.email.test(q.email)) e.email = 'Enter a valid email address.';
      q.phone = normPhone(clean(input.phone, 20)); if (q.phone && !RX.phone.test(q.phone)) e.phone = 'Enter a valid SA number.';
      q.subject = clean(input.subject, 80) || 'General enquiry';
      q.message = clean(input.message, 2000); if (q.message.length < 10) e.message = 'Please write a short message (at least 10 characters).';
      if (Object.keys(e).length) { var err = new Error('Please check the highlighted fields.'); err.fields = e; throw err; }
      q.id = uid(); q.createdAt = now(); q.read = false;
      var d = load(); d.enquiries.push(q); save(d); stamp();
      var sent = await relay('Website enquiry: ' + q.subject, { Name: q.name, Email: q.email, Phone: q.phone, Subject: q.subject, Message: q.message });
      return { ok: true, emailed: sent };
    },

    /* ----- guest accounts ----- */
    async register(input) {
      throttle();
      var e = {}, name = clean(input.name, 80), email = clean(input.email, 254).toLowerCase(), phone = normPhone(clean(input.phone, 20));
      if (!RX.name.test(name)) e.name = 'Enter your full name.';
      if (!RX.email.test(email)) e.email = 'Enter a valid email address.';
      if (phone && !RX.phone.test(phone)) e.phone = 'Enter a valid SA number.';
      var pe = checkPassword(input.password); if (pe) e.password = pe;
      if (input.password !== input.confirm) e.confirm = 'Passwords do not match.';
      var d = load();
      if (d.users.some(function (u) { return u.email === email; })) e.email = 'An account with this email already exists. Log in instead.';
      if (Object.keys(e).length) { var err = new Error('Please check the highlighted fields.'); err.fields = e; throw err; }
      var h = await hashPw(input.password);
      var u = { id: uid(), name: name, email: email, phone: phone, salt: h.salt, hash: h.hash, failed: 0, locked: false, createdAt: now() };
      d.users.push(u); save(d); stamp();
      setSession('guest', u.id);
      return { name: u.name, email: u.email };
    },

    async login(email, password) {
      email = clean(email, 254).toLowerCase();
      var d = load(), u = d.users.find(function (x) { return x.email === email; });
      var generic = 'Email or password is incorrect.';
      if (!u) { await hashPw(String(password || ''), 'AAAAAAAAAAAAAAAAAAAAAA=='); throw new Error(generic); }
      if (u.locked) throw new Error('This account is locked after too many failed attempts. Please contact the lodge to unlock it.');
      var ok = await verifyPw(String(password || ''), u);
      if (!ok) {
        u.failed = (u.failed || 0) + 1;
        if (u.failed >= MAX_ATTEMPTS) { u.locked = true; u.lockedAt = now(); save(d); throw new Error('Too many failed attempts. Your account is now locked; the lodge admin can unlock it.'); }
        save(d); var left = MAX_ATTEMPTS - u.failed;
        throw new Error(generic + ' ' + left + ' attempt' + (left > 1 ? 's' : '') + ' left before the account locks.');
      }
      u.failed = 0; u.lastLogin = now(); save(d);
      setSession('guest', u.id);
      return { name: u.name, email: u.email };
    },

    async currentGuest() {
      var s = getSession('guest'); if (!s) return null;
      var u = load().users.find(function (x) { return x.id === s.id; });
      if (!u || u.locked) { endSession('guest'); return null; }
      return { id: u.id, name: u.name, email: u.email, phone: u.phone };
    },
    logout() { endSession('guest'); },

    async myBookings() {
      var s = getSession('guest'); if (!s) throw new Error('Please log in.');
      var d = load(), u = d.users.find(function (x) { return x.id === s.id; });
      return clone(d.bookings.filter(function (b) { return b.userId === s.id || (u && b.email === u.email); }).sort(function (a, b) { return b.createdAt < a.createdAt ? -1 : 1; }));
    },

    async changePassword(current, next, confirm) {
      var s = getSession('guest'); if (!s) throw new Error('Please log in.');
      var d = load(), u = d.users.find(function (x) { return x.id === s.id; });
      if (!(await verifyPw(String(current || ''), u))) throw new Error('Your current password is incorrect.');
      var pe = checkPassword(next); if (pe) throw new Error(pe);
      if (next !== confirm) throw new Error('New passwords do not match.');
      if (next === current) throw new Error('Choose a password different from the current one.');
      var h = await hashPw(next); u.salt = h.salt; u.hash = h.hash; u.pwChangedAt = now(); save(d);
      return true;
    },

    /* ================= ADMIN API ================= */
    admin: {
      async login(username, password) {
        await ensureAdmin();
        var d = load(), a = d.admin;
        if (a.lockedUntil && Date.now() < a.lockedUntil) {
          var m = Math.ceil((a.lockedUntil - Date.now()) / 60000);
          throw new Error('Admin login is locked after 3 failed attempts. Try again in ' + m + ' minute' + (m > 1 ? 's' : '') + '.');
        }
        var ok = clean(username, 40).toLowerCase() === a.username && await verifyPw(String(password || ''), a);
        if (!ok) {
          a.failed = (a.failed || 0) + 1;
          if (a.failed >= MAX_ATTEMPTS) { a.failed = 0; a.lockedUntil = Date.now() + ADMIN_LOCK_MIN * 60000; save(d); throw new Error('Too many failed attempts. Admin login is locked for ' + ADMIN_LOCK_MIN + ' minutes.'); }
          save(d); throw new Error('Username or password is incorrect. ' + (MAX_ATTEMPTS - a.failed) + ' attempt(s) left.');
        }
        a.failed = 0; a.lockedUntil = null; a.lastLogin = now(); save(d);
        setSession('admin', 'admin');
        return { mustChange: !!a.mustChange };
      },
      session() { return getSession('admin'); },
      logout() { endSession('admin'); },
      async changePassword(current, next, confirm) {
        requireAdmin();
        var d = load(), a = d.admin;
        if (!(await verifyPw(String(current || ''), a))) throw new Error('Current password is incorrect.');
        var pe = checkPassword(next); if (pe) throw new Error(pe);
        if (next.length < 10) throw new Error('Admin passwords need at least 10 characters.');
        if (next !== confirm) throw new Error('New passwords do not match.');
        if (next === DEFAULT_ADMIN_PW || next === current) throw new Error('Choose a new password.');
        var h = await hashPw(next); a.salt = h.salt; a.hash = h.hash; a.mustChange = false; save(d); return true;
      },
      async data() { requireAdmin(); var d = load(); return { mustChange: !!(d.admin && d.admin.mustChange), bookings: clone(d.bookings), enquiries: clone(d.enquiries), blocks: clone(d.blocks), settings: clone(d.settings),
        users: d.users.map(function (u) { return { id: u.id, name: u.name, email: u.email, phone: u.phone, locked: !!u.locked, failed: u.failed || 0, createdAt: u.createdAt, lastLogin: u.lastLogin || null, lockedAt: u.lockedAt || null }; }) }; },
      async setStatus(id, status, note) {
        requireAdmin();
        if (['pending', 'approved', 'declined', 'cancelled'].indexOf(status) < 0) throw new Error('Invalid status.');
        var d = load(), b = d.bookings.find(function (x) { return x.id === id; }); if (!b) throw new Error('Booking not found.');
        if (status === 'approved' && b.status !== 'approved') {
          var av = availabilityFor(d, b.type, b.date, b, b.id);
          var clash = (b.type === 'day' || b.type === 'picnic') ? people(b) > av.left : b.type === 'stay' ? av.left < 1 : !av.available;
          if (clash && !note) { var e = new Error('Approving this would overbook the date. Add a note to approve anyway.'); e.overbook = true; throw e; }
        }
        b.status = status; b.history.push({ at: now(), by: 'admin', action: status.charAt(0).toUpperCase() + status.slice(1) + (note ? ' – ' + clean(note, 200) : '') });
        save(d); return clone(b);
      },
      async addNote(id, note) { requireAdmin(); var d = load(), b = d.bookings.find(function (x) { return x.id === id; }); if (!b) throw new Error('Booking not found.'); b.history.push({ at: now(), by: 'admin', action: 'Note: ' + clean(note, 300) }); save(d); return clone(b); },
      async createBooking(input, opts) { return API.createBooking(input, Object.assign({ admin: true }, opts || {})); },
      async markEnquiry(id, read) { requireAdmin(); var d = load(), q = d.enquiries.find(function (x) { return x.id === id; }); if (q) { q.read = !!read; save(d); } },
      async deleteEnquiry(id) { requireAdmin(); var d = load(); d.enquiries = d.enquiries.filter(function (x) { return x.id !== id; }); save(d); },
      async saveSettings(s) {
        requireAdmin();
        var d = load(), out = d.settings;
        function money(v) { var n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 1000000) throw new Error('Prices must be numbers between 0 and 1 000 000.'); return n; }
        function count(v, max) { var n = Number(v); if (!Number.isInteger(n) || n < 0 || n > max) throw new Error('Capacities must be whole numbers.'); return n; }
        var p = s.prices;
        out.prices = { dayAdult: money(p.dayAdult), dayChild: money(p.dayChild), picnicAdult: money(p.picnicAdult), picnicChild: money(p.picnicChild), breakfast: money(p.breakfast),
          rooms: { exec: money(p.rooms.exec), studio: money(p.rooms.studio), double: money(p.rooms.double) }, hall: money(p.hall), eventsRoom: money(p.eventsRoom) };
        out.capacity = { day: count(s.capacity.day, 500), picnic: count(s.capacity.picnic, 500) };
        out.inventory = { exec: count(s.inventory.exec, 100), studio: count(s.inventory.studio, 100), double: count(s.inventory.double, 100) };
        var em = clean(s.enquiryEmail, 254).toLowerCase(); if (!RX.email.test(em)) throw new Error('Enter a valid enquiry email.'); out.enquiryEmail = em;
        out.autoApproveDay = !!s.autoApproveDay;
        save(d); return clone(out);
      },
      async unlockUser(id) { requireAdmin(); var d = load(), u = d.users.find(function (x) { return x.id === id; }); if (!u) throw new Error('Guest not found.'); u.locked = false; u.failed = 0; u.lockedAt = null; save(d); },
      async lockUser(id) { requireAdmin(); var d = load(), u = d.users.find(function (x) { return x.id === id; }); if (!u) throw new Error('Guest not found.'); u.locked = true; u.lockedAt = now(); save(d); },
      async toggleBlock(resource, date, reason) {
        requireAdmin();
        if (!RX.date.test(date)) throw new Error('Invalid date.');
        var d = load(), i = d.blocks.findIndex(function (x) { return x.resource === resource && x.date === date; });
        if (i >= 0) d.blocks.splice(i, 1); else d.blocks.push({ resource: resource, date: date, reason: clean(reason, 100) });
        save(d); return i < 0;
      },
      async availability(type, date, opts) { requireAdmin(); return availabilityFor(load(), type, date, opts); },
      async exportData() { requireAdmin(); var d = load(); var x = clone(d); x.users = x.users.map(function (u) { delete u.salt; delete u.hash; return u; }); delete x.admin; return x; },
      async resetDemo() { requireAdmin(); var d = load(); var a = d.admin; var fresh = clone(DEFAULTS); fresh.admin = a; save(fresh); }
    }
  };

  window.WK = API;
})();
