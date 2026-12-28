// Numbers of the school's certificates.
import { same } from '../menu/merge';

// The next number after the highest one given so far: PMBS-0007 gives PMBS-0008.
export const nextNo = (list) => { const n = (list || []).map((x) => /^(.*?)(\d+)$/.exec(x.no || '')).filter(Boolean).sort((a, b) => Number(b[2]) - Number(a[2]))[0]; return n ? `${n[1]}${String(Number(n[2]) + 1).padStart(n[2].length, '0')}` : 'PMBS-0001'; };
// Two devices each wrote a new certificate and both took the same next number: the one that is not on the website yet gets a new one.
export function freeNumbers(base, mine, theirs, out, log) {
  const list = (c) => ((c || {}).school || {}).certificates || [];
  const [b, m, t, o] = [base, mine, theirs, out].map(list);
  if (o === t || o === m) return out;
  // Her certificate that already got its new number in a save whose answer was lost: that one is it, not a second one.
  const mine1 = o.filter((x) => !(m.some((y) => same(x, y)) && !b.some((y) => y.no === x.no) && !t.some((y) => same(x, y)) && t.some((y) => y.no === x.no) && t.some((y) => x.name && y.no !== x.no && !b.some((z) => z.no === y.no) && same({ ...y, no: '' }, { ...x, no: '' }))));
  let l = mine1;
  mine1.forEach((x, i) => {
    if (!x.no || b.some((y) => y.no === x.no) || !m.some((y) => same(x, y)) || t.some((y) => same(x, y)) || !t.some((y) => y.no === x.no)) return;
    const y = { ...x, no: nextNo(l) }; l = l.map((z, n) => (n === i ? y : z));
    if (log) log.push({ kind: 'number', at: [{ x: y }], mine: y.no, theirs: x.no });
  });
  return l === o ? out : { ...out, school: { ...out.school, certificates: l } };
}
