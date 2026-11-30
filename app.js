/* =========================================================
   Race Nights — community PWA
   Local-first: profiles and RSVPs live in this browser.
   ========================================================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const KEYS = {
  members: 'race-nights-members',
  events: 'race-nights-events',
  me: 'race-nights-me'
};

/* -------------------- Seed data -------------------- */
function dateKey(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function seedMembers() {
  return [
    { id: 'me', name: 'You', handle: '@you', car: 'Your ride', role: 'Rookie', bio: 'New to the scene. Learning the lines and showing up when the lights go out.', initials: 'YO', color: 'c1', nights: 2, wins: 0 },
    { id: 'm1', name: 'Nova', handle: '@novaracing', car: 'Nissan 240SX', role: 'Drifter', bio: 'Angle over speed. I live for the midnight runs and the sound of a tired engine.', initials: 'NV', color: 'c2', nights: 47, wins: 9 },
    { id: 'm2', name: 'Rush', handle: '@rush_hour', car: 'Honda Civic Si', role: 'Sprinter', bio: 'Stock-ish, stubborn, and always down for one more run before sunrise.', initials: 'RU', color: 'c3', nights: 35, wins: 14 },
    { id: 'm3', name: 'Mira', handle: '@mira.shifts', car: 'Toyota Supra', role: 'Street racer', bio: 'Keeps it clean, keeps it quiet, lets the car do the talking.', initials: 'MI', color: 'c4', nights: 28, wins: 11 },
    { id: 'm4', name: 'Ghost', handle: '@ghostline', car: 'Mazda RX-7', role: 'Photographer', bio: 'I document the nights so everybody can relive them later.', initials: 'GH', color: 'c5', nights: 61, wins: 2 },
    { id: 'm5', name: 'Kade', handle: '@kadekustoms', car: 'Subaru WRX', role: 'Mechanic', bio: 'If something breaks at 1am, I probably have the tool in the trunk.', initials: 'KA', color: 'c2', nights: 39, wins: 6 }
  ];
}

function seedEvents() {
  return [
    { id: 'e1', title: 'Midnight Sprint — Riverside Lot', venue: 'Riverside Industrial Lot', date: dateKey(0), time: '00:00', type: 'Sprint', host: 'm2', going: ['me', 'm1', 'm2', 'm5'], desc: 'Roll-in at 23:30, first run at midnight. Bring a helmet and respect the cone lines.' },
    { id: 'e2', title: 'Afterhours Drift Session', venue: 'Old Airfield, East Gate', date: dateKey(1), time: '00:30', type: 'Drift', host: 'm1', going: ['me', 'm1', 'm4'], desc: 'Low-speed angle practice on the skid pad. No street driving, no drama.' },
    { id: 'e3', title: 'Cruise & Coffee (Night Edition)', venue: 'Harbor View Lay-by', date: dateKey(2), time: '23:45', type: 'Meet', host: 'm4', going: ['m2', 'm3', 'm4'], desc: 'A chill meet to swap builds, photos and stories. All cars welcome.' },
    { id: 'e4', title: 'River Run — Time Attacks', venue: 'Riverside Industrial Lot', date: dateKey(4), time: '00:15', type: 'Sprint', host: 'm3', going: ['me', 'm3'], desc: 'Clock runs against yourself. Best average time takes the bragging rights.' },
    { id: 'e5', title: 'Twin Turbo Takeover', venue: 'Northside Depot', date: dateKey(6), time: '00:00', type: 'Street', host: 'm5', going: ['m1', 'm5'], desc: 'Big power, late night. Strict no-spectator policy on the run strip.' }
  ];
}

/* -------------------- Storage -------------------- */
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback();
  } catch {
    return fallback();
  }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

let members = load(KEYS.members, seedMembers);
let events = load(KEYS.events, seedEvents);
let me = load(KEYS.me, () => members.find((m) => m.id === 'me'));

save(KEYS.members, members);
save(KEYS.events, events);

const state = { view: 'home', filter: 'All', query: '' };
const EVENT_TYPES = ['All', 'Sprint', 'Drift', 'Street', 'Meet'];

