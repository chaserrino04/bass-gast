// Statistik: reine Auswertung, liest nur die eigenen Trainingseinträge.
(function (root) {
const C = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.Core;
const {GAMES, variant, mainOf, mean, dayKey, monthKey, r1, r2} = C;
const DAY = 864e5, sum = a => a.reduce((x, y) => x + y, 0);
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const quant = (a, p) => { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, l = Math.floor(i); return s[l] + (s[Math.min(s.length - 1, l + 1)] - s[l]) * (i - l); };
// Gleiche Übung mit gleichen Einstellungen gehört zusammen.
function series(list, b, warm) {
  const m = {};
  for (const e of list) { if (e.b !== b || GAMES[e.g].cat === 'boss' || (e.g === 'wu' && !warm) || mainOf(e) == null) continue; const k = e.g + '|' + variant(e); (m[k] = m[k] || {k, g: e.g, v: variant(e), x: []}).x.push(e); }
  return Object.values(m);
}
const name = s => { const g = GAMES[s.g], d = variant({g: s.g, o: {}}); return s.g === 'seg' ? 'Segment ' + s.v : g.n + (s.v && s.v !== d ? ' · ' + s.v : ''); };
const plain = x => x.filter(e => !C.odd(e));
const good = (g, now, before) => { const d = now - before; return Math.abs(d) < Math.max(.05, Math.abs(before) * .01) ? 0 : (d > 0) === !!GAMES[g].up ? 1 : -1; };
function from(per, now) { const d = new Date(now); d.setHours(0, 0, 0, 0); if (per === '7') return +new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6); if (per === '30') return +new Date(d.getFullYear(), d.getMonth(), d.getDate() - 29); if (per === 'y') return +new Date(d.getFullYear(), 0, 1); return 0; }
function totals(list, b) {
  const x = list.filter(e => e.b === b), m = x.filter(e => e.g === 'match' && e.v.avg != null), q = (a, k) => { const y = a.map(e => e.v[k]).filter(v => v != null); return y.length ? mean(y) : null; }, s = k => sum(x.map(e => e.v[k] || 0));
  const d = Object.values(C.doubles(x, b)), tries = sum(d.map(z => z[1])), fin = x.map(e => e.g === 'match' ? e.v.hco : e.g === 'rc' ? e.v.best : e.g === 'lt' && e.v.fin && e.v.fin.length ? Math.max(...e.v.fin) : null).filter(v => v);
  return {days: new Set(x.map(e => dayKey(e.at))).size, games: x.length, darts: sum(x.map(C.dartsOf)), avg: q(m, 'avg'), co: q(m, 'co'), dbl: tries ? 100 * sum(d.map(z => z[0])) / tries : null, fin: fin.length ? Math.max(...fin) : null, sh: x.filter(e => e.v.sh).length, boss: s('beaten'), s60: s('s60'), s100: s('s100'), s140: s('s140') + s('s170'), s180: s('s180')};
}
function monthly(x) { const m = {}; for (const e of x) (m[monthKey(e.at)] = m[monthKey(e.at)] || []).push(mainOf(e)); return Object.keys(m).sort().map(k => ({k, y: mean(m[k]), n: m[k].length})); }
function weeks(list, b, now, n) {
  const d = new Date(now), mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7), out = [];
  for (let i = n - 1; i >= 0; i--) { const a = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7 * i), z = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7), x = list.filter(e => e.b === b && e.at >= +a && e.at < +z); out.push({at: +a, days: new Set(x.map(e => dayKey(e.at))).size, darts: sum(x.map(C.dartsOf))}); }
  return out;
}
function table(list, b) { return series(list, b, true).map(s => { const y = plain(s.x), r = C.record(s.x, s.g); return Object.assign(s, {n: s.x.length, avg: y.length ? mean(y.map(mainOf)) : null, rec: r, t: C.trend(s.x, s.g), last: s.x[s.x.length - 1].at}); }).sort((p, q) => q.n - p.n || q.last - p.last); }
// Veränderung gemessen an der eigenen Streuung, damit Spiele mit verschiedenen Punkten vergleichbar sind.
function highlights(list, b) {
  const a = series(list, b).map(s => { const y = plain(s.x); if (y.length < 4) return null; const t = C.trend(y, s.g), w = sd(y.map(mainOf)); return t && w ? {s, z: t.dir * Math.abs(t.now - t.before) / w} : null; }).filter(x => x && x.z).sort((p, q) => q.z - p.z);
  return {best: a[0] && a[0].z > 0 ? a[0].s : null, worst: a.length && a[a.length - 1].z < 0 ? a[a.length - 1].s : null};
}
function thenNow(list, b) { return series(list, b).map(s => { const a = plain(s.x).map(mainOf), n = Math.min(5, Math.floor(a.length / 2)); if (!n) return null; const p = mean(a.slice(0, n)), q = mean(a.slice(-n)); return {s, n, a: p, b: q, dir: good(s.g, q, p)}; }).filter(Boolean); }
function monthVs(list, b, ma, mb) { return series(list, b).map(s => { const y = plain(s.x), f = k => y.filter(e => monthKey(e.at) === k).map(mainOf), p = f(ma), q = f(mb); return p.length && q.length ? {s, a: mean(p), b: mean(q), dir: good(s.g, mean(q), mean(p))} : null; }).filter(Boolean); }
const monthsOf = (list, b) => [...new Set(list.filter(e => e.b === b && GAMES[e.g].cat !== 'boss' && e.g !== 'wu').map(e => monthKey(e.at)))].sort();
// Je Monat: wie viele Übungen besser oder schlechter waren als im letzten Monat davor, in dem sie gespielt wurden.
function upDown(list, b) { const m = {}; for (const s of series(list, b)) { const q = monthly(plain(s.x)); for (let i = 1; i < q.length; i++) { const d = good(s.g, q[i].y, q[i - 1].y), o = m[q[i].k] = m[q[i].k] || {k: q[i].k, up: 0, down: 0}; if (d > 0) o.up++; if (d < 0) o.down++; } } return Object.values(m).sort((x, y) => x.k < y.k ? -1 : 1); }
// Trefferquote je Feld: ältere Hälfte der Würfe gegen die neuere.
function fields(list, b, kind, min) {
  const m = {};
  for (const e of list) { if (e.b !== b) continue; const d = kind === 'd' ? e.v.d : e.g === 'atc' && ((e.o || {}).mode || 'Ganzes Feld') === 'Ganzes Feld' ? e.v.z : null; if (d) for (const k in d) if (d[k][1]) (m[k] = m[k] || []).push(d[k]); }
  const q = a => 100 * sum(a.map(x => x[0])) / sum(a.map(x => x[1]));
  return Object.entries(m).map(([k, a]) => { const h = Math.floor(a.length / 2), p = a.slice(0, h), n = a.slice(-h); if (!h || Math.min(sum(p.map(x => x[1])), sum(n.map(x => x[1]))) < min) return null; return {k: Number(k), a: q(p), b: q(n), d: q(n) - q(p)}; }).filter(Boolean).sort((x, y) => y.d - x.d);
}
function steady(list, b) { return series(list, b).map(s => { const a = plain(s.x).map(mainOf); if (a.length < 5) return null; const r = y => [quant(y, .2), quant(y, .8)], now = a.slice(-10), old = a.slice(0, -10).slice(-10); return {s, now: r(now), old: old.length >= 5 ? r(old) : null, n: now.length}; }).filter(Boolean); }
// Nachträglich eingetragene Tage stehen genau auf 12:00 Uhr und zählen hier nicht.
function daytime(list, b) { const m = [[], [], []]; for (const e of list) { if (e.b !== b || e.g !== 'match' || e.v.avg == null) continue; const d = new Date(e.at); if (d.getHours() === 12 && !d.getMinutes() && !d.getSeconds() && !d.getMilliseconds()) continue; const h = d.getHours(); m[h >= 5 && h < 12 ? 0 : h >= 12 && h < 18 ? 1 : 2].push(e.v.avg); } return m.map((a, i) => ({l: ['Morgens', 'Nachmittags', 'Abends'][i], n: a.length, y: a.length ? mean(a) : null})); }
// Gerade durch alle Match-Averages. Nur mit genug Werten und klarem Anstieg.
function outlook(list, b, goal) {
  const x = list.filter(e => e.b === b && e.g === 'match' && e.v.avg != null), n = x.length; if (n < 8 || x[n - 1].at - x[0].at < 21 * DAY) return {why: 'few', n};
  const X = x.map(e => (e.at - x[0].at) / DAY), Y = x.map(e => e.v.avg), mx = mean(X), my = mean(Y), sxx = sum(X.map(v => (v - mx) ** 2)), k = sum(X.map((v, i) => (v - mx) * (Y[i] - my))) / sxx, c = my - k * mx, se = Math.sqrt(sum(X.map((v, i) => (Y[i] - c - k * v) ** 2)) / (n - 2) / sxx);
  if (!(k > 0) || (se > 0 && k / se < 2)) return {why: 'flat', n};
  const at = x[0].at + (goal - c) / k * DAY, now = c + k * X[n - 1]; if (now >= goal) return {why: 'there', n, perMonth: k * 30.4}; if (at - x[n - 1].at > 365 * DAY) return {why: 'far', n, perMonth: k * 30.4};
  return {at, n, goal, perMonth: k * 30.4};
}
function wall(list, b) { return series(list, b, true).map(s => ({s, e: C.record(s.x, s.g)})).filter(x => x.e).sort((x, y) => Object.keys(GAMES).indexOf(x.s.g) - Object.keys(GAMES).indexOf(y.s.g)); }
function milestones(list, b) {
  const x = list.filter(e => e.b === b), out = [], add = (e, i, t) => out.push({at: e.at, i, t}), step = (f, marks, i, t) => { let had = -Infinity; for (const e of x) { const v = f(e); if (v == null) continue; const now = marks.filter(m => v >= m).pop(); if (now !== undefined && now > had) { add(e, i, t(now)); had = now; } } };
  step(e => e.g === 'match' ? e.v.avg : null, [30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100], '📈', m => 'Zum ersten Mal Match-Average ab ' + m);
  step(e => e.g === 'bob' ? e.v.score : null, [1, 100, 200, 300, 500], '🎯', m => m === 1 ? "Bob's 27 zum ersten Mal im Plus" : "Bob's 27 zum ersten Mal ab " + m);
  step(e => e.g === 'cu' ? e.v.score : null, [300, 350, 400, 450, 500, 600, 700], '🧮', m => 'Count Up zum ersten Mal ab ' + m);
  step(e => e.g === 'match' ? e.v.hco : e.g === 'rc' ? e.v.best : null, [40, 60, 80, 100, 120, 140, 160, 170], '✅', m => 'Zum ersten Mal ein Finish ab ' + m);
  const first = (f, i, t) => { const e = x.find(f); if (e) add(e, i, t); };
  step(e => e.g === 'lt' ? e.v.score : null, [400, 500, 600, 700, 800, 1000, 1200, 1500], '📋', m => 'Leistungstest zum ersten Mal ab ' + m);
  first(e => e.v.s140 || e.v.s170, '🔥', 'Deine erste Aufnahme ab 140'); first(e => e.v.s180, '💥', 'Deine erste 180'); first(e => e.v.sh, '🀄', 'Dein erstes Shanghai'); first(e => e.g === 'boss' && e.v.won, '👹', 'Deinen ersten Boss besiegt'); first(e => e.g === 'tower' && e.v.won, '🗼', 'Den Boss-Turm geschafft');
  let top = 0; const m = x.filter(e => e.g === 'match' && e.v.avg != null); m.forEach((e, i) => { const r = C.rank(m.slice(0, i + 1), b); if (r && r.i > top) { top = r.i; add(e, r.icon, 'Aufstieg zum ' + r.name); } });
  const days = new Set(); let darts = 0; const D = [10, 25, 50, 100, 200, 365], W = [1000, 5000, 10000, 25000, 50000, 100000]; for (const e of x) { const k = dayKey(e.at); if (!days.has(k)) { days.add(k); if (D.includes(days.size)) add(e, '📅', days.size + ' Trainingstage'); } const p = darts; darts += C.dartsOf(e); const w = W.filter(z => p < z && darts >= z).pop(); if (w) add(e, '🎯', w.toLocaleString('de-DE') + ' Darts geworfen'); }
  return out.sort((p, q) => q.at - p.at);
}
function rivals(list, b) {
  const m = {};
  for (const e of list) { const o = e.o || {}; if (e.b !== b || (e.g !== 'match' && e.g !== 'cr') || !o.opp || o.opp === 'Allein' || o.us == null || o.them == null) continue; const n = o.opp === 'Computer' ? 'Computer' + (o.name ? ' ' + o.name : '') : o.name || 'Kumpel', r = m[n.toLowerCase()] = m[n.toLowerCase()] || {n, pc: o.opp === 'Computer', w: 0, l: 0, d: 0}; o.us > o.them ? r.w++ : o.us < o.them ? r.l++ : r.d++; }
  return Object.values(m).sort((x, y) => y.w + y.l + y.d - x.w - x.l - x.d);
}
// Bestes Training: der Tag mit mindestens 3 Übungen, an dem man im Schnitt die meisten eigenen Ergebnisse anderer Tage geschlagen hat.
function bestDay(list, b, notDay) {
  const S = series(list, b).map(s => Object.assign(s, {x: plain(s.x)})), days = {};
  for (const s of S) { const by = {}; for (const e of s.x) { const k = dayKey(e.at); if (!by[k] || C.better(s.g, mainOf(e), mainOf(by[k]))) by[k] = e; }
    for (const k in by) { if (k === notDay) continue; const o = s.x.filter(e => dayKey(e.at) !== k && dayKey(e.at) !== notDay), v = mainOf(by[k]); (days[k] = days[k] || []).push({s, e: by[k], p: o.length ? sum(o.map(e => C.better(s.g, v, mainOf(e)) ? 1 : mainOf(e) === v ? .5 : 0)) / o.length : null}); } }
  let best = null, count = 0;
  for (const k in days) { const a = days[k]; if (new Set(a.map(z => z.s.g)).size < 3) continue; count++; const c = a.filter(z => z.p != null), score = c.length ? sum(c.map(z => z.p)) / c.length : .5; if (!best || score > best.score || (score === best.score && a.length > best.items.length)) best = {k, at: a[0].e.at, items: a, score, compared: c.length}; }
  if (best) { best.days = count; best.items.sort((x, y) => x.e.at - y.e.at); } return best;
}
// Geist: Wert aus dem besten Training, sonst der eigene Rekord. taps: nur Spiele, die Wurf für Wurf gespeichert sind.
function ghost(list, b, g, v, o) {
  o = o || {}; const day = dayKey(o.now), l = list.filter(e => e.id !== o.not && (!o.until || e.at <= o.until)), best = o.record ? null : bestDay(l, b, day), it = best && best.items.find(z => z.s.g === g && z.s.v === v && (!o.taps || z.e.t));
  if (it) return {e: it.e, kind: 'best'}; const r = C.record(C.pick(l, g, b, v).filter(e => !o.taps || e.t), g); return r && {e: r, kind: 'rec'};
}
// Heutiger Zwischenstand gegen das beste Training.
function duel(list, b, now) { const day = dayKey(now), best = bestDay(list, b, day); if (!best) return null; let us = 0, them = 0, n = 0; for (const s of series(list, b)) { const y = plain(s.x).filter(e => dayKey(e.at) === day), it = best.items.find(z => z.s.k === s.k); if (!y.length || !it) continue; n++; const m = mainOf(C.record(y, s.g)), q = mainOf(it.e); if (C.better(s.g, m, q)) us++; else if (m !== q) them++; } return n ? {us, them, n, at: best.at} : null; }
const St = {series, name, from, totals, monthly, weeks, table, highlights, thenNow, monthVs, monthsOf, upDown, fields, steady, daytime, outlook, wall, milestones, rivals, bestDay, ghost, duel, good};
if (typeof module !== 'undefined' && module.exports) module.exports = St; else root.St = St;
})(typeof window !== 'undefined' ? window : globalThis);
