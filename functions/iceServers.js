const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
    username: 'peerjs',
    credential: 'peerjsp',
  },
];

function asUrls(value) {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim());
}

function isIceUrl(url) {
  return /^(stun|stuns|turn|turns):/i.test(url);
}

export function defaultIceServers() {
  return DEFAULT_ICE_SERVERS.map((item) => ({ ...item, urls: Array.isArray(item.urls) ? [...item.urls] : item.urls }));
}

export function sanitizeIceServers(value) {
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  const clean = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const urls = asUrls(item.urls).filter(isIceUrl);
    if (!urls.length) continue;
    const next = { urls: urls.length === 1 ? urls[0] : urls };
    if (typeof item.username === 'string' && item.username) next.username = item.username;
    if (typeof item.credential === 'string' && item.credential) next.credential = item.credential;
    clean.push(next);
  }
  return clean;
}

function iceKey(server) {
  const urls = asUrls(server.urls).slice().sort().join('|');
  return `${urls}|${server.username || ''}`;
}

export function mergeIceServers(base, extra) {
  const merged = [];
  const seen = new Set();
  for (const item of [...sanitizeIceServers(base), ...sanitizeIceServers(extra)]) {
    const key = iceKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

export async function loadIceServers(env = {}, fetchImpl = fetch) {
  const base = defaultIceServers();
  const keyId = String(env.TURN_KEY_ID || '').trim();
  const token = String(env.TURN_KEY_API_TOKEN || '').trim();
  if (!keyId || !token) return { iceServers: base, cloudflare: false };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetchImpl(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: 14400 }),
        signal: controller.signal,
      },
    );
    if (!response.ok) return { iceServers: base, cloudflare: false };
    const payload = await response.json();
    const extra = sanitizeIceServers(payload?.iceServers);
    if (!extra.some((item) => asUrls(item.urls).some((url) => /^turns?:/i.test(url)))) {
      return { iceServers: mergeIceServers(base, extra), cloudflare: extra.length > 0 };
    }
    return { iceServers: mergeIceServers(base, extra), cloudflare: true };
  } catch {
    return { iceServers: base, cloudflare: false };
  } finally {
    clearTimeout(timer);
  }
}
