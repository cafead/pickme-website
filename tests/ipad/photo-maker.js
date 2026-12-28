// Checks server/owner/photo-maker.js with stand-ins for Cloudflare and Claude (no real picture is made, nothing costs anything):
//   node tests/ipad/photo-maker.js [port, 3298]
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { fake, start, until, ok, done } = require('./own-cafe');
const P = '/api/admin/photo-maker';
const port = Number(process.argv[2]) || 3298;

(async () => {
  const asked = []; let mode = 'ok'; let busyOnce = false;
  const picture = (await sharp({ create: { width: 912, height: 1136, channels: 3, background: '#a87d3a' } }).png().toBuffer()).toString('base64');
  const cloud = await fake((req, body) => {
    const b = body.toString('latin1'); const field = (n) => (Buffer.from((b.match(new RegExp(`name="${n}"\\r\\n\\r\\n([^]*?)\\r\\n--`)) || [])[1] || '', 'latin1').toString('utf8'));
    asked.push({ url: req.url, auth: req.headers.authorization, type: req.headers['content-type'], prompt: field('prompt'), w: field('width'), h: field('height'), seed: field('seed'), start: /name="input_image_0"/.test(b) });
    if (busyOnce) { busyOnce = false; return { status: 429, json: { success: false, errors: [{ code: 3040, message: 'Capacity' }] } }; }
    if (mode === 'spent') return { status: 429, json: { success: false, errors: [{ code: 3036, message: 'daily' }] } };
    if (mode === 'key') return { status: 401, json: { success: false, errors: [{ code: 10000, message: 'Authentication error' }] } };
    return { json: { success: true, result: { image: picture } } };
  });
  const said = [];
  const claude = await fake((req, body) => { const b = JSON.parse(body); said.push(b); return { json: { id: 'm', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', content: [{ type: 'text', text: 'A tall glass of iced coffee on a wooden table \u2014 morning light.' }], usage: { input_tokens: 300, output_tokens: 60 } } }; });

  const off = await start({ port });
  const s0 = (await off.call('GET', P)).d;
  ok('not switched on yet: says so', s0.on === false && Array.isArray(s0.rows));
  ok('making is refused while off', (await off.call('POST', `${P}/make`, { words: 'coffee' })).d.code === 'off');
  const token = off.call.token; off.call.token = '';
  ok('no login, no pictures', (await off.call('GET', P)).s === 401 && (await off.call('GET', `${P}/file/aaaaaaaaaaaaaaaa.jpg`)).s === 401);
  off.call.token = token; await off.stop();

  const env = { CLOUDFLARE_AI_ACCOUNT: 'acc', CLOUDFLARE_AI_TOKEN: 'secret-token', CLOUDFLARE_AI_URL: cloud, ANTHROPIC_API_KEY: 'fake', OWNER_CLAUDE_URL: claude, PHOTO_WAIT_MS: '50' };
  const cafe = await start({ port, env, dir: off.dir });
  const { call } = cafe;
  const list = async () => (await call('GET', P)).d;
  const make = async (b) => { const r = await call('POST', `${P}/make`, b); if (r.s !== 200) return r; const id = r.d.job.id; return until(async () => { const j = (await list()).jobs.find((q) => q.id === id); return j && j.ended && j; }); };

  let l = await list();
  ok('switched on, with the free count', l.on && l.left.quick === 90 && l.left.fine === 6);
  ok('the token never leaves the server', !JSON.stringify(l).includes('secret-token'));
  const body = { id: 'job-12345678', words: 'Chocolate cake with cherries', choices: { what: 'cake', style: 'dark', background: 'wood', season: 'tihar', shape: 'post' }, many: 2 };
  const [a, b] = await Promise.all([call('POST', `${P}/make`, body), call('POST', `${P}/make`, body)]);
  ok('a second tap makes no second job', a.d.job.id === b.d.job.id);
  await until(async () => ((await list()).jobs[0] || {}).ended);
  l = await list();
  ok('two pictures made and kept', l.rows.length === 2 && l.jobs[0].done === 2 && asked.length === 2);
  ok('asked Cloudflare the right way', asked[0].url.endsWith('/accounts/acc/ai/run/@cf/black-forest-labs/flux-2-klein-4b') && asked[0].auth === 'Bearer secret-token' && /^multipart\/form-data/.test(asked[0].type) && asked[0].w === '912' && asked[0].h === '1136' && asked[0].seed !== asked[1].seed);
  ok('the words carry the choices and the safety line', /cherries/.test(asked[0].prompt) && /marigold/.test(asked[0].prompt) && /wooden/.test(asked[0].prompt) && /No logos/.test(asked[0].prompt) && /No real or famous person/.test(asked[0].prompt));
  ok('counted for today', l.left.quick === 88);
  const pic = await call('GET', l.rows[0].url); const small = await call('GET', l.rows[0].small);
  const m = await sharp(small.d).metadata();
  ok('the picture and its small copy open with the login', pic.type === 'image/jpeg' && pic.d.length > 500 && m.format === 'webp' && m.width === 480);
  ok('not through a path that climbs', (await call('GET', `${P}/file/..%2Fcontent.json`)).s === 404);

  ok('nothing to make is refused', (await call('POST', `${P}/make`, { words: '', choices: {} })).s === 400);
  const n = asked.length;
  ok('another brand is refused', /another company/.test((await call('POST', `${P}/make`, { words: 'latte in a Starbucks cup' })).d.error));
  ok('a real person is refused', /real people/.test((await call('POST', `${P}/make`, { words: 'Messi drinking tea' })).d.error) && asked.length === n);
  busyOnce = true;
  ok('a busy service is asked once more', (await make({ words: 'momo plate' })).done === 1);
  said.length = 0; await make({ words: 'चिसो कफी' });
  ok('Nepali words are put into English first', said.length === 1 && said[0].model.startsWith('claude-haiku') && /iced coffee/.test(asked.at(-1).prompt) && !/[\u0900-\u097F]/.test(asked.at(-1).prompt));
  l = await list(); ok('her own words are kept with the picture', l.rows[0].words === 'चिसो कफी' && /iced coffee/.test(l.rows[0].text));
  const w = await call('POST', `${P}/words`, { words: 'cold coffee', choices: { what: 'cold' } });
  ok('better words, without a long dash', /iced coffee/.test(w.d.text) && !/\u2014/.test(w.d.text));

  const photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#335533' } }).jpeg().toBuffer();
  const st = await call('POST', `${P}/start`, photo, { 'Content-Type': 'image/jpeg' });
  const refSize = await sharp(path.join(cafe.dir, 'photo-maker', st.d.start)).metadata();
  ok('her photo is made small enough to send', refSize.width < 512 && refSize.height < 512);
  ok('not a photo is refused', (await call('POST', `${P}/start`, Buffer.from('hello'), { 'Content-Type': 'image/jpeg' })).s === 400);
  await make({ words: 'put it on marble', start: st.d.start });
  ok('her photo goes along', asked.at(-1).start && /image 0/.test(asked.at(-1).prompt));
  l = await list();
  await make({ words: 'more light', change: l.rows.at(-1).id });
  ok('a made picture can be changed', asked.at(-1).start && (await list()).rows[0].start);
  ok('the list says enough to make it again', l.rows[0].start === st.d.start && l.rows[0].words === 'put it on marble' && (await call('GET', l.rows[0].startUrl)).type === 'image/jpeg');

  const use = await call('POST', `${P}/pictures/${l.rows[0].id}/use`, { for: 'menu' }); const use2 = await call('POST', `${P}/pictures/${l.rows[0].id}/use`, { for: 'studio' });
  ok('used on the website once, not twice', /^\/uploads\/[a-f0-9]{20}\.jpg$/.test(use.d.url) && use2.d.url === use.d.url && (await call('GET', use.d.url)).type === 'image/jpeg');
  const gone = l.rows[0]; await call('DELETE', `${P}/pictures/${gone.id}`);
  ok('deleted, the used copy stays', (await call('GET', gone.url)).s === 404 && (await call('GET', use.d.url)).s === 200 && !(await list()).rows.some((r) => r.id === gone.id));

  mode = 'key';
  const j1 = await make({ words: 'tea', many: 3 }); const before = (await list()).left.quick;
  ok('a wrong key is told once and costs nothing', j1.failed === 3 && /key/.test(j1.error) && before === (await list()).left.quick);
  mode = 'ok';
  ok('four of the finest are made', (await call('POST', `${P}/make`, { words: 'tea', quality: 'fine', many: 4 })).s === 200);
  await until(async () => (await list()).jobs.every((j) => j.ended));
  const f = await call('POST', `${P}/make`, { words: 'tea', quality: 'fine', many: 4 });
  ok('the daily count stops before Cloudflare would charge', f.s === 409 && f.d.code === 'spent');
  mode = 'spent';
  const j2 = await make({ words: 'tea', many: 2 }); l = await list();
  ok('when the service says the day is used up, it is', /used up/.test(j2.error) && l.left.quick === 0 && l.left.fine === 0);
  ok('and nothing more is asked', (await call('POST', `${P}/make`, { words: 'tea' })).d.code === 'spent');
  const file = path.join(cafe.dir, 'photo-maker.json');
  await cafe.stop();
  const d = JSON.parse(fs.readFileSync(file)); d.day = '2020-01-01'; while (d.rows.length < 300) d.rows.push({ ...d.rows[0], id: `f${d.rows.length}`.padEnd(16, '0'), file: 'ffffffffffffffff.jpg', small: '' });
  fs.writeFileSync(file, JSON.stringify(d)); mode = 'ok';
  const next = await start({ port, env, dir: off.dir });
  ok('a new day starts with a full count', (await next.call('GET', P)).d.left.quick === 90);
  await next.call('POST', `${P}/make`, { words: 'tea', many: 2 });
  await until(async () => (await next.call('GET', P)).d.jobs.every((j) => j.ended));
  ok('the newest 300 are kept', (await next.call('GET', P)).d.rows.length === 300);
  ok('no key in the log', !/secret-token/.test(fs.readFileSync(path.join(off.dir, 'log.txt'), 'utf8')));
  await next.stop(); next.end(); done();
})().catch((e) => { console.error(e); process.exit(1); });
