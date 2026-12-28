// Pictures of the iPad app in a browser: signs in once, opens the parts asked for, saves PNGs and reports errors.
//   node tests/ipad/look.js <out folder> <part[/page[?json]]>... [--dark] [--scale=2] [--size=1180x820] [--full] [--url=http://localhost:4000] [--do=<js file: module.exports = async (page, shot) => {}>]
const fs = require('fs');
const { chromium } = require('playwright');

const args = process.argv.slice(2); const opt = {}; const rest = [];
args.forEach((a) => { const m = a.match(/^--(\w+)(?:=(.*))?$/); if (m) opt[m[1]] = m[2] === undefined ? true : m[2]; else rest.push(a); });
const [out, ...parts] = rest; const [w, h] = String(opt.size || '1180x820').split('x').map(Number); const url = opt.url || 'http://localhost:4000';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: opt.dark ? 'dark' : 'light', hasTouch: true, deviceScaleFactor: Number(opt.scale) || 1 });
  const p = await c.newPage(); const bad = [];
  p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => bad.push(`PAGE ${String(e.stack).slice(0, 600)}`));
  p.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(url, '')}`); });
  const tag = `${opt.dark ? 'dark' : 'light'}-${w}`;
  const shot = (name) => p.screenshot({ path: `${out}/${name}-${tag}.png` });
  await p.goto(url); await p.getByTestId('login-pw').waitFor({ timeout: 15000 }).catch(() => bad.push('no sign-in screen'));
  if (parts.includes('signin')) await shot('signin');
  await p.getByTestId('login-pw').fill('test-pass-123').catch(() => {}); await p.getByTestId('login-go').click({ timeout: 4000 }).catch(() => {});
  await p.waitForFunction(() => window.PM_GO, null, { timeout: 15000 }).catch(() => bad.push('the app did not open after signing in'));
  await p.waitForTimeout(2200);
  for (const x of parts.filter((q) => q !== 'signin')) {
    const [, id, page, json] = x.match(/^([\w-]+)(?:\/([\w-]+))?(?:\?(.*))?$/);
    await p.evaluate(([i, g, j]) => window.PM_GO(i, g, j ? JSON.parse(j) : undefined), [id, page || 'main', json]); await p.waitForTimeout(1600);
    await shot(x.replace(/[^\w-]+/g, '_'));
    if (opt.full) { const n = await p.evaluate(() => { const v = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientWidth > 500 && e.offsetParent); window.PM_S = v[v.length - 1]; return window.PM_S ? Math.ceil(window.PM_S.scrollHeight / window.PM_S.clientHeight) : 1; }); for (let i = 1; i < Math.min(n, 8); i += 1) { await p.evaluate((k) => { window.PM_S.scrollTop = k * (window.PM_S.clientHeight - 60); }, i); await p.waitForTimeout(500); await shot(`${x.replace(/[^\w-]+/g, '_')}-${i}`); } }
  }
  if (opt.do) await require(require('path').resolve(opt.do))(p, shot); // eslint-disable-line global-require
  console.log(bad.length ? [...new Set(bad)].join('\n') : 'no errors'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
