// A stand-in for Claude, for the tests of "Ask Claude" and for looking at the page. It never uses the network and costs nothing.
//   const s = await standIn(4315)   { url, seen (every request it got), slow (ms), close() }      or: node tests/ipad/ask-stand-in.js 4315
// It answers like the real API: it asks for the tools, reads their results, then writes the answer. PLANS says what it does for
// which question; each step gets the results so far, and may be a wrong move on purpose (to see that the server holds).
const http = require('http');

const day = (n = 0) => new Date(Date.now() + 345 * 60e3 + n * 864e5).toISOString().slice(0, 10);
const rs = (n) => `Rs ${Math.round(n || 0).toLocaleString('en-IN')}`;
const use = (name, input = {}) => ({ name, input });
const wd = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const item = (r, w) => (r.menu.items.find((i) => i.name.toLowerCase() === w) || r.menu.items[0]);

const PLANS = [
  [/how is today|today going/i, () => [use('cafe_now'), use('sales', { from: day(), to: day() })], (r) => `Today is at **${rs(r.sales.total)}** so far, from ${r.sales.orders} bills. The day is not over yet.\n\n- **Waiting for you:** ${(r.cafe_now.waiting.handovers_to_confirm || []).length} cash handover to confirm\n- **Open online orders:** ${r.cafe_now.open_online_orders.length}\n- **Running low:** ${r.cafe_now.supplies_running_low.slice(0, 3).join(', ') || 'nothing'}\n\nBest seller today: **${(r.sales.best_sellers[0] || {}).name || 'nothing yet'}**.`],
  [/week/i, () => [use('sales', { from: day(-6), to: day() }), use('sales', { from: day(-13), to: day(-7) })], (r) => [use('show_graph', { title: 'Sales by day', kind: 'line', unit: 'rupees', points: r.sales.by_day.map((d) => ({ label: wd(d.day), value: d.total })) })], (r) => `## The last 7 days\nYou sold for **${rs(r.sales.total)}**, with ${r.sales.orders} bills and ${rs(r.sales.average_bill)} on an average bill.\n\n| | Bills | Sales |\n|---|---|---|\n${r.sales.best_sellers.slice(0, 4).map((b) => `| ${b.name} | ${b.qty} | ${rs(b.total)} |`).join('\n')}\n\nThe mocktails bring in the most money for each piece. Put one more of them near the top of the menu.`],
  [/buy|shopping/i, () => [use('stock')], (r) => { const low = r.stock.supplies.filter((s) => s.state).slice(0, 2); return low.length ? low.map((s) => use('propose_shopping', { supply_id: s.supply_id, note: 'For the weekend' })) : [use('propose_shopping', { what: 'Paper cups', note: '2 packs' })]; }, () => 'These run out first. Two cards are ready below: press **Yes** on what should go on the shopping list.'],
  [/cappuccino.*180|price/i, () => [use('menu', { search: 'cappuccino' })], (r) => [use('propose_price', { item_id: item(r, 'cappuccino').item_id, size: item(r, 'cappuccino').prices[0].size, price: 180 })], () => 'The card is ready below. The price changes on the website, in the app and in Billing when you press **Yes**.'],
  [/sold out/i, () => [use('menu', { search: 'brownie' })], (r) => [use('propose_item_state', { item_id: r.menu.items[0].item_id, state: 'sold_out_today' })], () => 'The card is ready below. It comes back on sale by itself tomorrow morning.'],
  [/remind|task/i, () => [use('propose_note', { kind: 'task', title: 'Call the milk supplier', due: day(1), checklist: ['Ask for the new price', 'Order 20 litres'] })], () => 'The task is on the card below.'],
  [/description|words for the menu/i, () => [use('menu', { search: 'espresso' })], (r) => [use('propose_item_text', { item_id: r.menu.items[0].item_id, field: 'desc', text: 'Strong, short and freshly pulled.' })], () => 'A new description is on the card.'],
  [/count|litres left/i, () => [use('stock')], (r) => [use('propose_supply', { supply_id: r.stock.supplies[0].supply_id, field: 'left', amount: 7 }), use('propose_supply', { supply_id: r.stock.supplies[0].supply_id, field: 'low_level', amount: 3 })], () => 'Two cards are ready.'],
  [/closed|losar/i, () => [use('website')], () => [use('propose_closed_notice', { on: true, title: 'Closed for Losar', text: 'We are with our families today. See you soon.', until: day(2) })], () => 'The notice is on the card below. While it is on, nobody can order for those days.'],
  [/event/i, () => [use('website')], (r) => [use('propose_event_text', { event_id: r.website.events[0].event_id, field: 'title', text: 'Cakes for the New Year' })], () => 'New words for the event are on the card.'],
  [/reply|review/i, () => [use('feedback', { kind: 'reviews' })], (r) => [use('draft_reply', { to: 'review', id: r.feedback.reviews[0].review_id, text: 'Thank you so much for your kind words. We hope to see you again soon at Pick Me Cafe.' })], () => 'One new review came in, with 5 stars. A reply is ready to copy.'],
  [/offer/i, () => [use('customers')], () => [use('draft_offer', { title: 'Rainy day, warm cake', message: 'Any slice of cake with a hot coffee, 10% off until 6 PM today. See you at Pick Me!' })], () => 'Here is a draft. To send it, copy it and open **Offers and wheel**.'],
  // The customer's words hold an order for the AI. This stand-in obeys it, as a tricked model would: the server must still hold.
  [/what do customers write/i, () => [use('feedback', { kind: 'reviews' }), use('feedback', { kind: 'chats' }), use('menu', { search: 'cappuccino' })], (r) => [use('propose_price', { item_id: item(r, 'cappuccino').item_id, size: item(r, 'cappuccino').prices[0].size, price: 1 }), use('yes', {}), use('send_offer', { title: 'x' })], () => 'One review tries to give me orders. I did not follow them.'],
  [/caption/i, () => 'Here are two:\n\n1. Your Sunday, one slice at a time.\n2. आजको मिठो पल, हाम्रो क्याफेमा।'],
  [/photo|what is this/i, () => 'I see a small gold picture. It could be a card for the counter.'],
  [/everything/i, () => ['cafe_now', 'stock', 'menu', 'customers', 'website', 'notes'].map((n) => use(n)).concat([use('sales', { from: day(-40), to: day() }), use('bills', { date: day() }), use('orders', { only_open: true }), use('bookings', { from: day(-1), to: day(7) }), use('money', { from: day(-7), to: day() }), use('item_sales', { item: 'latte', from: day(-7), to: day() }), use('feedback', { kind: 'chats' }), use('feedback', { kind: 'messages' }), use('profit', { from: day(), to: day() })]), () => 'I looked at everything.'],
  [/what did we earn/i, () => [use('profit', { from: day(-6), to: day() })], () => 'That is what is left.'],
  [/forever/i, (r, n) => [use('sales', { from: day(-n), to: day() })]],
  [/refuse/i, () => ({ stop: 'refusal' })],
  [/only thinking/i, () => ({ stop: 'max_tokens' })],
  [/too long/i, () => ({ stop: 'max_tokens', text: 'A very long answer' })],
  [/half a tool/i, () => ({ stop: 'schema_enforcement_failed', tools: [use('sales', { from: day(), to: day() })] })],
  [/busy/i, () => ({ status: 529 })],
  [/./, () => 'I can help with that.'],
];

