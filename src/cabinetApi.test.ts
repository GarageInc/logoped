import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleCabinetApi, resetCabinetRateLimit } from '../functions/cabinetApi.js';

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'server-only-key',
};

const fetchMock = vi.fn();

beforeEach(() => {
  resetCabinetRateLimit();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('прокси кабинета', () => {
  it('без серверных ключей health отвечает отказом', async () => {
    const response = await handleCabinetApi(new Request('http://cabinet.local/api/health'), {});
    expect(response.status).toBe(503);
  });

  it('открытый ключ на клиент не отдаёт', async () => {
    const response = await handleCabinetApi(new Request('http://cabinet.local/api/health'), env);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(JSON.stringify(body)).not.toContain('server-only-key');
    expect(JSON.stringify(body)).not.toContain('example.supabase.co');
  });

  it('чужую функцию не пропускает', async () => {
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/rpc/drop_everything', { method: 'POST', body: '{}' }),
      env,
    );
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('публичную запись режет после лимита', async () => {
    fetchMock.mockImplementation(() => new Response('true', { status: 200 }));
    const store = new Map();
    for (let index = 0; index < 30; index += 1) {
      const response = await handleCabinetApi(
        new Request('http://cabinet.local/api/rpc/submit_booking', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.1.1.1' },
          body: JSON.stringify({ p_name: 'Мама' }),
        }),
        env,
        store,
      );
      expect(response.status).toBe(200);
    }
    const blocked = await handleCabinetApi(
      new Request('http://cabinet.local/api/rpc/submit_booking', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.1.1.1' },
        body: JSON.stringify({ p_name: 'Мама' }),
      }),
      env,
      store,
    );
    expect(blocked.status).toBe(429);
  });

  it('битый снимок аккаунта не сохраняет', async () => {
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/rpc/save_account_cabinet', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: 'mama_account_session_access=token; mama_account_session_refresh=refresh; mama_account_session_exp=9999999999999',
        },
        body: JSON.stringify({ p_snapshot: { version: 1 } }),
      }),
      env,
    );
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('без ключей Cloudflare ice всё равно отдаёт PeerJS TURN', async () => {
    const response = await handleCabinetApi(new Request('http://cabinet.local/api/ice'), {});
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.cloudflare).toBe(false);
    expect(JSON.stringify(body.iceServers)).toContain('turn.peerjs.com');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('без секрета webhook бот молчит', async () => {
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/telegram', { method: 'POST', body: '{}' }),
      { ...env, TELEGRAM_BOT_TOKEN: 'bot-token', CARE_BOT_SECRET: 'care-secret-value' },
    );
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('чужой вызов бота закрывает секрет webhook', async () => {
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/telegram', { method: 'POST', body: '{}' }),
      { ...env, TELEGRAM_BOT_TOKEN: 'bot-token', CARE_BOT_SECRET: 'care-secret-value', TELEGRAM_WEBHOOK_SECRET: 'hook-secret' },
    );
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('care_bot через публичный прокси не открывает', async () => {
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/rpc/care_bot', { method: 'POST', body: '{}' }),
      env,
    );
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('webhook бота отвечает на start и не светит токен', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes('/rpc/care_bot')) {
        return new Response(JSON.stringify({ chat_id: '100', role: '', step: 'start', draft: {} }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    const response = await handleCabinetApi(
      new Request('http://cabinet.local/api/telegram', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'hook-secret' },
        body: JSON.stringify({ message: { chat: { id: 100 }, from: { first_name: 'Мама' }, text: '/start' } }),
      }),
      { ...env, TELEGRAM_BOT_TOKEN: 'bot-token', CARE_BOT_SECRET: 'care-secret-value', TELEGRAM_WEBHOOK_SECRET: 'hook-secret' },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(JSON.stringify(body)).not.toContain('bot-token');
    expect(JSON.stringify(body)).not.toContain('care-secret-value');
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('api.telegram.org'))).toBe(true);
  });

  it('если Cloudflare TURN недоступен, ice оставляет запасной список', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const response = await handleCabinetApi(new Request('http://cabinet.local/api/ice'), {
      TURN_KEY_ID: 'kid',
      TURN_KEY_API_TOKEN: 'turn-secret',
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.cloudflare).toBe(false);
    expect(JSON.stringify(body.iceServers)).toContain('turn.peerjs.com');
    expect(JSON.stringify(body)).not.toContain('turn-secret');
  });
});
