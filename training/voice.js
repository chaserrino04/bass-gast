// Sprache: macht aus gesprochenen Sätzen Darts, Punkte oder Befehle. Ohne Mikrofon testbar.
(function (root) {
const norm = t => String(t || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[×✕]/g, 'x').replace(/(\d)\.(?=\s|$)/g, '$1ter').replace(/(\d)\s*x(?=\s|$)/g, '$1mal').replace(/\b([tds])\s?(\d{1,2})\b/g, (m, a, n) => ({t: 'triple ', d: 'double ', s: 'single '}[a] + n)).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// ---------- Zahlwörter ----------
const E1 = ['', 'ein', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun'], ZE = ['', 'zehn', 'zwanzig', 'dreissig', 'vierzig', 'fuenfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'], SP = {11: 'elf', 12: 'zwoelf', 16: 'sechzehn', 17: 'siebzehn'};
function word(n) { if (n >= 100) return 'hundert' + (n > 100 ? word(n - 100) : ''); if (!n) return 'null'; if (n === 1) return 'eins'; if (SP[n]) return SP[n]; if (n < 10) return E1[n]; if (n < 20) return E1[n - 10] + 'zehn'; return (n % 10 ? E1[n % 10] + 'und' : '') + ZE[Math.floor(n / 10)]; }
const NUM = {zwo: 2}; for (let i = 0; i <= 180; i++) { NUM[word(i)] = i; if (i >= 100) NUM['ein' + word(i)] = i; if (i > 100) NUM[word(i).replace('hundert', 'hundertund')] = i; }
const numOf = w => /^\d{1,3}$/.test(w) ? Number(w) : NUM[w];
// ---------- Wörter ----------
const K = {};
const put = (v, l) => l.split(' ').forEach(w => { K[w] = v; });
put('T', 'triple trippel tripel tripple tripl trible dribbel drippel tripple treble tribbel dreifach triples'); put('D', 'double doppel doppelt dabbel dabel doppeltes doppelte'); put('S', 'single singel singles singl einzel einfach sinkel');
put('H', 'treffer getroffen drin sitzt treffe trifft'); put('0', 'daneben nichts nix vorbei verfehlt fehlschuss miss nichst'); put('BULL', 'bull bulls bulle bul bullseye bulls-eye');
put('GREEN', 'gruen gruene gruenes aussen outer'); put('RED', 'rot rote rotes');
const ORD = {erster: 1, erste: 1, erstes: 1, ersten: 1, '1ter': 1, zweiter: 2, zweite: 2, zweites: 2, zweiten: 2, '2ter': 2, dritter: 3, dritte: 3, drittes: 3, dritten: 3, '3ter': 3, letzter: 3, letzte: 3, letzten: 3};
const MAL = {einmal: 1, zweimal: 2, dreimal: 3, '1mal': 1, '2mal': 2, '3mal': 3};
const FILL = new Set('und der die das den dem ich habe hab punkte punkt geworfen mit dann war waren auf noch ist also aeh aehm ok okay so bitte insgesamt zusammen getippt es hat im ins wurf wuerfe'.split(' '));
const PIN = new Set('pfeil pfeile dart darts'.split(' '));
const KIND = {S: 1, D: 2, T: 3};
// ---------- Befehle ----------
const CMD = [
  ['off', /^(das )?(mikro|mikrofon|mikrophon)( bitte)? (aus|ausschalten|stopp)$|^hoer auf zuzuhoeren$/],
  ['undo', /^(einmal )?(zurueck|rueckgaengig|korrektur|loeschen|einen zurueck|das war falsch|falsch)$/],
  ['again', /^(noch ?mal|noch einmal|neue runde|von vorne|nochmal spielen)$/],
  ['next', /^(naechstes spiel|naechste uebung|naechstes|weiter zum naechsten( spiel)?)$/],
  ['skip', /^(ueberspringen|das ueberspringen|anderes doppel|naechstes doppel)$/],
  ['stop', /^(fertig|ich bin fertig|beenden|spiel beenden|aufhoeren|schluss|das wars)$/],
  ['target', /^(was|worauf|welches ziel|welche zahl|welches doppel).*(werfen|dran|ziel|zahl|doppel)$|^(ziel|was jetzt|was muss ich werfen|was ist dran)$/],
  ['score', /^(wie ist der stand|wie steht es|wie stehts|stand|punktestand|der stand|wie viele? punkte( habe ich)?|wie viel habe ich)$/],
  ['way', /^(welcher weg|der weg|weg|wie mache ich das aus|wie stelle ich( das)?|wie geht das aus|checkout)$/],
];
const CAP = {undo: 'zurück', again: 'nochmal', next: 'nächstes Spiel', skip: 'überspringen', stop: 'fertig', target: 'Was muss ich werfen?', score: 'Wie ist der Stand?', way: 'Welcher Weg?', off: 'Mikrofon aus'};
function custom(t, own) { for (const o of own || []) { const a = norm(o[0]); if (a) t = (' ' + t + ' ').split(' ' + a + ' ').join(' ' + norm(o[1]) + ' ').trim(); } return t; }
// ctx: btn (Art der Knöpfe), dart (schon geworfen in dieser Aufnahme), num: gesammelte Darts
// Ergebnis: {k: 'cmd', c} | {k: 'darts', d: [...]} | {k: 'num', n} | {k: 'none'}; fix = vorher die letzte Eingabe ersetzen
function parse(text, ctx, own) {
  let t = custom(norm(text), own), fix = false; if (!t) return {k: 'none'};
  for (const [c, r] of CMD) if (r.test(t)) return {k: 'cmd', c};
  const f = t.match(/^(nein|falsch|stimmt nicht|korrigiere|korrektur|quatsch)\s+(.+)$/); if (f) { fix = true; t = f[2].replace(/^(es )?(war|waren|sind) /, ''); }
  const r = body(t, ctx || {}); if (fix && r.k !== 'none' && r.k !== 'cmd') r.fix = true; return fix && r.k === 'none' ? {k: 'none'} : r;
}
function body(t, ctx) {
  const left = 3 - (ctx.dart || 0), fill = (a, x) => { while (a.length < left) a.push(x); return a.slice(0, left); };
  if (ctx.btn === 'co') return /\b(nicht|daneben|nichts|nix|verfehlt|vorbei|kein|keiner)\b/.test(t) && t.split(' ').length < 5 ? {k: 'darts', d: ['0']} : /^(ich habe )?(geschafft|ausgemacht|treffer|getroffen|drin)$/.test(t) ? {k: 'darts', d: ['H']} : {k: 'none'};
  if (/^(kein|keine|keiner|keinen|null)( einziger?)? (treffer|getroffen|pfeil|dart)$|^(gar nichts|gar nix|alle[s]? (daneben|vorbei|verfehlt|nichts)|(alle )?(3|drei) (pfeile |darts )?(daneben|vorbei|nichts))$/.test(t)) return ctx.btn === 'num' ? {k: 'num', n: 0} : {k: 'darts', d: fill([], '0')};
  if (/^alle[s]?( (3|drei))?( (pfeile|darts))? (treffer|getroffen|drin)$/.test(t) && ctx.btn !== 'num') return {k: 'darts', d: fill([], 'H')};
  // Zahlen aus Ziffernblöcken trennen: "2019" ist 20 und 19
  const w = t.split(' ').flatMap(x => /^\d{4,6}$/.test(x) ? x.match(/\d\d/g) || [x] : [x]);
  const out = [], ords = [], at = {}; let unknown = 0, plain = [], kinds = 0, last = null;
  const use = (x, n) => { if (ords.length) { ords.forEach(o => { at[o] = x; }); ords.length = 0; } else for (let i = 0; i < n; i++) out.push(x); kinds++; };
  for (let i = 0; i < w.length; i++) {
    let x = w[i]; if (FILL.has(x)) continue;
    if (ORD[x]) { ords.push(ORD[x]); while (PIN.has(w[i + 1])) i++; continue; }
    let n = MAL[x] || 1; if (MAL[x]) { i++; while (FILL.has(w[i])) i++; x = w[i]; if (x === undefined) { unknown++; break; } }
    else {
      const a = x === 'ein' || x === 'einen' ? 1 : numOf(x), y = w[i + 1];
      if (a >= 1 && a <= 3 && y) {
        if (y === 'mal') { n = a; i += 2; x = w[i]; if (x === undefined) { unknown++; break; } }
        else if (PIN.has(y)) { if (/^(pfeile|darts)$/.test(y) && a > 1 && K[w[i + 2]]) { n = a; i += 2; x = w[i]; out.count = n; } else { ords.push(a); i++; continue; } }
        else if (K[y] === 'H' || K[y] === '0') { n = a; i++; x = y; if (K[y] === 'H') out.count = a; }
        else if (KIND[K[y]] && !(numOf(w[i + 2]) >= 1 && last !== null)) { n = a; i++; x = y; }
      }
    }
    if (PIN.has(x)) { const a = numOf(w[i + 1]); if (a >= 1 && a <= 3) { ords.push(a); i++; } continue; }
    const k = K[x];
    if (KIND[k]) {
      let j = i + 1; while (FILL.has(w[j])) j++; const a = numOf(w[j]), b = K[w[j]];
      if (b === 'BULL') { use({m: k === 'D' ? 'D' : 'S', n: 25}, n); i = j; last = null; continue; }
      const nextKind = K[w[j + 1]];
      if (a >= 1 && a <= 20 && !(a <= 3 && (nextKind === 'H' || nextKind === '0' || w[j + 1] === 'mal'))) { use({m: k, n: a}, n); i = j; last = 'dart'; continue; }
      if (a === 25) { use({m: k === 'D' ? 'D' : 'S', n: 25}, n); i = j; continue; }
      use(k, n); last = null; continue;
    }
    if (k === 'BULL') { const b = K[w[i + 1]]; if (b === 'GREEN') { use({m: 'S', n: 25}, n); i++; } else { if (b === 'RED') i++; use({m: 'D', n: 25}, n); } continue; }
    if (k === 'GREEN') { if (K[w[i + 1]] === 'BULL') i++; use({m: 'S', n: 25}, n); continue; }
    if (k === 'RED') { if (K[w[i + 1]] === 'BULL') i++; use({m: 'D', n: 25}, n); continue; }
    if (k) { use(k, n); continue; }
    const a = numOf(x); if (a !== undefined) { plain.push(a); out.push({num: a}); continue; }
    unknown++;
  }
  if (ords.length) unknown++;
  if (unknown > (kinds > 1 ? 1 : 0)) return {k: 'none'};
  if (ctx.btn === 'num') {
    if (!kinds && !Object.keys(at).length) {
      let p = plain; if (p.length === 2 && p[0] === 100 && p[1] <= 80) p = [100 + p[1]]; if (p.length === 2 && p[0] === 1 && p[1] >= 100) p = [p[1]];
      if (p.length === 1) return {k: 'num', n: p[0]}; if (p.length > 1 && p.length <= 3 && p.every(z => z <= 20 || z === 25)) return {k: 'darts', d: p.map(z => z ? {m: 'S', n: z} : '0')}; return {k: 'none'};
    }
    if (Object.keys(at).length) return {k: 'none'}; const d = out.map(z => z.num !== undefined ? z.num === 0 ? '0' : z.num <= 20 || z.num === 25 ? {m: 'S', n: z.num} : null : z);
    if (d.length === 1 && d[0] === '0') return {k: 'num', n: 0}; if (d.length > 3 || d.some(z => z === null || z === 'H' || KIND[z])) return {k: 'none'}; if (d.length === 3 && d.every(z => z === '0')) return {k: 'num', n: 0};
    return {k: 'darts', d};
  }
  if (Object.keys(at).length) {
    if (out.length) return {k: 'none'}; const v = Object.values(at), rest = v.every(z => z === '0') ? 'H' : '0', d = []; for (let i = (ctx.dart || 0) + 1; i <= 3; i++) d.push(at[i] || (rest === 'H' && ctx.btn !== 'hit' ? '0' : rest)); return d.length ? {k: 'darts', d} : {k: 'none'};
  }
  let d = out.map(z => z.num !== undefined ? z.num === 0 ? '0' : z.num <= 20 || z.num === 25 ? {m: 'S', n: z.num} : null : z);
  if (!d.length || d.some(z => z === null) || (!kinds && d.length < 2) || d.length > 3) return {k: 'none'};
  if (out.count && d.every(z => z === 'H')) d = fill(d, '0');
  return {k: 'darts', d: d.slice(0, left)};
}
// Ein gesprochener Dart gegen das Ziel, das gerade dran ist. null = passt nicht zu diesem Spiel.
function against(x, t, btn) {
  if (x === '0') return '0';
  if (btn === 'co') return x === 'H' ? 'H' : null;
  if (typeof x === 'object') {
    const bull = t.n === 25, same = x.n === t.n;
    if (btn === 'hit') return same && (t.m === 'A' || (bull ? !t.red || x.m === 'D' : x.m === t.m)) ? 'H' : '0';
    if (!same) return '0'; if (btn === 'bull') return x.m === 'D' ? 'B' : 'O'; if (btn === 'dbl') return x.m === 'D' ? 'H' : 'N'; return x.m;
  }
  if (btn === 'hit') return x === 'H' || (KIND[x] && (t.m === x || t.m === 'A')) ? 'H' : KIND[x] ? '0' : null;
  if (btn === 'sdt') return KIND[x] ? x : null;
  if (btn === 'dbl') return x === 'H' || x === 'D' ? 'H' : x === 'S' ? 'N' : x === 'T' ? '0' : null;
  if (btn === 'bull') return x === 'D' ? 'B' : x === 'S' ? 'O' : null;
  return null;
}
const pts = x => x === '0' ? 0 : x.n * KIND[x.m], short = x => x === '0' ? '–' : x.n === 25 ? (x.m === 'D' ? 'Bull' : '25') : x.m + x.n;
// Häufige Sätze: Android bevorzugt sie bei der Erkennung.
const words = own => ['Treffer', 'daneben', 'nichts', 'zweiter Treffer', 'dritter Treffer', 'erster Treffer', 'zwei Treffer', 'drei Treffer', 'dreimal nichts', 'kein Treffer', 'Single', 'Double', 'Triple', 'Bull', 'Single Bull', 'zurück', 'überspringen', 'fertig', 'nochmal', 'nächstes Spiel', 'ausgemacht', 'nicht geschafft', 'Was muss ich werfen', 'Wie ist der Stand', 'Welcher Weg', 'Mikrofon aus'].concat(...[20, 19, 18, 17, 16, 15, 14, 12, 10, 8].map(n => ['Triple ' + n, 'Double ' + n, 'Single ' + n]), (own || []).map(o => String(o[0])));
// Mehrere Vermutungen: die erste nehmen, die hier Sinn ergibt.
const choose = (a, ctx, own) => a.find(t => parse(t, ctx, own).k !== 'none') || a[0];
const V = {norm, word, parse, against, pts, short, words, choose, CAP, K};
if (typeof module !== 'undefined' && module.exports) module.exports = V; else root.Voice = V;
})(typeof window !== 'undefined' ? window : globalThis);
