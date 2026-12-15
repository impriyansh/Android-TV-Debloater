// Opens the built site in a real browser at several screen sizes, clicks
// through the demo TV, and checks that nothing overlaps or spills off the side.
// Screenshots go into e2e/screens/. Run "npm run build" first.
//
//   node e2e/check-ui.mjs

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { mkdirSync } from 'node:fs';

// Playwright may be installed globally rather than in this folder, so we load
// it the old way, which also looks in the global folders.
const { chromium } = createRequire(import.meta.url)('playwright');

const DIST = new URL('../dist/', import.meta.url).pathname;
const OUT = new URL('./screens/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = resolve(join(DIST, path.endsWith('/') ? path + 'index.html' : path));
  // Never hand out files from outside dist/.
  if (!file.startsWith(resolve(DIST) + sep)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://localhost:${server.address().port}/`;

const SIZES = [
  ['desktop', 1440, 900],
  ['laptop', 1024, 768],
  ['tablet', 768, 1024],
  ['phone', 390, 844],
  ['small-phone', 360, 740],
];

// Finds things on screen that sit on top of each other, or poke out sideways.
async function layoutProblems(page) {
  return page.evaluate(() => {
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) {
      problems.push(`page is wider than the screen (${document.documentElement.scrollWidth} > ${innerWidth})`);
    }
    // When a pop up is open, only the pop up is in front, so only check inside it.
    const root = document.querySelector('dialog[open]') || document;
    // The part of an element you can actually see, after any scrolling box
    // around it cuts it off. Returns null if none of it shows.
    const visibleRect = (el) => {
      let { left, top, right, bottom } = el.getBoundingClientRect();
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (/(auto|scroll|hidden)/.test(o.overflow + o.overflowX + o.overflowY)) {
          const r = p.getBoundingClientRect();
          left = Math.max(left, r.left); top = Math.max(top, r.top);
          right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom);
        }
      }
      return right - left > 1 && bottom - top > 1 ? { left, top, right, bottom } : null;
    };
    const els = [...root.querySelectorAll('button, a, input, .badge, .pill, h1, h2, h3, .pkg, .note-text, .stat b, .stat span, .device-meta, .locked, label, code')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && visibleRect(el) && s.visibility !== 'hidden' && !el.closest('[hidden]') && !(el.closest('details:not([open])') && !el.closest('summary')) && !el.closest('.toasts') && !el.closest('.bulk') && !el.closest('dialog:not([open])');
      });
    for (const el of els) {
      const r = visibleRect(el);
      if (r.right > innerWidth + 1 || r.left < -1) problems.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 30)}" pokes off the side`);
    }
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i], b = els[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = visibleRect(a), rb = visibleRect(b);
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 2 && h > 2) problems.push(`${a.tagName}.${a.className} "${a.textContent.trim().slice(0, 25)}" overlaps "${b.textContent.trim().slice(0, 25)}"`);
      }
    }
    return problems;
  });
}

const browser = await chromium.launch();
let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL', msg); };
const check = async (page, label) => {
  const problems = await layoutProblems(page);
  problems.slice(0, 10).forEach((p) => fail(`${label}: ${p}`));
};

