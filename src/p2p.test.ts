import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  currentIceServers,
  isCameraError,
  isUnavailableId,
  openCamera,
  peerErrorText,
  prepareIce,
  resetIceServers,
} from './p2p';
import { mockCamera } from './test/media';

afterEach(() => {
  resetIceServers();
  vi.unstubAllGlobals();
});

describe('ошибки созвона', () => {
  it('узнаёт занятый id комнаты', () => {
    expect(isUnavailableId({ type: 'unavailable-id', message: 'ID is taken' })).toBe(true);
    expect(isUnavailableId(new Error('network'))).toBe(false);
  });

  it('узнаёт отказ камеры', () => {
    expect(isCameraError(new Error('Permission denied'))).toBe(true);
    expect(isCameraError(new Error('peer-unavailable'))).toBe(false);
  });

  it('переводит ошибки по-русски', () => {
    expect(peerErrorText({ type: 'unavailable-id' }, 'ошибка')).toContain('уже открыта');
    expect(peerErrorText({ type: 'peer-unavailable' }, 'ошибка')).toContain('ещё не в комнате');
    expect(peerErrorText(new Error('network failed'), 'ошибка')).toContain('Нет связи');
    expect(peerErrorText(new Error('NotAllowedError permission'), 'ошибка')).toContain('Разрешите камеру');
    expect(peerErrorText(new Error('unknown'), 'запасной текст')).toBe('запасной текст');
  });

  it('просит заднюю камеру, когда её выбрали', async () => {
    const { getUserMedia } = mockCamera();
    await openCamera('environment');
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ facingMode: 'environment' }),
      }),
    );
    vi.restoreAllMocks();
  });

  it('если /api/ice молчит, остаются Google STUN и PeerJS TURN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('offline')),
    );
    await prepareIce();
    const urls = currentIceServers().flatMap((item) => (Array.isArray(item.urls) ? item.urls : [item.urls]));
    expect(urls.some((url) => url.includes('stun.l.google.com'))).toBe(true);
    expect(urls.some((url) => url.includes('turn.peerjs.com'))).toBe(true);
  });

  it('добавляет Cloudflare TURN и не выкидывает PeerJS', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            iceServers: [
              {
                urls: 'turn:turn.cloudflare.com:3478?transport=udp',
                username: 'cf-user',
                credential: 'cf-pass',
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );
    await prepareIce();
    const servers = currentIceServers();
    expect(servers.some((item) => item.username === 'cf-user')).toBe(true);
    expect(servers.some((item) => String(item.urls).includes('turn.peerjs.com'))).toBe(true);
  });
});
