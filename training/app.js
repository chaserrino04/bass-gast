// BassTrain: Oberfläche, Speichern und Abgleich.
'use strict';
const C = window.Core, {GAMES, fmt, variant, mainOf, pick, record, trend, dayKey, monthKey} = C, St = window.St, Vo = window.Voice;
const $ = id => document.getElementById(id);
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const LS = {get(k, d) { try { const v = localStorage.getItem('bt:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('bt:' + k) : localStorage.setItem('bt:' + k, JSON.stringify(v)); } catch (e) {} }};
// Der Code steht nur im Link, nicht in dieser öffentlichen Datei.
const ROOM = (() => { const h = location.hash.slice(1); if (/^[a-z0-9]{20,}$/.test(h)) { LS.set('room', h); return h; } return LS.get('room', ''); })();
const DB = 'https://basstournament-default-rtdb.europe-west1.firebasedatabase.app/r/' + encodeURIComponent(ROOM) + '/';
const ADMIN = 1;
const myLink = () => location.href.split('#')[0] + '#' + ROOM;
const adminName = () => { const c = S.cards.find(x => x.id === ADMIN); return c ? shortName(c) : 'Der Admin'; };
// ---------- Speicher auf dem Gerät ----------
const IDB = (() => {
  let p; const open = () => p || (p = new Promise((ok, no) => { const r = indexedDB.open('basstrain', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); };
  return {get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)), del: k => run('readwrite', s => s.delete(k))};
})();
const S = {page: 'home', arg: null, board: LS.get('board', 's'), me: LS.get('me', null), pin: LS.get('pin', null), e: {}, prof: {}, cards: [], meta: {}, adm: LS.get('adm', {free: {}}), online: null, run: LS.get('run', null), plan: LS.get('plan', null), cat: 'auto', f: {}, hist: []};
const isAdmin = () => S.me === ADMIN;
const allowed = id => id === ADMIN || !!((S.adm.free || {})[id]);
const list = () => C.live(Object.values(S.e));
const card = id => S.cards.find(c => c.id === (id || S.me)) || {id: S.me, name: 'Spieler', short: 'Spieler'};
const shortName = c => c.short || String(c.name || '').replace(/^\p{RI}\p{RI}\s*/u, '');
const blocked = id => !!(S.meta.petsOff || (S.meta.blind || []).includes(id) || ((S.adm.nopets || {})[id]));
const petsOn = () => !blocked(S.me) && !S.prof.nopets;
// ---------- Datenbank ----------
async function net(path, method, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(DB + path, {method: method || 'GET', cache: 'no-store', signal: ctl.signal, body: body === undefined ? undefined : JSON.stringify(body)});
    if (!r.ok) throw new Error('Fehler ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function sha(text) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
// Namen, Karten und Turnierwerte: nur lesen, höchstens alle 12 Stunden.
async function loadCards(force) {
  const old = await IDB.get('cards').catch(() => null);
  if (old) { S.cards = old.cards; S.meta = old.meta; }
  if (old && !force && Date.now() - old.at < 432e5) return;
  let st = await net('state.json'); if (typeof st === 'string') st = JSON.parse(st);
  let pub = null;
  if (!old || force || old.meta.ver !== st.ver) { pub = await net('scans/pub.json'); if (typeof pub === 'string') pub = JSON.parse(pub); }
  if (pub && pub.cards) S.cards = pub.cards.map(c => ({id: c.id, name: c.name, short: c.short, nick: c.nick, photo: c.photo, flag: c.flag, dartName: c.dartName, dartWeight: c.dartWeight, c: c.c, avgAll: c.avgAll}));
  if (!S.cards.length) S.cards = (st.players || []).map(p => ({id: p.id, name: p.name}));
  const hid = {}; if (pub) for (const p of pub.pets || []) if ((p.hide || []).length >= 3) hid[p.id] = 1;
  S.meta = {ver: st.ver, pk: st.pk || {}, petsOff: pub ? !!pub.petsOff : S.meta.petsOff, blind: pub ? pub.petsBlind || [] : S.meta.blind || [], hid: pub ? hid : S.meta.hid || {}};
  await IDB.set('cards', {at: Date.now(), cards: S.cards, meta: S.meta});
}
async function loadAdm() { const a = await net('train/adm.json'); S.adm = Object.assign({free: {}, nopets: {}}, a || {}); LS.set('adm', S.adm); }
// ---------- Einträge: erst auf dem Gerät, dann abgleichen ----------
const mine = p => 'train/u/' + S.me + '/' + p;
async function loadLocal() {
  const x = await IDB.get('u' + S.me).catch(() => null) || {};
  S.e = x.e || {}; S.prof = x.prof || {}; S.idx = x.idx || {}; S.todo = x.todo || {}; S.stamp = x.stamp || null;
  if (!x.prof) { let np = false; try { np = !!localStorage.getItem('nopets'); } catch (e) {} if (np || (S.meta.hid || {})[S.me]) S.prof.nopets = true; }
}
const saveLocal = () => IDB.set('u' + S.me, {e: S.e, prof: S.prof, idx: S.idx, todo: S.todo, stamp: S.stamp}).catch(() => toast('Speicher voll? Bitte Backup machen.'));
function put(e) { e.c = Date.now(); S.e[e.id] = e; S.todo[e.id] = 1; saveLocal(); syncSoon(); }
function remove(id) { const e = S.e[id]; if (!e) return; S.e[id] = {id, del: 1, at: e.at, g: e.g, b: e.b, v: {}, c: Date.now()}; S.todo[id] = 1; IDB.del('heat:' + id).catch(() => {}); saveLocal(); syncSoon(); }
function saveProf(p) { Object.assign(S.prof, p, {at: Date.now()}); S.todo._p = 1; saveLocal(); syncSoon(); }
let syncing = false, syncT = null;
function syncSoon() { clearTimeout(syncT); syncT = setTimeout(sync, 600); }
async function sync() {
  if (syncing || !S.me || !S.pin) return; syncing = true;
  let changed = false;
  try {
    const stamp = await net(mine('s.json'));
    if (stamp !== S.stamp) {
      const idx = await net(mine('i.json')) || {}, want = Object.keys(idx).filter(id => (!S.e[id] || S.e[id].c < idx[id]));
      if (want.length > 25) { const all = await net(mine('e.json')) || {}; for (const id of want) if (all[id]) { S.e[id] = all[id]; changed = true; delete S.todo[id]; } }
      else for (const id of want) { const e = await net(mine('e/' + id + '.json')); if (e) { S.e[id] = e; changed = true; delete S.todo[id]; } }
      const p = await net(mine('p.json')); if (p && (p.at || 0) > (S.prof.at || 0)) { S.prof = p; changed = true; }
      S.stamp = stamp;
    }
    const todo = Object.keys(S.todo);
    if (todo.length) {
      for (const id of todo) {
        if (id === '_p') await net(mine('p.json'), 'PUT', S.prof);
        else { const c = S.e[id].c; await net(mine('e/' + id + '.json'), 'PUT', S.e[id]); await net(mine('i/' + id + '.json'), 'PUT', c); if (S.e[id].c !== c) continue; }
        delete S.todo[id];
      }
      S.stamp = Date.now(); await net(mine('s.json'), 'PUT', S.stamp);
      await net('train/sum/' + S.me + '.json', 'PUT', summary());
    }
    S.online = true;
    await saveLocal();
  } catch (e) { S.online = false; }
  syncing = false; drawTop();
  if (changed && ['home', 'games', 'card', 'pets', 'badges', 'game'].includes(S.page)) draw();
}
// Für die Runde: nur das, was man selbst freigibt.
function summary() {
  const vis = S.prof.vis || 'all', c = card(), base = {t: Date.now(), vis, n: shortName(c)};
  if (vis === 'none') return base;
  const l = list(), now = Date.now(), span = d => l.filter(e => now - e.at < d * 864e5), sum = a => ({n: new Set(a.map(e => dayKey(e.at))).size, d: a.reduce((m, e) => m + C.dartsOf(e), 0)});
  base.w = sum(span(7)); base.m = sum(span(30)); base.a = sum(l); base.last = l.length ? l[l.length - 1].at : 0;
  if (vis === 'days') return base;
  base.b = {};
  for (const b of ['s', 'e']) { const r = C.rank(l, b), t = trend(pick(l, 'match', b), 'match'), rec = {}; for (const g of Object.keys(GAMES)) { const x = record(pick(l, g, b), g); if (x && GAMES[g].cat !== 'boss') rec[g] = mainOf(x); } base.b[b] = {avg: r && r.avg, rank: r && r.icon + ' ' + r.name, tr: t ? t.dir : 0, rec}; }
  return base;
}
// ---------- Kleine Helfer ----------
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 3200); }
function sheet(html) { const s = document.createElement('div'); s.className = 'sheet'; s.innerHTML = '<div>' + html + '</div>'; s.onclick = e => { if (e.target === s) s.remove(); }; document.body.append(s); return s; }
const closeSheet = () => document.querySelectorAll('.sheet').forEach(s => s.remove());
function confetti() { const c = document.createElement('div'); c.className = 'conf'; c.innerHTML = Array.from({length: 70}, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#2ecc71', '#ffc94a', '#3ba7ff', '#e5484d', '#a970ff'][i % 5]};animation-duration:${1.8 + (i % 7) * .35}s;animation-delay:${(i % 9) * .09}s"></i>`).join(''); document.body.append(c); setTimeout(() => c.remove(), 5000); }
let sayQ = [];
function speak(t) { if (S.prof.voice) say(t); }
// Mehrere Sätze desselben Moments werden zusammen gesprochen. Solange pausiert das Mikrofon, sonst hört es sich selbst.
function say(t) { sayQ.push(t); if (sayQ.length === 1) setTimeout(() => { const x = sayQ.join('. '); sayQ = []; sayNow(x); }, 40); }
function sayNow(t) {
  if (window.Sprich) { window.Sprich.postMessage(t); return; }
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; u.rate = 1.05; if (Mic.live) { Mic.hush(true); u.onend = u.onerror = () => Mic.hush(false); } speechSynthesis.speak(u); } catch (e) { Mic.hush(false); }
}
// ---------- Mikrofon ----------
const Web = window.SpeechRecognition || window.webkitSpeechRecognition;
const Mic = {
  on: LS.get('mic', false), live: false, open: false, rec: null, quiet: false, at: Date.now(), state: '',
  // Android-App: Erkennung des Handys, sonst die des Browsers.
  has: () => !!(window.Ohr || (Web && !window.Sprich)), old: () => !!window.Sprich && !window.Ohr,
  want() { if (document.hidden || !S.me) return false; if (S.page === 'settings') return !!S.f.vtest; return Mic.on && (S.page === 'play' || S.page === 'result'); },
  sync() { const w = Mic.want(), open = S.page === 'settings' && S.f.vtest === 'word'; if (w && (!Mic.live || Mic.open !== open)) { if (Mic.live) Mic.halt(); Mic.start(open); } else if (!w && Mic.live) Mic.halt(); },
  start(open) {
    if (!Mic.has()) return; Mic.live = true; Mic.open = open; Mic.quiet = false; Mic.at = Date.now(); Mic.state = 'startet …';
    if (window.Ohr) { window.Ohr.postMessage(JSON.stringify({cmd: 'start', words: open ? null : Vo.words(S.prof.words)})); return; }
    const r = Mic.rec = new Web(); r.lang = 'de-DE'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 6;
    r.onstart = () => Mic.show('hört zu'); r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) Mic.got([...e.results[i]].map(x => x.transcript), e.results[i].isFinal); };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') Mic.fail('Bitte das Mikrofon für BassTrain erlauben.'); }; r.onend = () => { if (Mic.rec === r && Mic.live && !Mic.quiet) setTimeout(() => { if (Mic.rec === r && Mic.live && !Mic.quiet) try { r.start(); } catch (e) {} }, 300); };
    try { r.start(); } catch (e) { Mic.fail('Das Mikrofon geht hier nicht.'); }
  },
  halt() { Mic.live = false; if (window.Ohr) window.Ohr.postMessage('{"cmd":"stop"}'); const r = Mic.rec; Mic.rec = null; if (r) try { r.abort(); } catch (e) {} },
  hush(q) { Mic.quiet = q; const r = Mic.rec; if (!r) return; try { if (q) r.abort(); else if (Mic.live) setTimeout(() => { if (Mic.rec === r && !Mic.quiet) try { r.start(); } catch (e) {} }, 250); } catch (e) {} },
  fail(t) { Mic.halt(); Mic.on = false; LS.set('mic', false); S.f.vtest = null; toast(t); if (S.page === 'play' || S.page === 'settings') draw(); },
  got(a, final) { a = a.map(t => t.trim()).filter(Boolean); if (!Mic.live || Mic.quiet || !a.length) return; if (!final) { Mic.show('„' + a[0] + '“', 1); return; } hear(a); },
  show(t, soft) { Mic.state = t; const e = $('heard'); if (e) { e.textContent = t; e.style.opacity = soft ? .6 : 1; } },
};
window.ohr = e => { if (e.error) Mic.fail(e.error); else if (e.state) Mic.show(e.state); else if (e.t != null) Mic.got(e.t, e.final); };
const micBar = () => Mic.has() || Mic.old() ? `<div class="micbar"><button class="${Mic.on ? 'on' : ''}" onclick="A.mic()" aria-label="Mikrofon">🎤 ${Mic.on ? 'An' : 'Aus'}</button><span id="heard">${Mic.on ? esc(Mic.state) : 'Sprich deine Würfe an'}</span></div>` : '';
const loud = t => String(t).replace(/\bT(\d+)/g, 'Triple $1').replace(/\bD(\d+)/g, 'Doppel $1').replace(/\bS(\d+)/g, 'Single $1');
const plainTxt = t => String(t).replace(/[^\wäöüÄÖÜß .,:%-]/g, '').replace(/\s+/g, ' ').trim();
function hitWords(a) { const n = a.filter(x => x !== '0').length; if (a.every(x => x === '0')) return a.length === 1 ? 'daneben' : ['', '', 'zweimal', 'dreimal'][a.length] + ' daneben'; if (a.every(x => x === 'H' || x === '0')) return a.length === 1 ? 'Treffer' : ['', 'ein', 'zwei', 'drei'][n] + ' Treffer'; return a.map(x => ({S: 'Single', D: 'Double', T: 'Triple', O: '25', B: 'Bull', N: 'Single', H: 'Treffer', 0: 'daneben'}[x])).join(', '); }
// Ein fertiger Satz vom Mikrofon.
function hear(alts) {
  let text = alts[0];
  if (S.page === 'settings') { if (S.f.vtest !== 'word') text = Vo.choose(alts, {btn: 'hit'}, S.prof.words); S.f.vheard = text; if (S.f.vtest === 'word') { S.f.vword = text; S.f.vtest = null; } const y = scrollY; draw(); scrollTo(0, y); return; }
  const r = S.run, play = S.page === 'play' && r, s = play && C.play(r.g, r.o, r.t), own = S.prof.words;
  const no = t => { Mic.show('„' + text + '“ – ' + t); }, echo = t => { if (!S.prof.noecho) say(t); };
  text = Vo.choose(alts, play ? {btn: s.btn, dart: s.dart} : {}, own);
  let p = Vo.parse(text, play ? {btn: s.btn, dart: s.dart} : {}, own);
  if (p.k === 'none') { no('nicht verstanden'); return; }
  Mic.at = Date.now();
  if (p.k === 'cmd') { if (p.c === 'off') { A.mic(); say('Mikrofon ist aus'); return; } Mic.state = '„' + text + '“'; play ? cmdPlay(p.c, r, s, no) : cmdDone(p.c, no); return; }
  if (!play) { no('sag „nochmal“ oder „nächstes Spiel“'); return; }
  if (p.fix) { const l = S.f.vl; if (S.f.vd) S.f.vd = null; else if (l && l.to === r.t.length) r.t.length = l.from; else if (s.btn === 'num' || s.btn === 'co') r.t.pop(); else { no('sag erst „zurück“'); return; } S.f.vl = null; const q = C.play(r.g, r.o, r.t); p = Vo.parse(text, {btn: q.btn, dart: q.dart}, own); if (p.k === 'none') { no('nicht verstanden'); draw(); return; } }
  const from = r.t.length, cur = C.play(r.g, r.o, r.t);
  if (cur.btn === 'num') {
    let n = p.n, info = '';
    if (p.k === 'darts') { let d = (S.f.vd || []).concat(p.d); if (d.length > 3) d = p.d; S.f.vd = d; info = d.map(Vo.short).join(' · '); n = d.reduce((a, x) => a + Vo.pts(x), 0); if (d.length < 3) { Mic.state = info + ' – weiter, oder sag „fertig“'; draw(); return; } }
    putNum(n, from, info, echo, no); return;
  }
  const done = []; for (const x of p.d) { const q = C.play(r.g, r.o, r.t); if (q.done || (done.length && q.btn !== cur.btn)) break; const k = Vo.against(x, q.t, q.btn); if (k == null) { r.t.length = from; no(q.btn === 'bull' ? 'sag „grün“ oder „Bull“' : q.btn === 'sdt' ? 'sag Single, Double oder Triple' : 'passt hier nicht'); return; } r.t.push(k); done.push(k); }
  S.f.vl = {from, to: r.t.length}; Mic.state = '✓ ' + hitWords(done) + ' · „' + text + '“'; echo(hitWords(done)); A.step();
}
function putNum(n, from, info, echo, no) { S.f.vd = null; if (n > 180 || C.IMPOSSIBLE.includes(n)) { no(n + ' geht mit 3 Darts nicht'); draw(); return; } S.f.vl = {from, to: from + 1}; Mic.state = (info ? info + ' = ' : '✓ ') + n; echo(String(n)); A.quick(n); }
function cmdPlay(c, r, s, no) {
  if (c === 'undo') { const l = S.f.vl; if (S.f.vd && S.f.vd.length) { S.f.vd.pop(); if (!S.f.vd.length) S.f.vd = null; draw(); } else if (l && l.to === r.t.length && l.to > l.from) { r.t.length = l.from; S.f.vl = null; A.step(true); } else A.hit('undo'); if (!S.prof.noecho) say('zurück'); return; }
  if (c === 'stop' && s.btn === 'num' && S.f.vd) { putNum(S.f.vd.reduce((a, x) => a + Vo.pts(x), 0), r.t.length, S.f.vd.map(Vo.short).join(' · '), t => { if (!S.prof.noecho) say(t); }, no); return; }
  if (c === 'skip') { if (r.g === 'zd') A.hit('X'); else no('geht nur beim Zufalls-Doppel'); return; }
  if (c === 'stop') { if (r.g === 'zd') A.stopRun(); else no('das Spiel läuft noch'); return; }
  if (c === 'target') { say(r.g === 'st' ? 'Rest ' + s.rest : s.btn === 'num' ? s.t.l : s.btn === 'co' ? 'Mach ' + s.t.n + ' aus' : 'Wirf auf ' + C.say(s.t)); return; }
  if (c === 'score') { say(plainTxt(fmt(s.big) + ' ' + s.bigl + '. ' + (r.g === 'dl' ? (s.step.match(/❤️/g) || []).length + ' Leben übrig' : s.step))); return; }
  if (c === 'way') { const w = s.btn === 'co' ? C.checkout(s.t.n) : r.g === 'st' ? (C.setup(s.rest) || {}).way : null; say(w ? w.map(loud).join(', ') : s.btn === 'co' ? 'Kein direkter Weg' : 'Hier gibt es keinen Weg'); return; }
  no('erst das Spiel zu Ende spielen');
}
function cmdDone(c, no) {
  const e = S.e[S.arg];
  if (c === 'again' && e && e.t && GAMES[e.g].tap) { A.again(e.id); return; }
  if (c === 'next' && S.plan) { const g = S.plan.list[S.plan.i]; if (GAMES[g].tap) { optForm(g, 'tapo'); A.tap(g); } else { A.planGo(); say(GAMES[g].n + '. Spiel in Autodarts und trag es danach ein'); } return; }
  if (c === 'next') { say('Du spielst gerade keine Trainingsrunde'); return; } if (c === 'undo') { say('Das Spiel ist schon gespeichert'); return; } no('geht hier nicht');
}
setInterval(() => { if (Mic.live && Mic.on && Date.now() - Mic.at > 6e5) { Mic.on = false; LS.set('mic', false); say('Mikrofon ist aus'); Mic.halt(); toast('🎤 Mikrofon nach 10 Minuten ohne Wurf ausgeschaltet.'); draw(); } }, 15000);
let lock = null;
async function awake(on) {
  if (window.Wach) { window.Wach.postMessage(on ? '1' : '0'); return; }
  try { if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } else if (!on && lock) { lock.release(); lock = null; } } catch (e) {}
}
const date = t => new Date(t).toLocaleDateString('de-DE', {day: 'numeric', month: 'short'}) + (new Date(t).getFullYear() === new Date().getFullYear() ? '' : ' ' + new Date(t).getFullYear());
const val = (g, v) => v == null ? '–' : fmt(v, GAMES[g].main === 'mpr' ? 2 : undefined) + (GAMES[g].unit === '%' ? ' %' : '');
const bName = b => b === 'e' ? 'E-Dart' : 'Steeldart', bIcon = b => b === 'e' ? '⚡' : '🎯';
const arrow = t => !t || !t.dir ? '<span class="muted">● gleich</span>' : t.dir > 0 ? '<b class="up">▲ besser</b>' : '<b class="down">▼ schwächer</b>';
const fig = (n, w, cls) => `<img src="../fig/${n}.png" alt="" class="${cls || ''}" style="width:${w}px;height:${w}px;object-fit:contain">`;
const avatar = (c, size) => `<div class="cav" style="--c:#55f0a0;width:${size}px;height:${size}px;font-size:${size * .36}px">${c.photo ? `<img src="data:image/jpeg;base64,${esc(c.photo)}" alt="">` : esc(shortName(c).slice(0, 2).toUpperCase())}</div>`;
const gamesFor = cat => Object.values(GAMES).filter(g => g.cat === cat);
function crow(c, icon, name, text, right, click) { return `<div class="crow" style="--c:${c}" onclick="${click}"><div class="cav">${icon}</div><div class="cmid"><b>${esc(name)}</b><small>${text}</small></div>${right === '' ? '' : `<div class="cpts">${right}</div>`}</div>`; }
// ---------- Seitenwechsel ----------
function go(page, arg, keep) { if (!keep) { S.hist.push([S.page, S.arg]); if (S.hist.length > 30) S.hist.shift(); } if (page !== S.page) S.f.vtest = null; S.page = page; S.arg = arg === undefined ? null : arg; if (page !== 'play') awake(false); closeSheet(); draw(); window.scrollTo(0, 0); }
function back() { const h = S.hist.pop() || ['home', null]; go(h[0], h[1], true); }
function drawTop() {
  const open = Object.keys(S.todo || {}).length, st = !S.me ? '' : S.online === false ? '🟡 offline, wird später gesendet' : open ? '🟡 wird gesendet' : S.online ? '🟢 gespeichert' : '⚪ verbinde …';
  const root = ['home', 'games', 'card', 'pets', 'badges', 'login'].includes(S.page);
  $('top').innerHTML = (root ? `<img src="icon-192.png" alt=""><b>BassTrain</b>` : `<button onclick="A.back()">‹ Zurück</button>`) + `<span>${st}</span>`;
}
function draw() {
  drawTop();
  document.body.classList.toggle('playing', S.page === 'play');
  const nav = [['home', '🏠', 'Start'], ['games', '🎯', 'Spiele'], ['card', '🪪', 'Karte'], petsOn() && ['pets', '🐲', 'Dartomon'], ['badges', '🏅', 'Abzeichen']].filter(Boolean);
  const on = {enter: 'games', game: 'games', start: 'games', play: 'games', result: 'games'}[S.page] || S.page;
  const ready = S.me && S.pin && allowed(S.me);
  $('nav').innerHTML = ready && S.page !== 'play' ? '<div>' + nav.map(n => `<button class="${on === n[0] ? 'on' : ''}" onclick="A.nav('${n[0]}')"><span>${n[1]}</span>${n[2]}</button>`).join('') + '</div>' : '';
  let html;
  try { html = !S.me || !S.pin ? P.login() : !allowed(S.me) ? P.locked() : (P[S.page] || P.home)(S.arg); }
  catch (e) { html = '<div class="card">Da ist etwas schiefgelaufen: ' + esc(e.message) + '<button class="go" onclick="A.nav(\'home\')">Zur Startseite</button></div>'; console.error(e); }
  $('view').innerHTML = html;
  if (after[S.page]) after[S.page](S.arg);
  Mic.sync();
}
const after = {};
// ---------- Diagramm ----------
function chart(points, o) {
  o = o || {}; const w = 360, h = o.h || 165, v = points.map(p => p.y).concat(o.ref != null ? [o.ref] : []).concat(o.lines || []);
  if (!points.length) return '<div class="card muted">Noch keine Werte für ein Diagramm.</div>';
  let lo = Math.min(...v), hi = Math.max(...v); if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * .12; lo -= pad; hi += pad; if (!o.neg && lo < 0) lo = 0;
  const X = i => points.length === 1 ? (w + 30) / 2 : 42 + i * (w - 58) / (points.length - 1), Y = a => h - 24 - (a - lo) / (hi - lo) * (h - 42), c = o.c || '#2ecc71';
  let s = `<svg class="form" viewBox="0 0 ${w} ${h}" role="img" aria-label="Verlauf">`;
  for (const a of [lo + pad * .9, (lo + hi) / 2, hi - pad * .9]) s += `<path d="M42 ${Y(a)}H${w - 14}" stroke="#2b3136"/><text x="36" y="${Y(a) + 4}" text-anchor="end" font-size="11" fill="#9aa5ad">${fmt(Math.abs(a) >= 100 ? Math.round(a) : C.r1(a))}</text>`;
  for (const a of o.lines || []) s += `<path d="M42 ${Y(a)}H${w - 14}" stroke="#ffc94a" stroke-dasharray="2 4"/><text x="${w - 14}" y="${Y(a) - 4}" text-anchor="end" font-size="10" fill="#ffc94a">${a === 27 ? '' : a}</text>`;
  if (o.ref != null) s += `<path d="M42 ${Y(o.ref)}H${w - 14}" stroke="#3ba7ff" stroke-width="2" stroke-dasharray="7 5"/>`;
  const p = points.map((q, i) => X(i).toFixed(1) + ',' + Y(q.y).toFixed(1)).join(' ');
  if (points.length > 1) s += `<polygon points="42,${h - 24} ${p} ${X(points.length - 1)},${h - 24}" fill="${c}" opacity=".14"/><polyline points="${p}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`;
  if (points.length < 45) points.forEach((q, i) => { s += `<circle cx="${X(i)}" cy="${Y(q.y)}" r="${i === points.length - 1 ? 5.5 : 3.5}" fill="${q.star ? '#ffc94a' : c}"/>`; });
  const lab = [0, points.length > 4 ? Math.floor((points.length - 1) / 2) : null, points.length - 1].filter((x, i, a) => x != null && a.indexOf(x) === i);
  lab.forEach(i => { s += `<text x="${X(i)}" y="${h - 7}" text-anchor="${points.length === 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}" font-size="11" fill="#9aa5ad">${esc(points[i].l)}</text>`; });
  return s + '</svg>';
}
function disc(data, doubles) {
  // Dartscheibe: grün sitzt, gelb geht so, rot üben.
  const order = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], col = k => { const x = data[k]; if (!x || !x[1]) return '#333b42'; const q = x[0] / x[1]; const [a, b] = doubles ? [.22, .1] : [.5, .28]; return q >= a ? '#2ecc71' : q >= b ? '#ffc94a' : '#e5484d'; };
  const P0 = (r, a) => [180 + r * Math.sin(a), 180 - r * Math.cos(a)].map(x => x.toFixed(1)).join(' ');
  let s = '<svg viewBox="0 0 360 360" style="width:100%;max-width:420px;display:block;margin:0 auto"><circle cx="180" cy="180" r="176" fill="#0b0e10"/>';
  order.forEach((n, i) => {
    const a = (i - .5) * Math.PI / 10, b = (i + .5) * Math.PI / 10, [r, R] = doubles ? [104, 142] : [34, 142];
    if (doubles) s += `<path d="M${P0(30, a)}L${P0(100, a)}A100 100 0 0 1 ${P0(100, b)}L${P0(30, b)}Z" fill="${i % 2 ? '#e8d9c3' : '#1b2024'}" opacity=".25"/>`;
    s += `<path d="M${P0(r, a)}L${P0(R, a)}A${R} ${R} 0 0 1 ${P0(R, b)}L${P0(r, b)}A${r} ${r} 0 0 0 ${P0(r, a)}Z" fill="${col(n)}" stroke="#0b0e10" stroke-width="2"/>`;
    const m = i * Math.PI / 10, x = data[n]; s += `<text x="${180 + 159 * Math.sin(m)}" y="${180 - 159 * Math.cos(m) + 6}" text-anchor="middle" font-size="17" font-weight="900" fill="#fff">${n}</text>`;
    if (x && x[1]) { const q = doubles ? 123 : 112; s += `<text x="${180 + q * Math.sin(m)}" y="${180 - q * Math.cos(m) + 4}" text-anchor="middle" font-size="11.5" font-weight="900" fill="#10151a">${Math.round(100 * x[0] / x[1])}</text>`; }
  });
  const x = data[25]; s += `<circle cx="180" cy="180" r="27" fill="${col(25)}" stroke="#0b0e10" stroke-width="2"/><text x="180" y="184" text-anchor="middle" font-size="12" font-weight="900" fill="#10151a">${x && x[1] ? Math.round(100 * x[0] / x[1]) : 'Bull'}</text></svg>`;
  return s;
}
// ---------- Seiten ----------
const P = {};
P.login = () => {
  const ch = S.f.who;
  if (!ch) {
    const l = S.cards.filter(c => allowed(c.id));
    if (!S.cards.length) return `<div style="text-align:center;padding-top:30px"><img src="icon-512.png" style="width:150px;border-radius:34px" alt=""><h2>BassTrain</h2><p>${S.online === false ? 'Keine Verbindung. Zum ersten Anmelden brauchst du Internet.' : 'Verbinde …'}</p>${S.online === false ? '<button class="go" onclick="location.reload()">Nochmal</button>' : ''}</div>`;
    return `<div style="text-align:center"><img src="icon-512.png" style="width:120px;border-radius:28px;margin-top:14px" alt=""><h2>Wer bist du?</h2></div>` + l.map(c => `<button class="name" onclick="A.who(${c.id})" style="display:flex;align-items:center;gap:12px">${avatar(c, 44)}<b>${esc(c.name)}</b></button>`).join('') + `<div class="card muted">🔒 Dein Name fehlt? Dann bist du noch nicht freigegeben. ${esc(adminName())} schaltet dich frei.</div>`;
  }
  const c = card(ch), known = (S.meta.pk || {})[ch];
  return `<button class="small" onclick="A.who(null)">‹ Zurück</button><div style="text-align:center;margin-top:8px">${avatar(c, 90).replace('class="cav"', 'class="cav" id="x"').replace('style="', 'style="margin:0 auto;')}<h2>${esc(c.name)}</h2></div>` + (known ? `<p class="muted">Dein Passwort aus Bass Spieler:</p><input type="password" id="pw" autocomplete="current-password" onkeydown="if(event.key==='Enter')A.login()"><button class="go" onclick="A.login()">Anmelden</button>` : `<div class="card">Du hast noch kein Passwort. Öffne einmal <b>Bass Spieler</b>, tippe auf deinen Namen und vergib dort eins. Danach kannst du dich hier anmelden.</div><button class="go grey" onclick="A.reload()">Nochmal prüfen</button>`);
};
P.locked = () => `<div style="text-align:center;padding-top:40px"><div style="font-size:70px">🔒</div><h2>Noch nicht freigegeben</h2><p>${esc(adminName())} testet BassTrain gerade selbst. Sobald du freigeschaltet bist, geht es hier los.</p><button class="go grey" onclick="A.reload()">Nochmal prüfen</button><button class="small" onclick="A.logout()">Abmelden</button></div>`;
const boards = () => `<div class="boards"><button class="${S.board === 's' ? 'on' : ''}" onclick="A.board('s')">🎯 Steeldart</button><button class="e ${S.board === 'e' ? 'on' : ''}" onclick="A.board('e')">⚡ E-Dart</button></div>`;
function planBar() {
  if (!S.plan) return ''; const g = S.plan.list[S.plan.i];
  return `<div class="card" style="border:2px solid #ffc94a"><b style="color:#ffc94a">🗒️ Dein Training: ${S.plan.i + 1} von ${S.plan.list.length}</b><div class="bar"><i style="width:${100 * S.plan.i / S.plan.list.length}%"></i></div><button class="go" onclick="A.planGo()">${GAMES[g].i} ${esc(GAMES[g].n)} starten</button><div class="row2" style="margin-top:8px"><button class="small" style="margin:0" onclick="A.planSkip()">Überspringen</button><button class="small" style="margin:0" onclick="A.planEnd()">Beenden</button></div></div>`;
}
// Leistungstest: nach 3 Trainingstagen zum ersten Mal, danach alle 30 Tage erinnern.
function testDue(l, b) {
  const x = pick(l, 'lt', b), last = x.length ? x[x.length - 1].at : 0; if (S.plan || (last ? Date.now() - last < 30 * 864e5 : new Set(l.filter(e => e.b === b).map(e => dayKey(e.at))).size < 3)) return '';
  return `<div class="card" style="border:1px solid #ff7a3d;cursor:pointer" onclick="A.open('lt')"><b style="color:#ff9a6a">📋 Zeit für deinen Leistungstest</b><div class="muted">${last ? 'Der letzte war am ' + date(last) + '. Bist du besser geworden?' : 'Einmal spielen, dann siehst du jeden Monat, ob du besser wirst.'} Dauert etwa 15 Minuten.</div></div>`;
}
P.home = () => {
  const l = list(), b = S.board, c = card(), r = C.rank(l, b), sug = C.suggest(l, b, Date.now()).slice(0, 2), last = l.filter(e => e.b === b).pop(), pets = petsOn() ? C.pets(l) : [];
  const rows = Object.values(GAMES).map(g => { const x = pick(l, g.id, b); if (!x.length || g.cat === 'boss') return null; const e = x[x.length - 1], same = x.filter(y => variant(y) === variant(e)), t = trend(same, g.id), rec = record(same, g.id); return {at: e.at, h: crow(g.c, g.i, g.n + (variant(e) && g.opts.length && g.id !== 'match' ? ' · ' + variant(e) : ''), (t ? arrow(t) + ' · ' : '') + (rec ? 'Rekord ' + val(g.id, mainOf(rec)) : date(e.at)), val(g.id, mainOf(e)), `A.go('game','${g.id}')`)}; }).filter(Boolean).sort((x, y) => y.at - x.at);
  const goals = (S.prof.goals || []).filter(x => x.b === b).map(goalRow).join('');
  return boards() + `<div class="ehead" style="display:flex;align-items:center;gap:12px;text-align:left" onclick="A.nav('card')">${avatar(c, 58)}<div style="flex:1;min-width:0"><b style="font-size:20px;font-style:italic">${esc(shortName(c).toUpperCase())}</b><div style="color:${r ? r.color : '#aab'};font-weight:800">${r ? r.icon + ' ' + r.name : 'Noch kein Rang'}</div><div class="muted">${r ? (r.next ? 'noch ' + fmt(r.next.need) + ' bis ' + r.next.name : 'höchster Rang!') : 'Spiel ein Match, dann bekommst du einen'}</div></div>${pets.slice(0, 2).map(p => fig(p.k + p.stage, 46)).join('')}</div>`
    + (S.run ? `<div class="card" style="border:2px solid #3ba7ff"><b>⏸️ Angefangen: ${esc(GAMES[S.run.g].n)}</b><div class="row2" style="margin-top:8px"><button class="go" style="margin:0" onclick="A.resume()">Weiter</button><button class="go grey" style="margin:0" onclick="A.drop()">Verwerfen</button></div></div>` : '')
    + planBar() + testDue(l, b) + `<button class="go" onclick="A.nav('games')">➕ Training eintragen oder spielen</button>`
    + `<div class="card" style="border:1px solid #ffc94a"><b style="color:#ffc94a">💡 Was soll ich heute üben?</b>${sug.map(x => `<div class="row" onclick="A.open('${x.g}')" style="cursor:pointer"><span>${GAMES[x.g].i} ${esc(GAMES[x.g].n)}</span><b class="muted" style="text-align:right;white-space:normal">${esc(x.why)}</b></div>`).join('')}<div class="muted" style="margin-top:10px">⏱️ Training nach Zeit: Wie lange hast du?</div><div class="strip" style="margin:6px 0 0">${[10, 20, 30, 45].map(m => `<button onclick="A.time(${m})">${m} Min.</button>`).join('')}</div></div>`
    + `<button class="name" style="margin:8px 0;font-size:16px;padding:13px" onclick="A.round()">🔁 <b>Meine Trainingsrunde</b><div class="muted">${(S.prof.round || ROUND).map(g => GAMES[g].i).join(' ')} nacheinander</div></button>`
    + `<button class="name" style="margin:8px 0;font-size:16px;padding:13px" onclick="A.go('stats')">📊 <b>Meine Statistik</b><div class="muted">Überblick, alle Spiele, Verlauf und Rekorde</div></button>`
    + (rows.length ? `<h3>Wie läuft es? ${bIcon(b)}</h3>` + rows.slice(0, 7).map(x => x.h).join('') : `<div class="card muted">Noch kein Training auf ${bName(b)}. Such dir oben ein Spiel aus.</div>`)
    + (goals ? '<h3>🎯 Ziele</h3>' + goals : '')
    + `<h3>Mehr</h3><div class="more">${[['group', '👥', 'Die Runde'], ['doubles', '🗺️', 'Doppel-Landkarte'], ['steel', '⚖️', 'Steel gegen E-Dart'], ['tour', '🏆', 'Training gegen Turnier'], ['month', '📅', 'Monatsrückblick'], ['year', '🎆', 'Jahresrückblick'], ['goals', '🎯', 'Ziele'], ['settings', '⚙️', 'Einstellungen'], isAdmin() && ['admin', '🛠️', 'Verwaltung']].filter(Boolean).map(x => `<button onclick="A.go('${x[0]}')"><span>${x[1]}</span>${x[2]}</button>`).join('')}</div>`;
};
const ROUND = ['atc', 'rtw', 'bob', 'seg', 'cu', 'match'];
P.games = () => {
  const l = list(), b = S.board, cats = [['auto', b === 'e' ? '⚡ Automat' : '🎯 Autodarts'], ['bt', '🏋️ BassTrain'], petsOn() && ['boss', '👹 Boss']].filter(Boolean);
  if (S.cat === 'boss' && !petsOn()) S.cat = 'auto';
  const text = {auto: b === 'e' ? 'Am Automaten spielen und das Ergebnis eintippen. Spiele mit 👆 kannst du auch direkt hier antippen.' : 'In Autodarts spielen, dann Foto machen oder Werte eintippen. Spiele mit 👆 gehen auch ohne Autodarts.', bt: 'Du wirfst, tippst deine Treffer an, BassTrain zählt.', boss: 'Triff das angesagte Ziel. Jeder Treffer macht Schaden.'}[S.cat];
  let h = boards() + `<div class="strip">${cats.map(c => `<button class="${S.cat === c[0] ? 'on' : ''}" onclick="A.cat('${c[0]}')">${c[1]}</button>`).join('')}</div><div class="muted" style="margin-bottom:4px">${text}</div>` + planBar();
  if (S.cat === 'boss') return h + bossMenu(l);
  for (const g of gamesFor(S.cat)) { const x = pick(l, g.id, b), rec = record(x, g.id); h += crow(g.c, g.i, g.n + (g.tap && g.cat === 'auto' ? ' 👆' : ''), rec ? 'Rekord ' + val(g.id, mainOf(rec)) + (variant(rec) && g.opts.length ? ' · ' + esc(variant(rec)) : '') + ' · ' + x.length + '×' : 'etwa ' + g.min + ' Minuten · noch nie gespielt', '▶', `A.open('${g.id}')`); }
  return h;
};
// Spiel antippen: Auswahl, was man machen will.
P.start = id => {
  const g = GAMES[id], b = S.board, l = pick(list(), id, b), rec = record(l, id);
  return `<div style="text-align:center;font-size:54px;margin-top:4px">${g.i}</div><h2 style="text-align:center">${esc(g.n)} <button onclick="A.rule('${id}')" style="width:34px;height:34px;border-radius:50%;font-weight:900">?</button></h2><div style="text-align:center" class="muted">${bIcon(b)} ${bName(b)}${rec ? ' · Rekord ' + val(id, mainOf(rec)) : ''}</div>`
    + (g.tap ? optForm(id, 'tapo') + (id === 'zd' ? zdChoice() : '') + `<button class="go" style="padding:22px" onclick="A.tap('${id}')">👆 Jetzt spielen und antippen</button>` : '')
    + (g.cat === 'auto' ? `<button class="go ${g.tap ? 'grey' : ''}" style="padding:22px" onclick="A.go('enter','${id}')">${b === 's' ? '📷 Ergebnis eintragen' : '⌨️ Ergebnis eintippen'}</button>` : '')
    + `<button class="go grey" onclick="A.go('game','${id}')">📈 Kurven und Rekorde</button><div class="card muted">${esc(g.rule)}</div>`;
};
// Zufalls-Doppel: welche Doppel kommen dran?
function zdPool(o) { const base = o.sel === 'Eigene' ? (o.own || []).slice() : o.sel === 'Schwache' ? C.weakDoubles(list(), S.board) : []; return base.length ? base.concat(o.bull === 'Dabei' ? [25] : []) : o.sel === 'Eigene' ? [] : C.defPool(o); }
function zdChoice() {
  const o = S.f.tapozd; if (o.sel === 'Eigene') return `<div class="card"><b>Tippe deine Doppel an</b><div class="pick zdp">${Array.from({length: 20}, (_, i) => i + 1).map(n => `<button class="${(o.own || []).includes(n) ? 'on' : ''}" onclick="A.zdOwn(${n})">D${n}</button>`).join('')}</div></div>`;
  if (o.sel === 'Schwache') { const w = C.weakDoubles(list(), S.board); return `<div class="card muted">${w.length ? 'Deine schwächsten sind gerade: <b style="color:#fff">' + w.map(n => 'D' + n).join(', ') + '</b>' : "Dafür fehlen noch Würfe auf deine Doppel, bis dahin kommen alle dran. Am schnellsten geht es mit Bob's 27 oder diesem Spiel."}</div>`; } return '';
}
const zdLimit = o => /Minuten/.test(o.goal || '') ? parseInt(o.goal, 10) * 6e4 : 0;
const clock = r => { const z = Math.max(0, zdLimit(r.o) - (r.ms || 0)), q = Math.ceil(z / 1000); return z ? '⏱️ ' + Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0') : '⏰ Letzter Dart'; };
setInterval(() => { const r = S.run; if (S.page !== 'play' || !r || r.g !== 'zd' || !zdLimit(r.o) || document.hidden) return; const was = r.ms || 0; r.ms = was + 1000; if (r.ms % 5000 === 0) LS.set('run', r); const c = $('clock'); if (c) c.textContent = clock(r); if (was < zdLimit(r.o) && r.ms >= zdLimit(r.o)) { toast('⏰ Zeit um! Der nächste Dart ist der letzte.'); speak('Zeit um, letzter Dart'); } }, 1000);
function optForm(id, name) {
  const g = GAMES[id], o = S.f[name + id] || (S.f[name + id] = Object.assign(C.defaults(id), LS.get('opt-' + id, {}))); if (!g.opts.length) return '';
  return `<div class="card">${g.opts.map(x => `<div class="in"><span>${x.l}</span><select onchange="A.opt('${name}','${id}','${x.k}',this.value)">${x.o.map(v => `<option ${String(o[x.k]) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`).join('')}${id === 'seg' ? `<div class="in"><span>${o.end === 'Hits' ? 'Trefferanzahl' : 'Anzahl Darts'}</span><input inputmode="numeric" value="${esc(o.n || (o.end === 'Hits' ? 5 : 30))}" onchange="A.opt('${name}','${id}','n',this.value)"></div>` : ''}</div>`;
}
// ---------- Eintragen ----------
P.enter = arg => {
  const [id, eid] = String(arg).split('|'), g = GAMES[id];
  let f = S.f.form;
  if (!f || f.g !== id || (f.eid || '') !== (eid || '')) {
    const e = eid && S.e[eid];
    f = S.f.form = e ? {g: id, eid, id: eid, b: e.b, v: Object.assign({}, e.v), o: Object.assign({}, e.o), at: e.at, legs: e.legs, ref: e.ref, src: {}, done: {}} : {g: id, id: newId(), b: S.board, v: {}, o: Object.assign(C.defaults(id), LS.get('opt-' + id, {})), at: Date.now(), src: {}, done: {}};
    if (!e) g.fields.forEach(x => { if (x.d) f.v[x.k] = x.d; }); if (!e && id === 'seg' && f.o.n && f.o.end === 'Hits') f.v.hits = Number(f.o.n);
    S.f['ento' + id] = f.o;
  }
  const ph = {stat: ['📊', 'Statistik'], heat: ['🔥', 'Heatmap'], break: ['📋', 'Aufschlüsselung'], end: ['📷', 'Endbild']};
  const photos = f.b === 's' ? `<div class="ph">${g.photos.map(p => `<label class="${f.done[p] ? 'done' : ''}"><i>${f.done[p] ? '✅' : ph[p][0]}</i>${ph[p][1]}<input type="file" accept="image/*" ${p === 'break' ? 'multiple' : ''} onchange="A.photo('${p}',this)"></label>`).join('')}</div>${g.photos[0] === 'end' ? '<div class="muted">Foto machen, <b>bevor</b> du in Autodarts auf „Beenden“ tippst.</div>' : '<div class="muted">Fotos sind freiwillig, du kannst auch alles eintippen.</div>'}<div id="msg" class="warn">${f.msg || ''}</div>` : '';
  const opp = id === 'match' || id === 'cr' ? `<div class="strip">${['Allein', 'Computer', 'Kumpel'].map(x => `<button class="${(f.o.opp || 'Allein') === x ? 'on' : ''}" onclick="A.opp('${x}')">${x}</button>`).join('')}</div>` + ((f.o.opp || 'Allein') === 'Allein' ? '' : `<div class="card">${f.o.opp === 'Kumpel' ? `<div class="in"><span>Name</span><input value="${esc(f.o.name || '')}" maxlength="20" onchange="A.fo('name',this.value)"></div>` : `<div class="in"><span>Stärke</span><input value="${esc(f.o.name || '')}" maxlength="20" placeholder="z. B. 4" onchange="A.fo('name',this.value)"></div>`}<div class="in"><span>Ergebnis ${Number(f.o.sets) ? '(Sätze)' : '(Legs)'}</span><span style="flex:none"><input inputmode="numeric" style="width:52px!important" value="${esc(f.o.us == null ? '' : f.o.us)}" onchange="A.fo('us',this.value)"> : <input inputmode="numeric" style="width:52px!important" value="${esc(f.o.them == null ? '' : f.o.them)}" onchange="A.fo('them',this.value)"></span></div></div>`) : '';
  const legs = id === 'match' ? `<details class="fold" ${f.legs && f.legs.length ? 'open' : ''}><summary>Werte je Leg <small class="muted">freiwillig</small></summary>${Array.from({length: Math.max(Number(f.o.legs) || 1, (f.legs || []).length)}, (_, i) => `<div class="in"><span>Leg ${i + 1}</span><span style="flex:none"><input inputmode="decimal" style="width:72px!important" placeholder="Avg" value="${f.legs && f.legs[i] && f.legs[i][0] != null ? fmt(f.legs[i][0]) : ''}" onchange="A.leg(${i},0,this.value)"> <input inputmode="numeric" style="width:64px!important" placeholder="Darts" value="${f.legs && f.legs[i] && f.legs[i][1] != null ? f.legs[i][1] : ''}" onchange="A.leg(${i},1,this.value)"></span></div>`).join('')}${f.b === 's' ? '<div class="ph"><label><i>📊</i>Fotos je Leg, der Reihe nach<input type="file" accept="image/*" multiple onchange="A.photo(\'legs\',this)"></label></div>' : ''}</details>` : '';
  return `<h2>${g.i} ${esc(g.n)} ${eid ? 'ändern' : 'eintragen'} <button onclick="A.rule('${id}')" style="width:32px;height:32px;border-radius:50%;font-weight:900;font-size:16px">?</button></h2><span class="chip">${bIcon(f.b)} ${bName(f.b)}</span>` + opp
    + (g.opts.length ? `<details class="fold"><summary>Einstellungen <small class="muted">${esc(variant({g: id, o: f.o}))}${id === 'match' ? ' · ' + f.o.legs + ' Legs' : ''}</small></summary>${optForm(id, 'ento')}</details>` : '') + photos
    + `<div class="card">${g.fields.map(x => `<div class="in"><span>${x.l}${x.must ? ' <b class="up">*</b>' : ''}</span><input id="f-${x.k}" inputmode="${g.neg ? 'text' : 'decimal'}" enterkeyhint="next" class="${f.src[x.k] || ''}" value="${f.v[x.k] == null ? '' : String(f.v[x.k]).replace('.', ',')}" onfocus="this.select()" oninput="A.val('${x.k}',this)" onkeydown="A.next(event,this)"></div>`).join('')}<div id="calc" class="muted" style="padding-top:8px"></div></div>` + legs
    + `<div class="in"><span>Datum</span><input type="date" style="width:170px!important" value="${dayKey(f.at)}" max="${dayKey(Date.now())}" onchange="A.date(this.value)"></div><div id="ghost"></div><button class="go" onclick="A.save()">💾 Speichern</button>${eid ? `<button class="go red" onclick="A.del('${eid}')">🗑️ Löschen</button>` : ''}`;
};
after.enter = () => calc();
function calc() {
  const f = S.f.form, el = $('calc'); if (!f || !el) return;
  const e = C.derive({g: f.g, b: f.b, v: Object.assign({}, f.v), o: f.o}), t = [], g = GAMES[f.g], m = mainOf(e);
  if (['seg', 'cu', 'rc'].includes(f.g) && m != null) t.push(g.label + ': <b class="up">' + val(f.g, m) + '</b>');
  if (f.g === 'rtw' && m != null) t.push('Schnitt pro Feld: <b class="up">' + fmt(m / 21, 1) + '</b>');
  const ref = f.ref && f.ref.avg; if (ref) t.push('Autodarts-Schnitt deiner letzten 100 Legs: ' + fmt(ref));
  el.innerHTML = t.join('<br>');
  const gh = $('ghost'), rec = record(pick(list().filter(x => x.id !== f.eid), f.g, f.b, variant(e)), f.g), gs = ghostOf(f.g, f.b, variant(e), {not: f.eid, now: f.at});
  if (gh) gh.innerHTML = m != null && rec ? `<div class="card" style="border:1px solid #a970ff">👻 ${C.better(f.g, m, mainOf(rec)) ? '<b style="color:#ffc94a">Neuer Rekord!</b> Bisher ' + val(f.g, mainOf(rec)) : m === mainOf(rec) ? 'Genau dein Rekord!' : 'Noch <b>' + val(f.g, C.r2(Math.abs(mainOf(rec) - m))) + '</b> bis zu deinem Rekord ' + val(f.g, mainOf(rec))}${gs && gs.kind === 'best' ? `<div style="margin-top:4px">${vsBest(f.g, m, gs.e)}</div>` : ''}</div>` : '';
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// ---------- Spielen ----------
P.play = () => {
  const r = S.run; if (!r) return P.home();
  const s = C.play(r.g, r.o, r.t), g = GAMES[r.g], boss = s.boss && C.BOSS[s.boss];
  const mark = x => x === '0' ? '❌' : ({S: 'Single', D: 'Double', T: 'Triple', H: '✅', O: '25', B: 'Bull', N: 'Single'}[x] || x);
  const ds = s.btn === 'num' || s.btn === 'co' ? '' : `<div class="ds">${[0, 1, 2].map(i => `<div class="${s.last[i] === undefined ? '' : s.last[i] === '0' ? 'm' : 'h'}">${s.last[i] === undefined ? 'Dart ' + (i + 1) : mark(s.last[i])}</div>`).join('')}</div>`;
  const gh = ghost(r, s), lab = s.btn === 'num' ? '' : `<div class="target ${s.t.l.length > 3 ? 'long' : ''}"><span class="muted">${s.btn === 'co' ? 'Mach aus' : 'Wirf auf'}</span><b style="${boss ? 'font-size:min(17vw,84px);color:#ffc94a' : ''}">${esc(s.t.l)}</b></div>`;
  const way = s.btn === 'co' ? `<div style="text-align:center;min-height:30px;font-size:19px;font-weight:800">${S.prof.nohint ? '<button class="small" style="margin:0" onclick="A.hint()">💡 Weg zeigen</button>' : (() => { const w = C.checkout(s.t.n); return (w ? w.map(esc).join(' → ') : 'kein direkter Weg') + ' <button style="padding:3px 9px;font-size:13px" onclick="A.hint()">ausblenden</button>'; })()}</div>` : '';
  const zd = r.g === 'zd' ? (() => { const f = C.fastest(list(), r.b, s.t.n); return `<div style="text-align:center;font-weight:800">${s.at + 1}. Dart auf ${esc(s.t.l)}${s.run > 1 ? ` · <span style="color:#ffc94a">🔥 Serie ${s.run}</span>` : ''}<div class="muted">${f ? 'am schnellsten bisher: ' + (f === 1 ? '1 Dart' : f + ' Darts') : 'noch nie getroffen in diesem Spiel'}</div></div>`; })() : '';
  const st = r.g === 'st' ? (() => { const w = S.prof.nohint ? null : C.setup(s.rest), p = s.prev, l = p && p[0] - p[1]; return `<div style="text-align:center"><span class="muted">Stell dir ein Doppel</span><b class="bigv" style="display:block;font-size:min(20vw,84px);line-height:1;color:var(--g)">${s.rest}</b><div style="font-weight:800">${S.prof.nohint ? '<button class="small" style="margin:0" onclick="A.hint()">💡 Weg zeigen</button>' : w ? esc(w.way.join(' → ')) + ' <span class="muted">stellt ' + w.left + '</span> <button style="padding:3px 9px;font-size:13px" onclick="A.hint()">ausblenden</button>' : ''}</div><div class="muted">${p ? `Zuletzt ${p[0]} − ${p[1]} = ${l < 0 || l === 1 ? 'überworfen' : l === 0 ? 'ausgemacht!' : l} · <b class="${p[2] ? 'up' : 'down'}">${p[2]} ${p[2] === 1 ? 'Punkt' : 'Punkte'}</b>` : 'Tippe danach deine geworfenen Punkte ein'}</div></div>`; })() : '';
  const pad = (k, t, sub, cls) => `<button class="pad ${cls || ''}" onclick="A.hit('${k}')">${t}${sub ? `<small>${sub}</small>` : ''}</button>`;
  let pads;
  if (s.btn === 'num') pads = `<div class="shown" id="shown">${S.f.vd ? `<span style="font-size:26px">${S.f.vd.map(Vo.short).join(' · ')} <span class="muted">= ${S.f.vd.reduce((a, x) => a + Vo.pts(x), 0)}</span></span>` : esc(S.f.num || '') || '<span class="muted">Punkte</span>'}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button onclick="A.key('${n}')">${n}</button>`).join('')}<button onclick="A.key('x')">⌫</button><button onclick="A.key('0')">0</button><button style="background:#2ecc71;color:#06220f" onclick="A.key('ok')">OK</button></div><div class="strip" ${r.g === 'st' ? 'hidden' : ''}>${[26, 41, 45, 60, 81, 100].map(n => `<button onclick="A.quick(${n})">${n}</button>`).join('')}</div>`;
  else if (s.btn === 'hit') pads = `<div class="pads">${pad('H', '✅ TREFFER', s.t.m === 'D' ? 'Doppel getroffen' : s.t.m === 'T' ? 'Triple getroffen' : '')}${pad('0', '❌ DANEBEN', '', 'm')}</div>`;
  else if (s.btn === 'co') pads = `<div class="pads">${pad('H', '✅ AUSGEMACHT', 'mit höchstens ' + (s.six ? 6 : 3) + ' Darts')}${pad('0', '❌ NICHT GESCHAFFT', '', 'm')}</div>`;
  else if (s.btn === 'dbl') pads = `<div class="pads">${pad('H', '✅ DOPPEL', '−' + C.bossDamage(s.t, 'H', r.o.help, r.o.hl) + ' HP')}<div class="row2">${pad('N', 'Single-Feld', '−' + C.bossDamage(s.t, 'N', r.o.help, r.o.hl) + ' HP', 'd')}${pad('0', '❌ DANEBEN', 'Boss heilt', 'm')}</div></div>`;
  else if (s.btn === 'bull') pads = `<div class="pads"><div class="row2">${pad('O', '🟢 25', boss ? '−' + C.bossDamage(s.t, 'O', r.o.help, r.o.hl) + ' HP' : 'äußerer Ring')}${pad('B', '🔴 BULL', boss ? '−' + C.bossDamage(s.t, 'B', r.o.help, r.o.hl) + ' HP' : 'Mitte', 't')}</div>${pad('0', '❌ DANEBEN', boss ? 'Boss heilt' : '', 'm')}</div>`;
  else pads = `<div class="pads"><div class="row3">${[['S', 'Single', ''], ['D', 'Double', 'd'], ['T', 'Triple', 't']].map(x => pad(x[0], x[1], boss ? '−' + C.bossDamage(s.t, x[0], r.o.help, r.o.hl) + ' HP' : '', x[2])).join('')}</div>${pad('0', '❌ DANEBEN', boss ? 'Boss heilt' : '', 'm')}</div>`;
  const ev = S.f.ev; S.f.ev = null;
  const arena = boss ? `<div class="arena" style="--c:${boss.c};position:relative">${fig(s.boss + (r.o.lv === 3 || s.hp < s.full * .3 ? 2 : 1), 138, ev && ev.dmg ? 'hitfx' : '')}${ev ? `<div class="flash2" style="color:${ev.dmg ? '#ffc94a' : ev.heal ? '#2ecc71' : '#ff6b70'}">${ev.dmg ? '−' + ev.dmg : ev.heal ? '+' + ev.heal : ev.hit ? '💥 Du −' + ev.hit : ev.won ? '🏆 Besiegt!' : ''}</div>` : ''}<div style="font-size:19px;font-weight:900;font-style:italic">${esc(boss.n.toUpperCase())}</div><div class="hpbar" style="margin:6px 0"><i style="width:${100 * s.hp / s.full}%;background:#e5484d"></i><span>${s.hp} / ${s.full} HP</span></div><div style="display:flex;align-items:center;gap:8px">${r.o.help ? fig(r.o.helpFig || 'owl1', 34) : '🧍'}<div class="hpbar" style="flex:1"><i style="width:${s.me}%;background:#2ecc71"></i><span>Du: ${s.me} HP</span></div></div></div>` : '';
  return `<div class="pl">${micBar()}<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b class="step">${boss ? '' : g.i + ' ' + esc(g.n)}</b><span class="step muted" ${r.g === 'zd' && zdLimit(r.o) ? 'id="clock"' : ''}>${r.g === 'zd' && zdLimit(r.o) ? clock(r) : esc(s.step) + (st ? ' · ' + s.big + (s.big === 1 ? ' Punkt' : ' Punkte') : '')}</span></div>${boss ? arena : r.g === 'zd' && !s.goal ? '' : `<div class="bar"><i style="width:${100 * s.part}%"></i></div>`}${st || s.btn === 'num' ? st || `<div style="text-align:center"><span class="muted">${esc(s.t.l)}</span></div>` : lab}${way}${zd}${boss || (st && !gh) ? '' : st ? `<div style="text-align:center">${gh}</div>` : `<div style="text-align:center;margin:2px 0"><b class="bigv" style="font-size:44px;line-height:1.05">${fmt(s.big)}</b> <span class="muted">${esc(s.bigl)}</span>${gh}</div>`}</div><div class="pr">${ds}${pads}<div class="row3" style="margin-top:10px">${pad('undo', '↩', 'zurück', 'k')}${s.btn === 'num' || s.btn === 'co' ? '<span></span>' : pad('000', '❌❌❌', 'Rest daneben', 'k')}<button class="pad k" onclick="A.voice()">${S.prof.voice ? '🔊' : '🔇'}<small>Ansage</small></button></div>${r.g === 'zd' ? `<div class="row2" style="margin-top:8px">${pad('X', '⏭️ Überspringen', '', 'k')}<button class="pad k" onclick="A.stopRun()">🏁 Fertig</button></div>` : ''}</div>`;
};
// Geist: Werte aus dem besten Training, sonst der Rekord (umschaltbar in den Einstellungen).
const ghostOf = (g, b, v, o) => St.ghost(list(), b, g, v, Object.assign({record: S.prof.ghostRec, now: Date.now()}, o));
function vsBest(g, m, e) { const q = mainOf(e), w = m === q ? 'Gleichauf mit deinem' : C.better(g, m, q) ? '<b class="up">' + val(g, C.r2(Math.abs(m - q))) + ' besser</b> als dein' : '<b>' + val(g, C.r2(Math.abs(m - q))) + '</b> hinter deinem'; return w + ` besten Training (${date(e.at)}: ${val(g, q)})`; }
function duelText() { const d = S.prof.ghostRec ? null : St.duel(list(), S.board, Date.now()); return d ? `<div class="card" style="border:1px solid #a970ff">👻 Heute gegen dein bestes Training (${date(d.at)}): <b style="color:#c49bff;font-size:20px">${d.us}:${d.them}</b><div class="muted">${d.n === 1 ? 'nach einer Übung' : 'nach ' + d.n + ' Übungen'} · ${d.us > d.them ? 'du führst' : d.us < d.them ? 'dein Geist führt' : 'Gleichstand'}</div></div>` : ''; }
function ghost(r, s) {
  const rec = S.f.rec; if (!rec || !rec.t || !r.t.length) return '';
  const t = Array.isArray(rec.t) ? rec.t : String(rec.t).split(','); if (r.t.length > t.length && r.g !== 'dl') return '';
  const o = C.play(r.g, rec.o || {}, t.slice(0, r.t.length)), k = x => r.g === 'atc' ? Math.round(x.part * 21) : x.big, d = k(s) - k(o), w = S.f.recKind === 'best' ? 'besten Training' : 'Rekord';
  return `<div style="color:#c49bff;font-weight:800">👻 ${d === 0 ? 'gleichauf mit deinem ' + w : (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + (d > 0 ? ' vor deinem ' : ' hinter deinem ') + w}</div>`;
}
after.play = () => {
  const r = S.run; if (!r) return; awake(true);
  const s = C.play(r.g, r.o, r.t), key = s.t.l + '|' + (s.dart === 0 ? r.t.length : '');
  if (r.g === 'st') { if (S.f.said !== r.t.length + 'st') { S.f.said = r.t.length + 'st'; speak('Rest ' + s.rest); } }
  else if (s.btn !== 'num' && S.f.said !== s.t.l + Math.floor((r.t.length - s.dart))) { S.f.said = s.t.l + Math.floor((r.t.length - s.dart)); speak(s.btn === 'co' ? String(s.t.n) : C.say(s.t)); }
};
P.result = id => {
  const e = S.e[id]; if (!e) return P.home(); const g = GAMES[e.g], m = mainOf(e), x = pick(list(), e.g, e.b, variant(e)), old = record(x.filter(y => y.id !== id && y.at <= e.at), e.g), isRec = S.f.newRec === id, gs = e.g === 'boss' || e.g === 'tower' ? null : ghostOf(e.g, e.b, variant(e), {not: id, now: e.at, until: e.at});
  const sub = {n99: () => e.v.tp + ' Triple · ' + e.v.db + ' Double · ' + e.v.sg + ' Single · im Schnitt ' + fmt(e.v.per) + ' pro Aufnahme', tr: () => Object.keys(e.v.tz).reverse().map(k => 'T' + k + ': ' + e.v.tz[k][0]).join(' · '), st: () => e.v.good + ' von 10 gut gestellt' + (e.v.out ? ' · ' + e.v.out + '× ausgemacht' : ''), lt: () => 'Scoring ' + e.v.p1 + ' · Doppel ' + e.v.p2 + ' · Finishes ' + e.v.p3, zd: () => e.v.hits + ' Doppel getroffen mit ' + e.v.darts + ' Darts · längste Serie ' + e.v.streak, bob: () => 'Trefferquote ' + fmt(e.v.q) + ' %', atc: () => e.v.darts + ' Darts', cu: () => fmt(e.v.score) + ' Punkte · 60+ ' + (e.v.s60 || 0) + ' · 100+ ' + (e.v.s100 || 0), cl: () => e.v.hits + '-mal geschafft', bj: () => '🟢 ' + e.v.green + ' · 🔴 ' + e.v.red, boss: () => (e.v.won ? '🏆 Besiegt!' : 'Diesmal nicht geschafft'), tower: () => e.v.beaten + ' von 6 Bossen'}[e.g];
  const dmg = petsOn() ? C.trainDamage(e) : 0;
  return (e.t && Mic.on && Mic.has() ? micBar() : '') + `<div style="text-align:center;margin-top:8px"><div style="font-size:${isRec ? 74 : 54}px">${isRec ? '🏆' : e.g === 'boss' && e.v.won ? '⚔️' : g.i}</div><h2>${isRec ? 'Neuer Rekord!' : esc(g.n)}</h2><div class="big" style="font-size:66px;line-height:1.1">${val(e.g, m)}</div><div>${esc(g.label)}</div>${sub ? `<p class="muted">${esc(sub())}</p>` : ''}${old && m != null ? `<p>👻 ${C.better(e.g, m, mainOf(old)) && C.odd(e) ? 'Dein Rekord bleibt ' + val(e.g, mainOf(old)) : C.better(e.g, m, mainOf(old)) ? 'Bisher war dein Bestwert ' + val(e.g, mainOf(old)) : 'Dein Rekord: ' + val(e.g, mainOf(old))}</p>` : ''}${e.g === 'zd' ? zdEnd(e.v) : ''}${m != null && !C.odd(e) && gs && gs.kind === 'best' ? `<p>${vsBest(e.g, m, gs.e)}</p>` : ''}${dmg ? `<p class="muted">👹 Monats-Boss: −${dmg} HP</p>` : ''}</div>`
    + (dayKey(e.at) === dayKey(Date.now()) && gs ? duelText() : '') + planBar() + `${g.tap && e.t ? `<button class="go" onclick="A.again('${id}')">🔁 Nochmal</button>` : `<button class="go" onclick="A.go('enter','${e.g}')">➕ Noch eins eintragen</button>`}<button class="go grey" onclick="A.go('game','${e.g}')">📈 Kurve ansehen</button><button class="go grey" onclick="A.nav('home')">🏠 Fertig</button>` + (x.length > 1 ? '<h3>Verlauf</h3>' + chart(x.slice(-15).map(y => ({y: mainOf(y), l: date(y.at), star: y.id === id})), {c: g.c, neg: g.neg}) : '');
};
const dbl = n => n === 25 ? 'Bull' : 'D' + n;
function zdEnd(v) { return `<div class="card" style="text-align:left">${v.top ? `<div class="row"><span>💚 Dein bestes Doppel</span><b class="up">${dbl(v.top[0])} · ${fmt(v.top[1])} Darts</b></div>` : ''}${v.hard ? `<div class="row"><span>🧱 Am hartnäckigsten</span><b class="down">${dbl(v.hard[0])} · ${v.hard[2] ? fmt(v.hard[1]) + ' Darts' : v.hard[1] + '× daneben'}</b></div>` : ''}<div class="row"><span>🔥 Serie mit höchstens 3 Darts</span><b>${v.streak}</b></div>${v.hits < 10 ? '<div class="muted">Ab 10 getroffenen Doppeln zählt es für Rekord und Trend.</div>' : ''}</div>`; }
after.result = id => { if (S.f.newRec === id && S.f.party !== id) { S.f.party = id; confetti(); speak('Neuer Rekord! ' + fmt(mainOf(S.e[id]))); } };
// ---------- Auswertung je Spiel ----------
const METRICS = {n99: [['score', 'Punkte'], ['q', 'Treffer %'], ['tp', 'Triples']], st: [['score', 'Punkte'], ['good', 'Gut gestellt']], lt: [['score', 'Gesamt'], ['p1', 'Scoring'], ['p2', 'Doppel'], ['p3', 'Finishes']], zd: [['dpd', 'Darts/Doppel'], ['hits', 'Treffer'], ['streak', 'Serie']], match: [['avg', 'Average'], ['co', 'Checkout %'], ['f9', 'Erste 9'], ['u170', 'Bis 170']], cu: [['avg', 'Average'], ['score', 'Punkte'], ['f9', 'Erste 9']], bob: [['score', 'Punkte'], ['q', 'Quote %']], atc: [['q', 'Quote %'], ['darts', 'Darts']], seg: [['q', 'Quote %'], ['darts', 'Darts']], rc: [['dpc', 'Darts/Checkout'], ['co', 'Checkout %']], cr: [['mpr', 'Marks/Runde'], ['darts', 'Darts']], cl: [['top', 'Höchster'], ['hits', 'Geschafft']]};
P.game = id => {
  const g = GAMES[id], b = S.board, all = pick(list(), id, b), vars = [...new Set(all.slice().reverse().map(variant))], f = S.f['gm' + id] || (S.f['gm' + id] = {}), vr = vars.includes(f.v) ? f.v : vars[0], mk = f.m || g.main;
  let x = all.filter(e => variant(e) === vr); if (f.opp) x = x.filter(e => ((e.o || {}).opp || 'Allein') === f.opp);
  const rec = record(x, id), t = trend(x, id), lastE = x[x.length - 1], pts = x.filter(e => e.v[mk] != null), ref = id === 'match' && mk !== 'darts' ? x.slice().reverse().map(e => (e.ref || {})[mk]).find(v => v != null) : null;
  let h = `<h2>${g.i} ${esc(g.n)} <button onclick="A.rule('${id}')" style="width:32px;height:32px;border-radius:50%;font-weight:900;font-size:16px">?</button></h2>` + boards() + `<button class="go" onclick="A.open('${id}')">➕ Spielen oder eintragen</button>`;
  if (!all.length) return h + `<div class="card muted">Noch keine Werte auf ${bName(b)}.</div>`;
  if (vars.length > 1) h += `<div class="pick" style="margin:10px 0">${vars.map(v => `<button class="${v === vr ? 'on' : ''}" onclick="A.gm('${id}','v','${esc(v)}')">${esc(v) || 'Standard'}</button>`).join('')}</div>`; else if (vr) h += `<span class="chip">${esc(vr)}</span>`;
  if (!x.length) h += '<div class="card muted">Keine Werte mit diesem Filter.</div>';
  else {
    h += `<div class="tiles3"><div class="tile"><b>${val(id, mainOf(lastE))}</b>zuletzt</div><div class="tile"><b style="color:#ffc94a">${rec ? val(id, mainOf(rec)) : '–'}</b>Rekord</div><div class="tile"><b class="${t && t.dir < 0 ? 'down' : ''}">${t ? (t.diff > 0 ? '+' : '') + fmt(t.diff) : '–'}</b>${t ? 'letzte ' + t.n + ' ' + (t.dir > 0 ? '▲' : t.dir < 0 ? '▼' : '●') : 'Trend ab 2'}</div></div>`;
    if (METRICS[id]) h += `<div class="strip">${METRICS[id].map(m => `<button class="${mk === m[0] ? 'on' : ''}" onclick="A.gm('${id}','m','${m[0]}')">${m[1]}</button>`).join('')}</div>`;
    h += chart(pts.slice(-60).map(e => ({y: e.v[mk], l: date(e.at), star: rec && e.id === rec.id && mk === g.main})), {c: g.c, ref, neg: g.neg, lines: id === 'bob' && mk === 'score' ? [0, 27] : []}) + `<div class="muted" style="margin:6px 0">${ref != null ? '<span style="color:#3ba7ff">- - </span> dein Autodarts-Schnitt ' + fmt(ref) + ' · ' : ''}${g.up || mk !== g.main ? '' : 'Hier ist weniger besser. '}<span style="color:#ffc94a">●</span> Rekord</div>`;
  }
  if (id === 'match') {
    h += `<div class="strip">${[['', 'Alle'], ['Allein', 'Allein'], ['Computer', 'Computer'], ['Kumpel', 'Kumpel']].map(o => `<button class="${(f.opp || '') === o[0] ? 'on' : ''}" onclick="A.gm('match','opp','${o[0]}')">${o[1]}</button>`).join('')}</div>`;
    const L = [0, 1, 2].map(i => C.mean(x.filter(e => e.legs && e.legs[i] && e.legs[i][0] != null).map(e => e.legs[i][0]))); if (L[0] != null) h += `<h3>Leg für Leg (Schnitt)</h3><div class="tiles3">${L.map((v, i) => `<div class="tile">Leg ${i + 1}<b>${v == null ? '–' : fmt(C.r1(v))}</b></div>`).join('')}</div>`;
  }
  if (id === 'atc') { const z = C.numbers(x, b); if (Object.keys(z).length) h += '<h3>Deine Zahlen (Trefferquote)</h3>' + disc(z); }
  if (id === 'tr') { const z = {}; for (const e of x) for (const k in e.v.tz || {}) { z[k] = z[k] || [0, 0]; z[k][0] += e.v.tz[k][0]; z[k][1] += e.v.tz[k][1]; } const top = Math.max(...Object.values(z).map(q => q[0] / q[1])); h += `<h3>Welches Triple liegt dir?</h3><div class="card">${bars([20, 19, 18, 17].map(k => { const q = z[k] ? z[k][0] / z[k][1] : 0; return {y: q, t: Math.round(100 * q) + ' %', l: 'T' + k, hi: q > 0 && q === top}; }), {a: 'Trefferquote je Triple'})}</div>`; }
  if (id === 'bob' || id === 'dr' || id === 'zd') h += '<h3>Deine Doppel</h3>' + disc(C.doubles(list(), b), true) + '<div class="muted" style="text-align:center">Prozent je Doppel · grün sitzt, rot üben</div>';
  if (id === 'rc') { const R = [[2, 40], [41, 60], [61, 80], [81, 100], [101, 180]].map(r => { const q = x.flatMap(e => e.z || []).filter(z => z[0] >= r[0] && z[0] <= r[1]); return q.length ? `<div class="row"><span>${r[0]} bis ${r[1]}</span><b>${fmt(C.r1(C.mean(q.map(z => z[1]))))} Darts · ${q.length}×</b></div>` : ''; }).join(''); if (R) h += '<h3>Nach Bereich</h3><div class="card">' + R + '</div>'; }
  if (id === 'cu') { const m = x.filter(e => e.hitmap && e.hitmap.all); if (m.length) { const s = k => m.reduce((a, e) => a + e.hitmap[k], 0), n = s('all'); h += `<h3>Wohin deine Darts gehen</h3><div class="tiles3"><div class="tile"><b>${Math.round(100 * s('n20') / n)} %</b>in die 20</div><div class="tile"><b style="color:#ffc94a">${Math.round(100 * s('n1') / n)} %</b>in die 1</div><div class="tile"><b style="color:#ffc94a">${Math.round(100 * s('n5') / n)} %</b>in die 5</div></div>`; } const q = x.filter(e => Array.isArray(e.v.rounds) && e.v.rounds.length >= 6); if (q.length) { const a = C.mean(q.flatMap(e => e.v.rounds.slice(0, 3))), z = C.mean(q.flatMap(e => e.v.rounds.slice(-3))); h += `<div class="card">Erste 3 Runden: <b>${fmt(C.r1(a))}</b> · letzte 3 Runden: <b>${fmt(C.r1(z))}</b><div class="muted">${z < a - 3 ? 'Du lässt gegen Ende nach.' : z > a + 3 ? 'Du wirst im Lauf des Spiels besser.' : 'Du hältst dein Niveau bis zum Ende.'}</div></div>`; } }
  const heats = x.filter(e => e.heat).reverse(); if (heats.length) h += `<h3>🔥 Heatmaps vergleichen</h3><div class="row2">${[0, 1].map(i => `<div><select onchange="A.heat(${i},this.value)">${heats.map((e, j) => `<option value="${e.id}" ${j === (i ? 0 : heats.length - 1) ? 'selected' : ''}>${date(e.at)} · ${val(id, mainOf(e))}</option>`).join('')}</select><img id="heat${i}" alt="Heatmap" style="width:100%;border-radius:12px;margin-top:6px"><div class="muted" id="heatm${i}"></div></div>`).join('')}</div>`;
  h += `<h3>Alle Einträge</h3>` + x.slice().reverse().slice(0, f.all ? 9999 : 12).map(e => `<div class="row" style="cursor:pointer" onclick="A.entry('${e.id}')"><span>${date(e.at)}${e.o && e.o.opp && e.o.opp !== 'Allein' ? ' · ' + esc(e.o.name || e.o.opp) + (e.o.us != null ? ' ' + e.o.us + ':' + e.o.them : '') : ''}${e.heat ? ' 🔥' : ''}${e.v.sh ? ' 🀄' : ''}</span><b ${rec && e.id === rec.id ? 'style="color:#ffc94a"' : ''}>${val(id, mainOf(e))} ›</b></div>`).join('') + (x.length > 12 && !f.all ? `<button class="small" onclick="A.gm('${id}','all',1)">Alle ${x.length} zeigen</button>` : '');
  return h;
};
after.game = () => [0, 1].forEach(i => { const s = document.querySelectorAll('#view select')[i]; if ($('heat' + i) && s) A.heat(i, s.value); });
// ---------- Bosse ----------
function bossMenu(l) {
  const o = S.f.boss || (S.f.boss = LS.get('boss', {k: 'krake', lv: 0, help: 'owl'})), B = C.BOSS, won = (k, lv) => l.some(e => e.g === 'boss' && e.v.won && e.o.k === k && (lv === undefined || e.o.lv >= lv)), pets = C.pets(l).filter(p => p.stage), rage = won(o.k, 1);
  if (o.lv === 3 && !rage) o.lv = 1; const keys = Object.keys(B).filter(k => k !== 'titan'), m = monthKey(Date.now()), mb = C.monthBoss(m), md = C.months(l)[m] || 0;
  const tw = Math.max(0, ...l.filter(e => e.g === 'tower').map(e => e.v.beaten || 0)), titan = tw >= 5 || won('titan'), ks = titan ? keys.concat('titan') : keys;
  const txt = {owl: 'mehr Schaden bei Doppel und Bull', boar: 'mehr Schaden bei Triple', turtle: 'halbiert Gegentreffer', dragon: '20 % mehr Schaden auf alles'};
  return monthBox(mb, md) + `<h3>Boss wählen</h3><div style="display:grid;grid-template-columns:repeat(${ks.length},1fr);gap:5px">${ks.map(k => `<button onclick="A.bo('k','${k}')" style="padding:4px 0;border:2px solid ${o.k === k ? '#e5484d' : '#3a4248'};font-size:10.5px;font-weight:800">${fig(k + (o.lv === 3 ? 2 : 1), 52)}<br>${B[k].n.split(' ')[0].slice(0, 9)}${won(k) ? ' ✓' : ''}</button>`).join('')}</div>
  <div class="arena" style="--c:${B[o.k].c};margin-top:8px">${fig(o.k + (o.lv === 3 ? 2 : 1), 150)}<div style="font-size:21px;font-weight:900;font-style:italic">${B[o.k].n.toUpperCase()}</div><div>übt: <b style="color:#ffc94a">${B[o.k].train}</b></div></div>
  <div class="strip">${C.LEVELS.map((x, i) => `<button class="${o.lv === i ? 'on' : ''}" ${i === 3 && !rage ? 'disabled style="opacity:.45"' : ''} onclick="A.bo('lv',${i})">${i === 3 && !rage ? '🔒 ' : ''}${x.n}</button>`).join('')}</div>${rage ? '' : '<div class="muted">„Wütend“ gibt es, sobald du ihn auf Normal besiegt hast.</div>'}
  <h3>Wer hilft dir?</h3><div style="display:grid;grid-template-columns:repeat(${pets.length},1fr);gap:6px">${pets.map(p => `<button onclick="A.bo('help','${p.k}')" style="padding:6px 2px;border:2px solid ${o.help === p.k ? '#2ecc71' : '#3a4248'}">${fig(p.k + p.stage, 62)}<div style="font-size:11px;font-weight:700">${txt[p.k]}</div></button>`).join('')}</div>
  <button class="go red" style="font-size:21px" onclick="A.fight()">⚔️ Kampf starten</button><button class="go" style="background:#a970ff" onclick="A.tower()">🗼 Boss-Turm ${tw ? '· Rekord ' + tw + ' von 6' : ''}</button><div style="text-align:center;margin-top:8px"><button class="small" style="margin:0" onclick="A.rule('boss')">? Regeln</button> <button class="small" style="margin:0" onclick="A.go('game','boss')">📈 Deine Kämpfe</button></div>`;
}
function monthBox(k, d) { const left = Math.max(0, C.MONTH_HP - d); return `<div class="card" style="border:2px solid #e5484d;background:linear-gradient(135deg,#4a1518,#1b2024 75%);display:flex;align-items:center;gap:10px">${fig(k + (left < C.MONTH_HP * .3 && left ? 2 : 1), 104, left ? '' : 'locked')}<div style="flex:1"><small style="color:#ffc94a;font-weight:900">BOSS DES MONATS</small><div style="font-size:19px;font-weight:900;font-style:italic">${C.BOSS[k].n.toUpperCase()}</div><div class="hpbar" style="margin:5px 0"><i style="width:${100 * left / C.MONTH_HP}%;background:#e5484d"></i><span>${left} / ${C.MONTH_HP} HP</span></div><div class="muted">${left ? 'Jedes Training macht ihm Schaden.' : '🏆 Besiegt! Nächsten Monat kommt der nächste.'}</div></div></div>`; }
P.pets = () => {
  if (!petsOn()) return P.home();
  const l = list(), m = monthKey(Date.now()), names = {owl: 'Pfeil-Eule', boar: 'Flammen-Keiler', turtle: 'Fass-Schildkröte', dragon: 'Champion-Drache'}, col = {owl: '#3ba7ff', turtle: '#2ecc71', boar: '#ff7a3d', dragon: '#a970ff'};
  const won = Object.keys(C.BOSS).map(k => [k, l.filter(e => e.g === 'boss' && e.v.won && e.o.k === k).length]);
  return monthBox(C.monthBoss(m), C.months(l)[m] || 0) + `<h3>Deine Dartomon</h3><div class="dgrid">${C.pets(l).map(p => `<div class="dcard" style="--c:${col[p.k]};cursor:default"><i class="lv">${p.k === 'dragon' ? (p.stage ? 'STUFE ' + p.stage : 'EI') : 'LV ' + p.level}</i><div style="height:120px;padding-top:12px">${fig(p.k + p.stage, 112)}</div><b>${names[p.k]}</b><div class="bar"><i style="width:${p.progress}%;background:${col[p.k]}"></i></div><small style="margin-top:4px">${p.k === 'dragon' ? (p.need ? 'noch ' + p.need + ' Monats-Boss' + (p.need > 1 ? 'e' : '') : 'voll entwickelt') : 'noch ' + Math.round(p.need) + ' EP'}</small><small>${p.text}</small></div>`).join('')}</div><div class="muted" style="text-align:center">Nur aus deinem Training, getrennt von Bass Spieler.</div><h3>Boss-Album</h3><div class="grid3">${won.map(w => `<div class="medal" style="border-color:${w[1] ? '#ffc83d' : '#3a4248'}">${fig(w[0] + '1', 70, w[1] ? '' : 'fig locked')}<div>${w[1] ? C.BOSS[w[0]].n : '???'}</div><small>${w[1] ? w[1] + '× besiegt' : 'noch nicht besiegt'}</small></div>`).join('')}</div><button class="go red" onclick="S.cat='boss';A.nav('games',1)">⚔️ Zu den Boss-Spielen</button>`;
};
// ---------- Karte ----------
function cardData() {
  const l = list(), b = S.board, x = l.filter(e => e.b === b), m = pick(l, 'match', b), r = C.rank(l, b), best = (g, k) => { const a = x.filter(e => e.g === g && e.v[k] != null).map(e => e.v[k]); return a.length ? Math.max(...a) : null; }, sum = k => x.reduce((a, e) => a + (e.v[k] || 0), 0), five = k => { const a = m.slice(-5).map(e => e.v[k]).filter(v => v != null); return a.length ? C.r1(C.mean(a)) : null; };
  const d = C.doubles(l, b), dq = Object.values(d).reduce((a, z) => [a[0] + z[0], a[1] + z[1]], [0, 0]), ups = Object.keys(GAMES).map(g => { const y = pick(l, g, b); if (!y.length || GAMES[g].cat === 'boss') return 0; const t = trend(y.filter(e => variant(e) === variant(y[y.length - 1])), g); return t ? t.dir : 0; });
  return {r, t: trend(m, 'match'), avg: r && r.avg, up: ups.filter(z => z > 0).length, down: ups.filter(z => z < 0).length, badges: C.badges(l).filter(z => z.tier && (petsOn() || !z.boss)).sort((p, q) => q.tier - p.tier).slice(0, 6), v: [['Trainings', new Set(x.map(e => dayKey(e.at))).size], ['Darts', x.reduce((a, e) => a + C.dartsOf(e), 0).toLocaleString('de-DE')], ['Checkout %', fmt(five('co'))], ['First 9', fmt(five('f9'))], ['High Fi.', fmt(Math.max(best('match', 'hco') || 0, best('rc', 'best') || 0) || null)], ['Doppel %', dq[1] ? fmt(C.r1(100 * dq[0] / dq[1])) : '–'], ['Count Up', fmt(best('cu', 'score'))], ["Bob's 27", fmt(best('bob', 'score'))], ['100+', sum('s100') + sum('s140') + sum('s180')], ['180', sum('s180')], ['Shanghais', x.filter(e => e.v.sh).length], ['Leiter', fmt(best('cl', 'top'))]]};
}
P.card = () => {
  const c = card(), d = cardData(), tierC = ['', '#cd7f32', '#d5dbe0', '#ffc83d'], rim = d.r ? [['#55f0a0', '#156844', '#07140e'], ['#55f0a0', '#156844', '#07140e'], ['#8fd0ff', '#1f4f86', '#08111c'], ['#d0aaff', '#5a2f8f', '#130a1e'], ['#ffe9a6', '#9c7420', '#241a05'], ['#ffb3c4', '#a3254a', '#22060f']][d.r.i] : ['#9aa5ad', '#3a4248', '#11161a'], pets = petsOn() ? C.pets(list()).filter(p => p.stage) : [];
  return boards() + `<div style="display:flex;justify-content:center"><div class="pc" style="--a:${rim[0]};--b:${rim[1]};--c:${rim[2]};--g:${rim[0]}66;height:650px"><div class="in" style="height:642px">${c.flag ? `<div class="bg">${c.flag}</div>` : ''}<div class="shade"></div><div class="top"><div class="ring">${c.photo ? `<img src="data:image/jpeg;base64,${esc(c.photo)}" alt="">` : `<div class="ph" style="margin:0;gap:0">${esc(shortName(c).slice(0, 2).toUpperCase())}</div>`}</div><div class="avg" style="left:0;top:14px"><b>${fmt(d.avg)}</b><i>AVERAGE</i>${d.t && d.t.dir ? `<span style="font-weight:900;color:${d.t.dir > 0 ? '#55f0a0' : '#ff7a7a'}">${d.t.dir > 0 ? '▲' : '▼'} Form</span>` : ''}</div><img src="icon-192.png" alt="" style="position:absolute;right:-3px;top:2px;width:40px;border-radius:9px"><div style="position:absolute;right:-5px;bottom:0;display:grid;gap:2px">${pets.slice(0, 4).map(p => fig(p.k + p.stage, 32)).join('')}</div>${c.flag ? `<div class="flag">${c.flag}</div>` : ''}</div><div class="nm" style="font-size:${Math.min(25, 260 / shortName(c).length / .68)}px">${esc(shortName(c).toUpperCase())}</div>${c.nick ? `<div class="one" style="font-size:14px;color:var(--a)">„${esc(c.nick)}“</div>` : ''}<div class="place" style="color:${d.r ? d.r.color : '#aab'}">${d.r ? d.r.icon + ' ' + d.r.name : 'Noch kein Rang'} · ${bName(S.board)}</div><div class="vals">${d.v.map(v => `<div>${v[0]}<b>${v[1]}</b></div>`).join('')}</div><div class="merit">${d.r && d.r.next ? 'NÄCHSTER RANG<b>' + esc(d.r.next.name) + ' in ' + fmt(d.r.next.need) + '</b>' : d.r ? '<b>Höchster Rang</b>' : 'Spiel ein Match für deinen Rang'}</div><div class="rates"><div><b>▲ ${d.up}</b>werden besser</div><div><b>▼ ${d.down}</b>brauchen Übung</div></div><div class="cardhead" style="margin-top:10px">ABZEICHEN</div><div class="titles" style="height:44px;gap:6px">${d.badges.length ? d.badges.map(z => `<span class="tb" style="width:36px;height:36px;font-size:18px;border-color:${tierC[z.tier]}">${z.i}</span>`).join('') : '<span class="muted">noch keine</span>'}</div><div class="gap"></div>${setupText() ? `<div style="font-size:11px;color:var(--a)">🎯 ${esc(setupText())}</div>` : ''}<div class="foot">BASSTRAIN</div></div></div></div><button class="go" onclick="A.shareCard()">📤 Als Bild teilen</button><h3>Alle Ränge</h3><div class="card">${C.RANKS.map((r, i) => `<div class="row"><span style="color:${r[3]};font-weight:800">${r[2]} ${r[1]}</span><b class="muted">${i ? 'ab ' + r[0] : 'unter 30'}${d.r && d.r.i === i ? ' ◀ du' : ''}</b></div>`).join('')}<div class="muted" style="margin-top:6px">Schnitt deiner letzten 5 Matches, getrennt für Steeldart und E-Dart.</div></div>`;
};
const setupText = () => { const c = card(), s = S.prof.setup; return s != null ? s : [c.dartName, c.dartWeight].filter(Boolean).join(' · '); };
P.badges = () => {
  const l = list(), t = ['Noch offen', 'Bronze', 'Silber', 'Gold'], col = ['#3a4248', '#cd7f32', '#d5dbe0', '#ffc83d'], B = C.badges(l).filter(b => petsOn() || !b.boss);
  return `<h2>🏅 Trainings-Abzeichen</h2><div class="muted" style="margin-bottom:8px">${B.filter(b => b.tier).length} von ${B.length} geschafft · zählt Steeldart und E-Dart zusammen</div><div class="grid3">${B.map(b => { const nx = b.s[b.tier]; return `<div class="medal ${b.tier ? '' : 'off'}" style="border-color:${col[b.tier]}">${b.i}<div>${esc(b.n)}</div><small style="color:${b.tier ? col[b.tier] : '#aab'};font-weight:800">${t[b.tier]}</small><small>${esc(b.t)}</small><small>${b.v == null ? '–' : fmt(C.r1(b.v))}${nx != null ? ' → ' + nx : ' ✓'}</small></div>`; }).join('')}</div>`;
};
// ---------- Mehr ----------
P.doubles = () => { const b = S.board, d = C.doubles(list(), b), s = Object.entries(d).filter(x => x[1][1] >= 3).map(x => [x[0] === '25' ? 'Bull' : 'D' + x[0], x[1][0] / x[1][1], x[1]]).sort((x, y) => y[1] - x[1]), row = x => `<div class="row"><span>${x[0]}</span><b>${Math.round(100 * x[1])} % · ${x[2][0]} von ${x[2][1]}</b></div>`; return `<h2>🗺️ Doppel-Landkarte</h2>` + boards() + disc(d, true) + `<div class="muted" style="text-align:center;margin:8px 0">Aus allen Übungen, in denen du auf Doppel wirfst. Prozent je Doppel.</div>` + (s.length ? `<h3 class="up">Das sitzt</h3><div class="card">${s.slice(0, 3).map(row).join('')}</div><h3 style="color:#ff6b70">Das solltest du üben</h3><div class="card">${s.slice(-3).reverse().map(row).join('')}</div>` : '<div class="card muted">Spiel einmal Bob\'s 27 oder die Doppel-Runde, dann füllt sich die Karte.</div>'); };
P.steel = () => { const l = list(), rows = Object.values(GAMES).filter(g => g.cat !== 'boss').map(g => { const q = b => { const x = pick(l, g.id, b).slice(-5); return x.length ? C.r2(C.mean(x.map(mainOf))) : null; }, s = q('s'), e = q('e'); return s == null && e == null ? '' : `<div class="stat" style="background:#22272b;border-radius:12px;padding:9px 4px"><b style="font-size:20px;color:${s != null && e != null && C.better(g.id, s, e) ? '#2ecc71' : '#fff'}">${val(g.id, s)}</b><span>${g.i} ${esc(g.n)}<br><small class="muted">${g.label}</small></span><b style="font-size:20px;color:${s != null && e != null && C.better(g.id, e, s) ? '#3ba7ff' : '#fff'}">${val(g.id, e)}</b></div>`; }).join(''); return `<h2>⚖️ Steel gegen E-Dart</h2><div class="stat"><b>🎯 Steeldart</b><span class="muted">Schnitt der letzten 5</span><b>⚡ E-Dart</b></div>${rows || '<div class="card muted">Noch keine Werte.</div>'}<div class="muted">Grün und blau markiert ist jeweils der bessere Wert.</div>`; };
P.tour = () => { const c = card().c || {}, m = pick(list(), 'match', 's').slice(-5), q = k => { const a = m.map(e => e.v[k]).filter(v => v != null); return a.length ? C.r1(C.mean(a)) : null; }, R = [['Average', 'avg', c.avg], ['Checkout %', 'co', c.co], ['Erste 9', 'f9', c.first9], ['Bis 170', 'u170', c.until170]].map(x => [x[0], q(x[1]), C.num(x[2])]); const d = R[0][1] != null && R[0][2] != null ? C.r1(R[0][1] - R[0][2]) : null; return `<h2>🏆 Training gegen Turnier</h2><div class="stat"><b>🏋️ Training</b><span class="muted">Steeldart</span><b>🏆 Turnier</b></div>` + R.map(r => `<div class="stat" style="background:#22272b;border-radius:12px;padding:12px 4px"><b style="font-size:24px;color:${r[1] != null && r[2] != null && r[1] >= r[2] ? '#2ecc71' : '#fff'}">${fmt(r[1])}</b><span>${r[0]}</span><b style="font-size:24px;color:${r[1] != null && r[2] != null && r[2] > r[1] ? '#ffc94a' : '#fff'}">${fmt(r[2] == null ? null : C.r1(r[2]))}</b></div>`).join('') + `<div class="card">${d == null ? 'Spiel ein paar Matches im Training, dann siehst du hier den Vergleich.' : Math.abs(d) < 1.5 ? 'Du spielst im Turnier so gut wie im Training. Stark!' : d > 0 ? 'Im Training wirfst du ' + fmt(d) + ' Punkte besser. Im Turnier fehlt dir noch etwas Ruhe. Die Checkout-Leiter hilft dabei.' : 'Im Turnier wirfst du sogar ' + fmt(-d) + ' Punkte besser als im Training. Du brauchst wohl den Druck!'}</div><div class="muted">Training: Schnitt der letzten 5 Matches. Turnier: deine Gesamtkarte aus Bass Spieler. Die Werte werden nur gelesen, aus dem Training geht nichts zurück.</div>`; };
function review(from, to) {
  const l = list(), x = l.filter(e => e.at >= from && e.at < to), prev = l.filter(e => e.at < from), days = new Set(x.map(e => dayKey(e.at))).size, darts = x.reduce((a, e) => a + C.dartsOf(e), 0), recs = [], ch = [];
  for (const g of Object.keys(GAMES)) for (const b of ['s', 'e']) { if (GAMES[g].cat === 'boss') continue; const a = pick(x, g, b), vs = [...new Set(a.map(variant))]; for (const v of vs) { const now = a.filter(e => variant(e) === v), old = pick(prev, g, b, v), r = record(now, g), o = record(old, g); if (r && (!o || C.better(g, mainOf(r), mainOf(o)))) recs.push([g, b, mainOf(r), v]); const t = trend(old.slice(-5).concat(now), g); if (t && t.dir) ch.push([g, b, t.dir * Math.abs(t.diff) / (Math.abs(t.before) || 1), v]); } }
  ch.sort((p, q) => q[2] - p[2]); return {x, days, darts, recs, best: ch.find(c => c[2] > 0), worst: ch.slice().reverse().find(c => c[2] < 0), bosses: x.reduce((a, e) => a + (e.v.beaten || 0), 0)};
}
function reviewBody(r, title, cal) { return `<div class="tiles"><div class="tile"><b>${r.days}</b>Trainingstage</div><div class="tile"><b>${r.darts.toLocaleString('de-DE')}</b>Darts</div><div class="tile"><b>${r.recs.length}</b>neue Rekorde</div><div class="tile"><b>${petsOn() ? r.bosses : r.x.length}</b>${petsOn() ? 'besiegte Bosse' : 'Spiele'}</div></div>` + (r.best ? `<div class="card"><div class="row"><span>Am meisten verbessert</span><b class="up">${esc(GAMES[r.best[0]].n)} ▲</b></div>${r.worst ? `<div class="row"><span>Daran arbeiten</span><b class="down">${esc(GAMES[r.worst[0]].n)} ▼</b></div>` : ''}</div>` : '') + cal + (r.recs.length ? `<h3>🏆 Rekorde</h3><div class="card">${r.recs.map(x => `<div class="row"><span>${bIcon(x[1])} ${esc(GAMES[x[0]].n)}${x[3] && GAMES[x[0]].opts.length ? ' · ' + esc(x[3]) : ''}</span><b style="color:#ffc94a">${val(x[0], x[2])}</b></div>`).join('')}</div>` : ''); }
P.month = off => { off = Number(off) || 0; const n = new Date(), a = new Date(n.getFullYear(), n.getMonth() + off, 1), z = new Date(n.getFullYear(), n.getMonth() + off + 1, 1), r = review(+a, +z), on = new Set(r.x.map(e => dayKey(e.at))), lead = (a.getDay() + 6) % 7, len = Math.round((z - a) / 864e5); const cal = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:12px;margin:10px 0">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<span class="muted">${d}</span>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({length: len}, (_, i) => { const k = dayKey(new Date(a.getFullYear(), a.getMonth(), i + 1, 12)); return `<span style="padding:6px 0;border-radius:8px;background:${on.has(k) ? '#2ecc71' : '#22272b'};color:${on.has(k) ? '#06220f' : '#9aa5ad'};font-weight:800">${i + 1}</span>`; }).join('')}</div>`; return `<h2>📅 ${a.toLocaleDateString('de-DE', {month: 'long', year: 'numeric'})}</h2><div class="strip"><button onclick="A.go('month',${off - 1},1)">‹ Davor</button><button ${off >= 0 ? 'disabled style="opacity:.4"' : ''} onclick="A.go('month',${off + 1},1)">Danach ›</button></div>` + reviewBody(r, '', cal); };
P.year = y => { y = Number(y) || new Date().getFullYear(); const r = review(+new Date(y, 0, 1), +new Date(y + 1, 0, 1)); return `<h2>🎆 Dein Jahr ${y}</h2><div class="strip"><button onclick="A.go('year',${y - 1},1)">‹ ${y - 1}</button><button ${y >= new Date().getFullYear() ? 'disabled style="opacity:.4"' : ''} onclick="A.go('year',${y + 1},1)">${y + 1} ›</button></div>` + reviewBody(r, '', '') + `<button class="go" onclick="A.shareYear(${y})">📤 Als Bild teilen</button>`; };
function goalRow(x) { const g = GAMES[x.g], rec = record(pick(list(), x.g, x.b), x.g), now = rec && mainOf(rec), done = now != null && !C.better(x.g, x.n, now), part = now == null ? 0 : done ? 100 : g.up ? (g.neg ? Math.max(4, 100 * (now + 443) / (x.n + 443)) : 100 * now / x.n) : 100 * x.n / now; return `<div class="card">${g.i} <b>${esc(g.n)}: ${val(x.g, x.n)}</b> <span class="muted">· ${done ? 'geschafft! 🎉' : now == null ? 'noch kein Wert' : 'jetzt ' + val(x.g, now)}</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, part))}%"></i></div></div>`; }
P.goals = () => { const b = S.board, gs = (S.prof.goals || []); return `<h2>🎯 Deine Ziele</h2>` + boards() + (gs.map((x, i) => x.b === b ? goalRow(x) + `<button class="small" style="margin:0 0 8px" onclick="A.goalDel(${i})">Ziel löschen</button>` : '').join('') || '<div class="card muted">Noch kein Ziel gesetzt.</div>') + `<h3>Neues Ziel</h3><div class="card"><div class="in"><span>Spiel</span><select id="gg" style="width:180px!important">${Object.values(GAMES).filter(g => g.cat !== 'boss').map(g => `<option value="${g.id}" ${g.id === 'match' ? 'selected' : ''}>${esc(g.n)}</option>`).join('')}</select></div><div class="in"><span>Zielwert</span><input id="gn" inputmode="decimal" placeholder="z. B. 40"></div><button class="go" onclick="A.goalAdd()">Ziel speichern</button></div>`; };
P.group = () => {
  const d = S.f.group; if (!d) { A.loadGroup(); return '<h2>👥 Die Runde trainiert</h2><p class="muted">Lade …</p>'; }
  const span = S.f.span || 'w', b = S.board, rows = Object.entries(d).map(([id, x]) => ({id: Number(id), x})).filter(r => allowed(r.id) && r.x).sort((p, q) => ((q.x[span] || {}).d || 0) - ((p.x[span] || {}).d || 0)), col = ['#55f0a0', '#3ba7ff', '#ffc94a', '#ff7a3d', '#a970ff', '#ff5a7a', '#2fd6c3', '#b7d23c'];
  const vis = S.prof.vis || 'all';
  return `<h2>👥 Die Runde trainiert</h2>` + boards() + `<div class="strip">${[['w', '7 Tage'], ['m', '30 Tage'], ['a', 'Gesamt']].map(x => `<button class="${span === x[0] ? 'on' : ''}" onclick="S.f.span='${x[0]}';A.draw()">${x[1]}</button>`).join('')}</div>` + (rows.map((r, i) => { const x = r.x, c = card(r.id), q = x[span] || {n: 0, d: 0}, y = (x.b || {})[b] || {}; return `<div class="crow ${r.id === S.me ? 'own' : ''}" style="--c:${col[i % 8]};${x.vis === 'none' ? 'opacity:.6' : ''}" ${x.vis === 'all' ? `onclick="A.mate(${r.id})"` : ''}>${avatar(c, 42).replace('#55f0a0', col[i % 8])}<div class="cmid"><b>${esc(shortName(c))}</b><small>${x.vis === 'none' ? '🔒 zeigt seine Werte nicht' : q.n + ' Trainingstag' + (q.n === 1 ? '' : 'e') + ' · ' + q.d.toLocaleString('de-DE') + ' Darts'}${y.rank ? '<br>' + esc(y.rank) : ''}</small></div>${y.avg ? `<div class="cpts">${fmt(y.avg)}</div>` : ''}</div>`; }).join('') || '<div class="card muted">Noch niemand da.</div>') + `<h3>👁️ Wer sieht meine Werte?</h3><div class="strip">${[['none', 'Niemand'], ['days', 'Nur Trainingstage'], ['all', 'Alle aus der Runde']].map(x => `<button class="${vis === x[0] ? 'on' : ''}" onclick="A.vis('${x[0]}')">${x[1]}</button>`).join('')}</div><div class="muted">„Alle aus der Runde“ zeigt Rang, Average und Rekorde. Einzelne Einträge sieht niemand.</div>`;
};
// Sprachkatalog zum Nachlesen
const CATALOG = [
  ['🎯 Treffer und daneben', [['Treffer · getroffen · drin', 'ein Dart sitzt'], ['daneben · nichts · nix · vorbei', 'ein Dart daneben'], ['zweiter Treffer', 'nur der 2. Dart saß'], ['erster und dritter Treffer', '1. und 3. Dart saßen'], ['zwei Treffer · drei Treffer', 'so viele in dieser Aufnahme'], ['dreimal nichts · kein Treffer', 'ganze Aufnahme daneben'], ['daneben, Treffer, daneben', 'Dart für Dart']]],
  ['🔢 Einzelne Darts', [['Triple 20, Triple 20, Single 19', 'zeigt alle drei und rechnet 139'], ['Single 20, Single 19, Doppel 16', 'bei Zielen zählt, was passt'], ['Bull · Single Bull', '50 oder 25'], ['dreimal Triple 20', 'dreimal dasselbe'], ['Single, Triple, nichts', 'wenn die Zahl schon feststeht']]],
  ['➕ Punkte', [['neununddreißig', 'trägt 39 ein'], ['hundertachtzig', '180'], ['null · nichts', '0 Punkte'], ['fertig', 'wenn du weniger als 3 Darts angesagt hast']]],
  ['🏁 Finishes', [['ausgemacht · geschafft', 'Finish geschafft'], ['nicht geschafft · daneben', 'nicht geschafft'], ['grün · rot', 'bei der Bull-Jagd: 25 oder Bull']]],
  ['↩️ Verbessern', [['zurück · falsch', 'nimmt die letzte Ansage zurück'], ['nein, 41', 'ersetzt die letzte Eingabe'], ['nein, zwei Treffer', 'geht auch mit Treffern']]],
  ['❓ Fragen', [['Was muss ich werfen?', 'sagt dein Ziel'], ['Wie ist der Stand?', 'sagt Punkte und Runde'], ['Welcher Weg?', 'sagt den Checkout-Weg']]],
  ['🎮 Steuern', [['nochmal', 'dasselbe Spiel neu'], ['nächstes Spiel', 'weiter in der Trainingsrunde'], ['überspringen · fertig', 'beim Zufalls-Doppel'], ['Mikrofon aus', 'hört nicht mehr zu']]],
];
const MEAN = ['Triple', 'Double', 'Single', 'Treffer', 'daneben', 'dreimal nichts', 'Bull', 'Single Bull', 'Triple 20', 'Triple 19', 'Double 20', 'Double 16', 'zurück', 'fertig', 'überspringen', 'nochmal', 'nächstes Spiel'];
function readBack(t, btn) { const p = Vo.parse(t, {btn}, S.prof.words); return p.k === 'none' ? '–' : p.k === 'cmd' ? 'Befehl: ' + Vo.CAP[p.c] : (p.fix ? 'verbessert auf ' : '') + (p.k === 'num' ? p.n + ' Punkte' : p.d.map(x => typeof x === 'object' ? Vo.short(x) : ({H: '✅', 0: '❌', S: 'Single', D: 'Double', T: 'Triple'}[x])).join(' ') + (btn === 'num' ? ' = ' + p.d.reduce((a, x) => a + Vo.pts(x), 0) : '')); }
function voiceSettings() {
  const t = S.f.vheard, sw = (l, on, c) => `<div class="sw"><span>${l}</span><button class="${on ? 'on' : ''}" onclick="${c}">${on ? 'An' : 'Aus'}</button></div>`, rec = S.f.vtest;
  const hint = Mic.old() ? '<div class="card" style="border:1px solid #ffc94a">Zum Zuhören brauchst du einmal die neue BassTrain-App. Ansage und Katalog gehen schon jetzt.</div>' : !Mic.has() ? '<div class="card" style="border:1px solid #ffc94a">Dieser Browser kann leider nicht zuhören.</div>' : '';
  return hint + `<div class="card">${sw('🎤 Mikrofon im Spiel', Mic.on && Mic.has(), 'A.mic()')}${sw('🗣️ Nachsprechen', !S.prof.noecho, 'A.echo()')}${sw('🔊 Ziele ansagen', S.prof.voice, 'A.voice()')}<div class="muted" style="margin-top:6px">Ist das Mikrofon an, hört es im Spiel die ganze Zeit zu. Nach 10 Minuten ohne Wurf geht es von selbst aus. ${window.Ohr ? 'Die Erkennung macht Google, meist über das Internet.' : 'Die Erkennung macht dein Browser, meist über das Internet.'} BassTrain speichert keine Aufnahmen.</div></div>`
    + `<h3>🧪 Sprachtest</h3><div class="card">${Mic.has() ? `<button class="go ${rec === 'test' ? 'red' : ''}" onclick="A.vtest('test')">${rec === 'test' ? '⏹️ Test beenden' : '🎤 Ausprobieren'}</button>` : ''}${rec === 'test' ? '<div style="text-align:center;font-weight:800" id="heard">' + esc(Mic.state || 'startet …') + '</div>' : ''}${t ? `<div class="row"><span>Gehört</span><b>${esc(t)}</b></div><div class="row"><span>Bei Zielen</span><b>${esc(readBack(t, 'hit'))}</b></div><div class="row"><span>Bei Punkten</span><b>${esc(readBack(t, 'num'))}</b></div>` : '<div class="muted">Sag etwas aus dem Katalog, hier steht dann, was BassTrain daraus macht. Es wird nichts eingetragen.</div>'}</div>`
    + `<h3>📝 Eigene Wörter</h3><div class="card">${(S.prof.words || []).map((w, i) => `<div class="row"><span>„${esc(w[0])}“ → <b>${esc(w[1])}</b></span><button style="padding:6px 12px" onclick="A.wordDel(${i})" aria-label="Löschen">🗑️</button></div>`).join('')}<div class="muted">Dein Wort eintippen${Mic.has() ? ' oder einsprechen' : ''} und die Bedeutung wählen.</div><div class="wadd"><input id="vw" maxlength="30" placeholder="z. B. Keller" value="${esc(S.f.vword || '')}" onchange="S.f.vword=this.value">${Mic.has() ? `<button onclick="A.vtest('word')" aria-label="Einsprechen">${rec === 'word' ? '👂' : '🎤'}</button>` : ''}<select id="vm" onchange="S.f.vmean=this.value">${MEAN.map(m => `<option ${m === (S.f.vmean || 'Triple') ? 'selected' : ''}>${m}</option>`).join('')}</select></div>${rec === 'word' ? '<div style="text-align:center;font-weight:800" id="heard">' + esc(Mic.state || 'startet …') + '</div>' : ''}<button class="go" onclick="A.wordAdd()">➕ Wort hinzufügen</button></div>`
    + `<h3>📖 Sprachkatalog</h3>${CATALOG.map(g => `<details class="fold"><summary>${g[0]}</summary>${g[1].map(x => `<div class="row"><span><b>„${x[0].split(' · ').join('“, „')}“</b><br><small class="muted">${x[1]}</small></span></div>`).join('')}</details>`).join('')}`;
}
P.settings = () => `<h2>⚙️ Einstellungen</h2><div class="strip"><button class="${S.f.set === 'voice' ? '' : 'on'}" onclick="A.set('')">Allgemein</button><button class="${S.f.set === 'voice' ? 'on' : ''}" onclick="A.set('voice')">🎤 Sprache</button></div>` + (S.f.set === 'voice' ? voiceSettings() : baseSettings());
const baseSettings = () => `<div class="card"><div class="sw"><span>🔊 Ziele ansagen</span><button class="${S.prof.voice ? 'on' : ''}" onclick="A.voice()">${S.prof.voice ? 'An' : 'Aus'}</button></div><div class="sw"><span>💡 Checkout-Wege zeigen</span><button class="${S.prof.nohint ? '' : 'on'}" onclick="A.hint()">${S.prof.nohint ? 'Aus' : 'An'}</button></div><div class="sw"><span>👻 Geist</span><button class="on" onclick="A.ghostSet()">${S.prof.ghostRec ? 'Rekord' : 'Bestes Training'}</button></div>${blocked(S.me) ? '' : `<div class="sw"><span>🐲 Dartomon und Bosse</span><button class="${S.prof.nopets ? '' : 'on'}" onclick="A.pets()">${S.prof.nopets ? 'Aus' : 'An'}</button></div>`}</div><h3>🎯 Mein Dart-Setup</h3><div class="card"><div class="in"><input style="width:100%!important;text-align:left" maxlength="60" placeholder="z. B. Target, 23 g" value="${esc(setupText())}" onchange="A.setup(this.value)"></div><div class="muted" style="margin-top:6px">Kommt aus deiner Spielerkarte. Nur ändern, wenn du mal mit anderen Pfeilen übst.</div></div><h3>🔁 Meine Trainingsrunde</h3><div class="card"><div class="pick">${Object.values(GAMES).filter(g => g.cat !== 'boss').map(g => `<button class="${(S.prof.round || ROUND).includes(g.id) ? 'on' : ''}" onclick="A.roundSet('${g.id}')">${g.i} ${esc(g.n)}</button>`).join('')}</div></div><h3>💾 Backup</h3><div class="card"><div class="muted">${list().length} Einträge auf diesem Gerät. Sie werden auch automatisch online gesichert.</div><button class="go" onclick="A.backup()">Backup speichern</button><label class="go grey" style="color:#fff;font-size:18px;cursor:pointer">Backup einlesen<input type="file" accept=".json,application/json" style="display:none" onchange="A.restore(this)"></label></div><button class="go grey" onclick="A.reload()">🔄 Karte und Turnierwerte neu laden</button><button class="go grey" onclick="A.logout()">Abmelden</button><p class="muted" style="text-align:center">BassTrain · Entwickler: ${esc(adminName())}</p>`;
P.admin = () => { if (!isAdmin()) return P.home(); const o = S.cards.filter(c => c.id !== ADMIN), all = o.length && o.every(c => allowed(c.id)); return `<h2>🛠️ Verwaltung</h2><div class="card">Nur du siehst diesen Bereich. Du selbst bist immer freigegeben.</div><div class="row2"><button class="go" style="margin:0" ${all ? 'disabled' : ''} onclick="A.freeAll(1)">✅ Alle ein</button><button class="go red" style="margin:0" onclick="A.freeAll(0)">⛔ Alle aus</button></div><h3>Wer darf BassTrain nutzen?</h3><div class="card">${o.map(c => `<div class="sw"><span style="display:flex;align-items:center;gap:10px">${avatar(c, 38)}<b>${esc(c.name)}</b></span><button class="${allowed(c.id) ? 'on' : ''}" onclick="A.free(${c.id})">${allowed(c.id) ? 'Ein' : 'Aus'}</button></div>`).join('')}</div><h3>🐲 Dartomon je Spieler</h3><div class="muted">Wer in BassTournament keine Dartomon sieht, sieht sie auch hier nicht.</div><div class="card">${S.cards.map(c => { const ext = S.meta.petsOff || (S.meta.blind || []).includes(c.id); return `<div class="sw"><b>${esc(c.name)}</b>${ext ? '<span class="muted">aus (BassTournament)</span>' : `<button class="${blocked(c.id) ? '' : 'on'}" onclick="A.petAdm(${c.id})">${blocked(c.id) ? 'Aus' : 'An'}</button>`}</div>`; }).join('')}</div><h3>📤 Link für die anderen</h3><div class="card"><div style="overflow-wrap:anywhere">${esc(myLink())}</div><button class="go" onclick="A.link()">Link kopieren</button><div class="muted" style="margin-top:8px">iPhone: in Safari öffnen, Teilen-Symbol, „Zum Home-Bildschirm“.</div></div>`; };
// ---------- Statistik ----------
const PER = [['7', '7 Tage', 'der letzten 7 Tage'], ['30', '30 Tage', 'der letzten 30 Tage'], ['y', 'Jahr', 'dieses Jahr'], ['all', 'Gesamt', 'gesamt']];
const stF = () => S.f.st || (S.f.st = {tab: 'over', per: 'all', cmp: 'all'});
const pct = v => v == null ? '–' : fmt(C.r1(v)) + ' %', big = n => n.toLocaleString('de-DE');
const mon = (k, long) => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('de-DE', long ? {month: 'long', year: 'numeric'} : {month: 'short'}).replace('.', ''); };
const sVal = (g, v) => v == null ? '–' : GAMES[g].main === 'mpr' ? fmt(v, 2) : (Math.abs(v) >= 100 ? fmt(Math.round(v)) : fmt(C.r1(v))) + (GAMES[g].unit === '%' ? ' %' : '');
const need = t => `<div class="card muted">${t}</div>`;
const dirEl = (g, d, diff) => `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : 'muted'}">${d > 0 ? '▲' : d < 0 ? '▼' : '●'} ${d ? sVal(g, Math.abs(diff)) : 'gleich'}</em>`;
const nameEl = s => `<span>${GAMES[s.g].i} ${esc(St.name(s))}</span>`;
const openS = s => `onclick="A.stOpen('${s.g}','${esc(s.v)}')"`;
function bars(v, o) {
  // v: [{y, l, t, hi}] Säulen ab null, Wert steht darüber.
  o = o || {}; const n = v.length, m = Math.max(...v.map(x => x.y || 0), 1e-9), sl = 340 / n, w = Math.min(44, sl - 8);
  return `<svg class="stsvg" viewBox="0 0 360 128" role="img" aria-label="${esc(o.a || 'Säulen')}"><path d="M10 101H350" stroke="#3a4248"/>${v.map((x, i) => { const h = (x.y || 0) / m * 74, cx = 10 + sl * (i + .5); return (h ? `<path d="M${cx - w / 2} 100V${100 - h + Math.min(4, h)}q0 ${-Math.min(4, h)} ${Math.min(4, h)} ${-Math.min(4, h)}H${cx + w / 2 - 4}q4 0 4 ${Math.min(4, h)}V100Z" fill="${x.hi ? '#ffc94a' : '#3ba7ff'}"/>` : '') + `<text x="${cx}" y="${93 - h}" text-anchor="middle" class="v">${x.t}</text><text x="${cx}" y="118" text-anchor="middle">${esc(x.l)}</text>`; }).join('')}</svg>`;
}
function upDownChart(a) {
  const m = Math.max(3, ...a.map(x => Math.max(x.up, x.down))), k = 50 / m, sl = 340 / a.length, w = Math.min(30, sl - 10);
  return `<svg class="stsvg" viewBox="0 0 360 168" role="img" aria-label="Besser oder schlechter je Monat"><path d="M10 76H350" stroke="#5a646b"/>${a.map((x, i) => { const c = 10 + sl * (i + .5); return (x.up ? `<rect x="${c - w / 2}" y="${75 - x.up * k}" width="${w}" height="${x.up * k}" rx="4" fill="#2ecc71"/><text x="${c}" y="${69 - x.up * k}" text-anchor="middle" class="v">${x.up}</text>` : '') + (x.down ? `<rect x="${c - w / 2}" y="77" width="${w}" height="${x.down * k}" rx="4" fill="#ff6b70"/><text x="${c}" y="${91 + x.down * k}" text-anchor="middle" class="v">${x.down}</text>` : '') + `<text x="${c}" y="161" text-anchor="middle">${mon(x.k)}</text>`; }).join('')}</svg>`;
}
const statRows = t => [['Trainingstage', t.days], ['Spiele', t.games], ['Darts', big(t.darts)], ['Average', fmt(t.avg == null ? null : C.r1(t.avg))], ['Checkout', pct(t.co)], ['Doppel', pct(t.dbl)], ['Höchstes Finish', fmt(t.fin)], ['Shanghais', t.sh], petsOn() && ['Bosse besiegt', t.boss]].filter(Boolean);
const ST = {
  over(x, b, f) {
    const t = St.totals(x, b), m = pick(x, 'match', b), mo = St.monthly(m), pts = mo.length >= 3 ? mo.map(q => ({y: C.r1(q.y), l: mon(q.k)})) : m.slice(-30).map(e => ({y: mainOf(e), l: date(e.at)})), wk = St.weeks(list(), b, Date.now(), 8);
    const wl = d => { const q = new Date(d); return q.getDate() + '.' + (q.getMonth() + 1) + '.'; };
    return (t.games ? `<div class="tiles3">${statRows(t).map(r => `<div class="tile"><b>${r[1]}</b>${r[0]}</div>`).join('')}</div><div class="muted">Average und Checkout sind der Schnitt deiner Matches, Doppel kommt aus allen Übungen, in denen du auf Doppel wirfst.</div><h3>Hohe Aufnahmen</h3><div class="tiles3 four">${[['60+', t.s60], ['100+', t.s100], ['140+', t.s140], ['180', t.s180]].map(r => `<div class="tile"><b>${big(r[1])}</b>${r[0]}</div>`).join('')}</div>` : need('In diesem Zeitraum gibt es noch kein Training auf ' + bName(b) + '.'))
      + (m.length ? `<h3>Dein Average${mo.length >= 3 ? ' je Monat' : ''}</h3>` + chart(pts, {c: '#2ecc71'}) : '')
      + `<h3>Trainingstage pro Woche</h3><div class="card">${bars(wk.map((w, i) => ({y: w.days, t: w.days, l: wl(w.at), hi: i === 7})), {a: 'Trainingstage pro Woche'})}</div><h3>Darts pro Woche</h3><div class="card">${bars(wk.map((w, i) => ({y: w.darts, t: w.darts >= 10000 ? Math.round(w.darts / 1000) + 'k' : big(w.darts), l: wl(w.at), hi: i === 7})), {a: 'Darts pro Woche'})}<div class="muted" style="text-align:center">Wochen ab Montag, gelb ist diese Woche</div></div>`
      + (t.games ? `<button class="go" onclick="A.shareStats()">📤 Als Bild teilen</button>` : '');
  },
  games(x, b) {
    const t = St.table(x, b); if (!t.length) return need('In diesem Zeitraum gibt es noch keine Spiele auf ' + bName(b) + '.');
    const h = St.highlights(x, b), all = St.table(list(), b), most = t[0], old = all.slice().sort((p, q) => p.last - q.last)[0], days = Math.round((new Date(dayKey(Date.now()) + 'T12:00') - new Date(dayKey(old.last) + 'T12:00')) / 864e5);
    return `<div class="card cmp"><div class="h"><span>Übung</span><em>Schnitt</em><em>Rekord</em><em>Trend</em></div>${t.map(s => `<div ${openS(s)}>${`<span>${GAMES[s.g].i} ${esc(St.name(s))}<small>${s.n}× · ${date(s.last)}</small></span>`}<em>${sVal(s.g, s.avg)}</em><em class="y">${s.rec ? sVal(s.g, mainOf(s.rec)) : '–'}</em>${s.t ? dirEl(s.g, s.t.dir, s.t.now - s.t.before) : '<em class="muted">–</em>'}</div>`).join('')}</div><div class="muted">Antippen öffnet die Kurve. ▲ heißt immer besser, auch wenn weniger Darts gut sind. Der Trend vergleicht deine letzten Spiele mit denen davor.</div><h3>Stärken und Baustellen</h3><div class="card">${h.best ? `<div class="row"><span>💪 Am meisten verbessert</span><b class="up">${esc(St.name(h.best))}</b></div>` : ''}${h.worst ? `<div class="row"><span>🔧 Braucht Übung</span><b class="down">${esc(St.name(h.worst))}</b></div>` : ''}${!h.best && !h.worst ? '<div class="muted">Was besser oder schwächer wird, steht hier ab 4 Spielen einer Übung.</div>' : ''}<div class="row"><span>❤️ Am häufigsten gespielt</span><b>${esc(St.name(most))}, ${most.n}×</b></div>${days > 6 ? `<div class="row"><span>💤 Lange nicht gespielt</span><b>${esc(St.name(old))}, ${days} Tage</b></div>` : ''}</div>`;
  },
  course(x, b, f) {
    const l = list(), ms = St.monthsOf(l, b); let h = '<h3>Damals gegen heute</h3>';
    h += `<div class="strip">${[['all', 'Gesamt'], ['mon', 'Monatlich']].map(o => `<button class="${f.cmp === o[0] ? 'on' : ''}" onclick="A.st('cmp','${o[0]}')">${o[1]}</button>`).join('')}</div>`;
    const cmp = (a, p, q) => `<div class="card cmp"><div class="h"><span>Übung</span><em>${p}</em><em>${q}</em><em>Besser</em></div>${a.map(r => `<div ${openS(r.s)}>${nameEl(r.s)}<em>${sVal(r.s.g, r.a)}</em><em class="w">${sVal(r.s.g, r.b)}</em>${dirEl(r.s.g, r.dir, r.b - r.a)}</div>`).join('')}</div>`;
    if (f.cmp === 'mon') {
      if (ms.length < 2) h += need('Zum Vergleichen brauchst du Training aus mindestens zwei Monaten.');
      else { const ma = ms.includes(f.ma) ? f.ma : ms[ms.length - 2], mb = ms.includes(f.mb) ? f.mb : ms[ms.length - 1], sel = (k, v) => `<select aria-label="Monat" onchange="A.st('${k}',this.value)">${ms.map(m => `<option value="${m}" ${m === v ? 'selected' : ''}>${mon(m, 1)}</option>`).join('')}</select>`, a = ma === mb ? [] : St.monthVs(l, b, ma, mb); h += `<div class="row2" style="margin:8px 0">${sel('ma', ma)}${sel('mb', mb)}</div>` + (ma === mb ? need('Wähle zwei verschiedene Monate.') : a.length ? cmp(a, mon(ma), mon(mb)) : need('In diesen Monaten hast du keine gleiche Übung gespielt.')); }
    } else { const a = St.thenNow(l, b); h += a.length ? cmp(a, 'Anfang', 'Heute') + '<div class="muted">Schnitt deiner ersten gegen deine letzten Spiele, je bis zu 5.</div>' : need('Kommt, sobald du eine Übung zweimal gespielt hast.'); }
    const ud = St.upDown(l, b).slice(-6); h += '<h3>Besser oder schlechter je Monat</h3>' + (ud.length ? `<div class="card">${upDownChart(ud)}<div class="muted" style="text-align:center"><b class="up">▲</b> Übungen, die besser wurden · <b class="down">▼</b> schlechter</div></div>` : need('Kommt, sobald du eine Übung in zwei verschiedenen Monaten gespielt hast.'));
    const fl = (kind, t, src, nm) => { const a = St.fields(l, b, kind, 6), all = f['f' + kind], r = z => `<div>${`<span>${z.k === 25 ? 'Bull' : nm + z.k}</span>`}<em>${Math.round(z.a)} %</em><em class="w">${Math.round(z.b)} %</em><em class="${z.d >= 1 ? 'up' : z.d <= -1 ? 'down' : 'muted'}">${z.d >= 1 ? '▲' : z.d <= -1 ? '▼' : '●'} ${Math.round(Math.abs(z.d))}</em></div>`; h += `<h3>${t}</h3>`; if (!a.length) { h += need(src); return; } const part = !all && a.length > 8; h += `<div class="card cmp"><div class="h"><span>Feld</span><em>Früher</em><em>Zuletzt</em><em>Punkte</em></div>${(part ? a.slice(0, 4) : a).map(r).join('')}${part ? '<div class="h"><span>Am wenigsten verbessert</span></div>' + a.slice(-4).map(r).join('') : ''}</div>${a.length > 8 ? `<button class="small" onclick="A.st('f${kind}',${all ? 0 : 1})">${all ? 'Weniger zeigen' : 'Alle ' + a.length + ' zeigen'}</button>` : ''}`; };
    fl('d', 'Deine Doppel im Verlauf', "Kommt nach ein paar Runden Bob's 27, Doppel-Runde oder Zufalls-Doppel, in denen die Treffer je Doppel mitgelesen wurden.", 'D');
    fl('z', 'Deine Zahlen im Verlauf', 'Kommt nach ein paar Runden Around the Clock auf das ganze Feld.', '');
    const sd = St.steady(l, b); h += '<h3>Gleichmäßigkeit</h3>' + (sd.length ? `<div class="card">${sd.map(z => { const w = z.now[1] - z.now[0], o = z.old && z.old[1] - z.old[0], q = o ? w < o * .9 ? ['up', 'gleichmäßiger als vorher'] : w > o * 1.1 ? ['down', 'schwankt mehr als vorher'] : ['muted', 'etwa wie vorher'] : null; return `<div class="row" ${openS(z.s)}><span>${GAMES[z.s.g].i} ${esc(St.name(z.s))}${q ? `<br><small class="${q[0]}">${q[1]}</small>` : ''}</span><b>${sVal(z.s.g, z.now[0])} bis ${sVal(z.s.g, z.now[1])}</b></div>`; }).join('')}</div><div class="muted">In diesem Bereich landen die meisten deiner letzten 10 Spiele. Je enger, desto sicherer wirfst du.</div>` : need('Kommt ab 5 Spielen einer Übung.'));
    const dt = St.daytime(l, b), ok = dt.filter(z => z.n >= 3); h += '<h3>Deine beste Zeit</h3>'; if (ok.length > 1) { const top = Math.max(...ok.map(z => z.y)); h += `<div class="card">${bars(ok.map(z => ({y: z.y, t: fmt(C.r1(z.y)), l: z.l + ' (' + z.n + '×)', hi: z.y === top})), {a: 'Match-Average je Tageszeit'})}<div class="muted" style="text-align:center">Match-Average je Tageszeit, nach der Uhrzeit beim Speichern</div></div>`; } else h += need('Kommt, sobald du zu zwei Tageszeiten je 3 Matches gespielt hast.');
    const r = C.rank(l, b), gl = (S.prof.goals || []).find(g => g.b === b && g.g === 'match'), now = r ? r.avg : 0, goal = gl && gl.n > now ? gl.n : Math.floor(now / 5) * 5 + 5, o = St.outlook(l, b, goal); h += '<h3>Ausblick</h3>';
    h += o.at ? `<div class="card">🔮 Wenn es so weitergeht, schaffst du <b>Average ${fmt(goal)}</b> etwa im <b>${new Date(Math.max(o.at, Date.now())).toLocaleDateString('de-DE', {month: 'long', year: 'numeric'})}</b>.<div class="muted">Grobe Schätzung aus ${o.n} Matches, im Schnitt +${fmt(C.r1(o.perMonth))} pro Monat.</div></div>` : need({few: 'Kommt ab 8 Matches über mindestens 3 Wochen.', flat: 'Dein Average zeigt gerade keinen klaren Anstieg, deshalb gibt es keine Schätzung.', far: 'Bis Average ' + fmt(goal) + ' dauert es noch über ein Jahr, das lässt sich nicht gut schätzen.', there: 'Average ' + fmt(goal) + ' ist schon in Reichweite!'}[o.why]);
    return h;
  },
  rec(x, b, f) {
    const l = list(), bd = St.bestDay(l, b), w = St.wall(l, b), ms = St.milestones(l, b), rv = St.rivals(l, b); let h = '<h3>👻 Dein bestes Training</h3>';
    h += bd ? `<div class="card" style="border:1px solid #a970ff"><b style="font-size:18px">${new Date(bd.at).toLocaleDateString('de-DE', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</b>${bd.compared && bd.days > 1 ? `<div class="muted">An dem Tag warst du im Schnitt besser als bei ${Math.round(100 * bd.score)} % deiner anderen Spiele.</div>` : ''}${bd.items.map(z => `<div class="row"><span>${GAMES[z.s.g].i} ${esc(St.name(z.s))}</span><b>${val(z.s.g, mainOf(z.e))}</b></div>`).join('')}<div class="muted" style="margin-top:6px">${S.prof.ghostRec ? 'Dein Geist ist gerade auf „Rekord“ gestellt.' : (bd.k === dayKey(Date.now()) ? 'Das wird ab morgen dein Geist.' : 'Das ist dein Geist.') + ' Bei jeder Übung trittst du gegen diese Werte an, fehlt eine, gegen deinen Rekord.'} Umstellen kannst du das in den Einstellungen.</div></div>` : need('Kommt nach deinem ersten Training mit mindestens 3 verschiedenen Übungen an einem Tag. Bis dahin ist dein Geist dein Rekord.');
    h += '<h3>🏆 Rekordwand</h3>' + (w.length ? `<div class="card">${w.map(z => `<div class="row" ${openS(z.s)}><span>${GAMES[z.s.g].i} ${esc(St.name(z.s))}<br><small class="muted">${date(z.e.at)} · ${esc(GAMES[z.s.g].label)}</small></span><b style="color:#ffc94a;font-size:19px">${val(z.s.g, mainOf(z.e))}</b></div>`).join('')}</div>` : need('Noch keine Rekorde auf ' + bName(b) + '.'));
    h += '<h3>🏁 Meilensteine</h3>' + (ms.length ? `<div class="card">${ms.slice(0, f.allM ? 999 : 10).map(z => `<div class="mile"><small>${date(z.at)}</small><span>${z.i} ${esc(z.t)}</span></div>`).join('')}</div>${ms.length > 10 ? `<button class="small" onclick="A.st('allM',${f.allM ? 0 : 1})">${f.allM ? 'Weniger zeigen' : 'Alle ' + ms.length + ' zeigen'}</button>` : ''}` : need('Dein erster Meilenstein kommt bestimmt bald.'));
    h += '<h3>⚔️ Gegner-Bilanz</h3>' + (rv.length ? `<div class="card cmp"><div class="h"><span>Gegner</span><em>Siege</em><em>Niederl.</em><em>Quote</em></div>${rv.map(z => `<div><span>${z.pc ? '🤖' : '👤'} ${esc(z.n)}${z.d ? `<small>${z.d}× unentschieden</small>` : ''}</span><em class="up">${z.w}</em><em class="down">${z.l}</em><em>${Math.round(100 * z.w / (z.w + z.l + z.d))} %</em></div>`).join('')}</div>` : need('Kommt, sobald du ein Match oder Cricket gegen Computer oder Kumpel einträgst.'));
    return h;
  },
};
P.stats = () => {
  const f = stF(), b = S.board, x = f.per === 'all' ? list() : list().filter(e => e.at >= St.from(f.per, Date.now()));
  return '<h2>📊 Statistik</h2>' + boards() + `<div class="strip">${[['over', 'Überblick'], ['games', 'Spiele'], ['course', 'Verlauf'], ['rec', 'Rekorde']].map(t => `<button class="${f.tab === t[0] ? 'on' : ''}" onclick="A.st('tab','${t[0]}')">${t[1]}</button>`).join('')}</div>` + (f.tab === 'over' || f.tab === 'games' ? `<div class="strip thin">${PER.map(p => `<button class="${f.per === p[0] ? 'on' : ''}" onclick="A.st('per','${p[0]}')">${p[1]}</button>`).join('')}</div>` : '') + ST[f.tab](x, b, f);
};
// ---------- Aktionen ----------
const A = window.A = {
  go: (p, a, keep) => go(p, a, keep), draw, back,
  nav(p) { S.hist = []; go(p, null, true); },
  board(b) { S.board = b; LS.set('board', b); S.f.form = null; draw(); }, cat(c) { S.cat = c; draw(); },
  who(id) { S.f.who = id; draw(); if (id && $('pw')) $('pw').focus(); },
  async login() {
    const id = S.f.who, pw = $('pw').value, hash = await sha(ROOM + '|' + id + '|' + pw);
    if (await sha(hash) !== (S.meta.pk || {})[id]) { await loadCards(true).catch(() => {}); if (await sha(hash) !== (S.meta.pk || {})[id]) { toast('Falsches Passwort. Es ist dasselbe wie in Bass Spieler.'); return; } }
    S.me = id; S.pin = hash; LS.set('me', id); LS.set('pin', hash); S.f = {}; await enter(); go('home', null, true);
  },
  logout() { if (Object.keys(S.todo || {}).length && !confirm('Es sind noch nicht alle Einträge gesendet. Trotzdem abmelden? Auf diesem Gerät bleiben sie gespeichert.')) return; S.me = S.pin = null; LS.set('me', null); LS.set('pin', null); S.f = {}; S.run = S.plan = null; LS.set('run', null); LS.set('plan', null); go('login', null, true); },
  async reload() { toast('Wird neu geladen …'); try { await Promise.all([loadCards(true), loadAdm()]); S.online = true; } catch (e) { toast('Keine Verbindung.'); S.online = false; } draw(); },
  rule(id) { const g = GAMES[id]; sheet(`<h2>${g.i} ${esc(g.n)}</h2><p style="font-size:18px">${esc(g.rule)}</p><button class="go" onclick="this.closest('.sheet').remove()">Verstanden</button>`); },
  open(id) { go(GAMES[id].cat === 'auto' && !GAMES[id].tap ? 'enter' : 'start', id); },
  opt(name, id, k, v) { const o = S.f[name + id]; o[k] = v; if (id === 'seg' && k === 'end') delete o.n; const keep = Object.assign({}, o); ['opp', 'name', 'us', 'them', 'seed'].forEach(x => delete keep[x]); LS.set('opt-' + id, keep); if (S.f.form && name === 'ento') { S.f.form.o = o; if (id === 'seg' && o.end === 'Hits' && o.n) S.f.form.v.hits = Number(o.n); } const op = document.querySelector('details.fold'); const was = op && op.open; draw(); const nu = document.querySelector('details.fold'); if (was && nu) nu.open = true; },
  // Spielen
  tap(id) { const o = Object.assign({}, S.f['tapo' + id] || C.defaults(id), {seed: Date.now() % 1e6}); if (id === 'zd') { o.pool = zdPool(o); if (!o.pool.length) { toast('Tippe zuerst deine Doppel an.'); return; } } A.begin(id, o); },
  zdOwn(n) { const o = S.f.tapozd, a = (o.own || []).slice(), i = a.indexOf(n); i < 0 ? a.push(n) : a.splice(i, 1); const y = scrollY; A.opt('tapo', 'zd', 'own', a.sort((p, q) => p - q)); scrollTo(0, y); },
  stopRun() { const r = S.run; if (!r) return; const s = C.play(r.g, r.o, r.t); if (!s.v.darts) { S.run = null; LS.set('run', null); back(); return; } A.endRun(s); },
  begin(id, o) { S.run = {g: id, o, b: S.board, t: [], at: Date.now()}; LS.set('run', S.run); A.prep(); go('play'); },
  prep() { const r = S.run; S.f.num = ''; S.f.vd = S.f.vl = null; Mic.at = Date.now(); S.f.said = null; S.f.ev = null; const e = {g: r.g, o: r.o}; const q = r.g === 'boss' || r.g === 'tower' ? null : ghostOf(r.g, r.b, variant(e), {taps: 1}); S.f.rec = q && q.e; S.f.recKind = q && q.kind; },
  resume() { S.board = S.run.b; A.prep(); go('play'); }, drop() { S.run = null; LS.set('run', null); draw(); },
  hit(k) {
    Mic.at = Date.now();
    const r = S.run; if (!r) return; const s = C.play(r.g, r.o, r.t);
    if (k === 'undo') { if (!r.t.length) { toast('Noch kein Wurf.'); return; } r.t.pop(); }
    else if (k === '000') for (let i = s.dart; i < 3; i++) r.t.push('0');
    else r.t.push(k);
    A.step(k === 'undo');
  },
  step(undo) {
    const r = S.run, s = C.play(r.g, r.o, r.t); LS.set('run', r);
    if (s.event && !undo) S.f.ev = s.event;
    if (s.done || (!undo && r.g === 'zd' && zdLimit(r.o) && (r.ms || 0) >= zdLimit(r.o) && r.t[r.t.length - 1] !== 'X')) { A.endRun(s); return; }
    draw();
  },
  endRun(s) {
    const r = S.run;
      const e = C.derive({id: newId(), at: Date.now(), g: r.g, b: r.b, o: Object.assign({}, r.o), v: s.v, t: r.t.join(','), src: 'tap'}); if (['boss', 'tower', 'dl', 'zd'].indexOf(r.g) < 0) delete e.o.seed;
      if (e.g === 'atc') e.v.q = C.r2(2100 / e.v.darts);
      S.run = null; LS.set('run', null); S.hist = [['games', null]]; A.finish(e);
  },
  finish(e) {
    const x = pick(list().filter(y => y.id !== e.id), e.g, e.b, variant(e)), old = record(x, e.g), m = mainOf(e);
    S.f.newRec = m != null && (e.g === 'sh' && e.v.sh ? true : old && C.better(e.g, m, mainOf(old))) && !(e.g === 'boss') && !(e.g === 'zd' && C.odd(e)) ? e.id : null;
    if (e.g === 'boss' && e.v.won) S.f.newRec = null;
    const was = C.badges(list()), wp = C.pets(list()); put(e);
    if (S.plan && S.plan.list[S.plan.i] === e.g) A.planNext();
    go('result', e.id, true);
    const now = C.badges(list()).find((b, i) => b.tier > was[i].tier && (petsOn() || !b.boss)); if (now) { toast('🏅 Neues Abzeichen: ' + now.n + ' in ' + ['', 'Bronze', 'Silber', 'Gold'][now.tier]); confetti(); }
    else if (petsOn()) { const p = C.pets(list()).find((z, i) => z.stage > wp[i].stage); if (p) { toast('🐲 Dein Dartomon hat sich entwickelt!'); confetti(); } }
    if (e.g === 'boss' && e.v.won) { confetti(); speak('Boss besiegt!'); }
  },
  again(id) { const e = S.e[id], o = Object.assign({}, e.o, {seed: Date.now() % 1e6}); S.board = e.b; if (e.g === 'zd') o.pool = zdPool(o); A.begin(e.g, o); },
  mic() { if (Mic.old()) { toast('Dafür brauchst du einmal die neue BassTrain-App.'); return; } if (!Mic.has()) { toast('Dieser Browser kann leider nicht zuhören.'); return; } Mic.on = !Mic.on; LS.set('mic', Mic.on); Mic.state = ''; S.f.vd = null; draw(); },
  key(k) { S.f.vd = null; let n = S.f.num || ''; if (k === 'x') n = n.slice(0, -1); else if (k === 'ok') { A.quick(Number(n || 0)); return; } else if (n.length < 3) n = String(Number(n + k)); S.f.num = n; $('shown').innerHTML = esc(n) || '<span class="muted">Punkte</span>'; },
  quick(n) { if (n > 180 || C.IMPOSSIBLE.includes(n)) { toast(n + ' geht mit 3 Darts nicht.'); return; } S.f.num = ''; S.run.t.push(n); A.step(); },
  voice() { saveProf({voice: !S.prof.voice}); if (S.prof.voice) speak('Ansage ist an'); draw(); }, hint() { saveProf({nohint: !S.prof.nohint}); draw(); },
  pets() { saveProf({nopets: !S.prof.nopets}); draw(); }, setup(v) { saveProf({setup: v.trim()}); toast('Gespeichert'); },
  bo(k, v) { S.f.boss[k] = v; LS.set('boss', S.f.boss); draw(); },
  fight() { const o = S.f.boss, p = C.pets(list()).find(x => x.k === o.help && x.stage); A.begin('boss', {k: o.k, lv: o.lv, help: p ? p.k : null, hl: p ? p.level : 0, helpFig: p ? p.k + p.stage : null, seed: Date.now() % 1e6}); },
  tower() { const o = S.f.boss, p = C.pets(list()).find(x => x.k === o.help && x.stage); A.begin('tower', {help: p ? p.k : null, hl: p ? p.level : 0, helpFig: p ? p.k + p.stage : null, seed: Date.now() % 1e6}); },
  // Sprache
  set(t) { S.f.set = t; S.f.vtest = null; draw(); scrollTo(0, 0); },
  echo() { saveProf({noecho: S.prof.noecho ? 0 : 1}); const y = scrollY; draw(); scrollTo(0, y); },
  vtest(m) { S.f.vtest = S.f.vtest === m ? null : m; Mic.state = ''; const y = scrollY; draw(); scrollTo(0, y); },
  wordAdd() { const w = $('vw').value.trim(), m = $('vm').value; if (!Vo.norm(w)) { toast('Bitte zuerst dein Wort eintippen.'); return; } saveProf({words: (S.prof.words || []).filter(x => Vo.norm(x[0]) !== Vo.norm(w)).concat([[w, m]])}); S.f.vword = ''; S.f.vtest = null; toast('„' + w + '“ heißt jetzt ' + m); const y = scrollY; draw(); scrollTo(0, y); },
  wordDel(i) { const a = S.prof.words.slice(); a.splice(i, 1); saveProf({words: a}); const y = scrollY; draw(); scrollTo(0, y); },
  // Statistik
  st(k, v) { stF()[k] = v; const y = scrollY; draw(); scrollTo(0, k === 'tab' ? 0 : y); },
  stOpen(g, v) { S.f['gm' + g] = Object.assign(S.f['gm' + g] || {}, {v, opp: ''}); go('game', g); },
  ghostSet() { saveProf({ghostRec: S.prof.ghostRec ? 0 : 1}); draw(); },
  async shareStats() { const f = stF(), x = list().filter(e => e.at >= St.from(f.per, Date.now())), t = St.totals(x, S.board), r = C.rank(list(), S.board); share(await picture('Statistik ' + PER.find(p => p[0] === f.per)[2] + ' · ' + bName(S.board), card(), statRows(t).concat([['60+', t.s60], ['100+', t.s100], ['140+', t.s140], ['180', t.s180]], r ? [['Rang', r.name]] : []), r ? r.color : '#2ecc71')); },
  // Training nach Plan
  time(m) { const pl = C.planFor(m, list(), S.board, Date.now()); S.f.plan = pl; sheet(`<h2>⏱️ ${m} Minuten Training</h2>${pl.map((x, i) => `<div class="row"><span>${i + 1}. ${GAMES[x.g].i} ${esc(GAMES[x.g].n)}<br><small class="muted">${esc(x.why)}</small></span><b>${GAMES[x.g].min} Min.</b></div>`).join('')}<button class="go" onclick="A.planStart()">Los geht's</button><button class="go grey" onclick="this.closest('.sheet').remove()">Abbrechen</button>`); },
  planStart() { S.plan = {list: S.f.plan.map(x => x.g), i: 0}; LS.set('plan', S.plan); A.planGo(); },
  round() { S.f.plan = (S.prof.round || ROUND).map(g => ({g})); A.planStart(); }, planGo() { closeSheet(); A.open(S.plan.list[S.plan.i]); },
  planNext() { S.plan.i++; if (S.plan.i >= S.plan.list.length) { S.plan = null; setTimeout(() => { toast('💪 Training geschafft!'); confetti(); }, 400); } LS.set('plan', S.plan); }, planSkip() { A.planNext(); draw(); }, planEnd() { S.plan = null; LS.set('plan', null); draw(); },
  roundSet(g) { const r = (S.prof.round || ROUND).slice(), i = r.indexOf(g); i < 0 ? r.push(g) : r.splice(i, 1); if (!r.length) { toast('Ein Spiel muss drin bleiben.'); return; } saveProf({round: r}); draw(); },
  // Formular
  val(k, el) { const f = S.f.form, n = C.num(el.value); f.v[k] = el.value.trim() === '' ? null : n; const bad = C.check(f.g, k, n, f.o); el.className = bad || (el.value.trim() && n == null) ? 'bad' : ''; delete f.src[k]; if (['d', 'z'].some(x => f.v[x]) && ['q', 'score'].includes(k) && f.g === 'atc') f.v.darts = null; calc(); },
  next(ev, el) { if (ev.key !== 'Enter') return; ev.preventDefault(); const all = [...document.querySelectorAll('#view .card input[id^=f-]')], n = all[all.indexOf(el) + 1]; n ? n.focus() : el.blur(); },
  opp(x) { const f = S.f.form; f.o.opp = x; if (x === 'Allein') { delete f.o.us; delete f.o.them; delete f.o.name; } draw(); }, fo(k, v) { const f = S.f.form; f.o[k] = k === 'name' ? v.trim() : v === '' ? null : Number(v); },
  leg(i, j, v) { const f = S.f.form; f.legs = f.legs || []; while (f.legs.length <= i) f.legs.push([null, null]); f.legs[i][j] = C.num(v); if (j === 1 && f.legs[i][1] && f.legs[i][0] == null) { f.legs[i][0] = C.r1(Number(f.o.start || 501) * 3 / f.legs[i][1]); draw(); } },
  date(v) { const f = S.f.form, d = v && new Date(v + 'T12:00:00'); if (d && +d <= Date.now() + 864e5) f.at = dayKey(Date.now()) === v ? Date.now() : +d; },
  save() {
    const f = S.f.form, g = GAMES[f.g], miss = g.fields.find(x => x.must && f.v[x.k] == null), e = {id: f.id, at: f.at, g: f.g, b: f.b, v: Object.assign({}, f.v), o: Object.assign({}, f.o), src: 'hand'};
    C.derive(e);
    if (mainOf(e) == null) { const m = miss || g.fields[0]; toast('Bitte noch „' + m.l + '“ eintragen.'); const i = $('f-' + m.k); if (i) { i.classList.add('bad'); i.focus(); } return; }
    for (const x of g.fields) { const w = C.check(f.g, x.k, e.v[x.k], f.o); if (w) { toast(x.l + ': ' + w + '. Bitte prüfen.'); $('f-' + x.k).focus(); return; } }
    if (f.g === 'seg' && e.v.hits > e.v.darts) { toast('Mehr Treffer als Darts? Bitte prüfen.'); return; }
    if (f.o.opp && f.o.opp !== 'Allein' && (f.o.us == null || f.o.them == null)) { toast('Bitte noch das Ergebnis eintragen.'); return; }
    for (const k in e.v) if (e.v[k] == null) delete e.v[k]; for (const k in e.o) if (e.o[k] == null) delete e.o[k];
    if (f.legs && f.legs.some(l => l[0] != null)) e.legs = f.legs; if (f.ref && Object.keys(f.ref).length) e.ref = f.ref; if (f.z) e.z = f.z; if (f.hitmap) e.hitmap = f.hitmap;
    const old = f.eid && S.e[f.eid]; if (old) { ['z', 'hitmap', 'heat', 't'].forEach(k => { if (e[k] == null && old[k] != null) e[k] = old[k]; }); if (old.src) e.src = old.src; } if (f.heat) { e.heat = 1; IDB.set('heat:' + e.id, f.heat).catch(() => {}); }
    S.f.form = null; if (f.eid) { put(e); toast('Geändert'); back(); } else { S.hist = [['games', null]]; A.finish(e); }
  },
  del(id) { if (!confirm('Diesen Eintrag wirklich löschen?')) return; remove(id); S.f.form = null; toast('Gelöscht'); S.hist = S.hist.filter(h => h[0] !== 'result'); back(); },
  entry(id) { const e = S.e[id]; if (e.src === 'tap') { const g = GAMES[e.g]; sheet(`<h2>${g.i} ${esc(g.n)}</h2><div class="big">${val(e.g, mainOf(e))}</div><p style="text-align:center">${esc(g.label)} · ${date(e.at)} · ${bName(e.b)}<br><span class="muted">${esc(variant(e))} ${e.v.darts ? '· ' + e.v.darts + ' Darts' : ''}</span></p><button class="go red" onclick="this.closest('.sheet').remove();A.del('${id}')">🗑️ Löschen</button><button class="go grey" onclick="this.closest('.sheet').remove()">Schließen</button>`); } else go('enter', e.g + '|' + id); },
  gm(id, k, v) { S.f['gm' + id][k] = v; if (k === 'm') S.f['gm' + id].m = v; const y = scrollY; draw(); scrollTo(0, y); },
  async heat(i, id) { const b = await IDB.get('heat:' + id).catch(() => null), im = $('heat' + i), m = $('heatm' + i); if (!im) return; if (b) { im.src = b; im.style.display = ''; m.textContent = ''; } else { im.style.display = 'none'; m.textContent = 'Dieses Bild liegt auf deinem anderen Gerät.'; } },
  async photo(kind, input) {
    const f = S.f.form, files = [...input.files]; if (!files.length) return; const msg = t => { f.msg = t; const m = $('msg'); if (m) m.textContent = t; };
    try {
      if (kind === 'heat') { f.heat = await Ocr.small(files[0]); f.done.heat = 1; f.msg = ''; draw(); toast('🔥 Heatmap angehängt'); return; }
      msg('🔍 Foto wird gelesen … das dauert ein paar Sekunden.');
      const res = []; for (let i = 0; i < files.length; i++) { if (files.length > 1) msg('🔍 Foto ' + (i + 1) + ' von ' + files.length + ' wird gelesen …'); res.push(await Ocr.read(files[i], kind, f.g)); }
      if (S.f.form !== f) return;
      if (kind === 'legs') { const ok = res.filter(r => r.v.avg != null || r.v.darts != null); ok.forEach((r, i) => { f.legs = f.legs || []; f.legs[i] = [r.v.avg == null ? (r.v.darts ? C.r1(Number(f.o.start) * 3 / r.v.darts) : null) : r.v.avg, r.v.darts == null ? null : r.v.darts]; }); f.msg = ok.length ? ok.length + ' Legs erkannt. Bitte kurz prüfen.' : 'Nichts erkannt. Bitte eintippen.'; draw(); return; }
      let n = 0;
      for (const r of res) {
        if (r.g && r.g !== f.g && r.g !== null && !(f.g === 'match' && r.g === 'cu')) { msg('Das sieht nach ' + GAMES[r.g].n + ' aus, nicht nach ' + GAMES[f.g].n + '. Bitte prüfen.'); return; }
        if (kind === 'break') {
          f.hitmap = r.hitmap || f.hitmap;
          if (f.g === 'rc' && r.z) { const by = {}; (f.zz || []).concat(r.z).forEach(z => { by[z[2]] = z; }); f.zz = Object.values(by); f.z = f.zz.map(z => [z[0], z[1]]); Object.assign(r.v, {legs: f.z.length, darts: f.z.reduce((a, z) => a + z[1], 0), best: Math.max(...f.z.map(z => z[0]))}); }
          if (f.g === 'match' && r.legs) { f.legs = f.legs || []; r.legs.forEach(l => { const d = l.r.reduce((a, x) => a + x.length, 0); if (d >= 9) f.legs[l.n - 1] = [C.r1(Number(f.o.start) * 3 / d), d]; }); for (let i = 0; i < f.legs.length; i++) if (!f.legs[i]) f.legs[i] = [null, null]; n += r.legs.length; }
          if (f.g === 'cu' && r.rounds && r.rounds.length >= 7) f.v.rounds = r.rounds;
          if (f.g === 'cr' && r.legs) n += 1;
        }
        for (const k in r.v) { if (kind === 'break' && f.v[k] != null && f.g !== 'rc') continue; f.v[k] = r.v[k]; f.src[k] = (r.look || []).includes(k) ? 'look' : 'ok'; n++; }
        if (r.ref && Object.keys(r.ref).length) f.ref = r.ref; if (r.o) Object.assign(f.o, r.o);
      }
      if (f.g === 'cu' && f.v.score == null && f.v.avg != null) { f.v.score = Math.round(f.v.avg * Number(f.o.rounds)); f.src.score = 'look'; }
      if (n) f.done[kind] = 1; f.msg = n ? n + ' Werte erkannt. Bitte kurz prüfen' + (Object.values(f.src).includes('look') ? ', gelbe Felder besonders.' : '.') : 'Nichts erkannt. Bitte näher und gerade fotografieren oder eintippen.'; draw();
    } catch (e) { console.error(e); msg('Das Foto konnte nicht gelesen werden (' + e.message + '). Bitte eintippen.'); }
    input.value = '';
  },
  // Ziele, Runde, Verwaltung
  goalAdd() { const g = $('gg').value, n = C.num($('gn').value); if (n == null) { toast('Bitte einen Zielwert eintippen.'); return; } saveProf({goals: (S.prof.goals || []).filter(x => !(x.g === g && x.b === S.board)).concat({g, n, b: S.board})}); draw(); }, goalDel(i) { const a = S.prof.goals.slice(); a.splice(i, 1); saveProf({goals: a}); draw(); },
  async loadGroup() { try { const d = await net('train/sum.json') || {}; d[S.me] = summary(); S.f.group = d; } catch (e) { S.f.group = {[S.me]: summary()}; toast('Keine Verbindung, nur deine Werte.'); } if (S.page === 'group') draw(); },
  vis(v) { saveProf({vis: v}); if (S.f.group) S.f.group[S.me] = summary(); draw(); },
  mate(id) { const x = S.f.group[id], y = (x.b || {})[S.board] || {}, c = card(id); sheet(`<div style="display:flex;align-items:center;gap:12px">${avatar(c, 56)}<div><h2 style="margin:0">${esc(shortName(c))}</h2><div>${esc(y.rank || 'Noch kein Rang')} ${y.tr > 0 ? '<b class="up">▲</b>' : y.tr < 0 ? '<b class="down">▼</b>' : ''}</div></div></div><h3>Rekorde ${bIcon(S.board)}</h3>${Object.entries(y.rec || {}).filter(r => GAMES[r[0]]).map(r => `<div class="row"><span>${GAMES[r[0]].i} ${esc(GAMES[r[0]].n)}</span><b>${val(r[0], r[1])}</b></div>`).join('') || '<p class="muted">Noch keine Rekorde.</p>'}<button class="go grey" onclick="this.closest('.sheet').remove()">Schließen</button>`); },
  async adm(a) { if (!isAdmin()) return; const old = S.adm; S.adm = a; draw(); try { await net('train/adm.json', 'PUT', a); LS.set('adm', a); } catch (e) { S.adm = old; draw(); toast('Nicht gespeichert, keine Verbindung.'); } },
  free(id) { const f = Object.assign({}, S.adm.free); f[id] ? delete f[id] : f[id] = true; A.adm(Object.assign({}, S.adm, {free: f})); },
  freeAll(on) { if (on && !confirm('Alle Spieler für BassTrain freigeben?')) return; A.adm(Object.assign({}, S.adm, {free: on ? Object.fromEntries(S.cards.filter(c => c.id !== ADMIN).map(c => [c.id, true])) : {}})); },
  petAdm(id) { const f = Object.assign({}, S.adm.nopets); f[id] ? delete f[id] : f[id] = true; A.adm(Object.assign({}, S.adm, {nopets: f})); },
  async link() { const u = myLink(); try { await navigator.clipboard.writeText(u); toast('Link kopiert'); } catch (e) { prompt('Link zum Kopieren:', u); } },
  // Backup und Teilen
  async backup() { const t = JSON.stringify({app: 'BassTrain', at: Date.now(), me: S.me, e: S.e, prof: S.prof}), n = 'BassTrain-Backup-' + dayKey(Date.now()) + '.json'; if (window.Datei) { window.Datei.postMessage(JSON.stringify({name: n, text: t})); return; } const f = new File([t], n, {type: 'application/json'}); if (navigator.canShare && navigator.canShare({files: [f]}) && /iPhone|iPad/.test(navigator.userAgent)) { try { await navigator.share({files: [f]}); } catch (e) {} return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = n; a.click(); },
  async restore(input) { try { const d = JSON.parse(await input.files[0].text()); if (d.app !== 'BassTrain' || !d.e) throw 0; if (d.me !== S.me && !confirm('Das Backup gehört zu einem anderen Spieler. Trotzdem einlesen?')) return; let n = 0; for (const id in d.e) if (!S.e[id] || S.e[id].c < d.e[id].c || (S.e[id].del && !d.e[id].del)) { S.e[id] = Object.assign(d.e[id], {c: Date.now()}); S.todo[id] = 1; n++; } if (d.prof && !S.prof.at) saveProf(d.prof); await saveLocal(); syncSoon(); toast(n + ' Einträge zurückgeholt'); draw(); } catch (e) { toast('Das ist kein BassTrain-Backup.'); } input.value = ''; },
  async shareCard() { const c = card(), d = cardData(); share(await picture((d.r ? d.r.icon + ' ' + d.r.name : 'Trainingskarte') + ' · ' + bName(S.board), c, [['Average', fmt(d.avg)]].concat(d.v), d.r ? d.r.color : '#2ecc71')); },
  async shareYear(y) { const r = review(+new Date(y, 0, 1), +new Date(y + 1, 0, 1)), k = C.rank(list(), S.board); share(await picture('Mein Trainingsjahr ' + y, card(), [['Trainingstage', r.days], ['Darts', r.darts.toLocaleString('de-DE')], ['Spiele', r.x.length], ['Neue Rekorde', r.recs.length], petsOn() && ['Besiegte Bosse', r.bosses], ['Rang', k ? k.name : '–'], r.best && ['Verbessert', GAMES[r.best[0]].n]].filter(Boolean), '#ffc94a')); },
};
async function picture(title, c, rows, color) {
  const H = 560 + Math.ceil(rows.length / 2) * 92, cv = document.createElement('canvas'); cv.width = 900; cv.height = H; const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#156844'); gr.addColorStop(1, '#07140e'); g.fillStyle = gr; g.fillRect(0, 0, 900, H); g.strokeStyle = color; g.lineWidth = 12; g.strokeRect(6, 6, 888, H - 12);
  const T = (t, x, y, s, f, al) => { g.fillStyle = f || '#fff'; g.textAlign = al || 'center'; let z = s; do { g.font = '900 ' + z + 'px Roboto,system-ui,sans-serif'; z -= 2; } while (g.measureText(t).width > (al ? 250 : 820) && z > 14); g.fillText(t, x, y); }, I = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const ph = c.photo && await I('data:image/jpeg;base64,' + c.photo), ic = await I('icon-192.png'); g.save(); g.beginPath(); g.arc(450, 200, 150, 0, 7); g.fillStyle = '#22272b'; g.fill(); g.clip(); if (ph) { const s = Math.min(ph.width, ph.height); g.drawImage(ph, (ph.width - s) / 2, (ph.height - s) / 2, s, s, 300, 50, 300, 300); } g.restore(); g.beginPath(); g.arc(450, 200, 150, 0, 7); g.strokeStyle = color; g.lineWidth = 8; g.stroke(); if (!ph) T(shortName(c).slice(0, 2).toUpperCase(), 450, 235, 100); if (ic) g.drawImage(ic, 770, 34, 96, 96);
  T(shortName(c).toUpperCase(), 450, 425, 62); T(title, 450, 480, 36, color); rows.forEach((r, i) => { const x = i % 2 ? 462 : 40, y = 515 + Math.floor(i / 2) * 92; g.fillStyle = '#0006'; g.fillRect(x, y, 398, 78); T(String(r[0]), x + 20, y + 49, 28, '#b9d8c8', 'left'); g.textAlign = 'right'; g.fillStyle = '#fff'; let z = 40; do { g.font = '900 ' + z + 'px Roboto,system-ui,sans-serif'; z -= 2; } while (g.measureText(String(r[1])).width > 190 && z > 14); g.fillText(String(r[1]), x + 380, y + 53); }); T('BASSTRAIN', 450, H - 22, 22, '#8fb7a3'); return cv;
}
async function share(cv) { const url = cv.toDataURL('image/png'); if (window.Teilen) { window.Teilen.postMessage(url.split(',')[1]); return; } const b = await (await fetch(url)).blob(), f = new File([b], 'BassTrain.png', {type: 'image/png'}); if (navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); return; } catch (e) { if (e.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = url; a.download = 'BassTrain.png'; a.click(); }
// ---------- Texterkennung ----------
const Ocr = {
  async load(file) { const url = URL.createObjectURL(file); try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 20000); } },
  canvas(i, sx, sy, sw, sh, w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(i, sx, sy, sw, sh, 0, 0, c.width, c.height); return c; },
  // Helle Schrift auf dunklem Grund umdrehen, damit sie besser lesbar ist.
  gray(c, mode) { const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data; let m = 0, lo = 255, hi = 0; for (let i = 0; i < a.length; i += 4) { const v = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; a[i] = v; m += v; if (v < lo) lo = v; if (v > hi) hi = v; } m /= a.length / 4; const inv = m < 128; for (let i = 0; i < a.length; i += 4) { let v = a[i]; if (mode === 'white') v = v > 225 ? 0 : 255; else { if (mode === 'stretch') v = (v - lo) * 255 / Math.max(1, hi - lo); if (inv) v = 255 - v; if (!mode && inv) v = Math.max(0, Math.min(255, (v - 75) * 1.85)); } a[i] = a[i + 1] = a[i + 2] = v; } g.putImageData(d, 0, 0); c.ink = hi - lo; return c; },
  async small(file) { const i = await this.load(file), w = Math.min(900, i.naturalWidth), h = i.naturalHeight * w / i.naturalWidth; return this.canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, w, h).toDataURL('image/jpeg', .72); },
  worker: null,
  async engine() {
    if (this.worker) return this.worker;
    return this.worker = (async () => { try { if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => no(new Error('Internet fehlt für die Erkennung')); document.head.append(s); }); return await Tesseract.createWorker('eng'); } catch (e) { this.worker = null; throw e; } })();
  },
  async words(c, one) {
    // Android-App: Erkennung auf dem Gerät. Sonst im Browser, auch auf dem iPhone.
    if (window.BassWords) { const id = newId(), r = await new Promise((ok, no) => { Ocr.wait[id] = ok; setTimeout(() => no(new Error('Zeit abgelaufen')), 30000); window.BassWords.postMessage(JSON.stringify({id, img: c.toDataURL('image/jpeg', .92).split(',')[1]})); }); if (r.error) throw new Error(r.error); return r.words; }
    const w = await this.engine(); await w.setParameters({tessedit_pageseg_mode: one ? '7' : '11', tessedit_char_whitelist: one ? '0123456789.%' : ''});
    const d = (await w.recognize(c)).data; return (d.words || []).filter(x => x.confidence > 0 && x.text.trim()).map(x => ({t: x.text, x: (x.bbox.x0 + x.bbox.x1) / 2, y: (x.bbox.y0 + x.bbox.y1) / 2, h: x.bbox.y1 - x.bbox.y0}));
  },
  wait: {},
  async read(file, kind, g) {
    const i = await this.load(file), W = i.naturalWidth, H = i.naturalHeight, native = !!window.BassWords, k = native ? Math.min(1.6, 2000 / Math.max(W, 1)) : Math.min(2, 2160 / W, Math.sqrt(14e6 / (W * H)));
    const big = this.canvas(i, 0, 0, W, H, W * k, H * k); if (!native) this.gray(big);
    const words = (await this.words(big)).map(x => ({t: x.t, x: x.x / k, y: x.y / k, h: x.h / k}));
    if (kind === 'end') { const top = this.gray(this.canvas(i, 0, H * .09, W * .545, H * .13, W * .545, H * .13), 'white'), nums = (await this.words(top)).filter(x => /^\d{1,4}$/.test(x.t.trim())).sort((a, b) => b.h - a.h); if (nums[0] && nums[0].h > H * .02) words.push({t: nums[0].t, x: 1, y: 1, h: nums[0].h, big: 1}); }
    const r = C.parse(words, kind === 'end' ? g : undefined); r.look = [];
    if (kind === 'stat' || kind === 'legs') for (const m of r.miss) {
      const q = C.gap(m, W); if (q.x < 0 || q.y < 0 || q.x + q.w > W) continue;
      const c0 = this.gray(this.canvas(i, q.x, q.y, q.w, q.h, q.w * 3, q.h * 3), 'stretch'), c = document.createElement('canvas'); c.width = c0.width + 80; c.height = c0.height + 80; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(c0, 40, 40);
      const t = (await this.words(c, true)).map(z => z.t).join('').replace(/[oO]/g, '0').replace(/[^\d.%]/g, ''), n = C.num(t);
      if (n != null) { r.v[m.k] = n; r.count++; if (C.check(g, m.k, n, {}) || (m.side === 1 && n > 60 && m.k !== 'darts')) { delete r.v[m.k]; r.count--; } else r.look.push(m.k); }
      // Einzelne Null wird oft übersehen: Da steht etwas, aber keine lesbare Zahl.
      else if (m.side === 1 && m.k !== 'darts' && c0.ink > 90) { r.v[m.k] = 0; r.look.push(m.k); r.count++; }
    }
    return r;
  },
};
window.ocrWords = r => { const f = Ocr.wait[r.id]; if (f) { delete Ocr.wait[r.id]; f(r); } };
// ---------- Start ----------
async function enter() { await loadLocal(); await sync(); }
async function probe() {
  $('view').innerHTML = '<h2>Test der Texterkennung</h2><p id="pr">läuft …</p>'; const t = Date.now();
  try { const b = await (await fetch('ocr-probe.png')).blob(), r = await Ocr.read(b, 'stat', 'match'); $('pr').textContent = 'Spiel: ' + r.g + ' | ' + JSON.stringify(r.v) + ' | Vergleich: ' + JSON.stringify(r.ref) + ' | ' + (Date.now() - t) + ' ms'; } catch (e) { $('pr').textContent = 'Fehler: ' + e.message; }
}
async function boot() {
  if (location.hash === '#test') { probe(); return; }
  if (!ROOM) { $('view').innerHTML = '<h2>BassTrain</h2><p>Bitte den ganzen Link öffnen, den du bekommen hast.</p>'; return; }
  draw();
  try { const old = await IDB.get('cards'); if (old) { S.cards = old.cards; S.meta = old.meta; } } catch (e) {}
  if (S.me) await loadLocal(); draw();
  { const r = await Promise.allSettled([loadCards(), loadAdm()]); S.online = r.every(x => x.status === 'fulfilled'); }
  if (S.me && S.online) { const pk = (S.meta.pk || {})[S.me]; if (pk && S.pin && await sha(S.pin) !== pk) { await loadCards(true).catch(() => {}); if (await sha(S.pin) !== (S.meta.pk || {})[S.me]) { S.me = S.pin = null; LS.set('pin', null); LS.set('me', null); toast('Dein Passwort wurde geändert. Bitte neu anmelden.'); } } }
  if (S.me && allowed(S.me)) await sync();
  if (!['play', 'enter'].includes(S.page)) draw();
  setInterval(() => { if (!document.hidden) sync(); }, 30000);
  setInterval(() => { if (!document.hidden && S.me) loadAdm().then(() => { if (S.page === 'login' || !allowed(S.me)) draw(); }).catch(() => {}); }, 120000);
}
document.addEventListener('visibilitychange', () => { Mic.sync(); if (!document.hidden) { sync(); if (S.page === 'play') awake(true); } });
window.addEventListener('online', sync);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.S = S; boot();
