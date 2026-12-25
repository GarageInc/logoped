import { isAccountSnapshot } from './snapshot.js';
import { loadIceServers } from './iceServers.js';
import { handleTelegramUpdate, pingSiteRequest, telegramDeps } from './careBot.js';

const PUBLIC_RPC = new Set([
  'list_verified_staff',
  'list_checked_nannies',
  'submit_nanny',
  'submit_nanny_request',
  'submit_booking',
  'list_chat_messages',
  'send_chat_message',
  'track_event',
]);

const ACCOUNT_RPC = new Set(['load_account_cabinet', 'save_account_cabinet']);

const ADMIN_RPC = new Set([
  'admin_whoami',
  'admin_list_nanny_requests',
  'admin_list_bookings',
  'admin_list_nannies',
  'admin_set_nanny_checked',
  'admin_list_staff',
  'admin_save_staff',
  'admin_set_staff_verified',
  'admin_list_chat_rooms',
  'admin_list_chat_messages',
  'admin_list_visitors',
  'admin_overview',
  'admin_list_events',
]);

const WRITE_RPC = new Set([
  'submit_nanny',
  'submit_nanny_request',
  'submit_booking',
  'send_chat_message',
  'save_account_cabinet',
  'admin_set_nanny_checked',
  'admin_save_staff',
  'admin_set_staff_verified',
]);

const COOKIE = {
  admin: 'mama_admin_session',
  account: 'mama_account_session',
};

const rateStore = new Map();

function json(data, status = 200, cookies = []) {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(data), { status, headers });
}

function supabaseEnv(env) {
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY || '').trim();
  return { url, key, ready: Boolean(url && key) };
}

function clientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  );
}

