import { describe, expect, it, vi } from 'vitest';
import { loadIceServers, mergeIceServers, sanitizeIceServers } from './iceServers.js';

describe('ICE серверы', () => {
  it('оставляет только stun и turn адреса', () => {
    expect(
      sanitizeIceServers([
        { urls: 'https://example.com' },
        { urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'p' },
      ]),
    ).toEqual([{ urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'u', credential: 'p' }]);
  });

  it('склеивает запасные серверы без повторов', () => {
    const merged = mergeIceServers(
      [{ urls: 'stun:stun.l.google.com:19302' }],
      [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'turn:turn.cloudflare.com:3478', username: 'u', credential: 'p' }],
    );
    expect(merged).toHaveLength(2);
  });

  it('без ключей Cloudflare отдаёт запасной список', async () => {
    const fetchImpl = vi.fn();
    const ice = await loadIceServers({}, fetchImpl);
    expect(ice.cloudflare).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(ice.iceServers.some((item) => String(item.urls).includes('turn.peerjs.com'))).toBe(true);
  });

  it('если Cloudflare не ответил, оставляет PeerJS TURN', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const ice = await loadIceServers({ TURN_KEY_ID: 'kid', TURN_KEY_API_TOKEN: 'token' }, fetchImpl);
    expect(ice.cloudflare).toBe(false);
    expect(ice.iceServers.some((item) => String(item.urls).includes('turn.peerjs.com'))).toBe(true);
    expect(JSON.stringify(ice)).not.toContain('token');
  });

  it('добавляет Cloudflare TURN и сохраняет PeerJS', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          iceServers: [
            {
              urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'],
              username: 'cf-user',
              credential: 'cf-pass',
            },
          ],
        }),
        { status: 201 },
      ),
    );
    const ice = await loadIceServers({ TURN_KEY_ID: 'kid', TURN_KEY_API_TOKEN: 'secret-token' }, fetchImpl);
    expect(ice.cloudflare).toBe(true);
    expect(ice.iceServers.some((item) => String(item.urls).includes('turn.peerjs.com'))).toBe(true);
    expect(ice.iceServers.some((item) => item.username === 'cf-user')).toBe(true);
    expect(JSON.stringify(ice)).not.toContain('secret-token');
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
