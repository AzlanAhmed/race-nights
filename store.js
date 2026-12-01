/* =========================================================
   Race Nights — data layer (Supabase)
   ========================================================= */

(function () {
  const cfg = window.RN_CONFIG || {};
  const configured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  let client = null;
  if (configured && window.supabase) {
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }

  const PROFILE_COLS = 'id,username,handle,car,role,bio,avatar_color,nights,wins,created_at';

  async function unwrap(query) {
    const { data, error } = await query;
    if (error) {
      const err = new Error(error.message || 'Request failed');
      err.code = error.code;
      err.details = error.details;
      throw err;
    }
    return data;
  }

  const RNStore = {
    configured,
    client,

    async getProfile(userId) {
      return unwrap(client.from('profiles').select(PROFILE_COLS).eq('id', userId).maybeSingle());
    },

    async ensureProfile(user, meta = {}) {
      const existing = await RNStore.getProfile(user.id);
      if (existing) return existing;

      const base = (meta.username || user.email.split('@')[0] || 'driver')
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, '') || 'driver';

      const colors = ['c1', 'c2', 'c3', 'c4', 'c5'];
      const color = colors[Math.floor(Math.random() * colors.length)];

      const created = await unwrap(
        client.from('profiles').insert({
          id: user.id,
          username: meta.username || user.email.split('@')[0] || 'Driver',
          handle: `@${base}${Math.floor(Math.random() * 90 + 10)}`,
          car: meta.car || null,
          role: meta.role || null,
          avatar_color: color
        }).select(PROFILE_COLS).single()
      );

      await RNStore.saveContact(user.id, meta.phone || null);
      return created;
    },

    async listProfiles() {
      return unwrap(client.from('profiles').select(PROFILE_COLS).order('created_at', { ascending: true }));
    },

    async updateProfile(id, patch) {
      return unwrap(
        client.from('profiles').update(patch).eq('id', id).select(PROFILE_COLS).single()
      );
    },

    async getContact(userId) {
      const row = await unwrap(
        client.from('private_contacts').select('phone').eq('user_id', userId).maybeSingle()
      );
      return row ? row.phone : null;
    },

    async saveContact(userId, phone) {
      try {
        return await unwrap(
          client.from('private_contacts').upsert({ user_id: userId, phone }, { onConflict: 'user_id' })
        );
      } catch (err) {
        console.warn('Could not save contact:', err.message);
        return null;
      }
    },

    async listEvents() {
      return unwrap(
        client.from('events')
          .select('id,title,venue,starts_at,type,description,host_id,created_at,profiles!events_host_id_fkey(username,handle,car,avatar_color),rsvps(user_id)')
          .order('starts_at', { ascending: true })
      );
    },

    async createEvent(payload) {
      return unwrap(
        client.from('events').insert(payload).select('id').single()
      );
    },

    async deleteEvent(id) {
      return unwrap(client.from('events').delete().eq('id', id));
    },

    async joinEvent(eventId, userId) {
      return unwrap(
        client.from('rsvps').insert({ event_id: eventId, user_id: userId })
      );
    },

    async leaveEvent(eventId, userId) {
      return unwrap(
        client.from('rsvps').delete().eq('event_id', eventId).eq('user_id', userId)
      );
    },

    friendlyError(err) {
      const message = (err && err.message) || 'Something went wrong.';
      if (/invalid login credentials/i.test(message)) return 'Wrong email or password.';
      if (/email not confirmed/i.test(message)) return 'Confirm your email first — check your inbox.';
      if (/user already registered/i.test(message)) return 'An account with this email already exists.';
      if (/profiles_handle_key|duplicate key/i.test(message)) return 'That username is already taken. Try another.';
      if (/password should be at least/i.test(message)) return 'Use at least 8 characters for your password.';
      if (/rate limit|too many/i.test(message)) return 'Too many attempts. Wait a minute and try again.';
      if (/failed to fetch|network/i.test(message)) return 'No connection. Check your internet and try again.';
      return message;
    }
  };

  window.RNStore = RNStore;
})();
