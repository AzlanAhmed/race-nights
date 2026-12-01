// Verify the "check your email" path now that confirmation is back on.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const shots = join(process.env.TEMP || '.', 'opencode', 'rn-shots');
mkdirSync(shots, { recursive: true });

const stamp = Date.now().toString(36).slice(-5);
const email = `confirm.${stamp}@racenights.app`;
const results = [];
const check = (n, ok, d = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? `  — ${d}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

try {
  await page.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForSelector('#authScreen:not([hidden])', { timeout: 15000 });

  await page.click('[data-auth-tab="signup"]');
  await page.type('#signupForm input[name="username"]', 'Confirm Tester');
  await page.type('#signupForm input[name="email"]', email);
  await page.type('#signupForm input[name="password"]', 'RaceNights!2026');
  await page.click('#signupForm button[type="submit"]');

  await page.waitForSelector('#authConfirm:not([hidden])', { timeout: 25000 });
  check('confirm-your-email panel appears after signup', true);

  const state = await page.evaluate(() => ({
    appHidden: document.querySelector('#app').hidden,
    signupHidden: document.querySelector('#signupForm').hidden,
    emailText: document.querySelector('#confirmEmail').textContent.trim(),
    msg: document.querySelector('#authMessage').textContent.trim()
  }));
  check('app stays locked until the email is confirmed', state.appHidden);
  check('signup form is replaced by the panel', state.signupHidden);
  check('panel shows the right address', state.emailText === email, state.emailText);
  check('no error message shown', state.msg === '', state.msg);
  await page.screenshot({ path: join(shots, '09-confirm-email.png') });

  await page.click('#backToSignin');
  await sleep(400);
  const back = await page.evaluate(() => ({
    signinVisible: !document.querySelector('#signinForm').hidden,
    emailValue: document.querySelector('#signinForm input[name="email"]').value,
    confirmHidden: document.querySelector('#authConfirm').hidden
  }));
  check('"Back to sign in" returns to the form', back.signinVisible && back.confirmHidden);
  check('your email is prefilled', back.emailValue === email, back.emailValue);
} catch (err) {
  check('test run completed', false, err.message);
} finally {
  await browser.close();
}

console.log(errors.length ? `\nPage errors: ${errors.join(' | ')}` : '\nNo page errors.');
console.log(`Test address (delete later): ${email}`);
process.exit(results.every(Boolean) ? 0 : 1);
