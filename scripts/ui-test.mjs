// Headless UI smoke test: real Chrome, real DOM, real backend.
// Run: node scripts/ui-test.mjs

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const shots = join(process.env.TEMP || process.env.TMP || '.', 'opencode', 'rn-shots');
mkdirSync(shots, { recursive: true });

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:4173/index.html';

const stamp = Date.now().toString(36).slice(-5);
const account = {
  username: `UI Tester ${stamp}`,
  email: `ui.${stamp}@racenights.app`,
  password: 'RaceNights!2026',
  car: 'Test 86'
};

const errors = [];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });

  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });

  // ---- 1. auth screen appears ----
  await page.waitForSelector('#authScreen:not([hidden])', { timeout: 15000 });
  const bootHidden = await page.$eval('#bootScreen', (el) => el.hidden);
  check('boot screen dismissed, auth screen shown', bootHidden);
  await page.screenshot({ path: join(shots, '01-auth.png') });

  // ---- 2. sign up ----
  await page.click('[data-auth-tab="signup"]');
  await page.waitForSelector('#signupForm:not([hidden])');
  await page.type('#signupForm input[name="username"]', account.username);
  await page.type('#signupForm input[name="email"]', account.email);
  await page.type('#signupForm input[name="password"]', account.password);
  await page.type('#signupForm input[name="car"]', account.car);
  await page.click('#signupForm button[type="submit"]');

  await page.waitForSelector('#app:not([hidden])', { timeout: 25000 });
  check('sign-up lands directly in the app', true);

  await sleep(1500); // let boot() finish its first refresh
  const chip = await page.$eval('#meChip', (el) => ({
    text: el.textContent.trim(),
    cls: el.className,
    hidden: el.hidden
  }));
  check('account chip shows initials', Boolean(chip.text) && !chip.hidden, `${chip.text} / ${chip.cls}`);

  const eventCount = await page.$$eval('.event', (els) => els.length);
  check('events render on home', eventCount > 0, `${eventCount} events`);
  await page.screenshot({ path: join(shots, '02-home.png') });

  // ---- 3. drivers list ----
  await page.click('.bottom-nav__item[data-view="members"]');
  await sleep(800);
  const memberCount = await page.$$eval('.member', (els) => els.length);
  check('drivers list renders', memberCount > 0, `${memberCount} drivers`);
  await page.screenshot({ path: join(shots, '03-drivers.png') });

  // ---- 4. own profile ----
  await page.click('.bottom-nav__item[data-view="profile"]');
  await sleep(800);
  const profileText = await page.$eval('#view-profile', (el) => el.innerText).catch(() => '');
  check(
    'profile view shows your username',
    profileText.includes(account.username),
    profileText.slice(0, 40).replace(/\s+/g, ' ')
  );
  await page.screenshot({ path: join(shots, '04-profile.png') });

  // ---- 5. create an event ----
  await page.click('.bottom-nav__item[data-view="events"]');
  await sleep(600);
  await page.click('#hostBtn');
  await page.waitForSelector('#createModal:not([hidden])', { timeout: 5000 });
  check('host-a-run modal opens', true);

  const title = `UI Night ${stamp}`;
  await page.type('#createForm input[name="title"]', title);
  await page.type('#createForm input[name="venue"]', 'UI Test Lot');
  await page.$eval('#createForm input[name="date"]', (el) => {
    const d = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    el.value = d;
  });
  await page.$eval('#createForm input[name="time"]', (el) => {
    el.value = '23:30';
  });
  await page.screenshot({ path: join(shots, '05-create.png') });
  await page.click('#createForm button[type="submit"]');

  await page.waitForFunction(() => document.querySelector('#createModal').hidden, { timeout: 15000 });
  await sleep(1200);
  const published = await page.$$eval('#allEvents .event', (els) => els.map((e) => e.innerText));
  check(
    'created run appears in the list',
    published.some((t) => t.includes(title)),
    `${published.length} events listed`
  );
  await page.screenshot({ path: join(shots, '06-created.png') });

  // ---- 6. sign out ----
  await page.click('.bottom-nav__item[data-view="profile"]');
  await sleep(600);
  await page.click('#signOutBtn');
  await page.waitForSelector('#authScreen:not([hidden])', { timeout: 15000 });
  check('sign out returns to the auth screen', true);
  await page.screenshot({ path: join(shots, '07-signed-out.png') });

  // ---- 7. sign back in ----
  await page.type('#signinForm input[name="email"]', account.email);
  await page.type('#signinForm input[name="password"]', account.password);
  await page.click('#signinForm button[type="submit"]');
  await page.waitForSelector('#app:not([hidden])', { timeout: 20000 });
  check('sign back in with the same credentials', true);
  await page.screenshot({ path: join(shots, '08-signed-in-again.png') });
} catch (err) {
  check('test run completed', false, err.message);
} finally {
  await browser.close();
}

if (errors.length) {
  console.log('\nPage errors:');
  for (const e of [...new Set(errors)]) console.log('  -', e);
} else {
  console.log('\nNo console/page errors.');
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} UI checks passed`);
console.log('Screenshots:', shots);
process.exit(failed ? 1 : 0);
