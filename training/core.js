// BassTrain: Spielregeln, Auswertung und Foto-Erkennung (ohne Oberfläche, mit node testbar).
(function (root) {
'use strict';
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace('≈', '').replace(/[%*\s]/g, '').replace(',', '.').replace('−', '-')); return isNaN(n) ? null : n; };
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const fmt = (v, d) => v == null ? '–' : (d === undefined ? (Number.isInteger(v) ? String(v) : String(r1(v))) : v.toFixed(d)).replace('.', ',').replace('-', '−');
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const monthKey = t => dayKey(t).slice(0, 7);

// ---------- Spiele ----------
// main: Hauptwert der Kurve. up: höher ist besser (sonst niedriger).
const F = (k, l, x) => Object.assign({k, l}, x);
const scores = [F('s60', '60+'), F('s100', '100+'), F('s140', '140+'), F('s180', '180')];
const GAMES = {
  atc: {n: 'Around the Clock', i: '🕐', c: '#3ba7ff', cat: 'auto', main: 'q', up: 1, unit: '%', label: 'Trefferquote', min: 6, focus: 'zahlen', photos: ['stat', 'heat'], tap: 1,
    opts: [{k: 'mode', l: 'Feld', o: ['Ganzes Feld', 'Single', 'Double', 'Triple'], d: 'Ganzes Feld'}],
    fields: [F('q', 'Trefferquote %', {must: 1}), F('darts', 'Geworfene Darts')],
    rule: 'Triff die Zahlen der Reihe nach von 1 bis 20, am Ende das Bull. Erst nach einem Treffer geht es zur nächsten Zahl. Je weniger Darts, desto besser die Quote.'},
  rtw: {n: 'Round the World', i: '🌍', c: '#2fd6c3', cat: 'auto', main: 'score', up: 1, label: 'Punkte', min: 7, focus: 'zahlen', photos: ['end'],
    opts: [], fields: [F('score', 'Punkte', {must: 1})],
    rule: 'Auf jede Zahl von 1 bis 20 und aufs Bull wirfst du genau 3 Darts. Single zählt 1, Double 2 und Triple 3 Punkte.'},
  bob: {n: "Bob's 27", i: '🎯', c: '#ffc94a', cat: 'auto', main: 'score', up: 1, label: 'Punkte', min: 8, focus: 'doppel', photos: ['stat'], tap: 1, neg: 1,
    opts: [], fields: [F('score', 'Score', {must: 1}), F('q', 'Trefferquote %'), F('max', 'Max. Punkte')],
    rule: 'Du startest mit 27 Punkten und wirfst je 3 Darts auf D1, D2 bis D20 und Bull. Jeder Treffer bringt den Wert des Doppels, triffst du gar nicht, wird er einmal abgezogen. Du spielst auch im Minus bis zum Ende.'},
  seg: {n: 'Segmenttraining', i: '🔺', c: '#ff7a3d', cat: 'auto', main: 'q', up: 1, unit: '%', label: 'Trefferquote', min: 6, focus: 'scoring', photos: ['stat', 'heat'],
    opts: [{k: 'mode', l: 'Modus', o: ['Single', 'Outer Single', 'Double', 'Triple', 'Random'], d: 'Triple'},
      {k: 'seg', l: 'Segment', o: ['20', '19', '18', '17', '16', '15', '14', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'Bull'], d: '20'},
      {k: 'end', l: 'Endet nach', o: ['Hits', 'Darts'], d: 'Hits'}],
    fields: [F('darts', 'Geworfene Darts', {must: 1}), F('hits', 'Treffer', {must: 1, d: 5})],
    rule: 'Such dir ein Feld aus, zum Beispiel Triple 20, und wirf so lange darauf, bis du 5 Treffer hast. Je weniger Darts du brauchst, desto besser.'},
  cu: {n: 'Count Up', i: '📈', c: '#3ba7ff', cat: 'auto', main: 'avg', up: 1, label: 'Average', min: 4, focus: 'scoring', photos: ['stat', 'heat', 'break'], tap: 1,
    opts: [{k: 'rounds', l: 'Runden', o: ['8', '7'], d: '8'}],
    fields: [F('score', 'Gesamtpunkte', {must: 1}), F('f9', 'Erste 9'), ...scores],
    rule: 'Wirf 8 Runden mit je 3 Darts und sammle so viele Punkte wie möglich. Alles zählt: Single, Double und Triple.'},
  match: {n: 'Match', i: '⚔️', c: '#2ecc71', cat: 'auto', main: 'avg', up: 1, label: 'Average', min: 15, focus: 'match', photos: ['stat', 'heat', 'break'],
    opts: [{k: 'start', l: 'Start', o: ['501', '301', '701', '1001'], d: '501'}, {k: 'in', l: 'In', o: ['Straight', 'Double', 'Master'], d: 'Straight'}, {k: 'out', l: 'Out', o: ['Double', 'Straight', 'Master'], d: 'Double'},
      {k: 'legs', l: 'Legs', o: ['3', '1', '2', '4', '5', '6', '7'], d: '3'}, {k: 'sets', l: 'Sätze', o: ['0', '1', '2', '3', '4', '5'], d: '0'}],
    fields: [F('avg', '3-Dart-Average', {must: 1}), F('co', 'Checkout %'), F('f9', 'Erste 9'), F('u170', 'Bis 170'), F('hco', 'Höchstes Finish'), F('darts', 'Geworfene Darts'), F('s60', '60+'), F('s100', '100+'), F('s140', '140+'), F('s170', '170+'), F('s180', '180')],
    rule: 'Spiele von 501 genau auf 0 und beende jedes Leg mit einem Doppel. Allein spielst du 3 Legs für deinen Average, gegen Computer oder Kumpel trägst du auch das Ergebnis ein.'},
  rc: {n: 'Random Checkout', i: '✅', c: '#2ecc71', cat: 'auto', main: 'dpc', up: 0, label: 'Darts pro Checkout', min: 8, focus: 'checkout', photos: ['stat', 'heat', 'break'],
    opts: [{k: 'lo', l: 'Min.', o: ['2', '41', '61', '81', '101', '121', '141', '161'], d: '2'}, {k: 'hi', l: 'Max.', o: ['100', '40', '60', '80', '120', '140', '160', '180'], d: '100'}, {k: 'out', l: 'Out', o: ['Double', 'Straight', 'Master'], d: 'Double'}, {k: 'rounds', l: 'Runden', o: ['9', '1', '2', '3', '6'], d: '9'}],
    fields: [F('legs', 'Geschaffte Zahlen', {must: 1}), F('darts', 'Geworfene Darts', {must: 1}), F('co', 'Checkout %'), F('best', 'Höchster Checkout')],
    rule: 'Du bekommst eine zufällige Restzahl und machst sie aus, das letzte Dart muss ein Doppel sein. Danach kommt die nächste Zahl. Gezählt wird, wie viele Darts du pro Zahl brauchst.'},
  sh: {n: 'Shanghai', i: '🀄', c: '#e5484d', cat: 'auto', main: 'score', up: 1, label: 'Punkte', min: 7, focus: 'zahlen', photos: ['end'],
    opts: [{k: 'mode', l: 'Zahlen', o: ['1-20', '1-7'], d: '1-20'}],
    fields: [F('score', 'Punkte', {must: 1}), F('sh', 'Shanghai auf Zahl (leer = keins)')],
    rule: 'In jeder Runde ist eine Zahl dran, erst die 1, dann die 2 und so weiter. Nur Treffer auf diese Zahl zählen. Triffst du Single, Double und Triple in einer Runde, ist das ein Shanghai und das Spiel sofort gewonnen.'},
  cr: {n: 'Cricket', i: '🏏', c: '#b7d23c', cat: 'auto', main: 'mpr', up: 1, label: 'Marks pro Runde', min: 8, focus: 'scoring', photos: ['stat', 'heat', 'break'],
    opts: [{k: 'mode', l: 'Spiel', o: ['Cricket', 'Tactics'], d: 'Cricket'}, {k: 'sc', l: 'Scoring', o: ['Standard', 'Cut Throat', 'No Score'], d: 'Standard'}, {k: 'legs', l: 'Legs', o: ['1', '2', '3', '4', '5'], d: '1'}, {k: 'sets', l: 'Sätze', o: ['0', '1', '2', '3'], d: '0'}],
    fields: [F('mpr', 'Marks pro Runde', {must: 1}), F('mpr9', 'Marks pro Runde (erste 9)'), F('darts', 'Geworfene Darts'), F('m5', '5 Marks'), F('m6', '6 Marks'), F('m7', '7 Marks'), F('m8', '8 Marks'), F('m9', '9 Marks'), F('wh', 'White Horse')],
    rule: 'Schließe 20, 19, 18, 17, 16, 15 und Bull, indem du jede Zahl dreimal triffst. Double zählt 2, Triple 3 Treffer.'},
  dr: {n: 'Doppel-Runde', i: '🎯', c: '#2ecc71', cat: 'bt', main: 'hits', up: 1, label: 'Treffer von 12', min: 3, focus: 'doppel', tap: 1, opts: [], fields: [F('hits', 'Treffer', {must: 1})],
    rule: 'Je 3 Darts auf D20, D16, D10 und D8. Zähle, wie viele der 12 Darts das Doppel treffen.'},
  zd: {n: 'Zufalls-Doppel', i: '🎲', c: '#a970ff', cat: 'bt', main: 'dpd', up: 0, label: 'Darts pro Doppel', min: 6, focus: 'doppel', tap: 1,
    opts: [{k: 'sel', l: 'Welche Doppel', o: ['Alle', 'Schwache', 'Eigene'], d: 'Alle'}, {k: 'bull', l: 'Bull', o: ['Ohne', 'Dabei'], d: 'Ohne'}, {k: 'goal', l: 'Ende', o: ['Endlos', '10 Doppel', '20 Doppel', '10 Minuten'], d: 'Endlos'}], fields: [],
    rule: 'BassTrain sagt dir ein zufälliges Doppel an. Du wirfst so lange darauf, bis du es triffst, dann kommt das nächste. Aufhören kannst du jederzeit mit „Fertig“. Gezählt wird, wie viele Darts du pro Doppel brauchst, auch beim Überspringen. Als Rekord zählt es ab 10 getroffenen Doppeln.'},
  n99: {n: '99 Darts', i: '💯', c: '#ffc94a', cat: 'bt', main: 'score', up: 1, label: 'Punkte', min: 12, focus: 'scoring', tap: 1,
    opts: [{k: 'num', l: 'Zahl', o: ['20', '19', '18'], d: '20'}, {k: 'len', l: 'Darts', o: ['99', '60', '30'], d: '99'}], fields: [],
    rule: 'Alle Darts gehen auf dieselbe Zahl, normal auf die 20. Ein Single zählt 1 Punkt, ein Double 2 und ein Triple 3. Alles andere zählt nichts. Das ist die beste Übung für deinen Average.'},
  tr: {n: 'Triple-Runde', i: '🔺', c: '#3ba7ff', cat: 'bt', main: 'hits', up: 1, label: 'Treffer von 12', min: 3, focus: 'scoring', tap: 1, opts: [], fields: [],
    rule: 'Je 3 Darts auf T20, T19, T18 und T17. Zähle, wie viele der 12 Darts das Triple treffen.'},
  st: {n: 'Stellen', i: '🧠', c: '#2fd6c3', cat: 'bt', main: 'score', up: 1, label: 'Punkte von 30', min: 6, focus: 'stellen', tap: 1,
    opts: [{k: 'lv', l: 'Rest', o: ['61 bis 100', '51 bis 70', '101 bis 140'], d: '61 bis 100'}], fields: [],
    rule: 'Du bekommst einen Rest und stellst dir mit 3 Darts ein gutes Doppel. Danach tippst du ein, wie viele Punkte du geworfen hast. Rest 40 (D20), 32 (D16) oder gleich ausgemacht: 3 Punkte. Rest 36, 24, 20 oder 16: 2 Punkte. Jeder andere gerade Rest bis 40 und die 50: 1 Punkt. Sonst 0. Es sind 10 Runden.'},
  lt: {n: 'Leistungstest', i: '📋', c: '#ff7a3d', cat: 'bt', main: 'score', up: 1, label: 'Gesamtpunkte', min: 15, focus: 'test', tap: 1, opts: [], fields: [],
    rule: 'Immer derselbe Ablauf, am besten einmal im Monat. Teil 1: 10 Aufnahmen so hoch wie möglich, jeder Punkt zählt. Teil 2: je 3 Darts auf D20, D16, D8, D10, D18, D12 und D4, jeder Treffer bringt 50 Punkte. Teil 3: Mach 32, 45, 60, 81 und 100 aus, jeweils mit höchstens 6 Darts. Jedes Finish bringt 100 Punkte.'},
  hi: {n: 'Halve It', i: '✂️', c: '#ff7a3d', cat: 'bt', main: 'score', up: 1, label: 'Punkte', min: 5, focus: 'zahlen', tap: 1, opts: [], fields: [F('score', 'Punkte', {must: 1})],
    rule: 'Du startest mit 40 Punkten. Jede Runde hat ein Ziel und 3 Darts. Treffer bringen Punkte, triffst du gar nicht, werden deine Punkte halbiert.'},
  cl: {n: 'Checkout-Leiter', i: '🪜', c: '#3ba7ff', cat: 'bt', main: 'top', up: 1, label: 'Höchster Checkout', min: 7, focus: 'checkout', tap: 1, opts: [], fields: [F('top', 'Höchster Checkout', {must: 1}), F('hits', 'Geschafft')],
    rule: 'Du startest bei 41 und hast 3 Darts zum Ausmachen. Geschafft: Es geht 1 hoch. Verfehlt: 1 runter. Nach 15 Versuchen ist Schluss.'},
  bj: {n: 'Bull-Jagd', i: '🔴', c: '#e5484d', cat: 'bt', main: 'score', up: 1, label: 'Punkte', min: 4, focus: 'bull', tap: 1, opts: [], fields: [F('score', 'Punkte', {must: 1})],
    rule: '30 Darts aufs Bull. Der äußere Ring zählt 1 Punkt, das rote Bull 2 Punkte.'},
  dl: {n: 'Drei Leben', i: '❤️', c: '#ff5a7a', cat: 'bt', main: 'score', up: 1, label: 'Geschaffte Ziele', min: 5, focus: 'zahlen', tap: 1, opts: [], fields: [F('score', 'Geschaffte Ziele', {must: 1})],
    rule: 'Du bekommst zufällige Ziele und jeweils 3 Darts. Triffst du nicht, verlierst du ein Leben. Nach 3 verlorenen Leben ist Schluss. Ab und zu kommt ein Doppel oder das Bull.'},
  wu: {n: 'Warm-up', i: '🔥', c: '#ffc94a', cat: 'bt', main: 'hits', up: 1, label: 'Treffer von 36', min: 5, focus: 'warm', tap: 1, opts: [], fields: [F('hits', 'Treffer', {must: 1})],
    rule: 'Zum Einwerfen: je 6 Darts auf 20, 19, 18, D20, D16 und Bull. Locker bleiben, es geht nur ums Warmwerden.'},
  boss: {n: 'Boss-Kampf', i: '👹', c: '#e5484d', cat: 'boss', main: 'dmg', up: 1, label: 'Schaden', min: 6, focus: 'boss', tap: 1, opts: [], fields: [],
    rule: 'Der Boss nennt dir ein Ziel. Jeder Treffer macht Schaden, daneben heilt ihn ein wenig. Triffst du mit 3 Darts gar nicht, schlägt er zurück. Besiege ihn, bevor die Runden oder deine Lebenspunkte weg sind.'},
  tower: {n: 'Boss-Turm', i: '🗼', c: '#a970ff', cat: 'boss', main: 'beaten', up: 1, label: 'Besiegte Bosse', min: 15, focus: 'boss', tap: 1, opts: [], fields: [],
    rule: 'Alle Bosse nacheinander. Pro Boss bekommst du 8 Runden dazu, übrige Runden und deine Lebenspunkte nimmst du mit. Ganz oben wartet Titan Oche.'},
};
Object.keys(GAMES).forEach(k => { GAMES[k].id = k; });
const defaults = g => Object.fromEntries(GAMES[g].opts.map(o => [o.k, o.d]));
// Nur Werte mit gleichen Einstellungen kommen in dieselbe Kurve.
function variant(e) {
  const o = Object.assign(defaults(e.g), e.o);
  switch (e.g) {
    case 'atc': return o.mode;
    case 'seg': return o.mode === 'Random' ? 'Random' : ({Single: 'S', 'Outer Single': 'S außen ', Double: 'D', Triple: 'T'}[o.mode] || '') + o.seg;
    case 'rc': return o.lo + ' bis ' + o.hi + (o.out === 'Double' ? '' : ' · ' + o.out);
    case 'match': return o.start + (o.out === 'Double' ? '' : ' · ' + o.out + ' Out') + (o.in === 'Straight' ? '' : ' · ' + o.in + ' In');
    case 'sh': return o.mode;
    case 'zd': return o.sel;
    case 'n99': return o.num + 'er · ' + o.len + ' Darts';
    case 'st': return o.lv;
    case 'cr': return o.mode;
    case 'boss': return o.k ? BOSS[o.k].n + ' · ' + LEVELS[o.lv || 0].n : '';
    default: return '';
  }
}
// Fehlende Werte ausrechnen.
function derive(e) {
  const v = e.v, o = Object.assign(defaults(e.g), e.o);
  if (e.g === 'atc') { if (v.q == null && v.darts) v.q = r2(2100 / v.darts); if (v.darts == null && v.q) v.darts = Math.round(2100 / v.q); }
  if (e.g === 'seg' && v.darts) v.q = r2(100 * (v.hits || 0) / v.darts);
  if (e.g === 'cu' && v.score != null) { v.avg = r2(v.score / Number(o.rounds)); v.darts = Number(o.rounds) * 3; }
  if (e.g === 'rc' && v.legs) v.dpc = r2(v.darts / v.legs);
  if (e.g === 'rtw') v.darts = 63;
  if (e.g === 'bob') v.darts = 63;
  if (e.g === 'sh' && v.darts == null) v.darts = v.sh ? v.sh * 3 : o.mode === '1-7' ? 21 : 60;
  return e;
}
function check(g, k, v, o) {
  if (v == null) return null;
  const lim = {q: 100, co: 100, avg: 180, f9: 180, u170: 180, hco: 170, mpr: 9, mpr9: 9, sh: 20, best: 180, top: 180}[k];
  if (lim !== undefined && v > lim) return 'höchstens ' + lim;
  if (v < 0 && !GAMES[g].neg) return 'nicht unter 0';
  if (g === 'rtw' && v > 186) return 'höchstens 186';
  if (g === 'cu' && k === 'score' && v > 180 * Number((o && o.rounds) || 8)) return 'zu hoch';
  if (g === 'seg' && k === 'hits' && false) return null;
  return null;
}
const mainOf = e => e.v[GAMES[e.g].main];
const better = (g, a, b) => GAMES[g].up ? a > b : a < b;
const live = list => list.filter(e => !e.del && GAMES[e.g]).sort((a, b) => a.at - b.at);
const pick = (list, g, b, vr) => list.filter(e => e.g === g && e.b === b && (vr === undefined || variant(e) === vr) && mainOf(e) != null);
// Nicht vergleichbar: Shanghai beendet das Spiel früher, beim Zufalls-Doppel braucht es 10 Treffer.
const odd = e => (e.g === 'sh' && !!e.v.sh) || (e.g === 'zd' && !(e.v.hits >= 10));
function record(list, g) { let best = null; for (const e of list) { if (odd(e)) continue; if (!best || better(g, mainOf(e), mainOf(best))) best = e; } return best; }
// Letzte 5 gegen die 5 davor; bei weniger Daten jeweils die Hälfte.
function trend(list, g) {
  const a = list.filter(e => !odd(e)).map(mainOf);
  if (a.length < 2) return null;
  const n = Math.min(5, Math.floor(a.length / 2)), now = mean(a.slice(-n)), before = mean(a.slice(-2 * n, -n));
  const diff = now - before, dir = Math.abs(diff) < Math.abs(before || 1) * .01 ? 0 : (diff > 0) === !!GAMES[g].up ? 1 : -1;
  return {now, before, diff: r1(diff), dir, n};
}
const dartsOf = e => e.v.darts || ({dr: 12, hi: 24, cl: 40, bj: 30, wu: 36, lt: 75}[e.g]) || (e.t ? e.t.length : 30);
// ---------- Rang ----------
const RANKS = [[0, 'Kneipenwerfer', '🍺', '#b08d57'], [30, 'Hobbyspieler', '🎯', '#2ecc71'], [40, 'Vereinsspieler', '🛡️', '#3ba7ff'], [50, 'Ligaspieler', '⚔️', '#a970ff'], [60, 'Bühnenprofi', '🎤', '#ffc94a'], [80, 'Weltklasse', '👑', '#ff5a7a']];
function rank(list, b) {
  const m = pick(list, 'match', b).slice(-5);
  if (!m.length) return null;
  const avg = mean(m.map(mainOf));
  let i = 0; while (RANKS[i + 1] && avg >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  return {i, name: RANKS[i][1], icon: RANKS[i][2], color: RANKS[i][3], avg: r1(avg), next: next && {name: next[1], need: r1(next[0] - avg), part: 100 * (avg - RANKS[i][0]) / (next[0] - RANKS[i][0])}};
}
// ---------- Ziele antippen ----------
// t: Zahl oder 25 (Bull), m: erlaubte Art. btn: Knöpfe.
const T = (m, n) => m === 'B' ? {m, n: 25, l: 'Bull'} : {m, n, l: (m === 'A' ? '' : m) + n};
const say = t => t.m === 'B' ? 'Bull' : ({A: '', S: 'Single ', D: 'Doppel ', T: 'Triple '}[t.m]) + t.n;
const HALVE = [T('A', 15), T('A', 16), T('D', 16), T('A', 17), T('A', 18), T('T', 20), T('A', 20), T('B')];
const WARM = [T('A', 20), T('A', 19), T('A', 18), T('D', 20), T('D', 16), T('B')];
const DR = [20, 16, 10, 8].map(n => T('D', n));
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function lifeTarget(seed, i) { const r = rng(seed * 31 + i * 7919); const x = r(); if (i > 2 && x < .12) return T('B'); if (i > 2 && x < .35) return T('D', 1 + Math.floor(r() * 20)); return T('A', 1 + Math.floor(r() * 20)); }

const TR = [20, 19, 18, 17], LT_D = [20, 16, 8, 10, 18, 12, 4], LT_F = [32, 45, 60, 81, 100];
// Stellen: Rest je Runde, nie zweimal derselbe in einem Spiel.
function stRest(seed, i, lv) { const [lo, hi] = ({'51 bis 70': [51, 70], '101 bis 140': [101, 140]})[lv] || [61, 100], a = Array.from({length: hi - lo + 1}, (_, k) => lo + k), r = rng(seed * 31 + 5); for (let k = a.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [a[k], a[m]] = [a[m], a[k]]; } return a[i]; }
const stPoints = l => l === 0 || l === 40 || l === 32 ? 3 : [36, 24, 20, 16].includes(l) ? 2 : l === 50 || (l >= 2 && l <= 40 && l % 2 === 0) ? 1 : 0;
// Einfacher Weg: möglichst wenige Darts und Triples, am liebsten auf 32 oder 40.
function setup(n) {
  const one = []; for (let i = 20; i >= 1; i--) one.push([i, String(i), 1 + (20 - i) * .01]); for (let i = 20; i >= 15; i--) one.push([i * 3, 'T' + i, 2.6 + (20 - i) * .05]);
  let best = null; const go = (left, way, c, from) => { const e = {32: 0, 40: 0, 36: 1.2, 24: 1.3, 20: 1.4, 16: 1.3}[left]; if (e !== undefined && way.length && (!best || c + e < best.c)) best = {c: c + e, way, left}; if (way.length < 3) for (let i = from; i < one.length; i++) if (left - one[i][0] >= 16 && (!best || c + one[i][2] < best.c)) go(left - one[i][0], way.concat(one[i][1]), c + one[i][2], i); };
  go(n, [], 0, 0); if (!best) return null; best.way.sort((a, b) => (b[0] === 'T') - (a[0] === 'T')); return best;
}
// Zufalls-Doppel: gemischter Stapel, jedes kommt einmal dran, nie dasselbe direkt hintereinander.
const defPool = o => Array.from({length: 20}, (_, i) => i + 1).concat(o && o.bull === 'Dabei' ? [25] : []);
function zdTarget(seed, i, pool) {
  const n = pool.length, c = Math.floor(i / n); let last = null, a;
  for (let j = 0; j <= c; j++) { const r = rng(seed * 31 + j * 7919); a = pool.slice(); for (let k = n - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [a[k], a[m]] = [a[m], a[k]]; } if (n > 1 && a[0] === last) [a[0], a[1]] = [a[1], a[0]]; last = a[n - 1]; }
  return a[i % n];
}
// Die 6 Doppel mit der schlechtesten Quote, erst ab 6 Würfen je Doppel.
function weakDoubles(list, b) { const a = Object.entries(doubles(list, b)).filter(x => Number(x[0]) <= 20 && x[1][1] >= 6).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]); return a.length < 6 ? [] : a.slice(0, 6).map(x => Number(x[0])); }
const fastest = (list, b, k) => list.reduce((m, e) => e.b === b && e.g === 'zd' && e.v.f && e.v.f[k] ? Math.min(m || 999, e.v.f[k]) : m, null);
const BOSS = {
  bull: {n: 'Bullzahn', train: 'das Bull', c: '#ff5a3c'},
  graf: {n: 'Graf Fehlwurf', train: 'die Doppel', c: '#e5484d'},
  golem: {n: 'Deckel-Golem', train: '19, 18 und 17', c: '#b08d57'},
  krake: {n: 'Krake Triple-20', train: 'die 20', c: '#3ba7ff'},
  busto: {n: 'Busto', train: 'wechselnde Zahlen', c: '#2fd6c3'},
  titan: {n: 'Titan Oche', train: 'alles', c: '#ffc94a'},
};
const LEVELS = [{n: 'Leicht', hp: 180, hit: 8, heal: 3}, {n: 'Normal', hp: 280, hit: 12, heal: 5}, {n: 'Schwer', hp: 400, hit: 16, heal: 6}, {n: 'Wütend', hp: 540, hit: 18, heal: 7}];
const HARD = {bull: .6, graf: .6, golem: 1, krake: 1.1, busto: 1, titan: 1.1}; // Lebenspunkte je nach Ziel
function bossTarget(k, round, seed) {
  const r = rng(seed * 17 + round * 101);
  if (k === 'bull') return T('B');
  if (k === 'graf') return T('D', [20, 16, 10, 8, 18, 12, 4, 2][Math.floor(r() * 8)]);
  if (k === 'golem') return T('A', [19, 18, 17][round % 3]);
  if (k === 'krake') return T('A', 20);
  if (k === 'busto') return T('A', 1 + Math.floor(r() * 20));
  return [T('A', 20), T('D', 16), T('A', 19), T('B')][round % 4];
}
// Schaden eines Darts; Helfer: owl Doppel/Bull, boar Triple, turtle schützt, dragon alles.
function bossDamage(t, x, help, lv) {
  let d = 0;
  if (t.m === 'B') d = x === 'B' ? 60 : x === 'O' ? 35 : 0;
  else if (t.m === 'D') d = x === 'H' ? 60 : x === 'N' ? 8 : 0;
  else d = {S: 20, D: 40, T: 60}[x] || 0;
  if (!d) return 0;
  const plus = .5 + Math.min(.5, (lv || 1) / 200);
  if (help === 'owl' && (t.m === 'D' && x === 'H' || t.m === 'B' || x === 'D')) d *= 1 + plus;
  if (help === 'boar' && x === 'T') d *= 1 + plus;
  if (help === 'dragon') d *= 1.2;
  return Math.round(d);
}
const TOWER = ['krake', 'golem', 'busto', 'graf', 'bull', 'titan'];
const BTN = {hit: [['H', 'Treffer'], ['0', 'Daneben']], sdt: [['S', 'Single'], ['D', 'Double'], ['T', 'Triple'], ['0', 'Daneben']], bull: [['O', 'Grün (25)'], ['B', 'Rot (50)'], ['0', 'Daneben']], dbl: [['H', 'Treffer'], ['N', 'Single-Feld'], ['0', 'Daneben']], co: [['H', 'Ausgemacht'], ['0', 'Nicht geschafft']], num: []};
const btnFor = t => t.m === 'B' ? 'bull' : t.m === 'A' ? 'sdt' : 'hit';