for (const [name, width, height] of SIZES) {
  console.log(`\n${name} ${width}x${height}`);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: name === 'desktop' || name === 'phone' ? 2 : 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  // Home screen, each connect tab
  await page.goto(base);
  await page.waitForSelector('.connect-card');
  await check(page, 'home');
  await page.screenshot({ path: `${OUT}${name}-home.png` });
  await page.screenshot({ path: `${OUT}${name}-home-full.png`, fullPage: true });
  await page.click('[data-tab="wifi"]');
  await page.fill('#tv-ip', '192.168.1.77');
  if (!(await page.textContent('#bridge-cmd')).includes('192.168.1.77')) fail('bridge command did not update with the IP');
  await check(page, 'home wifi tab');
  await page.locator('.connect-card').screenshot({ path: `${OUT}${name}-wifi-tab.png` });

  // Bridge file must be served next to the page
  const bridge = await page.request.get(base + 'tv-bridge.mjs');
  if (!bridge.ok()) fail('tv-bridge.mjs is not served');

  // Demo TV
  await page.click('[data-tab="demo"]');
  await page.click('[data-connect="demo"]');
  await page.waitForSelector('.device-name');
  await check(page, 'dashboard');
  await page.screenshot({ path: `${OUT}${name}-dashboard.png` });

  // Turn one app off from its row, then undo from the toast
  const row = page.locator('.row', { hasText: 'com.google.android.play.games' });
  await row.locator('[data-do="disable"]').click();
  await page.waitForSelector('.toast-ok >> text=Turned off Google Play Games');
  if (!(await page.locator('.row', { hasText: 'com.google.android.play.games' }).locator('.st-disabled').count())) fail('Play Games did not show as Off');
  await page.click('.toast-ok button:has-text("Undo")');
  await page.waitForSelector('.toast-ok >> text=Put back 1 app');
  if (!(await page.locator('.row', { hasText: 'com.google.android.play.games' }).locator('.st-active').count())) fail('Undo did not turn Play Games back on');

  // The demo TV starts with a couple of safe apps already off. Remember how many.
  await page.click('[data-level="safe"]');
  const offAtStart = await page.locator('.row.is-off').count();
  await page.click('[data-level="suggested"]');

  // Select every safe app and turn them off together
  await page.click('[data-act="pick-safe"]');
  await page.waitForSelector('#bulk:not([hidden])');
  await check(page, 'bulk bar');
  await page.screenshot({ path: `${OUT}${name}-selected.png` });
  await page.click('[data-bulk="disable"]');
  await page.waitForSelector('dialog[open]');
  await page.screenshot({ path: `${OUT}${name}-confirm.png` });
  await page.click('dialog button[value="yes"]');
  await page.waitForSelector('.toast-ok >> text=/Turned off \\d+ apps/');
  const safeOn = await page.evaluate(() => document.querySelectorAll('.row .lv-safe').length);
  if (safeOn !== 0) fail(`after turning off all safe apps, ${safeOn} safe apps still show under "On"`);

  // Keep apps are locked
  await page.click('[data-level="keep"]');
  await page.click('[data-show="all"]');
  if (await page.locator('.row [data-do]').count()) fail('a Keep app has action buttons');
  await check(page, 'keep filter');

  // History and undo everything
  await page.click('[data-act="history"]');
  await page.waitForSelector('dialog[open] .history');
  await check(page, 'history');
  await page.screenshot({ path: `${OUT}${name}-history.png` });
  await page.click('dialog summary');
  if (!(await page.textContent('#script-text')).includes('adb shell pm disable-user --user 0')) fail('the adb script is missing');
  await check(page, 'history script');
  await page.screenshot({ path: `${OUT}${name}-script.png` });
  await page.click('[data-undo-all]');
  await page.waitForSelector('.toast-ok >> text=/Put back \\d+ apps/');
  await page.click('[data-level="safe"]');
  const off = await page.locator('.row.is-off').count();
  if (off !== offAtStart) fail(`after Undo everything, ${off} safe apps are off, but ${offAtStart} were off at the start`);

  // Remove asks first, and can be brought back
  await page.click('[data-level="all"]');
  await page.fill('#q', 'netflix');
  await page.locator('.row', { hasText: 'com.netflix.ninja' }).locator('[data-do="remove"]').click();
  await page.click('dialog button[value="yes"]');
  await page.waitForSelector('.toast-ok >> text=Removed Netflix');
  await page.locator('.row', { hasText: 'com.netflix.ninja' }).locator('[data-do="restore"]').click();
  await page.waitForSelector('.toast-ok >> text=Brought back Netflix');
  await check(page, 'search');

  // The toast Undo only takes back the newest change: off, then removed, then Undo = off again.
  // Wait for older messages to go first, so we click the right Undo.
  await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 15000 });
  await page.locator('.row', { hasText: 'com.netflix.ninja' }).locator('[data-do="disable"]').click();
  await page.waitForSelector('.toast-ok >> text=Turned off Netflix');
  await page.locator('.row', { hasText: 'com.netflix.ninja' }).locator('[data-do="remove"]').click();
  await page.click('dialog button[value="yes"]');
  await page.locator('.toast-ok', { hasText: 'Removed Netflix' }).last().locator('button').click();
  await page.waitForSelector('.toast-ok >> text=Put back 1 app');
  if (!(await page.locator('.row', { hasText: 'com.netflix.ninja' }).locator('.st-disabled').count())) fail('toast Undo did not leave Netflix Off');

  // Apps installed later can be turned off but never removed.
  await page.fill('#q', 'vlc');
  const vlc = page.locator('.row', { hasText: 'org.videolan.vlc' });
  if (await vlc.locator('[data-do="remove"]').count()) fail('VLC (installed later) offers Remove');
  if (!(await vlc.locator('[data-do="disable"]').count())) fail('VLC cannot be turned off');

  if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
  await page.close();
  console.log('  done');
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} problem(s) found` : '\nAll UI checks passed');
process.exit(failures ? 1 : 0);
