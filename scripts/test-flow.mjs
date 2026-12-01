// End-to-end backend check for Race Nights.
// Loads the real config.js + store.js in a sandbox and exercises every
// data path the UI uses, so failures point at the backend, not the UI.
//
// Run: node scripts/test-flow.mjs

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const { createClient } = require('@supabase/supabase-js');

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const sandbox = { window: {}, console, setTimeout, clearTimeout, fetch, URL };
sandbox.window.supabase = { createClient };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'config.js'), 'utf8'), sandbox);
vm.runInContext(readFileSync(join(root, 'store.js'), 'utf8'), sandbox);

const store = sandbox.window.RNStore;
const client = store.client;

const stamp = Date.now().toString(36).slice(-6);
const email = `qa.${stamp}@racenights.app`;
const password = 'RaceNights!2026';
const username = `QA Driver ${stamp}`;

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
  return detail;
};

function step(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then((detail) => record(name, true, detail))
    .catch((err) => {
      record(name, false, err && err.message ? err.message : String(err));
      throw err;
    });
}

(async () => {
  console.log(`Project: ${sandbox.window.RN_CONFIG.SUPABASE_URL}`);
  console.log(`Test user: ${email}\n`);

  if (!store.configured) {
    console.log('FAIL  config.js is missing SUPABASE_URL or SUPABASE_ANON_KEY');
    process.exit(1);
  }

  try {
    const signup = await step('signUp returns a session', async () => {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { username, handle: '@qa' + stamp, car: 'Test GT', role: 'Driver' }
        }
      });
      if (error) throw new Error(error.message);
      if (!data.session) {
        throw new Error(
          'no session returned — email confirmation is ON, so this test needs it OFF temporarily'
        );
      }
      return `user ${data.user.id}`;
    });

    await step('signInWithPassword', async () => {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
    });

    const userId = (await client.auth.getUser()).data.user.id;

    const profile = await step('trigger created the profile row', async () => {
      const p = await store.getProfile(userId);
      if (!p) throw new Error('no profiles row for the new user');
      return `@${p.handle.replace(/^@/, '')} / ${p.username}`;
    });

    await step('updateProfile writes bio + car', async () => {
      const p = await store.updateProfile(userId, { bio: 'QA bio', car: 'Test GT' });
      if (p.bio !== 'QA bio') throw new Error('bio did not persist');
    });

    await step('private_contacts round-trip', async () => {
      await store.saveContact(userId, '+91 90000 00000');
      const phone = await store.getContact(userId);
      if (phone !== '+91 90000 00000') throw new Error(`got ${JSON.stringify(phone)}`);
    });

    await step('listProfiles is readable', async () => {
      const all = await store.listProfiles();
      if (!Array.isArray(all) || !all.length) throw new Error('no profiles visible');
      return `${all.length} profiles`;
    });

    const eventId = await step('createEvent with host embed', async () => {
      const { id } = await store.createEvent({
        title: `QA Night ${stamp}`,
        venue: 'QA Lot',
        starts_at: new Date(Date.now() + 86400000).toISOString(),
        type: 'Meet',
        description: 'created by test-flow.mjs',
        host_id: userId
      });
      return id;
    });

    await step('listEvents returns the new event + embed', async () => {
      const rows = await store.listEvents();
      const mine = rows.find((r) => r.id === eventId);
      if (!mine) {
        const detail = Array.isArray(rows)
          ? `${rows.length} rows, ids: ${rows.map((r) => String(r.id).slice(0, 8)).join(',')}`
          : `not an array: ${typeof rows}`;
        throw new Error(`event ${eventId.slice(0, 8)} missing from listEvents (${detail})`);
      }
      if (!mine.profiles) throw new Error('host profile embed missing (check FK name)');
      if (!Array.isArray(mine.rsvps)) throw new Error('rsvps embed missing');
      return `${rows.length} events, host @${mine.profiles.handle}`;
    });

    await step('joinEvent / leaveEvent', async () => {
      await store.joinEvent(eventId, userId);
      let rows = await store.listEvents();
      let mine = rows.find((r) => r.id === eventId);
      if (!mine.rsvps.length) throw new Error('rsvp not visible after join');
      await store.leaveEvent(eventId, userId);
      rows = await store.listEvents();
      mine = rows.find((r) => r.id === eventId);
      if (mine.rsvps.length) throw new Error('rsvp still visible after leave');
    });

    await step('deleteEvent removes it', async () => {
      await store.deleteEvent(eventId);
      const rows = await store.listEvents();
      if (rows.some((r) => r.id === eventId)) throw new Error('event still listed');
    });

    await step('RLS blocks writing another user\'s event', async () => {
      const { data, error } = await client
        .from('events')
        .update({ title: 'hijacked' })
        .eq('title', 'Midnight Sprint — Riverside Lot')
        .select('id');
      if (error) return `rejected: ${error.message}`;
      if (data && data.length) throw new Error('update touched rows owned by someone else');
      return 'no rows affected (as expected)';
    });

    await client.auth.signOut();
    record('signOut', true);
  } catch (err) {
    console.log(`\nStopped: ${err.message}`);
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  console.log(`Test account left behind: ${email} / ${password}`);
  process.exit(failed ? 1 : 0);
})();
