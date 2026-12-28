// Checks server/owner/ideas.js with a stand-in for Claude (nothing is really asked, nothing costs anything):
//   node tests/ipad/ideas.js [port, 3299]
const fs = require('fs');
const path = require('path');
const { fake, start, until, ok, done } = require('./own-cafe');
const P = '/api/admin/ideas';
const port = Number(process.argv[2]) || 3299;
const idea = (more) => ({ kind: 'drink', title: 'Salted jaggery latte', line: 'A latte with chaku.', why: 'Seen in many cafes \u2014 this winter.', steps: ['Melt chaku', 'Pour'], buy: ['Chaku'], cost_from: 90, cost_to: 60, cost_for: 'one cup', effort: 'easy', festival_date: '', near: 'espresso', sources: ['https://www.example.com/jaggery/', 'https://made-up.example/none'], search: 'jaggery latte', ...more });
const reply = (b, content, more = {}) => ({ json: { id: 'm', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', content, usage: { input_tokens: 100000, output_tokens: 5000, server_tool_use: { web_search_requests: 3 } }, ...more } });
const results = { type: 'web_search_tool_result', tool_use_id: 's1', content: [{ type: 'web_search_result', url: 'https://example.com/jaggery', title: 'Jaggery drinks', encrypted_content: 'x' }] };

(async () => {
  const said = []; let mode = 'pause';
  const claude = await fake(async (req, body) => {
    const b = JSON.parse(body); said.push(b);
    if (mode === 'pause') { mode = 'ok'; return reply(b, [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q' } }, results], { stop_reason: 'pause_turn' }); }
    if (mode === 'refusal') return reply(b, [], { stop_reason: 'refusal' });
    if (mode === 'slow') await new Promise((r) => { setTimeout(r, 600); });
    return reply(b, [{ type: 'text', text: 'Searching now.' }, results, { type: 'text', text: JSON.stringify({ ideas: [idea(), idea({ kind: 'festival', title: 'Maghe Sankranti plate', festival_date: '2027-01-15', near: 'no such dish' }), idea({ kind: 'design', title: 'Own thought', sources: ['https://made-up.example/none'], festival_date: '2027-01-15' }), idea({ title: '', steps: [] })] }) }]);
  });
  const off = await start({ port });
  let d = (await off.call('GET', P)).d;
  ok('Claude off: an empty, calm page', d.on === false && !d.rows.length && !d.making);
  await off.call('POST', `${P}/open`, {});
  ok('nothing starts by itself while off', !(await off.call('GET', P)).d.making && (await off.call('POST', `${P}/fresh`, {})).d.code === 'off');
  await off.stop();

  const env = { ANTHROPIC_API_KEY: 'fake', OWNER_CLAUDE_URL: claude };
  const cafe = await start({ port, env, dir: off.dir }); const { call } = cafe;
  const get = async () => (await call('GET', P)).d;
  const idle = () => until(async () => { const q = await get(); return !q.making && q; });
  ok('only for owners', (await fetch(cafe.base + P)).status === 401);
  ok('reading alone never starts a set', !(await get()).making && said.length === 0);
  await call('POST', `${P}/open`, {});
  ok('nothing is paid for before she switches the weekly ideas on', (await get()).weekly === false && !(await get()).making && said.length === 0);
  await call('POST', `${P}/weekly`, { on: true }); await call('POST', `${P}/open`, {});
  d = await idle();
  ok('opening the page makes the first set', d.rows.length === 3 && d.sets.length === 1);
  ok('a paused answer is carried on', said.length === 2 && said[1].messages.at(-1).role === 'assistant');
  ok('asked with the menu, the day and the web search', /Espresso/.test(said[0].messages[0].content) && /Today is 20\d\d-/.test(said[0].messages[0].content) && said[0].tools[0].name === 'web_search' && said[0].model === 'claude-opus-5-6');
  const [a, f, own] = d.rows;
  ok('only links that were really found', a.sources.length === 1 && a.sources[0].url === 'https://example.com/jaggery' && a.sources[0].title === 'Jaggery drinks' && own.sources.length === 0);
  ok('a festival date only with a source', f.date === '2027-01-15' && own.date === '');
  ok('the menu item must exist', a.near === 'Espresso' && f.near === '');
  ok('costs in order, no long dash', a.cost[0] === 60 && a.cost[1] === 90 && !/\u2014/.test(a.why));
  ok('what it cost is shown', d.sets[0].usd > 0.9 && d.sets[0].usd < 1.2 && Math.abs(d.credit.usd - d.sets[0].usd) < 0.02);
  await call('POST', `${P}/open`, {}); ok('not again in the same week', !(await get()).making && said.length === 2);

  await call('POST', `${P}/mark`, { idea: a.id, key: 'heart', on: true, tap: 2000 }); await call('POST', `${P}/mark`, { idea: a.id, key: 'heart', on: false, tap: 1000 });
  ok('loved, and an older tap does not undo it', (await get()).rows[0].heart);
  await call('POST', `${P}/mark`, { idea: f.id, key: 'tried', on: true }); await call('POST', `${P}/mark`, { idea: own.id, key: 'hidden', on: true });
  ok('a mark that does not exist is refused', (await call('POST', `${P}/mark`, { idea: a.id, key: 'taps', on: true })).s === 400 && (await call('POST', `${P}/mark`, { idea: 'zzz', key: 'heart', on: true })).s === 404);
  const mine = { id: 'own-12345678', title: 'Pink cup wall', link: 'https://www.instagram.com/p/abc/', photo: '/uploads/aaaaaaaaaaaaaaaaaaaa.jpg' };
  await call('POST', `${P}/own`, mine); await call('POST', `${P}/own`, { ...mine, title: 'Pink cup wall 2' });
  d = await get(); ok('her own idea, sent twice, is one', d.own.length === 1 && d.own[0].title === 'Pink cup wall 2' && d.own[0].link === mine.link);
  await call('POST', `${P}/own`, { ...mine, id: 'own-22345678', link: 'javascript:alert(1)', photo: 'http://evil.example/x.jpg' });
  d = await get(); ok('odd links and photos are left out', d.own[0].link === '' && d.own[0].photo === '');
  ok('an empty idea is refused', (await call('POST', `${P}/own`, { id: 'own-32345678' })).s === 400);
  await call('POST', `${P}/mark`, { idea: 'own-12345678', key: 'tried', on: true }); ok('her own can be marked too', (await get()).own.find((r) => r.id === 'own-12345678').tried);
  await call('DELETE', `${P}/own/own-22345678`); ok('and deleted', (await get()).own.length === 1);

  mode = 'slow'; const n = said.length;
  await Promise.all([call('POST', `${P}/fresh`, {}), call('POST', `${P}/fresh`, {})]); d = await idle();
  ok('two presses make one set', said.length === n + 1 && d.sets.length === 2 && d.rows.length === 6);
  ok('Claude hears what she loved and did not like', /loved: Salted jaggery latte/.test(said.at(-1).messages[0].content) && /not for her: Own thought/.test(said.at(-1).messages[0].content));
  mode = 'refusal'; await call('POST', `${P}/fresh`, {}); d = await idle();
  ok('a set that fails says so and keeps the others', /Try again/.test(d.error) && d.sets.length === 2);
  await call('POST', `${P}/weekly`, { on: false }); ok('the weekly set can be switched off', (await get()).weekly === false);
  const zip = await call('GET', '/api/admin/backup?full=1');
  ok('in the full backup', zip.s === 200 && zip.d.includes('ideas.json'));

  const file = path.join(cafe.dir, 'ideas.json'); await cafe.stop();
  const old = JSON.parse(fs.readFileSync(file)); old.sets.forEach((s) => { s.at = '2026-01-01T00:00:00Z'; });
  const again = async (change) => { const v = { ...old, ...change }; fs.writeFileSync(file, JSON.stringify(v)); const c = await start({ port, env, dir: off.dir }); const m = said.length; await c.call('POST', `${P}/open`, {}); await until(async () => !(await c.call('GET', P)).d.making); await c.stop(); return said.length > m; };
  mode = 'ok';
  ok('a week later, switched off: nothing', !(await again({ weekly: false, failedAt: '' })));
  ok('a week later, just failed: it waits', !(await again({ weekly: true, failedAt: new Date().toISOString() })));
  ok('a week later: a new set', await again({ weekly: true, failedAt: '' }));
  cafe.end(); done();
})().catch((e) => { console.error(e); process.exit(1); });
