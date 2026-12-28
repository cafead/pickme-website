// Texts that name an old delivery charge or distance: the numbers are set here, but the note above the menu, the questions and
// answers and the payment words are typed by hand and do not follow them.
const num = (t) => Number(String(t).replace(/,/g, ''));
export function staleDelivery(c) {
  const p = c.payment || {}; const d = c.delivery || {};
  const fees = [p.deliveryFee, p.farFee].map(Number); const kms = [p.farKm, d.radiusKm].map(Number);
  const wrong = (text) => String(text || '').replace(/\b(Rs|NPR)\.\s*(?=\d)/gi, 'Rs ').split(/[.!?]\s+|\n/).find((s) => /deliver/i.test(s)
    && ([...s.matchAll(/\b(?:Rs|NPR)\s*(\d[\d,]*)/gi)].some((m) => !fees.includes(num(m[1]))) || [...s.matchAll(/(\d+(?:\.\d+)?)\s*km\b/gi)].some((m) => !kms.includes(num(m[1])))));
  const out = [];
  const look = (where, text, to) => { const s = wrong(text); if (s) out.push({ where, says: s.trim(), to }); };
  look('Note above the menu', (c.menu || {}).note, { part: 'menu', page: 'look' });
  look('Delivery note', p.deliveryNote, null);
  look('How to pay', p.instructions, { id: 'payment' });
  ((c.faq || {}).items || []).forEach((x) => { if (x.show !== false) look(x.q || 'Questions and answers', x.a, { id: 'faq', at: x.id ? [{ k: 'faq.items', s: `@${x.id}` }] : [] }); });
  return out;
}
