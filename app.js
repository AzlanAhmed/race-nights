/* =========================================================
   Race Nights — app UI (DB-backed)
   ========================================================= */

(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const EVENT_TYPES = ['All', 'Sprint', 'Drift', 'Street', 'Meet'];
  const state = {
    me: null,
    user: null,
    profiles: [],
    events: [],
    contacts: {},
    view: 'home',
    filter: 'All',
    query: '',
    busy: false
  };

  /* -------------------- helpers -------------------- */
  function esc(value = '') {
    return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function initials(name = '') {
    return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'RN';
  }
  function startOf(ev) { return new Date(ev.starts_at); }
  function isPast(ev) { return startOf(ev).getTime() < Date.now() - 60 * 60 * 1000; }
  function isGoing(ev) { return ev.going.includes(state.me?.id); }
  function nextUpcoming() {
    return state.events.find((ev) => startOf(ev).getTime() >= Date.now());
  }
  function fmtDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function fmtTime(iso) {
    return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function dayParts(iso) {
    const d = new Date(iso);
    return { day: d.getDate(), month: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() };
  }
  function hostOf(ev) {
    if (ev.host) return ev.host;
    return state.profiles.find((p) => p.id === ev.host_id) || null;
  }
  function profileById(id) {
    return state.profiles.find((p) => p.id === id) || null;
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  /* -------------------- navigation -------------------- */
  function setView(view) {
    state.view = view;
    $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${view}`));
    $$('[data-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'events' || view === 'members' || view === 'home') {
      refresh({ silent: true });
    }
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-view]');
    if (!trigger) return;
    e.preventDefault();
    setView(trigger.dataset.view);
  });

  /* -------------------- rendering -------------------- */
  function eventCard(ev) {
    const d = dayParts(ev.starts_at);
    const going = isGoing(ev);
    const past = isPast(ev);
    const host = hostOf(ev);
    const hostLabel = host
      ? (host.id === state.me?.id ? 'you' : esc(host.username))
      : 'the community';
    return `
      <article class="event ${past ? 'is-past' : ''}" data-event="${ev.id}">
        <div class="event__date"><strong>${d.day}</strong><span>${d.month}</span></div>
        <div class="event__body">
          <h3>${esc(ev.title)}</h3>
          <div class="event__meta">${esc(ev.venue)} · <b>${fmtTime(ev.starts_at)}</b> · ${fmtDate(ev.starts_at)}</div>
          <div class="event__tags">
            <span class="tag tag--type">${esc(ev.type)}</span>
            <span class="tag">${ev.going.length} going</span>
            <span class="tag">hosted by ${hostLabel}</span>
            ${past ? '<span class="tag">past</span>' : ''}
          </div>
        </div>
        <button class="btn ${going ? 'btn--going' : 'btn--primary'}" data-join="${ev.id}" ${past ? 'disabled' : ''}>
          ${past ? 'Ended' : going ? 'Going ✓' : 'Join run'}
        </button>
      </article>`;
  }

  function memberCard(p) {
    const you = p.id === state.me?.id;
    return `
      <article class="member" data-member="${p.id}" tabindex="0" role="button" aria-label="Open ${esc(p.username)}'s profile">
        <div class="member__top">
          <span class="avatar ${esc(p.avatar_color || 'c1')}">${esc(initials(p.username))}</span>
          <div>
            <h3>${esc(p.username)} ${you ? '<span class="tag tag--you">You</span>' : ''}</h3>
            <div class="member__handle">${esc(p.handle)}</div>
          </div>
        </div>
        <div class="member__car">${esc(p.car || '—')}</div>
        <div class="member__stats"><span><b>${p.nights || 0}</b> nights</span><span><b>${p.wins || 0}</b> wins</span></div>
      </article>`;
  }

  function renderEvents() {
    const upcoming = state.events.filter((ev) => !isPast(ev));
    const filtered = state.events.filter((ev) => state.filter === 'All' || ev.type === state.filter);
    $('#allEvents').innerHTML = filtered.length
      ? filtered.map(eventCard).join('')
      : '<p class="page-sub">No track nights in this category yet. Tap “Host a run” to start one.</p>';
    $('#homeEvents').innerHTML = (upcoming.length ? upcoming : state.events).slice(0, 3).map(eventCard).join('')
      || '<p class="page-sub">No track nights yet. Be the first to host one.</p>';
    $('#eventFilters').innerHTML = EVENT_TYPES.map((t) =>
      `<button class="chip ${t === state.filter ? 'is-active' : ''}" data-filter="${t}">${t}</button>`
    ).join('');
  }

  function renderMembers() {
    const q = state.query.trim().toLowerCase();
    const list = state.profiles.filter((p) =>
      !q || `${p.username} ${p.handle} ${p.car || ''} ${p.role || ''}`.toLowerCase().includes(q)
    );
    $('#memberGrid').innerHTML = list.length
      ? list.map(memberCard).join('')
      : '<p class="page-sub">No drivers match that search.</p>';
  }

  function renderProfile() {
    const me = state.me;
    if (!me) return;
    const upcoming = state.events.filter((ev) => !isPast(ev) && isGoing(ev)).length;
    const hosted = state.events.filter((ev) => ev.host_id === me.id).length;
    $('#profileCard').innerHTML = `
      <span class="avatar ${esc(me.avatar_color || 'c1')}">${esc(initials(me.username))}</span>
      <h2>${esc(me.username)}</h2>
      <div class="handle">${esc(me.handle)} · ${esc(me.role || 'Driver')}</div>
      <div class="car">${esc(me.car || 'No car listed')}</div>
      <p class="bio">${esc(me.bio || 'No bio yet. Tell the scene who you are.')}</p>
      <div class="member__stats">
        <span><b>${me.nights || 0}</b> nights</span>
        <span><b>${me.wins || 0}</b> wins</span>
        <span><b>${upcoming}</b> upcoming</span>
        <span><b>${hosted}</b> hosted</span>
      </div>`;

    const form = $('#profileForm');
    form.elements.username.value = me.username || '';
    form.elements.handle.value = me.handle || '';
    form.elements.car.value = me.car || '';
    form.elements.role.value = me.role || '';
    form.elements.bio.value = me.bio || '';
    form.elements.phone.value = state.contacts[me.id] || '';
    $('#profileEmail').textContent = state.user ? `Signed in as ${state.user.email}` : '';
  }

  function renderHome() {
    const ev = nextUpcoming();
    if (ev) {
      const host = hostOf(ev);
      $('#nextTitle').textContent = ev.title;
      $('#nextMeta').textContent = `${fmtDate(ev.starts_at)} · ${fmtTime(ev.starts_at)} · ${ev.venue}${host ? ' · ' + host.username : ''}`;
    } else {
      $('#nextTitle').textContent = 'No upcoming runs';
      $('#nextMeta').textContent = 'Host the next track night and put it on the map.';
    }

    const nights = state.profiles.reduce((sum, p) => sum + (p.nights || 0), 0);
    const wins = state.profiles.reduce((sum, p) => sum + (p.wins || 0), 0);
    const upcoming = state.events.filter((ev) => !isPast(ev)).length;
    $('#stats').innerHTML = `
      <div class="stat"><strong>${state.profiles.length}</strong><span>Drivers</span></div>
      <div class="stat"><strong>${upcoming}</strong><span>Upcoming nights</span></div>
      <div class="stat"><strong>${nights}</strong><span>Nights logged · ${wins} wins</span></div>`;
  }

  function renderAll() {
    renderHome();
    renderEvents();
    renderMembers();
    renderProfile();
  }

  /* -------------------- countdown -------------------- */
  function updateCountdown() {
    const next = nextUpcoming();
    const target = next ? startOf(next) : (() => { const d = new Date(); d.setHours(24, 0, 0, 0); return d; })();
    const diff = Math.max(0, target.getTime() - Date.now());
    const days = Math.floor(diff / 86400000);
    const h = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    const el = $('#countdown');
    if (!el) return;
    el.textContent = days > 0 ? `${days}d ${h}:${m}:${s}` : `${h}:${m}:${s}`;
    el.dataset.label = next ? 'until the next run' : 'until midnight';
  }

  /* -------------------- data -------------------- */
  async function refresh({ silent = false } = {}) {
    if (!state.user || state.busy) return;
    state.busy = true;
    try {
      const [profiles, events] = await Promise.all([
        RNStore.listProfiles(),
        RNStore.listEvents()
      ]);
      state.profiles = profiles;
      state.events = events.map((ev) => ({
        ...ev,
        host: Array.isArray(ev.profiles) ? ev.profiles[0] : ev.profiles,
        going: (ev.rsvps || []).map((r) => r.user_id)
      }));
      state.events.sort((a, b) => startOf(a) - startOf(b));
      const mine = state.profiles.find((p) => p.id === state.me?.id);
      if (mine) state.me = mine;
      renderAll();
    } catch (err) {
      if (!silent) toast(RNStore.friendlyError(err));
      console.warn('Refresh failed:', err);
    } finally {
      state.busy = false;
      updateCountdown();
    }
  }

  async function toggleJoin(eventId) {
    const ev = state.events.find((x) => x.id === eventId);
    if (!ev || !state.me) return;
    try {
      if (isGoing(ev)) {
        await RNStore.leaveEvent(ev.id, state.me.id);
        toast('Left the run');
      } else {
        await RNStore.joinEvent(ev.id, state.me.id);
        toast(`You’re in for ${ev.title}`);
      }
      await refresh({ silent: true });
      closeModal();
    } catch (err) {
      toast(RNStore.friendlyError(err));
    }
  }

  /* -------------------- modal -------------------- */
  const modal = $('#detailModal');
  const createModal = $('#createModal');

  function openModal(html) {
    $('#detailBody').innerHTML = html;
    modal.hidden = false;
    $('#detailClose').focus();
  }
  function closeModal() { modal.hidden = true; }
  function closeCreate() { createModal.hidden = true; }

  function openMemberDetail(id) {
    const p = profileById(id);
    if (!p) return;
    const going = state.events.filter((ev) => ev.going.includes(id) && !isPast(ev));
    const hosted = state.events.filter((ev) => ev.host_id === id);
    openModal(`
      <span class="avatar ${esc(p.avatar_color || 'c1')}">${esc(initials(p.username))}</span>
      <h2>${esc(p.username)}</h2>
      <p class="member__handle">${esc(p.handle)} · ${esc(p.role || 'Driver')}</p>
      <p>${esc(p.bio || 'No bio yet.')}</p>
      <span class="tag">${esc(p.car || 'No car listed')}</span>
      <div class="detail-meta">
        <span class="tag">${p.nights || 0} nights</span>
        <span class="tag">${p.wins || 0} wins</span>
        <span class="tag">${going.length} upcoming</span>
        <span class="tag">${hosted.length} hosted</span>
      </div>`);
  }

  function openEventDetail(id) {
    const ev = state.events.find((x) => x.id === id);
    if (!ev) return;
    const host = hostOf(ev);
    const mine = ev.host_id === state.me?.id;
    const past = isPast(ev);
    openModal(`
      <span class="eyebrow">${esc(ev.type)}</span>
      <h2>${esc(ev.title)}</h2>
      <p>${esc(ev.description || 'No details yet.')}</p>
      <div class="detail-meta">
        <span class="tag">${esc(ev.venue)}</span>
        <span class="tag">${fmtDate(ev.starts_at)}</span>
        <span class="tag">${fmtTime(ev.starts_at)}</span>
        <span class="tag">${ev.going.length} going</span>
        <span class="tag">host: ${esc(host ? host.username : 'community')}</span>
      </div>
      ${past
        ? '<span class="tag">This run has ended</span>'
        : `<button class="btn ${isGoing(ev) ? 'btn--going' : 'btn--primary'}" data-join-modal="${ev.id}">
             ${isGoing(ev) ? 'Going ✓ — tap to leave' : 'Join this run'}
           </button>`}
      ${mine ? `<button class="btn btn--danger" data-delete="${ev.id}">Cancel run</button>` : ''}
    `);
  }

  /* -------------------- events -------------------- */
  document.addEventListener('click', (e) => {
    const join = e.target.closest('[data-join]');
    if (join) {
      e.stopPropagation();
      toggleJoin(join.dataset.join);
      return;
    }
    const joinModal = e.target.closest('[data-join-modal]');
    if (joinModal) {
      toggleJoin(joinModal.dataset.joinModal);
      return;
    }
    const del = e.target.closest('[data-delete]');
    if (del) {
      (async () => {
        if (!confirm('Cancel this run? Everyone who RSVP’d will lose their spot.')) return;
        try {
          await RNStore.deleteEvent(del.dataset.delete);
          closeModal();
          await refresh({ silent: true });
          toast('Run cancelled');
        } catch (err) {
          toast(RNStore.friendlyError(err));
        }
      })();
      return;
    }
    const card = e.target.closest('[data-event]');
    if (card) openEventDetail(card.dataset.event);

    const member = e.target.closest('[data-member]');
    if (member) openMemberDetail(member.dataset.member);
  });

  $('#eventFilters')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    renderEvents();
  });

  $('#memberSearch')?.addEventListener('input', (e) => {
    state.query = e.target.value;
    renderMembers();
  });

  $('#memberGrid')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('[data-member]');
    if (card) { e.preventDefault(); openMemberDetail(card.dataset.member); }
  });

  $('#detailClose')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  $('#createClose')?.addEventListener('click', closeCreate);
  createModal?.addEventListener('click', (e) => { if (e.target === createModal) closeCreate(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (modal && !modal.hidden) closeModal();
    if (createModal && !createModal.hidden) closeCreate();
  });

  /* -------------------- host a run -------------------- */
  $('#hostBtn')?.addEventListener('click', () => {
    const form = $('#createForm');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    form.elements.date.value = tomorrow.toISOString().slice(0, 10);
    form.elements.time.value = '00:00';
    createModal.hidden = false;
    form.elements.title.focus();
  });

  $('#createForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.me) return;
    const form = e.currentTarget;
    const title = form.elements.title.value.trim();
    const venue = form.elements.venue.value.trim();
    const date = form.elements.date.value;
    const time = form.elements.time.value || '00:00';
    const type = form.elements.type.value;
    const description = form.elements.description.value.trim();

    if (title.length < 3) return toast('Give the run a title.');
    if (venue.length < 2) return toast('Where is it happening?');

    const starts = new Date(`${date}T${time}`);
    if (Number.isNaN(starts.getTime())) return toast('Pick a valid date and time.');

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await RNStore.createEvent({
        title,
        venue,
        starts_at: starts.toISOString(),
        type,
        description: description || null,
        host_id: state.me.id
      });
      form.reset();
      closeCreate();
      setView('events');
      await refresh({ silent: true });
      toast('Run published');
    } catch (err) {
      toast(RNStore.friendlyError(err));
    } finally {
      submit.disabled = false;
    }
  });

  /* -------------------- profile -------------------- */
  $('#profileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const patch = {
      username: form.elements.username.value.trim(),
      handle: form.elements.handle.value.trim(),
      car: form.elements.car.value.trim() || null,
      role: form.elements.role.value.trim() || null,
      bio: form.elements.bio.value.trim() || null
    };
    if (patch.username.length < 2) return toast('Username needs at least 2 characters.');
    if (!patch.handle.startsWith('@')) patch.handle = '@' + patch.handle.replace(/^@+/, '');
    if (patch.handle.length < 2) return toast('Add a handle.');

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const updated = await RNStore.updateProfile(state.me.id, patch);
      await RNStore.saveContact(state.me.id, form.elements.phone.value.trim() || null);
      state.contacts[state.me.id] = form.elements.phone.value.trim();
      state.me = updated;
      await refresh({ silent: true });
      toast('Profile saved');
    } catch (err) {
      toast(RNStore.friendlyError(err));
    } finally {
      submit.disabled = false;
    }
  });

  $('#signOutBtn')?.addEventListener('click', async () => {
    try {
      await RNStore.client.auth.signOut();
    } catch (err) {
      toast('Could not sign out. Try again.');
    }
  });

  $('#meChip')?.addEventListener('click', () => setView('profile'));

  /* -------------------- install / offline -------------------- */
  let deferredPrompt = null;
  const installBtn = $('#installBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });
  installBtn?.addEventListener('click', async () => {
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

  function syncOffline() {
    const bar = $('#offlineBar');
    if (bar) bar.hidden = navigator.onLine;
  }
  window.addEventListener('online', () => { syncOffline(); refresh({ silent: true }); });
  window.addEventListener('offline', syncOffline);
  syncOffline();

  /* -------------------- public API -------------------- */
  const RNApp = {
    toast,
    async boot(profile, user) {
      state.me = profile;
      state.user = user;
      state.contacts = {};
      const chip = $('#meChip');
      if (chip) {
        chip.textContent = initials(profile.username);
        chip.className = `avatar avatar--chip ${profile.avatar_color || 'c1'}`;
      }
      try {
        state.contacts[profile.id] = await RNStore.getContact(profile.id) || '';
      } catch (err) {
        console.warn('Could not load contact:', err.message);
      }
      renderProfile();
      setView('home');
      await refresh();
      updateCountdown();
    },
    stop() {
      state.me = null;
      state.user = null;
      state.profiles = [];
      state.events = [];
      state.query = '';
      state.filter = 'All';
      if ($('#memberSearch')) $('#memberSearch').value = '';
      if ($('#profileForm')) $('#profileForm').reset();
    },
    refresh
  };

  window.RNApp = RNApp;
  setInterval(updateCountdown, 1000);
})();
