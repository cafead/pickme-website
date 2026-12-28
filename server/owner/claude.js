'use strict';
/*
 * Claude for the owner's iPad app: one client, one monthly limit, one counter for every part (Ask Claude, new ideas, supplier
 * bills). Paid from the owner's Claude API credit (Dipendra, 28 Dec 2026). On only while ANTHROPIC_API_KEY is set on Railway;
 * the key never leaves the server and is never logged. OWNER_CLAUDE_MONTHLY_USD (default 60) is the most a month may cost.
 *
 * The limit holds also when many questions start together: each call sets aside the most it may cost before it begins and gives
 * back what it did not use; at most AT_ONCE run at a time, the others wait their turn. A call that was cut off without an answer
 * is counted at what was set aside, because it is paid for all the same.
 *
 *   const r = await x.claude.ask({ part: 'ask', model: 'opus', system, messages, tools, max_tokens, effort, schema })
 * gives the API's answer; throws an Error with a sentence for the owner in .message, and .code 'off' | 'limit' | 'busy'.
 * Tests put a stand-in class in app.locals.ownerClaudeStub, or its address in OWNER_CLAUDE_URL; they never use the network.
 */
const MODELS = { opus: 'claude-opus-5-6', sonnet: 'claude-sonnet-5-6', haiku: 'claude-haiku-5-5' };
const PRICES = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
const DEAREST = Object.values(PRICES).reduce((a, b) => (b[1] > a[1] ? b : a)); // for a model that is not in the list
const SEARCH_USD = 0.01; // one web search
const AT_ONCE = 3;
const WAIT = 90e3; // the longest a question waits for its turn

module.exports = function claude({ app, Store }) {
  const use = new Store('owner-claude-use.json', { month: '', usd: 0, parts: {}, asks: 0 });
  const month = () => new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 7);
  const now = () => { const u = use.get(); return u.month === month() ? u : { month: month(), usd: 0, parts: {}, asks: 0 }; };
  const limit = () => { const v = process.env.OWNER_CLAUDE_MONTHLY_USD; return v && Number(v) >= 0 ? Math.min(Number(v), 100) : 60; };
  const key = () => String(process.env.ANTHROPIC_API_KEY || '').trim();
  let Sdk;
  function sdk() {
    if (app.locals.ownerClaudeStub) return app.locals.ownerClaudeStub;
    if (Sdk === undefined) { try { const m = require('@anthropic-ai/sdk'); Sdk = m.default || m.Anthropic || m; } catch { Sdk = false; } }
    return Sdk;
  }
  const say = (text, code) => Object.assign(new Error(text), { code });
  const state = () => ({ on: Boolean(key() && sdk()), usd: Math.round(now().usd * 100) / 100, limit: limit(), parts: now().parts, asks: now().asks });

  function cost(r) {
    const u = (r && r.usage) || {};
    const all = Array.isArray(u.iterations) && u.iterations.length ? u.iterations : [{ model: r && r.model, ...u }];
    let usd = 0;
    for (const q of all) {
      const p = PRICES[q.model] || DEAREST;
      const read = (Number(q.input_tokens) || 0) + (Number(q.cache_creation_input_tokens) || 0) * 1.25 + (Number(q.cache_read_input_tokens) || 0) * 0.05;
      usd += (read * p[0] + (Number(q.output_tokens) || 0) * p[1]) / 1e6;
    }
    return usd + (Number(u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * SEARCH_USD;
  }
  // The most a call may cost: its words (about 3 letters a token), 1,600 tokens a photo, the longest answer, every search.
  function most({ id, system, messages, tools, max_tokens }) {
    let photos = 0;
    const letters = JSON.stringify([system, messages, tools], (k, v) => { if (k === 'source' && v && v.data) { photos += 1; return ''; } return v; }).length;
    const searches = (tools || []).reduce((n, t) => n + (Number(t.max_uses) || 0), 0);
    return ((letters / 3 + photos * 1600) * PRICES[id][0] + max_tokens * PRICES[id][1]) / 1e6 + searches * SEARCH_USD;
  }
  let held = 0; let running = 0;
  const line = []; // questions waiting for their turn
  const turn = () => { if (running < AT_ONCE) { running += 1; return Promise.resolve(); } return new Promise((ok, no) => { const w = { ok }; w.t = setTimeout(() => { line.splice(line.indexOf(w), 1); no(say('Claude has much to do right now. Try again in a minute.', 'busy')); }, WAIT); line.push(w); }); };
  const over = () => { const w = line.shift(); if (w) { clearTimeout(w.t); w.ok(); } else running -= 1; };
  function room() {
    if (now().usd >= limit()) throw say(`This month's Claude limit of $${limit()} is used up. It starts again on the 1st.`, 'limit');
    if (now().usd + held >= limit()) throw say(`This month's Claude limit of $${limit()} is nearly used up, and Claude is still working on something. Try again when that is done.`, 'busy');
  }
  const add = (part, c) => { const u = now(); return use.set({ month: u.month, usd: u.usd + c, asks: u.asks + 1, parts: { ...u.parts, [part]: (u.parts[part] || 0) + c } }); };
  const again = (s) => s === 408 || s === 409 || s === 429 || s >= 500; // refused before any work was done, so not paid
  const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

  async function ask(q) {
    if (!key() || !sdk()) throw say('Claude is not switched on yet.', 'off');
    room();
    await turn();
    try { room(); return await one(q); } finally { over(); }
  }
  async function one({ part, model = 'opus', system, messages, tools, tool_choice, max_tokens = 8000, effort, schema, timeout = 120e3 }) {
    const id = MODELS[model] || MODELS.opus;
    const small = model === 'haiku'; // no server-side fallback and no effort there
    const out = { ...(effort && !small ? { effort } : {}), ...(schema ? { format: { type: 'json_schema', schema } } : {}) };
    const aside = most({ id, system, messages, tools, max_tokens });
    const begun = Date.now();
    held += aside;
    let r;
    try {
      const client = new (sdk())({ apiKey: key(), timeout, maxRetries: 0, ...(process.env.OWNER_CLAUDE_URL ? { baseURL: process.env.OWNER_CLAUDE_URL } : {}) });
      const send = () => client.beta.messages.create({
        model: id, max_tokens, messages, ...(system ? { system } : {}), ...(tools ? { tools } : {}), ...(tool_choice ? { tool_choice } : {}),
        ...(Object.keys(out).length ? { output_config: out } : {}), ...(small ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      });
      try { r = await send(); } catch (e) { if (!again(Number(e && e.status))) throw e; await pause(1500); r = await send(); }
      await add(part, cost(r));
      return r;
    } catch (e) {
      const s = Number(e && e.status);
      if (!s && Date.now() - begun > 5000) await add(part, aside); // cut off while Claude was working
      console.error(`Owner app, Claude (${part}):`, s || (e && e.name));
      if (s === 401 || s === 403 || (s === 400 && /credit|billing/i.test(String(e.message)))) throw say('Claude could not be reached: the key is not working or this month\'s credit is used up.', 'off');
      throw say(s ? 'Claude is busy. Try again in a minute.' : 'Claude did not answer in time. Try again in a minute.', 'busy');
    } finally { held -= aside; }
  }
  const text = (r) => ((r && r.content) || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { ask, text, state, say, MODELS };
};
