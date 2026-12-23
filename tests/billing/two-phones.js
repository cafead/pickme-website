// Two staff phones on the same table (23 Dec 2026): the billing page is opened twice, as two phones would, on a test
// server this script starts itself with an empty data folder. It never touches the live site.
//   node tests/billing/two-phones.js        (needs Playwright with Chromium; PORT and SHOTS are optional)
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const PORT = Number(process.env.PORT) || 3177;
const BASE = `http://localhost:${PORT}`;
const PW = 'test-pass-123';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-two-'));
const shots = process.env.SHOTS || '';
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed += 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  await ctx.request.post(`${BASE}/api/auth/login`, { data: { username: name, password: 'pass1234' } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => check(false, `${name}: page error ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const p = { page, name };
  p.table = async (n) => { await page.evaluate((t) => window.PM_GO(`new=table:${t}`), n); await page.waitForSelector('#pages [data-add]', { state: 'attached' }); await wait(400); };
  p.add = async (item) => {
    // an open table shows its bill first: back to the menu
    if (await page.evaluate(() => document.body.classList.contains('cart-open'))) { await page.locator('[data-do="close-cart"]:visible').first().click(); await wait(200); }
    await page.fill('#q', item); await wait(300);
    await page.locator('#pages [data-add]').last().click(); await page.fill('#q', ''); await wait(200);
  };
  p.cart = async () => { if (!(await page.evaluate(() => document.body.classList.contains('cart-open')))) await page.click('#dock'); await wait(200); };
  p.tap = async (what) => { await page.locator(`[data-do="${what}"]:visible`).first().click(); await wait(700); };
  p.save = async () => { await p.cart(); await p.tap('save-order'); };
  p.sheet = async () => page.evaluate(() => { const s = document.getElementById('sheet'); return s && !s.hidden ? s.innerText : ''; });
  p.answer = async (text) => { await page.locator('#sheet button:visible', { hasText: text }).first().click(); await wait(900); };
  p.shot = async (as) => { if (shots) await page.screenshot({ path: path.join(shots, `${as}.png`) }); };
  p.payCash = async () => {
    await p.cart(); await p.tap('pay');
    await page.locator('#sheet button:visible', { hasText: 'Cash' }).first().click(); await wait(300);
    await page.locator('[data-do="pay-noprint"]:visible, [data-do="pay-done"]:visible').first().click(); await wait(1200);
  };
  await page.goto(`${BASE}/bill`);
  await page.waitForFunction(() => window.PM_GO && document.querySelector('[data-do="pick-order"]'));
  return p;
}

async function run() {
  const boss = async (method, url, body) => {
    const r = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Cookie: boss.cookie || '' }, body: body ? JSON.stringify(body) : undefined });
    if (!boss.cookie) boss.cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    return r.json();
  };
  await boss('POST', '/api/auth/login', { password: PW });
  for (const u of ['anita', 'bikash']) await boss('POST', '/api/admin/staff', { name: u, username: u, password: 'pass1234' });
  const content = await boss('GET', '/api/content');
  const items = content.menu.categories.flatMap((g) => g.items || []).filter((i) => (i.prices || []).some((x) => x.price > 0));
  const [one, two, three] = items.filter((i, n) => items.filter((v) => v.name.toLowerCase().includes(i.name.toLowerCase())).length === 1 && n < 60).map((i) => i.name);
  const tabs = () => boss('GET', '/api/desk/tabs');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
  const bills = async () => (await boss('GET', `/api/desk/bills?date=${day}`)).bills.filter((b) => !b.cancelled);
  const names = (t) => t.lines.map((l) => `${l.qty}x${l.name}`).sort().join(' + ');

  const browser = await chromium.launch();
  try {
    const a = await phone(browser, 'anita');
    const b = await phone(browser, 'bikash');

    console.log('\n1. Both phones add to the same open table');
    await a.table(1); await a.add(one); await a.save();
    await b.table(1); await b.add(two);
    await a.table(1); await a.add(three); await a.save();
    await b.save();
    let t = (await tabs()).filter((v) => v.table === 1);
    check(t.length === 1 && [one, two, three].every((n) => names(t[0]).includes(n)), `one order with all three items: ${t.map(names).join(' | ')}`);
    await b.shot('1-joined');

    console.log('\n2. One phone takes the payment, the other still shows the table');
    await a.table(1);
    await b.table(1);
    await a.payCash(); await a.shot('2-paid');
    let list = await bills();
    check(list.length === 1, `one bill after the payment (${list.length})`);
    await b.cart(); await b.tap('pay');
    check(!/Cash/.test(await b.sheet()), 'the second phone is not asked for the money again');
    list = await bills();
    check(list.length === 1, `still one bill after the second phone tried to take payment (${list.length})`);
    check((await tabs()).filter((v) => v.table === 1).length === 0, 'the paid table is free, not back on the list');
    await b.shot('2-second-phone');

    console.log('\n3. Items added on a phone after the other phone closed the table');
    await a.page.evaluate(() => window.PM_GO('orders')); await b.page.reload(); await b.page.waitForFunction(() => window.PM_GO && document.querySelector('[data-do="pick-order"]'));
    await a.table(2); await a.add(one); await a.save();
    await b.table(2); await b.add(two);
    await a.table(2); await a.payCash();
    await b.save();
    const said = await b.sheet(); await b.shot('3-asked');
    check(/not saved|paid|closed/i.test(said), `staff are told what happened: ${said.replace(/\s+/g, ' ').slice(0, 140)}`);
    await b.answer('Make a new order');
    t = (await tabs()).filter((v) => v.table === 2);
    check(t.length === 1 && names(t[0]) === `1x${two}`, `only the added item is on the new order: ${t.map(names).join(' | ')}`);

    console.log('\n4. The second phone can always go on with another table');
    await b.table(3); await b.add(three); await b.save();
    check((await tabs()).some((v) => v.table === 3), 'table 3 is saved');
  } catch (e) {
    if (shots) for (const [n, c] of browser.contexts().entries()) await c.pages()[0].screenshot({ path: path.join(shots, `failed-${n}.png`) });
    throw e;
  } finally { await browser.close(); }
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '../../server/server.js')], { env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: PW, PORT: String(PORT), ROUTES: 'off', LAUNCH_AT: '2026-01-01T00:00:00Z' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* starting */ } await wait(250); }
    await run();
  } catch (e) { check(false, e.stack); } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