function rateLimit(ip, bucket, limit, windowMs, store = rateStore) {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const current = store.get(key);
  if (!current || now - current.start >= windowMs) {
    store.set(key, { start: now, hits: 1 });
    return true;
  }
  if (current.hits >= limit) return false;
  current.hits += 1;
  return true;
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

function cookieName(kind, part) {
  return `${COOKIE[kind]}_${part}`;
}

function readSession(request, kind) {
  const cookies = parseCookies(request.headers.get('cookie'));
  const access = cookies[cookieName(kind, 'access')];
  const refresh = cookies[cookieName(kind, 'refresh')];
  const expires = Number(cookies[cookieName(kind, 'exp')] || 0);
  if (!access || !refresh) return null;
  return { access_token: access, refresh_token: refresh, expires_at: Number.isFinite(expires) ? expires : 0 };
}

function cookieFlags(request, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function sessionCookies(kind, session, request) {
  const flags = cookieFlags(request, session ? 2592000 : 0);
  if (!session) {
    return [
      `${cookieName(kind, 'access')}=; ${flags}`,
      `${cookieName(kind, 'refresh')}=; ${flags}`,
      `${cookieName(kind, 'exp')}=; ${flags}`,
    ];
  }
  return [
    `${cookieName(kind, 'access')}=${encodeURIComponent(session.access_token)}; ${flags}`,
    `${cookieName(kind, 'refresh')}=${encodeURIComponent(session.refresh_token)}; ${flags}`,
    `${cookieName(kind, 'exp')}=${encodeURIComponent(String(session.expires_at || 0))}; ${flags}`,
  ];
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function supabaseFetch(env, path, { method = 'POST', token, body } = {}) {
  const { url, key } = supabaseEnv(env);
  const headers = {
    apikey: key,
    Authorization: `Bearer ${token || key}`,
    'Content-Type': 'application/json',
  };
  const response = await fetch(`${url}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { ok: response.ok, status: response.status, data };
}

async function refreshSession(env, session) {
  if (!session?.refresh_token) return null;
  const result = await supabaseFetch(env, '/auth/v1/token?grant_type=refresh_token', {
    body: { refresh_token: session.refresh_token },
  });
  if (!result.ok || !result.data?.access_token) return null;
  return {
    access_token: result.data.access_token,
    refresh_token: result.data.refresh_token || session.refresh_token,
    expires_at: Date.now() + Number(result.data.expires_in || 3600) * 1000,
  };
}

async function liveSession(env, request, kind) {
  const session = readSession(request, kind);
  if (!session) return { session: null, cookies: [] };
  if (session.expires_at && session.expires_at > Date.now() + 30000) return { session, cookies: [] };
  const next = await refreshSession(env, session);
  if (!next) return { session: null, cookies: sessionCookies(kind, null, request) };
  return { session: next, cookies: sessionCookies(kind, next, request) };
}

async function authUser(env, token) {
  const result = await supabaseFetch(env, '/auth/v1/user', { method: 'GET', token });
  if (!result.ok || !result.data?.id) return null;
  return { id: result.data.id, email: result.data.email || '' };
}

function sessionFromAuth(data) {
  if (!data?.access_token || !data?.refresh_token) return null;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
}

export async function handleCabinetApi(request, env = {}, store = rateStore) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return json({ ok: false }, 404);

  const { ready } = supabaseEnv(env);
  const ip = clientIp(request);

  if (url.pathname === '/api/health' && request.method === 'GET') {
    return json({ ok: ready }, ready ? 200 : 503);
  }

  if (url.pathname === '/api/ice' && request.method === 'GET') {
    if (!rateLimit(ip, 'ice', 40, 60000, store)) return json({ ok: false, reason: 'rate' }, 429);
    const ice = await loadIceServers(env);
    return json({ ok: true, iceServers: ice.iceServers, cloudflare: ice.cloudflare });
  }

  if (url.pathname === '/api/telegram' && request.method === 'POST') {
    const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) return json({ ok: false, reason: 'no-bot' }, 503);
    if (request.headers.get('x-telegram-bot-api-secret-token') !== webhookSecret) {
      return json({ ok: false }, 401);
    }
    if (!rateLimit(ip, 'telegram', 300, 60000, store)) return json({ ok: false, reason: 'rate' }, 429);
    const deps = telegramDeps(env);
    if (!deps.ready) return json({ ok: false, reason: 'no-bot' }, 503);
    const update = await readJson(request);
    if (!update) return json({ ok: false }, 400);
    await handleTelegramUpdate(update, deps);
    return json({ ok: true });
  }

  if (!ready) return json({ ok: false, reason: 'no-backend' }, 503);

  if (url.pathname === '/api/auth/session' && request.method === 'GET') {
    const kind = url.searchParams.get('kind') === 'admin' ? 'admin' : 'account';
    const live = await liveSession(env, request, kind);
    if (!live.session) return json({ ok: false }, 401, live.cookies);
    const user = await authUser(env, live.session.access_token);
    if (!user) return json({ ok: false }, 401, sessionCookies(kind, null, request));
    return json({ ok: true, user }, 200, live.cookies);
  }

  if (url.pathname === '/api/auth/sign-out' && request.method === 'POST') {
    const body = (await readJson(request)) || {};
    const kind = body.kind === 'admin' ? 'admin' : 'account';
    return json({ ok: true }, 200, sessionCookies(kind, null, request));
  }

  if ((url.pathname === '/api/auth/sign-in' || url.pathname === '/api/auth/sign-up') && request.method === 'POST') {
    if (!rateLimit(ip, 'auth', 10, 60000, store)) return json({ ok: false, reason: 'rate' }, 429);
    const body = (await readJson(request)) || {};
    const kind = body.kind === 'admin' ? 'admin' : 'account';
    if (url.pathname === '/api/auth/sign-up' && kind !== 'account') return json({ ok: false }, 400);
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    if (!email || !password) return json({ ok: false, reason: 'auth' }, 400);
    const path = url.pathname === '/api/auth/sign-up' ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password';
    const result = await supabaseFetch(env, path, { body: { email, password } });
    if (!result.ok) return json({ ok: false, reason: 'auth' }, 401);
    const session = sessionFromAuth(result.data);
    if (!session) return json({ ok: true, needsConfirm: true });
    return json({ ok: true, needsConfirm: false, user: { id: result.data.user?.id || '', email } }, 200, sessionCookies(kind, session, request));
  }

  const rpcMatch = url.pathname.match(/^\/api\/rpc\/([a-z0-9_]+)$/);
  if (!rpcMatch || request.method !== 'POST') return json({ ok: false }, 404);
  const name = rpcMatch[1];
  const kind = ADMIN_RPC.has(name) ? 'admin' : ACCOUNT_RPC.has(name) ? 'account' : PUBLIC_RPC.has(name) ? 'public' : '';
  if (!kind) return json({ ok: false, reason: 'unknown' }, 404);

  const bucket = name === 'track_event' ? 'track' : WRITE_RPC.has(name) ? 'write' : 'read';
  const limit = bucket === 'write' ? 30 : bucket === 'track' ? 40 : 120;
  if (!rateLimit(ip, bucket, limit, 60000, store)) return json({ ok: false, reason: 'rate' }, 429);

  let token = '';
  let cookies = [];
  if (kind !== 'public') {
    const live = await liveSession(env, request, kind);
    cookies = live.cookies;
    if (!live.session) return json({ data: null, error: { message: 'not signed in' } }, 401, cookies);
    token = live.session.access_token;
  }

  const args = (await readJson(request)) || {};
  if (name === 'save_account_cabinet' && !isAccountSnapshot(args.p_snapshot)) {
    return json({ data: null, error: { message: 'bad snapshot' } }, 400, cookies);
  }
  const result = await supabaseFetch(env, `/rest/v1/rpc/${name}`, { token, body: args });
  if (!result.ok) return json({ data: null, error: { message: 'rpc failed', detail: result.data } }, result.status, cookies);
  if (name === 'submit_nanny_request' && result.data === true) {
    try {
      await pingSiteRequest(telegramDeps(env), String(args.p_nanny_id || ''), {
        mom_name: String(args.p_mom_name || ''),
        contact: String(args.p_contact || ''),
      });
    } catch {
      // Request already saved. Bot ping is extra.
    }
  }
  return json({ data: result.data, error: null }, 200, cookies);
}

export function resetCabinetRateLimit(store = rateStore) {
  store.clear();
}