/* -------------------- Helpers -------------------- */
function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function getMember(id) { return members.find((m) => m.id === id); }
function eventDate(ev) { return new Date(`${ev.date}T${ev.time}`); }
function formatDate(ev) {
  return eventDate(ev).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
function dayParts(ev) {
  const d = eventDate(ev);
  return { day: d.getDate(), month: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() };
}
function isGoing(ev) { return ev.going.includes('me'); }
function sortedEvents() {
  return [...events].sort((a, b) => eventDate(a) - eventDate(b));
}
function nextEvent() {
  const now = Date.now();
  return sortedEvents().find((ev) => eventDate(ev).getTime() >= now) || sortedEvents()[0];
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}

/* -------------------- Navigation -------------------- */
function setView(view) {
  state.view = view;
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${view}`));
  $$('[data-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-view]');
  if (trigger) {
    e.preventDefault();
    setView(trigger.dataset.view);
  }
});

/* -------------------- Rendering -------------------- */
function eventCard(ev) {
  const d = dayParts(ev);
  const going = isGoing(ev);
  return `
    <article class="event" data-event="${ev.id}">
      <div class="event__date"><strong>${d.day}</strong><span>${d.month}</span></div>
      <div class="event__body">
        <h3>${escapeHtml(ev.title)}</h3>
        <div class="event__meta">${escapeHtml(ev.venue)} · <b>${escapeHtml(ev.time)}</b> · ${formatDate(ev)}</div>
        <div class="event__tags">
          <span class="tag tag--type">${escapeHtml(ev.type)}</span>
          <span class="tag">${ev.going.length} going</span>
          <span class="tag">hosted by ${escapeHtml((getMember(ev.host) || {}).name || 'unknown')}</span>
        </div>
      </div>
      <button class="btn ${going ? 'btn--going' : 'btn--primary'}" data-join="${ev.id}">${going ? 'Going ✓' : 'Join run'}</button>
    </article>`;
}

function memberCard(m) {
  return `
    <article class="member" data-member="${m.id}" tabindex="0" role="button" aria-label="Open ${escapeHtml(m.name)}'s profile">
      <div class="member__top">
        <span class="avatar ${m.color}">${escapeHtml(m.initials)}</span>
        <div><h3>${escapeHtml(m.name)}</h3><div class="member__handle">${escapeHtml(m.handle)}</div></div>
      </div>
      <div class="member__car">${escapeHtml(m.car || '—')}</div>
      <div class="member__stats"><span><b>${m.nights}</b> nights</span><span><b>${m.wins}</b> wins</span></div>
    </article>`;
}

function renderEvents() {
  const filtered = sortedEvents().filter((ev) => state.filter === 'All' || ev.type === state.filter);
  $('#allEvents').innerHTML = filtered.length ? filtered.map(eventCard).join('') : '<p class="page-sub">No track nights in this category yet.</p>';
  $('#homeEvents').innerHTML = sortedEvents().slice(0, 3).map(eventCard).join('');

  $('#eventFilters').innerHTML = EVENT_TYPES.map((t) =>
    `<button class="chip ${t === state.filter ? 'is-active' : ''}" data-filter="${t}">${t}</button>`
  ).join('');
}

function renderMembers() {
  const q = state.query.trim().toLowerCase();
  const list = members.filter((m) =>
    !q || `${m.name} ${m.handle} ${m.car} ${m.role}`.toLowerCase().includes(q)
  );
  $('#memberGrid').innerHTML = list.length
    ? list.map(memberCard).join('')
    : '<p class="page-sub">No drivers match that search.</p>';
}

function renderProfile() {
  $('#profileCard').innerHTML = `
    <span class="avatar ${me.color}">${escapeHtml(me.initials)}</span>
    <h2>${escapeHtml(me.name)}</h2>
    <div class="handle">${escapeHtml(me.handle)} · ${escapeHtml(me.role || 'Driver')}</div>
    <div class="car">${escapeHtml(me.car || 'No car listed')}</div>
    <p class="bio">${escapeHtml(me.bio || 'No bio yet.')}</p>
    <div class="member__stats"><span><b>${me.nights}</b> nights</span><span><b>${me.wins}</b> wins</span><span><b>${events.filter(isGoing).length}</b> upcoming</span></div>`;

  const form = $('#profileForm');
  form.elements.name.value = me.name || '';
  form.elements.handle.value = me.handle || '';
  form.elements.car.value = me.car || '';
  form.elements.role.value = me.role || '';
  form.elements.bio.value = me.bio || '';
}

function renderHome() {
  const ev = nextEvent();
  if (!ev) return;
  $('#nextTitle').textContent = ev.title;
  $('#nextMeta').textContent = `${formatDate(ev)} · ${ev.time} · ${ev.venue}`;

  const nights = members.reduce((sum, m) => sum + m.nights, 0);
  const wins = members.reduce((sum, m) => sum + m.wins, 0);
  $('#stats').innerHTML = `
    <div class="stat"><strong>${members.length}</strong><span>Drivers</span></div>
    <div class="stat"><strong>${events.length}</strong><span>Track nights</span></div>
    <div class="stat"><strong>${nights}</strong><span>Nights logged · ${wins} wins</span></div>`;
}

function renderAll() {
  renderHome();
  renderEvents();
  renderMembers();
  renderProfile();
}

/* -------------------- Countdown -------------------- */
function updateCountdown() {
  const next = new Date();
  next.setHours(24, 0, 0, 0);
  const diff = Math.max(0, next.getTime() - Date.now());
  const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
  $('#countdown').textContent = `${h}:${m}:${s}`;
}
updateCountdown();
setInterval(updateCountdown, 1000);

/* -------------------- Interactions -------------------- */
$('#eventFilters').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-filter]');
  if (!chip) return;
  state.filter = chip.dataset.filter;
  renderEvents();
});

$('#memberSearch').addEventListener('input', (e) => {
  state.query = e.target.value;
  renderMembers();
});

$('#allEvents').addEventListener('click', (e) => {
  const join = e.target.closest('[data-join]');
  if (join) {
    const ev = events.find((x) => x.id === join.dataset.join);
    if (!ev) return;
    if (isGoing(ev)) {
      ev.going = ev.going.filter((id) => id !== 'me');
      toast('Left the run');
    } else {
      ev.going.push('me');
      toast(`You're in for ${ev.title}`);
    }
    save(KEYS.events, events);
    renderAll();
    return;
  }
  const card = e.target.closest('[data-event]');
  if (card) openEventDetail(card.dataset.event);
});

