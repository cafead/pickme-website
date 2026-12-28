'use strict';
/*
 * Claude for the owner's iPad app: one client, one monthly limit, one counter for every part (Ask Claude, new ideas, supplier
 * bills). Paid from the owner's Claude API credit (Dipendra, 28 Dec 2026). On only while ANTHROPIC_API_KEY is set on Railway;
 * the key never leaves the server and is never logged. OWNER_CLAUDE_MONTHLY_USD (default 60) is the most a month may cost.
 *
 *   const r = await x.claude.ask({ part: 'ask', model: 'opus', system, messages, tools, max_tokens, effort, schema })
 * gives the API's answer; throws an Error with a sentence for the owner in .message, and .code 'off' | 'limit' | 'busy'.
 * Tests put a stand-in class in app.locals.ownerClaudeStub, or its address in OWNER_CLAUDE_URL; they never use the network.
 */
const MODELS = { opus: 'claude-opus-5-6', sonnet: 'claude-sonnet-5-6', haiku: 'claude-haiku-5-5' };
const PRICES = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
const SEARCH_USD = 0.01; // one web search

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

  function cost(r, model) {
    const u = (r && r.usage) || {};
    const all = Array.isArray(u.iterations) && u.iterations.length ? u.iterations : [{ model: r && r.model, ...u }];
    let usd = 0;
    for (const q of all) {
      const p = PRICES[q.model] || PRICES[model];
      const read = (Number(q.input_tokens) || 0) + (Number(q.cache_creation_input_tokens) || 0) * 1.25 + (Number(q.cache_read_input_tokens) || 0) * 0.05;
      usd += (read * p[0] + (Number(q.output_tokens) || 0) * p[1]) / 1e6;
    }
    return usd + (Number(u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * SEARCH_USD;
  }
  async function ask({ part, model = 'opus', system, messages, tools, tool_choice, max_tokens = 8000, effort, schema, timeout = 120e3 }) {
    if (!key() || !sdk()) throw say('Claude is not switched on yet. It needs the key on the cafe\'s server.', 'off');
    if (now().usd >= limit()) throw say(`This month's Claude limit of $${limit()} is used up. It starts again on the 1st.`, 'limit');
    const id = MODELS[model] || MODELS.opus;
    const small = model === 'haiku'; // no server-side fallback and no effort there
    const out = { ...(effort && !small ? { effort } : {}), ...(schema ? { format: { type: 'json_schema', schema } } : {}) };
    let r;
    try {
      const client = new (sdk())({ apiKey: key(), timeout, maxRetries: 1, ...(process.env.OWNER_CLAUDE_URL ? { baseURL: process.env.OWNER_CLAUDE_URL } : {}) });
      r = await client.beta.messages.create({
        model: id, max_tokens, messages, ...(system ? { system } : {}), ...(tools ? { tools } : {}), ...(tool_choice ? { tool_choice } : {}),
        ...(Object.keys(out).length ? { output_config: out } : {}), ...(small ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      });
    } catch (e) {
      const s = Number(e && e.status);
      console.error(`Owner app, Claude (${part}):`, s || (e && e.name));
      if (s === 401 || s === 403 || (s === 400 && /credit|billing/i.test(String(e.message)))) throw say('Claude could not be reached: the key is not working or this month\'s credit is used up.', 'off');
      throw say('Claude is busy. Try again in a minute.', 'busy');
    }
    const c = cost(r, id);
    const u = now();
    await use.set({ month: u.month, usd: u.usd + c, asks: u.asks + 1, parts: { ...u.parts, [part]: (u.parts[part] || 0) + c } });
    return r;
  }
  const text = (r) => ((r && r.content) || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { ask, text, state, say, MODELS };
};