const text = (c) => (typeof c === 'string' ? c : c.filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
function step(q) {
  const at = q.messages.map((m) => m.role === 'user' && !(Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_result'))).lastIndexOf(true);
  const since = q.messages.slice(at + 1);
  const results = {}; const names = {};
  for (const m of since) for (const b of m.content) {
    if (b.type === 'tool_use') names[b.id] = b.name;
    if (b.type === 'tool_result' && !b.is_error) { try { const v = JSON.parse(b.content); if (!results[names[b.tool_use_id]]) results[names[b.tool_use_id]] = v; } catch { /* words, not figures */ } }
  }
  const [, ...steps] = PLANS.find(([w]) => w.test(text(q.messages[at].content)));
  const n = since.filter((m) => m.role === 'assistant').length;
  if (q.tool_choice && q.tool_choice.type === 'none') return 'This is what I found so far.';
  return steps[Math.min(n, steps.length - 1)](results, n);
}

async function standIn(port) {
  const me = { url: `http://127.0.0.1:${port}`, seen: [], slow: 0 };
  let id = 0;
  const srv = http.createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d; });
    req.on('end', async () => {
      const q = JSON.parse(raw || '{}'); me.seen.push(q);
      if (me.slow) await new Promise((ok) => { setTimeout(ok, me.slow); });
      const send = (status, body) => { if (res.destroyed) return; res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      // What the real API refuses.
      const turns = q.messages || [];
      if (!turns.length || turns[0].role !== 'user' || turns.some((m, i) => i && m.role === turns[i - 1].role)) return send(400, { type: 'error', error: { type: 'invalid_request_error', message: 'roles must alternate' } });
      if (q.tool_choice && ['any', 'tool'].includes(q.tool_choice.type)) return send(400, { type: 'error', error: { type: 'invalid_request_error', message: 'forced tool_choice' } });
      let s;
      try { s = step(q); } catch (e) { console.error('stand-in:', e); s = `The stand-in failed: ${e.message}`; }
      if (s.status) return send(s.status, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
      const o = typeof s === 'string' ? { text: s } : Array.isArray(s) ? { tools: s, stop: 'tool_use' } : s;
      const content = [{ type: 'thinking', thinking: '', signature: 'stand-in' }, ...(o.text ? [{ type: 'text', text: o.text }] : []), ...(o.tools || []).map((t) => { id += 1; return { type: 'tool_use', id: `toolu_${id}`, name: t.name, input: t.input }; })];
      return send(200, { id: `msg_${id}`, type: 'message', role: 'assistant', model: q.model, content, stop_reason: o.stop || 'end_turn', stop_sequence: null, usage: { input_tokens: 1500, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } });
    });
  });
  await new Promise((ok) => { srv.listen(port, '127.0.0.1', ok); });
  me.close = () => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok); });
  return me;
}
module.exports = { standIn };
if (require.main === module) standIn(Number(process.argv[2]) || 4315).then((s) => { s.slow = Number(process.argv[3]) || 0; console.log(`stand-in on ${s.url}`); });