$('#homeEvents').addEventListener('click', (e) => {
  const join = e.target.closest('[data-join]');
  if (join) {
    const ev = events.find((x) => x.id === join.dataset.join);
    if (!ev) return;
    if (isGoing(ev)) ev.going = ev.going.filter((id) => id !== 'me');
    else ev.going.push('me');
    save(KEYS.events, events);
    toast(isGoing(ev) ? "You're in" : 'Left the run');
    renderAll();
    return;
  }
  const card = e.target.closest('[data-event]');
  if (card) openEventDetail(card.dataset.event);
});

$('#memberGrid').addEventListener('click', (e) => {
  const card = e.target.closest('[data-member]');
  if (card) openMemberDetail(card.dataset.member);
});
$('#memberGrid').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const card = e.target.closest('[data-member]');
  if (card) { e.preventDefault(); openMemberDetail(card.dataset.member); }
});

/* -------------------- Detail modal -------------------- */
const modal = $('#detailModal');
function openModal(html) {
  $('#detailBody').innerHTML = html;
  modal.hidden = false;
  $('#detailClose').focus();
}
function closeModal() { modal.hidden = true; }
$('#detailClose').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

function openMemberDetail(id) {
  const m = getMember(id);
  if (!m) return;
  const attending = events.filter((ev) => ev.going.includes(id));
  openModal(`
    <span class="avatar ${m.color}">${escapeHtml(m.initials)}</span>
    <h2>${escapeHtml(m.name)}</h2>
    <p class="member__handle">${escapeHtml(m.handle)} · ${escapeHtml(m.role || 'Driver')}</p>
    <p>${escapeHtml(m.bio || 'No bio yet.')}</p>
    <span class="tag">${escapeHtml(m.car || 'No car listed')}</span>
    <div class="detail-meta">
      <span class="tag">${m.nights} nights</span>
      <span class="tag">${m.wins} wins</span>
      <span class="tag">${attending.length} upcoming</span>
    </div>`);
}

function openEventDetail(id) {
  const ev = events.find((x) => x.id === id);
  if (!ev) return;
  const host = getMember(ev.host);
  openModal(`
    <span class="eyebrow">${escapeHtml(ev.type)}</span>
    <h2>${escapeHtml(ev.title)}</h2>
    <p>${escapeHtml(ev.desc || 'No details yet.')}</p>
    <div class="detail-meta">
      <span class="tag">${escapeHtml(ev.venue)}</span>
      <span class="tag">${formatDate(ev)}</span>
      <span class="tag">${escapeHtml(ev.time)}</span>
      <span class="tag">${ev.going.length} going</span>
      <span class="tag">host: ${escapeHtml((host || {}).name || 'unknown')}</span>
    </div>
    <button class="btn ${isGoing(ev) ? 'btn--going' : 'btn--primary'}" data-join-modal="${ev.id}">
      ${isGoing(ev) ? 'Going ✓ — tap to leave' : 'Join this run'}
    </button>`);
}

$('#detailBody').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-join-modal]');
  if (!btn) return;
  const ev = events.find((x) => x.id === btn.dataset.joinModal);
  if (!ev) return;
  if (isGoing(ev)) ev.going = ev.going.filter((id) => id !== 'me');
  else ev.going.push('me');
  save(KEYS.events, events);
  closeModal();
  toast(isGoing(ev) ? "You're in" : 'Left the run');
  renderAll();
});

/* -------------------- Profile form -------------------- */
$('#profileForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  me.name = form.elements.name.value.trim() || 'You';
  me.handle = form.elements.handle.value.trim() || '@you';
  me.car = form.elements.car.value.trim();
  me.role = form.elements.role.value.trim();
  me.bio = form.elements.bio.value.trim();
  me.initials = me.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'YO';
  members = members.map((m) => (m.id === 'me' ? me : m));
  save(KEYS.me, me);
  save(KEYS.members, members);
  renderAll();
  toast('Profile saved');
});

/* -------------------- Install -------------------- */
let deferredPrompt = null;
const installBtn = $('#installBtn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});
installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    toast(outcome === 'accepted' ? 'Installing…' : 'Install cancelled');
    return;
  }
  const ua = navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua)) toast('Share → Add to Home Screen');
  else toast('Browser menu → Install app');
});
window.addEventListener('appinstalled', () => toast('App installed'));

/* -------------------- Init -------------------- */
renderAll();
setView('home');