// Zustand aus der Liste der Würfe berechnen: Zurück = letzter Wurf weg.
function play(g, o, throws) {
  const s = {g, n: throws.length, done: false, v: {}, darts: 3, dart: 0, last: []}, seed = o.seed || 1;
  const hitOf = x => x !== '0' && x !== 'N';
  if (g === 'bob') {
    let sc = 27, max = 27, hits = 0; const d = {};
    for (let i = 0; i < throws.length; i++) {
      const r = Math.floor(i / 3), n = r === 20 ? 25 : r + 1;
      d[n] = d[n] || [0, 0]; d[n][1]++; if (hitOf(throws[i])) { d[n][0]++; hits++; }
      if (i % 3 === 2) { sc += d[n][0] ? d[n][0] * n * 2 : -n * 2; max = Math.max(max, sc); }
    }
    const r = Math.floor(throws.length / 3); s.dart = throws.length % 3; s.done = throws.length >= 63;
    s.t = r === 20 ? {m: 'B', n: 25, l: 'Bull', red: 1} : T('D', Math.min(20, r + 1)); s.btn = 'hit'; s.part = throws.length / 63; s.step = 'Runde ' + Math.min(21, r + 1) + ' von 21';
    s.big = sc; s.bigl = 'Punkte'; s.v = {score: sc, max, q: throws.length ? r1(100 * hits / throws.length) : 0, d, darts: throws.length};
  } else if (g === 'atc') {
    let at = 0; const z = {};
    throws.forEach((x, i) => { const n = at === 20 ? 25 : at + 1; z[n] = z[n] || [0, 0]; z[n][1]++; if (hitOf(x)) { z[n][0]++; at++; } });
    s.done = at >= 21; s.t = at === 20 ? T('B') : T({Single: 'S', Double: 'D', Triple: 'T'}[o.mode] || 'A', Math.min(20, at + 1)); s.btn = 'hit'; s.dart = throws.length % 3; s.part = at / 21; s.step = at + ' von 21 geschafft';
    s.big = throws.length; s.bigl = 'Darts'; s.v = {darts: throws.length, q: throws.length ? r2(100 * at / throws.length) : 0, z};
  } else if (g === 'cu') {
    const R = Number(o.rounds || 8), a = throws.map(Number), sum = a.reduce((x, y) => x + y, 0), c = (lo, hi) => a.filter(x => x >= lo && x < hi).length;
    s.done = a.length >= R; s.btn = 'num'; s.t = {l: 'Runde ' + Math.min(R, a.length + 1), m: 'X'}; s.part = a.length / R; s.step = 'Runde ' + Math.min(R, a.length + 1) + ' von ' + R; s.dart = 0;
    s.big = sum; s.bigl = 'Punkte'; s.v = {score: sum, f9: a.length >= 3 ? r1(mean(a.slice(0, 3))) : null, s60: c(60, 100), s100: c(100, 140), s140: c(140, 180), s180: c(180, 181), hi: a.length ? Math.max(...a) : 0, lo: a.length ? Math.min(...a) : 0, rounds: a};
  } else if (g === 'dr') {
    const d = {}; let hits = 0;
    throws.forEach((x, i) => { const n = DR[Math.floor(i / 3)].n; d[n] = d[n] || [0, 0]; d[n][1]++; if (hitOf(x)) { d[n][0]++; hits++; } });
    const r = Math.floor(throws.length / 3); s.done = throws.length >= 12; s.dart = throws.length % 3; s.t = DR[Math.min(3, r)]; s.btn = 'hit'; s.part = throws.length / 12; s.step = 'Ziel ' + Math.min(4, r + 1) + ' von 4'; s.big = hits; s.bigl = 'Treffer'; s.v = {hits, d, darts: throws.length};
  } else if (g === 'zd') {
    const pool = o.pool && o.pool.length ? o.pool : defPool(o), d = {}, go = {}, f = {}; let i = 0, hits = 0, at = 0, n = 0, run = 0, streak = 0;
    for (const x of throws) {
      const k = zdTarget(seed, i, pool);
      if (x === 'X') { i++; at = 0; run = 0; continue; }
      n++; at++; d[k] = d[k] || [0, 0]; d[k][1]++;
      if (hitOf(x)) { d[k][0]++; hits++; f[k] = Math.min(f[k] || 999, at); run = at <= 3 ? run + 1 : 0; streak = Math.max(streak, run); i++; at = 0; }
    }
    const k = zdTarget(seed, i, pool), goal = parseInt(o.goal, 10) && /Doppel/.test(o.goal) ? parseInt(o.goal, 10) : 0;
    s.t = k === 25 ? {m: 'B', n: 25, l: 'Bull', red: 1} : T('D', k); s.btn = 'hit'; s.dart = n % 3; s.at = at; s.run = at >= 3 ? 0 : run; s.goal = goal; s.done = !!goal && hits >= goal; s.part = goal ? hits / goal : 0;
    s.step = goal ? Math.min(goal, hits + 1) + '. von ' + goal : ''; s.big = hits; s.bigl = 'getroffen'; s.round = i;
    s.v = {hits, darts: n, d, f, streak, q: n ? r1(100 * hits / n) : 0}; if (hits) s.v.dpd = r2(n / hits);
    const a = Object.entries(d).map(z => [Number(z[0]), z[1][1] / Math.max(1, z[1][0]), z[1][0]]).sort((x, y) => x[1] - y[1]), ok = a.filter(z => z[2]);
    if (a.length > 1 && ok.length) { s.v.top = [ok[0][0], r1(ok[0][1])]; const h = a[a.length - 1]; if (h[0] !== ok[0][0]) s.v.hard = [h[0], r1(h[1]), h[2]]; }
  } else if (g === 'n99') {
    const N = Number(o.len || 99), num = Number(o.num || 20), c = k => throws.filter(x => x === k).length, a = c('S'), b = c('D'), t = c('T');
    s.done = throws.length >= N; s.dart = throws.length % 3; s.t = T('A', num); s.btn = 'sdt'; s.part = throws.length / N; s.step = 'Dart ' + Math.min(N, throws.length + 1) + ' von ' + N; s.big = a + 2 * b + 3 * t; s.bigl = 'Punkte';
    s.v = {score: s.big, sg: a, db: b, tp: t, q: throws.length ? r1(100 * (a + b + t) / throws.length) : 0, per: throws.length ? r1(3 * num * s.big / throws.length) : 0, darts: throws.length};
  } else if (g === 'tr') {
    const tz = {}; let hits = 0;
    throws.forEach((x, i) => { const n = TR[Math.floor(i / 3)]; tz[n] = tz[n] || [0, 0]; tz[n][1]++; if (hitOf(x)) { tz[n][0]++; hits++; } });
    const r = Math.floor(throws.length / 3); s.done = throws.length >= 12; s.dart = throws.length % 3; s.t = T('T', TR[Math.min(3, r)]); s.btn = 'hit'; s.part = throws.length / 12; s.step = 'Ziel ' + Math.min(4, r + 1) + ' von 4'; s.big = hits; s.bigl = 'Treffer'; s.v = {hits, tz, darts: throws.length};
  } else if (g === 'st') {
    const a = throws.map(Number), z = a.map((p, i) => { const n = stRest(seed, i, o.lv); return [n, p, stPoints(n - p)]; }), i = a.length;
    s.done = i >= 10; s.btn = 'num'; s.rest = stRest(seed, Math.min(9, i), o.lv); s.t = {l: 'Rest ' + s.rest, m: 'X'}; s.part = i / 10; s.step = 'Runde ' + Math.min(10, i + 1) + ' von 10'; s.big = z.reduce((x, y) => x + y[2], 0); s.bigl = 'Punkte'; s.prev = z[i - 1];
    s.v = {score: s.big, good: z.filter(x => x[2] >= 2).length, out: z.filter(x => x[0] === x[1]).length, z, darts: i * 3};
  } else if (g === 'lt') {
    const a = throws.slice(0, 10).map(Number), h = throws.slice(10, 31), f = throws.slice(31), d = {}, c = (lo, hi) => a.filter(x => x >= lo && x < hi).length, n = throws.length;
    h.forEach((x, i) => { const k = LT_D[Math.floor(i / 3)]; d[k] = d[k] || [0, 0]; d[k][1]++; if (hitOf(x)) d[k][0]++; });
    const p1 = a.reduce((x, y) => x + y, 0), p2 = 50 * h.filter(hitOf).length, p3 = 100 * f.filter(hitOf).length;
    if (n < 10) { s.btn = 'num'; s.t = {l: 'Teil 1: so hoch wie möglich', m: 'X'}; s.step = 'Aufnahme ' + (n + 1) + ' von 10'; }
    else if (n < 31) { s.btn = 'hit'; s.dart = (n - 10) % 3; s.t = T('D', LT_D[Math.floor((n - 10) / 3)]); s.step = 'Teil 2 · Doppel ' + (Math.floor((n - 10) / 3) + 1) + ' von 7'; }
    else { const i = Math.min(4, n - 31); s.btn = 'co'; s.six = 1; s.t = {m: 'C', n: LT_F[i], l: String(LT_F[i])}; s.step = 'Teil 3 · Finish ' + (i + 1) + ' von 5'; }
    s.done = n >= 36; s.part = n / 36; s.big = p1 + p2 + p3; s.bigl = 'Punkte';
    s.v = {score: s.big, p1, p2, p3, d, fin: f.map((x, i) => hitOf(x) ? LT_F[i] : 0).filter(Boolean), s60: c(60, 100), s100: c(100, 140), s140: c(140, 180), s180: c(180, 181)};
  } else if (g === 'hi') {
    let sc = 40, add = 0; const list = [];
    throws.forEach((x, i) => {
      const t = HALVE[Math.floor(i / 3)];
      add += t.m === 'B' ? ({O: 25, B: 50}[x] || 0) : t.m === 'A' ? t.n * ({S: 1, D: 2, T: 3}[x] || 0) : x === 'H' ? t.n * (t.m === 'D' ? 2 : 3) : 0;
      if (i % 3 === 2) { sc = add ? sc + add : Math.floor(sc / 2); list.push(add); add = 0; }
    });
    const r = Math.floor(throws.length / 3); s.done = r >= HALVE.length; s.dart = throws.length % 3; s.t = HALVE[Math.min(HALVE.length - 1, r)]; s.btn = btnFor(s.t); s.part = throws.length / (HALVE.length * 3); s.step = 'Runde ' + Math.min(HALVE.length, r + 1) + ' von ' + HALVE.length; s.big = sc + add; s.bigl = add ? 'Punkte' : 'Punkte · sonst ' + Math.floor(sc / 2); s.v = {score: sc, darts: throws.length};
  } else if (g === 'cl') {
    let c = 41, top = 0, hits = 0; const z = [];
    for (const x of throws) { z.push([c, x === 'H' ? 1 : 0]); if (x === 'H') { hits++; top = Math.max(top, c); c++; } else c = Math.max(2, c - 1); }
    s.done = throws.length >= 15; s.t = {m: 'C', n: c, l: String(c)}; s.btn = 'co'; s.part = throws.length / 15; s.step = 'Versuch ' + Math.min(15, throws.length + 1) + ' von 15'; s.big = hits; s.bigl = 'geschafft'; s.v = {top, hits, end: c, z, darts: throws.length * 3};
  } else if (g === 'bj') {
    const a = throws.filter(x => x === 'O').length, b = throws.filter(x => x === 'B').length;
    s.done = throws.length >= 30; s.dart = throws.length % 3; s.t = T('B'); s.btn = 'bull'; s.part = throws.length / 30; s.step = 'Dart ' + Math.min(30, throws.length + 1) + ' von 30'; s.big = a + 2 * b; s.bigl = 'Punkte'; s.v = {score: a + 2 * b, green: a, red: b, darts: throws.length};
  } else if (g === 'dl') {
    let i = 0, lives = 3, sc = 0, d = 0, used = 0;
    for (const x of throws) { used++; if (lives <= 0) break; if (x !== '0') { sc++; i++; d = 0; } else if (++d === 3) { lives--; i++; d = 0; } }
    s.done = lives <= 0; s.dart = d; s.t = lifeTarget(seed, i); s.btn = 'hit'; s.part = (3 - lives) / 3; s.step = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(3 - Math.max(0, lives)); s.big = sc; s.bigl = 'geschafft'; s.v = {score: sc, darts: used};
  } else if (g === 'wu') {
    const hits = throws.filter(hitOf).length, r = Math.floor(throws.length / 6);
    s.done = throws.length >= 36; s.dart = throws.length % 3; s.t = WARM[Math.min(5, r)]; s.btn = 'hit'; s.part = throws.length / 36; s.step = 'Ziel ' + Math.min(6, r + 1) + ' von 6'; s.big = hits; s.bigl = 'Treffer'; s.v = {hits, darts: throws.length};
  } else if (g === 'boss' || g === 'tower') {
    const tower = g === 'tower', lv = tower ? LEVELS[1] : LEVELS[o.lv || 0], order = tower ? TOWER : [o.k];
    const hpOf = k => Math.round(lv.hp * (HARD[k] || 1) * (tower ? .6 : 1));
    let b = 0, hp = hpOf(order[0]), me = 100, rounds = tower ? 8 : 12, used = 0, dmg = 0, d = 0, vis = 0, beaten = 0, over = false, event = null;
    for (const x of throws) {
      if (over) break;
      const k = order[b], t = bossTarget(k, used, seed), y = bossDamage(t, x, o.help, o.hl);
      event = null; d++; vis += y;
      if (y) { const real = Math.min(hp, y); hp -= real; dmg += real; event = {dmg: real}; }
      else if (x === '0') { const h = Math.min(lv.heal, hpOf(k) - hp); hp += h; if (h > 0) event = {heal: h}; }
      const dead = hp <= 0;
      if (dead) { beaten++; event = {won: k}; }
      if (d === 3 || dead) {
        if (!dead && vis === 0) { const h = Math.round(lv.hit * (k === 'graf' || k === 'bull' ? .6 : 1) * (o.help === 'turtle' ? .5 : 1)); me = Math.max(0, me - h); event = {hit: h}; }
        d = 0; vis = 0; used++; rounds--;
        if (dead) { b++; if (b >= order.length) over = true; else { hp = hpOf(order[b]); rounds += 8; } }
        if (me <= 0 || (!over && rounds <= 0)) over = true;
      }
    }
    const k = order[Math.min(b, order.length - 1)];
    s.done = over; s.won = beaten >= order.length; s.dart = d; s.t = bossTarget(k, used, seed); s.btn = s.t.m === 'D' ? 'dbl' : btnFor(s.t); s.boss = k; s.hp = Math.max(0, hp); s.full = hpOf(k); s.me = me; s.rounds = rounds; s.event = event;
    s.part = 1 - s.hp / s.full; s.step = rounds + ' Runden übrig'; s.big = dmg; s.bigl = 'Schaden'; s.v = {dmg, beaten, won: s.won ? 1 : 0, darts: throws.length, me};
  }
  s.last = s.dart ? throws.filter(x => x !== 'X').slice(-s.dart) : [];
  return s;
}
// ---------- Checkout-Wege ----------
function checkout(n) {
  const dbl = x => x === 50 ? 'Bull' : x % 2 === 0 && x >= 2 && x <= 40 ? 'D' + x / 2 : null;
  const love = [40, 32, 36, 24, 20, 16, 8, 12, 28, 4, 2];
  const cost = x => { const i = love.indexOf(x); return i < 0 ? (x === 50 ? 16 : 14) : i; };
  if (dbl(n) && n !== 50) return [dbl(n)];
  const one = []; for (let i = 20; i >= 1; i--) one.push([i, String(i), (20 - i) * .15]); one.push([25, '25', 6]); for (let i = 20; i >= 2; i--) one.push([3 * i, 'T' + i, i >= 15 ? 7 : 10]); one.push([50, 'Bull', 15]);
  let best = null;
  for (const [v, l, c] of one) { const r = n - v; if (r >= 2 && dbl(r)) { const k = c + cost(r); if (!best || k < best[0]) best = [k, [l, dbl(r)]]; } }
  if (best) return best[1];
  if (n === 50) return ['Bull'];
  for (const [v, l, c] of one) for (const [w, m, e] of one) { const r = n - v - w; if (r >= 2 && dbl(r)) { const k = c * (l === 'T20' ? .3 : 1) + e + cost(r); if (!best || k < best[0]) best = [k, [l, m, dbl(r)]]; } }
  return best ? best[1] : null;
}
const IMPOSSIBLE = [163, 166, 169, 172, 173, 175, 176, 178, 179];
// ---------- Doppel und Vorschläge ----------
function doubles(list, b) {
  const d = {};
  for (const e of list) if (e.b === b && e.v.d) for (const k in e.v.d) { d[k] = d[k] || [0, 0]; d[k][0] += e.v.d[k][0]; d[k][1] += e.v.d[k][1]; }
  return d;
}
function numbers(list, b) {
  const d = {};
  for (const e of list) if (e.b === b && e.g === 'atc' && e.v.z && (e.o.mode || 'Ganzes Feld') === 'Ganzes Feld') for (const k in e.v.z) { d[k] = d[k] || [0, 0]; d[k][0] += e.v.z[k][0]; d[k][1] += e.v.z[k][1]; }
  return d;
}
// Was heute üben: schwächelt oder lange nicht gespielt.
function suggest(list, b, now, pets) {
  const ids = Object.keys(GAMES).filter(g => GAMES[g].cat !== 'boss' && g !== 'wu' && g !== 'lt');
  return ids.map(g => {
    const l = pick(list, g, b); let p = 0, why = '';
    if (!l.length) { p = g === 'match' || g === 'bob' || g === 'cu' ? 30 : 12; why = 'noch nie gespielt'; }
    else {
      const t = trend(l, g), days = Math.floor((now - l[l.length - 1].at) / 864e5);
      p = Math.min(40, days * 2); why = days < 1 ? 'heute schon gespielt' : days === 1 ? 'gestern gespielt' : 'vor ' + days + ' Tagen gespielt';
      if (days < 1) p -= 60;
      if (t && t.dir < 0) { p += 35; why = 'wurde zuletzt schwächer'; }
      if (g === 'bob' && mainOf(l[l.length - 1]) < 0) { p += 12; if (!(t && t.dir < 0)) why = 'deine Doppel schwächeln'; }
    }
    return {g, p, why};
  }).sort((x, y) => y.p - x.p);
}
function planFor(minutes, list, b, now, seed) {
  const out = [], s = suggest(list, b, now); let left = minutes;
  if (minutes >= 15) { out.push({g: 'wu', why: 'zum Einwerfen'}); left -= GAMES.wu.min; }
  const used = {};
  for (const x of s) { const g = GAMES[x.g]; if (g.min <= left && !used[g.focus]) { out.push(x); used[g.focus] = 1; left -= g.min; } if (out.length >= 7) break; }
  for (const x of s) { const g = GAMES[x.g]; if (g.min <= left && !out.some(y => y.g === x.g)) { out.push(x); left -= g.min; } if (out.length >= 7) break; }
  return out;
}
// ---------- Dartomon ----------
const levelOf = ep => Math.min(100, Math.floor(Math.sqrt(ep / 12)) + 1);
const epFor = l => 12 * (l - 1) * (l - 1);
const monthBoss = m => { const [y, x] = m.split('-').map(Number); return ['krake', 'graf', 'golem', 'bull', 'busto'][(y * 12 + x) % 5]; };
const MONTH_HP = 1500;
const trainDamage = e => Math.min(90, Math.round(8 + dartsOf(e) / 4 + (e.g === 'boss' && e.v.won ? 25 : 0) + (e.g === 'tower' ? 10 * (e.v.beaten || 0) : 0)));
function months(list) { const m = {}; for (const e of list) { const k = monthKey(e.at); m[k] = (m[k] || 0) + trainDamage(e); } return m; }
function pets(list) {
  let owl = 0, boar = 0; const days = new Set(); let darts = 0;
  for (const e of list) {
    const v = e.v; days.add(dayKey(e.at)); darts += dartsOf(e);
    if (v.d) for (const k in v.d) owl += v.d[k][0] * 15;
    if (e.g === 'rc') owl += (v.legs || 0) * 20; if (e.g === 'cl') owl += (v.hits || 0) * 20; if (e.g === 'match') owl += Number(Object.assign(defaults('match'), e.o).legs || 1) * 15 + (v.hco >= 41 ? v.hco : 0); if (e.g === 'dr') owl += 10; if (e.g === 'bj') owl += (v.score || 0) * 3;
    if (e.g === 'seg' && variant(e)[0] === 'D') owl += (v.hits || 0) * 15;
    boar += (v.s60 || 0) * 6 + (v.s100 || 0) * 20 + (v.s140 || 0) * 45 + (v.s170 || 0) * 70 + (v.s180 || 0) * 120;
    if (e.g === 'cu') boar += Math.round((v.score || 0) / 8); if (e.g === 'seg' && variant(e)[0] === 'T') boar += (v.hits || 0) * 15; if (e.g === 'cr') boar += Math.round((v.mpr || 0) * 20); if (e.g === 'rtw' || e.g === 'n99') boar += v.score || 0; if (e.g === 'tr') boar += 10 + (v.hits || 0) * 15; if (e.g === 'st') owl += (v.score || 0) * 5; if (e.g === 'atc') boar += Math.round(v.q || 0);
    if (e.g === 'boss' || e.g === 'tower') { owl += (v.beaten || 0) * 25; boar += (v.beaten || 0) * 25; }
  }
  const mw = Object.values(months(list)).filter(x => x >= MONTH_HP).length;
  const one = (k, ep, text) => { const l = levelOf(ep), lo = epFor(l), hi = epFor(l + 1); return {k, ep, level: l, stage: l >= 100 ? 4 : l >= 36 ? 3 : l >= 16 ? 2 : 1, progress: l >= 100 ? 100 : 100 * (ep - lo) / (hi - lo), need: Math.max(0, hi - ep), text}; };
  const steps = [1, 3, 5, 10], st = steps.filter(x => mw >= x).length, nx = steps[st];
  return [one('owl', owl, 'wächst durch Doppel und Checkouts'), one('boar', boar, 'wächst durch Scoring'), one('turtle', days.size * 70 + Math.round(darts / 8), 'wächst mit jedem Trainingstag'),
    {k: 'dragon', ep: mw, level: mw, stage: st, progress: nx ? 100 * mw / nx : 100, need: nx ? nx - mw : 0, text: st ? 'wächst durch besiegte Monats-Bosse' : 'schlüpft beim 1. besiegten Monats-Boss'}];
}
// ---------- Abzeichen ----------
function badges(list) {
  const days = new Set(list.map(e => dayKey(e.at))).size, max = (g, k) => list.filter(e => e.g === g && e.v[k] != null).reduce((m, e) => Math.max(m, e.v[k]), -1e9), sum = k => list.reduce((m, e) => m + (e.v[k] || 0), 0);
  const t20 = list.filter(e => e.g === 'seg' && variant(e) === 'T20' && (e.v.hits || 0) >= 5).reduce((m, e) => Math.min(m, e.v.darts * 5 / e.v.hits), 1e9);
  const B = (id, i, n, t, v, s, low, boss) => ({id, i, n, t, v: Math.abs(v) >= 1e9 ? null : v, s, low, boss, tier: Math.abs(v) >= 1e9 ? 0 : s.filter(x => low ? v <= x : v >= x).length});
  const mw = Object.values(months(list)).filter(x => x >= MONTH_HP).length, won = list.filter(e => e.g === 'boss' && e.v.won).length;
  return [
    B('days', '🔥', 'Dranbleiber', 'Trainingstage', days, [5, 25, 100]),
    B('darts', '🎯', 'Dauerwerfer', 'geworfene Darts', list.reduce((m, e) => m + dartsOf(e), 0), [1000, 10000, 50000]),
    B('avg', '⚔️', 'Average-Jäger', 'bester Match-Average', max('match', 'avg'), [35, 45, 55]),
    B('bob', '🧮', 'Bob im Plus', "Bob's 27, bester Score", max('bob', 'score'), [1, 100, 300]),
    B('cu', '📈', 'Punktesammler', 'Count Up, beste Punktzahl', max('cu', 'score'), [300, 400, 500]),
    B('t20', '🔺', 'T20-Jäger', 'wenigste Darts für 5× T20', t20, [80, 50, 30], 1),
    B('sh', '🀄', 'Shanghai', 'geschaffte Shanghais', list.filter(e => e.v.sh).length, [1, 5, 25]),
    B('dr', '✌️', 'Doppel-König', 'beste Doppel-Runde', max('dr', 'hits'), [3, 6, 9]),
    B('cl', '🪜', 'Kletterer', 'Checkout-Leiter, höchste Zahl', max('cl', 'top'), [45, 52, 60]),
    B('bj', '🔴', 'Bull-Jäger', 'Bull-Jagd, Punkte', max('bj', 'score'), [8, 16, 28]),
    B('dl', '❤️', 'Überlebender', 'Drei Leben, Ziele', max('dl', 'score'), [8, 20, 40]),
    B('hco', '✅', 'Finisher', 'höchstes Finish', Math.max(max('match', 'hco'), max('rc', 'best')), [40, 80, 120]),
    B('s100', '💯', 'Hunderter', 'Aufnahmen ab 100', sum('s100') + sum('s140') + sum('s170') + sum('s180'), [10, 100, 500]),
    B('s180', '💥', '180!', 'geworfene 180er', sum('s180'), [1, 5, 25]),
    B('boss', '👹', 'Boss-Killer', 'besiegte Bosse', won, [1, 10, 50], 0, 1),
    B('tower', '🗼', 'Turmstürmer', 'Bosse in einem Turm', max('tower', 'beaten'), [1, 3, 6], 0, 1),
    B('month', '📅', 'Monats-Held', 'besiegte Monats-Bosse', mw, [1, 6, 12], 0, 1),
  ];
}
// ---------- Foto-Erkennung ----------
// words: [{t, x, y, h}] (Mitte). Gibt {g, v, o, legs, ref, count} zurück.
const clean = t => String(t).replace(/[|]/g, '').trim();
function rowsOf(words) {
  const w = words.map(x => ({...x, t: clean(x.t)})).filter(x => x.t), rows = [];
  w.sort((a, b) => a.y - b.y);
  for (const x of w) { const r = rows.find(r => Math.abs(r.y - x.y) < Math.max(6, Math.min(r.h, x.h) * .6)); if (r) { r.w.push(x); r.y = mean(r.w.map(z => z.y)); } else rows.push({y: x.y, h: x.h, w: [x]}); }
  rows.forEach(r => { r.w.sort((a, b) => a.x - b.x); r.t = r.w.map(z => z.t).join(' '); });
  return rows.sort((a, b) => a.y - b.y);
}
const low = t => t.toLowerCase().replace(/ö|é/g, 'o').replace(/ä/g, 'a').replace(/ü/g, 'u').replace(/ß/g, 'ss');
const isNum = t => /^[oO]$/.test(t) || /^[~«\-−–—]?\d{1,4}([.,]\d{1,2})?%?$/.test(t);
const nval = t => /^[oO]$/.test(t) ? 0 : num(t.replace(/^[~«–—]/, '').replace(/^-(?=\d)/, m => m));
const LABELS = [ // [Schlüssel, Muster auf die Zeile, Anzahl Wörter des Namens]
  ['avg', /3.?dart.?average/], ['co', /checkout\s*%/], ['f9', /dur\w*\s+erste(\s+9)?/], ['u170', /dur\w*\s+bis(\s+\d{3})?/], ['hco', /hochstes\s+finish/],
  ['mpr9', /marks\s+pro\s+runde\s*\((erste\s*9\)?)?/], ['mpr', /marks\s+pro\s+runde(?!\s*\()/], ['q', /trefferquote/], ['max', /max\.?\s*punkte/], ['best', /bester\s+score/],
  ['darts', /geworfene/], ['hits', /^treffer$|\btreffer\b(?!q)/], ['score', /^score\b/],
  ['s60', /\b60\+/], ['s100', /\b100\+/], ['s140', /\b140\+/], ['s170', /\b170\+/], ['s180', /\b180\b/],
  ['m5', /\b5\s+marks/], ['m6', /\b6\s+marks/], ['m7', /\b7\s+marks/], ['m8', /\b8\s+marks/], ['m9', /\b9\s+marks/], ['wh', /white\s*horse/], ['ziel', /^ziel$/]];
function gameOf(text) {
  const t = low(text);
  if (/bob.?s\s*27/.test(t)) return 'bob'; if (/segment\s*training/.test(t)) return 'seg'; if (/random\s*checkout/.test(t)) return 'rc'; if (/count\s*up/.test(t)) return 'cu'; if (/shanghai|shenon|shangh/.test(t)) return 'sh';
  if (/\bcricket\b|tactics/.test(t)) return 'cr'; if (/\batc\b|around\s*the\s*clock/.test(t)) return 'atc'; if (/\bx01\b|3.?dart.?average/.test(t)) return 'match'; if (/round\s*the\s*world/.test(t)) return 'rtw';
  return null;
}
const DART = /^([SDT5$])\s?(\d{1,2})$|^(MISS|BULL|25|OUTER)$/i;
function darts(t) {
  const s = t.toUpperCase().replace(/\$/g, 'S').replace(/&/g, '8').replace(/([SDT](?:20|1\d|[1-9]))5(20|1\d|[1-9])(?!\d)/g, '$1 S$2').replace(/([SDT])[I|L!]/g, '$11').replace(/([SDT]\d?)O/g, '$10').replace(/M[I1L]SS/g, ' MISS ').replace(/BU[L1I]{2}/g, ' BULL '), out = [];
  // Nur Zeilen, die fast nur aus Würfen bestehen.
  const rest = s.replace(/[SDT]\s?\d{1,2}/g, '').replace(/MISS|BULL/g, '').replace(/[\s\d.,·|]/g, '');
  if (rest.length > 2) return out;
  for (const m of s.matchAll(/([SDT])\s?(20|1\d|[1-9]|25)|MISS|BULL/g)) out.push(m[1] ? [m[1], Number(m[2])] : [m[0][0] === 'M' ? '0' : 'B', 25]);
  return out;
}
const points = d => d[0] === '0' ? 0 : d[0] === 'B' ? 50 : d[1] * ({S: 1, D: 2, T: 3}[d[0]]);
// Rechteck zum Nachlesen einer fehlenden Zahl (für einzelne Ziffern).
function parse(words, hint) {
  const rows = rowsOf(words), all = rows.map(r => r.t).join('\n'), g = gameOf(all) || hint, v = {}, out = {g, v, o: {}, miss: [], ref: {}};
  const width = Math.max(...words.map(w => w.x), 1) * 1.02;
  const mid = width * .655;
  // Zweispaltig: Werte rechts in der Spalte ihres Namens suchen.
  const found = {};
  for (const r of rows) {
    const parts = [r.w.filter(z => z.x < mid), r.w.filter(z => z.x >= mid)];
    parts.forEach((p, side) => {
      if (!p.length) return; const t = low(p.map(z => z.t).join(' '));
      if (/prev/.test(t)) return;
      for (const [k, re] of LABELS) {
        const m = t.match(re); if (!m || found[k]) continue;
        if (k === 'hits' && /quote/.test(t)) continue;
        if (k === 's180' && /max|score/.test(t)) continue;
        // Wörter des Namens bestimmen
        let pos = 0, lab = []; for (const z of p) { const a = t.indexOf(low(z.t), pos); if (a < 0) continue; pos = a + low(z.t).length; if (a < m.index + m[0].trim().length && pos > m.index) lab.push(z); }
        if (!lab.length) continue;
        const L = Math.min(...lab.map(z => z.x)), R = Math.max(...lab.map(z => z.x)), nums = p.filter(z => !lab.includes(z) && isNum(z.t));
        const right = nums.filter(z => z.x > R).sort((a, b) => a.x - b.x), left = nums.filter(z => z.x < L).sort((a, b) => b.x - a.x);
        // Im Match steht der eigene Wert links vom Namen, rechts der Schnitt der letzten 100 Legs.
        const own = g === 'match' && side === 1 ? left : right.length ? right.slice(-1) : [];
        found[k] = 1;
        if (!own[0] && k === 'q') { const far = r.w.filter(z => z.x > R && /\d/.test(z.t) && isNum(z.t)); if (far[0]) own.push(far[0]); }
        if (own[0]) v[k] = nval(own[0].t); else out.miss.push({k, y: r.y, h: r.h, side, left: g === 'match' && side === 1, x: lab[0].x, xr: R});
        if (g === 'match' && side === 1 && right[0]) out.ref[k] = nval(right[0].t);
        break;
      }
    });
  }
  // Ein Name unlesbar? Die großen Werte links stehen immer in derselben Reihenfolge.
  const col = {match: ['avg', 'co', 'f9', 'u170', 'hco'], cu: ['avg', 'f9'], cr: ['mpr', 'mpr9']}[g], y0 = (rows.find(r => /statistiken/i.test(r.t)) || {y: 1e9}).y;
  if (col) { const n = rows.filter(r => r.y > y0 && !/verglichen|letzten/i.test(r.t)).flatMap(r => r.w).filter(z => z.x > width * .575 && z.x < width * .655 && /\d/.test(z.t) && isNum(z.t)).sort((a, b) => a.y - b.y); if (n.length === col.length) col.forEach((k, i) => { if (v[k] == null) v[k] = nval(n[i].t); }); }
  // Vergleichswerte „Prev. 31.6“ getrennt merken.
  const prev = rows.filter(r => /prev/i.test(r.t)).map(r => { const i = r.w.findIndex(z => /prev/i.test(z.t)); const n = r.w.slice(i).find(z => isNum(z.t)); return n && nval(n.t); });
  if (g === 'match') ['avg', 'co', 'f9', 'u170', 'hco'].forEach((k, i) => { if (prev[i] != null) out.ref[k] = prev[i]; });
  if (g === 'bob' || g === 'atc') {
    // Die Prozente sind am besten lesbar; daraus folgen die Treffer je Ziel.
    const d = {}, left = [], right = [], top = (rows.find(r => /ziele/i.test(r.t)) || {y: 1e9}).y;
    for (const r of rows) if (r.y > top) for (const z of r.w) { const m = z.t.match(/^(\d{1,3}([.,]\d+)?)%/); if (m) (z.x < width * .6 ? left : right).push([z.y, num(m[1])]); }
    left.sort((a, b) => a[0] - b[0]); right.sort((a, b) => a[0] - b[0]);
    const cell = p => g === 'bob' ? [Math.round(p * 3 / 100), 3] : p ? [1, Math.round(100 / p)] : [0, 0];
    if (left.length === 11 && (right.length === 10 || right.length === 9)) { left.forEach((x, i) => { d[i + 1] = cell(x[1]); }); right.forEach((x, i) => { const n = i + 12; d[n === 21 ? 25 : n] = cell(x[1]); }); v[g === 'bob' ? 'd' : 'z'] = d; }
    if (v.d && v.q == null) v.q = r1(100 * Object.values(v.d).reduce((a, x) => a + x[0], 0) / (Object.keys(v.d).length * 3));
    if (g === 'atc' && v.z) { v.darts = Object.values(v.z).reduce((a, x) => a + x[1], 0); }
  }
  // Aufschlüsselung: jeder Dart je Runde
  const legs = []; let cur = null;
  if (/aufnahmenverlauf/i.test(all)) {
    for (const r of rows) {
      const m = r.t.match(/leg\s*(\d+)\s*aufnahmen/i); if (m) { cur = {n: Number(m[1]), r: []}; legs.push(cur); continue; }
      if (!cur) continue; const d = darts(r.t); if (d.length && d.length <= 3) cur.r.push(d);
    }
    if (legs.length) {
      out.legs = legs; out.kind = 'break';
      if (g === 'cu') { const p = legs[0].r.map(d => d.reduce((a, x) => a + points(x), 0)); out.rounds = p; if (v.score == null && (p.length === 8 || p.length === 7)) { v.score = p.reduce((a, b) => a + b, 0); out.o.rounds = String(p.length); } v.hi = Math.max(...p); v.lo = Math.min(...p); }
      if (g === 'rc') { const z = legs.filter(l => l.r.length).map(l => [l.r.reduce((a, d) => a + d.reduce((b, x) => b + points(x), 0), 0), l.r.reduce((a, d) => a + d.length, 0), l.n]); out.z = z; }
      const fl = legs.flatMap(l => l.r.flat()); out.hitmap = {n20: fl.filter(x => x[1] === 20).length, t20: fl.filter(x => x[0] === 'T' && x[1] === 20).length, n1: fl.filter(x => x[1] === 1).length, n5: fl.filter(x => x[1] === 5).length, all: fl.length};
    }
  }
  if (g === 'match') { const m = low(all).match(/erster\s*bis\s*(\d+)\s*leg/); if (m) out.o.legs = m[1]; const s = all.match(/\b(301|501|701|1001)\b/); if (s) out.o.start = s[1]; }
  if (g === 'cu' && v.best != null && v.score == null) v.score = v.best;
  if (g === 'cr' || g === 'cu') delete v.best;
  if (g === 'rc') {
    const ls = [...all.matchAll(/\bLeg\s?(\d+)\b/gi)].map(m => Number(m[1])); if (v.legs == null && ls.length && !out.legs) v.legs = Math.max(...ls); if (!ls.length && !out.legs && v.darts) v.legs = 1;
    if (out.z) { v.legs = out.z.length; v.darts = out.z.reduce((a, x) => a + x[1], 0); v.best = Math.max(...out.z.map(x => x[0])); }
  }
  if (g === 'sh' || g === 'rtw' || (!g && hint)) {
    const last = rows.map(r => darts(r.t)).find(d => d.length >= 1 && d.length <= 3), big = words.filter(w => w.big || /^\d{1,4}$/.test(clean(w.t))).sort((a, b) => (b.big ? 1e6 : b.h) - (a.big ? 1e6 : a.h))[0];
    out.kind = 'end'; if (big) v.score = Number(clean(big.t));
    if (g === 'sh' && last && last.length === 3 && last.every(x => x[1] === last[0][1]) && new Set(last.map(x => x[0])).size === 3 && last.every(x => 'SDT'.includes(x[0]))) v.sh = last[0][1];
  }
  delete v.ziel; if (g !== 'bob') delete v.max; if (g !== 'seg') delete v.hits; if (g === 'match' || g === 'cu') { delete v.q; }
  const allowed = g && GAMES[g] ? GAMES[g].fields.map(f => f.k).concat(['d', 'z', 'hi', 'lo', 'avg', 'q']) : [];
  for (const k in v) if (v[k] == null || !allowed.includes(k)) delete v[k];
  out.miss = out.miss.filter(m => allowed.includes(m.k) && v[m.k] == null);
  out.count = Object.keys(v).length;
  return out;
}
// Wo eine fehlende Zahl stehen müsste (Anteile der Bildbreite, Höhe in Bildpunkten).
function gap(m, width) {
  const h = Math.max(30, m.h * 2.1), y = m.y - h / 2;
  if (m.side === 0) return {x: width * .5, y, w: width * .135, h};
  return m.left ? {x: width * .668, y, w: width * .075, h} : {x: width * .89, y, w: width * .068, h};
}
const core = {stRest, stPoints, setup, odd, defPool, zdTarget, weakDoubles, fastest, gap, gameOf, num, fmt, r1, r2, mean, dayKey, monthKey, GAMES, defaults, variant, derive, check, mainOf, better, live, pick, record, trend, dartsOf, RANKS, rank, play, BOSS, LEVELS, TOWER, BTN, say, checkout, IMPOSSIBLE, doubles, numbers, suggest, planFor, pets, monthBoss, MONTH_HP, months, trainDamage, badges, parse, rowsOf, rng, bossDamage, levelOf};
if (typeof module !== 'undefined') module.exports = core; else root.Core = core;
})(typeof window === 'undefined' ? globalThis : window);
