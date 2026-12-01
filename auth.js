/* =========================================================
   Race Nights — authentication UI
   ========================================================= */

(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const cfg = window.RN_CONFIG || {};
  const store = window.RNStore;
  const client = store && store.client;

  const bootScreen = $('#bootScreen');
  const authScreen = $('#authScreen');
  const appScreen = $('#app');
  const message = $('#authMessage');
  const confirmPanel = $('#authConfirm');
  const confirmEmail = $('#confirmEmail');
  const signinForm = $('#signinForm');
  const signupForm = $('#signupForm');

  let currentUserId = null;
  let pendingEmail = '';
  let busy = false;

  function showBoot() {
    bootScreen.hidden = false;
    authScreen.hidden = true;
    appScreen.hidden = true;
  }
  function showAuth(tab = 'signin') {
    bootScreen.hidden = true;
    authScreen.hidden = false;
    appScreen.hidden = true;
    setTab(tab);
  }
  function showApp() {
    bootScreen.hidden = true;
    authScreen.hidden = true;
    appScreen.hidden = false;
  }

  function setMessage(text, kind = 'error') {
    if (!message) return;
    message.textContent = text || '';
    message.hidden = !text;
    message.dataset.kind = kind;
  }

  function setTab(tab) {
    const isSignup = tab === 'signup';
    signinForm.hidden = isSignup;
    signupForm.hidden = !isSignup;
    confirmPanel.hidden = true;
    $$('.auth__tab').forEach((btn) => {
      const active = btn.dataset.authTab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    setMessage('');
  }
  function $$(sel) { return [...document.querySelectorAll(sel)]; }

  function setBusy(form, isBusy, label) {
    busy = isBusy;
    const btn = form.querySelector('button[type="submit"]');
    if (!btn) return;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.disabled = isBusy;
    btn.textContent = isBusy ? (label || 'Please wait…') : btn.dataset.label;
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  async function enterApp(session) {
    if (!session || !session.user) return showAuth();
    if (currentUserId === session.user.id) return;
    currentUserId = session.user.id;
    showBoot();
    try {
      const profile = await store.ensureProfile(session.user, session.user.user_metadata || {});
      showApp();
      await window.RNApp.boot(profile, session.user);
    } catch (err) {
      currentUserId = null;
      showAuth('signin');
      setMessage(store.friendlyError(err));
    }
  }

  /* ---------------- session bootstrap ---------------- */
  if (!store || !store.configured || !client) {
    showAuth('signin');
    setMessage('This build is not connected to the backend yet.');
  } else {
    showBoot();

    client.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        if (data.session) enterApp(data.session);
        else showAuth('signin');
      })
      .catch((err) => {
        showAuth('signin');
        setMessage(/fetch|network/i.test(err.message || '')
          ? 'Can’t reach the server. Check your internet and reload.'
          : store.friendlyError(err));
      });

    client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        currentUserId = null;
        window.RNApp && window.RNApp.stop();
        showAuth('signin');
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (session && currentUserId !== session.user.id) enterApp(session);
      }
    });
  }

  /* ---------------- tabs / password toggles ---------------- */
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-auth-tab]');
    if (tab) {
      e.preventDefault();
      setTab(tab.dataset.authTab);
      return;
    }
    const toggle = e.target.closest('[data-toggle-pw]');
    if (toggle) {
      const input = toggle.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Hide' : 'Show';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    }
  });

  $('#backToSignin')?.addEventListener('click', () => {
    confirmPanel.hidden = true;
    setTab('signin');
    signinForm.elements.email.value = pendingEmail;
  });

  /* ---------------- sign in ---------------- */
  signinForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !client) return;
    const form = e.currentTarget;
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;

    if (!validEmail(email)) return setMessage('Enter a valid email address.');
    if (!password) return setMessage('Enter your password.');

    setMessage('');
    setBusy(form, true, 'Signing in…');
    try {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      form.elements.password.value = '';
      // onAuthStateChange opens the app.
    } catch (err) {
      setMessage(store.friendlyError(err));
    } finally {
      setBusy(form, false);
    }
  });

  /* ---------------- sign up ---------------- */
  signupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !client) return;
    const form = e.currentTarget;
    const username = form.elements.username.value.trim().replace(/\s+/g, ' ');
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const car = form.elements.car.value.trim();

    if (username.length < 2) return setMessage('Pick a username with at least 2 characters.');
    if (username.length > 24) return setMessage('Keep the username under 24 characters.');
    if (!validEmail(email)) return setMessage('Enter a valid email address.');
    if (password.length < 8) return setMessage('Use at least 8 characters for your password.');

    const handle = '@' + username.toLowerCase().replace(/[^a-z0-9_.]/g, '') || '@driver';

    setMessage('');
    setBusy(form, true, 'Creating account…');
    try {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { username, handle, car },
          emailRedirectTo: cfg.APP_URL
        }
      });
      if (error) throw error;

      if (data.session) {
        // Confirmations disabled: session starts immediately.
        return;
      }

      pendingEmail = email;
      confirmEmail.textContent = email;
      signinForm.hidden = true;
      signupForm.hidden = true;
      confirmPanel.hidden = false;
      form.elements.password.value = '';
    } catch (err) {
      setMessage(store.friendlyError(err));
    } finally {
      setBusy(form, false);
    }
  });

  /* ---------------- forgot password ---------------- */
  $('#forgotBtn')?.addEventListener('click', async () => {
    if (!client) return;
    const email = signinForm.elements.email.value.trim();
    if (!validEmail(email)) {
      setMessage('Type your email above, then tap “Forgot password?”.');
      signinForm.elements.email.focus();
      return;
    }
    setMessage('');
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${cfg.APP_URL}reset.html`
      });
      if (error) throw error;
      setMessage('If that email has an account, a reset link is on its way.', 'ok');
    } catch (err) {
      setMessage(store.friendlyError(err));
    }
  });

  /* ---------------- resend confirmation ---------------- */
  $('#resendBtn')?.addEventListener('click', async () => {
    if (!client || !pendingEmail) return;
    try {
      const { error } = await client.auth.resend({
        type: 'signup',
        email: pendingEmail,
        options: { emailRedirectTo: cfg.APP_URL }
      });
      if (error) throw error;
      setMessage('Email sent again. Check your spam folder if you don’t see it.', 'ok');
    } catch (err) {
      setMessage(store.friendlyError(err));
    }
  });
})();
