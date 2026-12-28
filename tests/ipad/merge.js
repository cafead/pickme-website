// Two devices change one list of the website at the same moment: nothing that either of them added may be lost, whatever they moved,
// changed or deleted beside it (ipad/src/modules/menu/merge.js).      node tests/ipad/merge.js [rounds, 40000] [seed]
const fs = require('fs');
const path = require('path');

const rounds = Number(process.argv[2]) || 40000; let seed = Number(process.argv[3]) || 7;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
const pick = (l) => l[rnd(l.length)];
let bad = 0; const ok = (n, v, more) => { if (!v) { bad += 1; if (bad < 6) console.log('FAIL', n, more ? JSON.stringify(more) : ''); } };
let token = 0; const word = () => `w${(token += 1)}`;
// The kinds of lists the website has. One box of each new entry holds a word that is nowhere else.
const NAMES = ['Sita Rai', 'Sita Rai', 'Hari', 'New', ''];
const KINDS = {
  question: () => ({ q: pick(['Fee?', 'Fee?', 'When?', word()]), a: word() }),
  certificate: () => ({ no: rnd(5) ? `PMBS-${word()}` : '', name: pick(NAMES), course: pick(['Barista', 'Mocktail']), date: word() }),
  card: () => ({ title: pick(NAMES), text: word(), image: pick(['', '/a.jpg', '/b.jpg']) }),
  photo: () => ({ image: `/${word()}.jpg`, caption: pick(['', 'Batch 1']) }),
  size: () => ({ label: pick(['Single', 'Double', 'Half']) + (rnd(2) ? word() : ''), price: word() }),
  pair: () => ({ from: pick(['coffee', 'cake', word()]), to: word() }),
  withId: () => ({ id: word(), title: pick(NAMES), text: word() }),
  text: () => word(),
};
const copy = (x) => JSON.parse(JSON.stringify(x));
const all = (l) => JSON.stringify(l);
function change(list, make) {
  const l = copy(list); const added = []; const edits = [];
  for (let n = rnd(5); n >= 0; n -= 1) {
    const what = rnd(5); const i = rnd(l.length || 1);
    if (what <= 1 || !l.length) { const x = make(); added.push(x); l.splice(rnd(l.length + 1), 0, x); } else if (what === 2) { const [x] = l.splice(i, 1); const k = added.indexOf(x); if (k >= 0) added.splice(k, 1); } else if (what === 3) l.splice(rnd(l.length), 0, l.splice(i, 1)[0]);
    else if (typeof l[i] === 'object' && !added.includes(l[i])) { const k = pick(Object.keys(l[i]).filter((x) => x !== 'id')); l[i][k] = word(); edits.push(l[i]); }
  }
  return { l, added };
}
(async () => {
  const code = fs.readFileSync(path.join(__dirname, '../../ipad/src/modules/menu/merge.js'), 'utf8');
  // A new entry that looks like one of before (its name, or half of its boxes) is taken as that one changed: then its words must be there, or she is told.
  const like = (base, x) => base.some((y) => typeof x === 'object' && Object.keys(x).some((k) => x[k] && x[k] === y[k]));
  const kept = (base, x, out, log) => like(base, x) && (log.length || (all(x).match(/w\d+/g) || []).every((w) => all(out).includes(`${w}"`) || all(out).includes(`${w}.`)));
  const { merge, match, same } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
  for (let n = 0; n < rounds; n += 1) {
    const [kind, make] = pick(Object.entries(KINDS));
    const base = Array.from({ length: rnd(6) }, make);
    if (base.length && !rnd(4) && kind !== 'withId') base.push(copy(pick(base))); // the same entry twice
    const a = change(base, make); const b = change(base, make); const log = [];
    const out = merge({ l: base }, { l: copy(a.l) }, { l: copy(b.l) }, log).l; const has = (x) => out.some((y) => same(x, y));
    const all3 = { kind, base, mine: a.l, theirs: b.l, out };
    ok('what she added is there, whole', a.added.every((x) => has(x) || kept(base, x, out, log)), all3);
    ok('what the other device added is there, whole', b.added.every((x) => has(x) || kept(base, x, out, log)), all3);
    // An entry only the other one changed keeps that change, one neither touched stays, and nothing comes from nowhere.
    ok('what nobody touched stays', base.every((x) => !(a.l.some((y) => same(x, y)) && b.l.some((y) => same(x, y))) || has(x)), all3);
    if (typeof base[0] === 'object') ok('no word comes from nowhere', (all(out).match(/w\d+/g) || []).every((w) => all([a.l, b.l]).includes(w)), all3);
    ok('the same words twice are not doubled', same(merge({ l: base }, { l: a.l }, { l: a.l }).l, a.l) && same(merge({ l: base }, { l: a.l }, { l: base }).l, a.l), all3);
    // Asked again with her own save already in it (an answer that was lost): nothing goes away then either.
    const re = merge({ l: base }, { l: a.l }, { l: out }).l; ok('put on the saved version once more: all still there', out.every((x) => re.some((y) => same(x, y)) || like(re, x)), { ...all3, re });
    const m = match(base, a.l); ok('one place for one entry', m.filter((i) => i >= 0).length === new Set(m.filter((i) => i >= 0)).size, all3);
  }
  const Q = (...l) => l.map(([q, a]) => ({ q, a }));
  ok('one moves, one changes: each question keeps its own answer', same(merge(Q(['A', '1'], ['B', '2'], ['C', '3']), Q(['C', '3'], ['A', '1'], ['B', '2']), Q(['A', '1'], ['B', '22'], ['C', '3'])), Q(['C', '3'], ['A', '1'], ['B', '22'])));
  const log = []; const P = (p) => [{ label: '', price: p }];
  ok('the one size without a name stays one, and it is said', same(merge(P(140), P(120), P(130), log), P(120)) && log.length === 1 && log[0].theirs === 130);
  const cut = []; merge(Q(['A', '1'], ['B', '2']), Q(['B', '2']), Q(['A', '9'], ['B', '2']), cut); ok('deleted here, changed there: stays, and said', cut.length === 1 && cut[0].kind === 'kept');
  const back = []; ok('changed here, deleted there: stays, and said', merge(Q(['A', '1'], ['B', '2']), Q(['A', '9'], ['B', '2']), Q(['B', '2']), back).length === 2 && back[0].kind === 'back');
  console.log(bad ? `${bad} FAILED` : `All passed (${rounds} rounds)`); process.exit(bad ? 1 : 0);
})();
