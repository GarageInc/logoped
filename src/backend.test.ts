import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setBackendConfigured } from './api';

const fetchMock = vi.fn();

async function loadBackend(configured: boolean) {
  setBackendConfigured(configured);
  vi.stubGlobal('fetch', fetchMock);
  return import('./backend');
}

beforeEach(() => {
  fetchMock.mockReset();
  setBackendConfigured(false);
});

function rpcOk(data: unknown) {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data, error: null }),
  });
}

describe('хранилище', () => {
  it('без хранилища ничего не шлёт в облако', async () => {
    const backend = await loadBackend(false);
    expect(backend.backendConfigured()).toBe(false);
    expect(await backend.fetchCheckedNannies()).toBeNull();
    expect(await backend.submitBooking({ name: 'Мама', contact: 'tg', when: '', note: '', city: 'Казань' })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('читает только проверенные анкеты и прячет пустой город', async () => {
    const backend = await loadBackend(true);
    rpcOk([
      {
        id: 'nanny-1',
        name: 'Светлана',
        city: '',
        district: 'Советский',
        ages: ['1-3'],
        schedule: ['day'],
        rate: 450,
        experience_years: 4,
        duties: ['сад'],
        about: 'проверена',
      },
      { id: 1, name: 'битая' },
    ]);
    const list = await backend.fetchCheckedNannies();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/rpc/list_checked_nannies',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(list).toHaveLength(1);
    expect(list?.[0]).toMatchObject({ id: 'nanny-1', city: 'Казань', checked: true, demo: false, kind: 'nanny' });
    expect(list?.[0]).not.toHaveProperty('contact');
  });

  it('заявка, анкета, запись и чат идут через закрытые функции', async () => {
    const backend = await loadBackend(true);
    rpcOk('МК-TEST01');

    expect(
      await backend.submitNanny({
        id: 'nanny-2',
        name: 'Няня',
        city: 'Москва',
        district: 'Центр',
        ages: ['3-7'],
        schedule: ['evening'],
        rate: 400,
        experienceYears: 1,
        duties: ['по договорённости'],
        about: 'готова',
        demo: false,
        checked: false,
        kind: 'both',
        contact: 'tg:@nanny',
      }),
    ).toBe('МК-TEST01');
    rpcOk(true);

    await backend.submitNannyRequest({
      nannyId: 'demo-anna',
      nannyName: 'Анна',
      city: 'Казань',
      district: 'Вахитовский',
      momName: 'Мама',
      contact: '7900',
      note: 'вечер',
      need: 'lesson',
    });
    await backend.submitBooking({ name: 'Мама', contact: 'tg', when: 'вторник', note: '', city: 'Казань' });
    await backend.sendChatMessage({
      id: 'm1',
      room: 'MamaChat-abc12',
      name: 'Мама',
      text: 'привет',
      senderKey: 'senderkey1',
      at: 10,
    });
    await backend.trackEvent({ visitorKey: 'visitor01', event: 'visit_new' });

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      '/api/rpc/submit_nanny',
      '/api/rpc/submit_nanny_request',
      '/api/rpc/submit_booking',
      '/api/rpc/send_chat_message',
      '/api/rpc/track_event',
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(
      expect.objectContaining({ p_city: 'Москва', p_contact: 'tg:@nanny', p_kind: 'both' }),
    );
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual(
      expect.objectContaining({ p_need: 'lesson' }),
    );
    expect(JSON.parse(String(fetchMock.mock.calls[4]?.[1]?.body))).toEqual(
      expect.objectContaining({ p_visitor_key: 'visitor01', p_event: 'visit_new' }),
    );
  });

  it('читает только проверенный персонал без контакта', async () => {
    const backend = await loadBackend(true);
    rpcOk([
      { id: 'staff-1', name: 'Ирина', role: 'therapist', city: 'Казань', about: 'занятия' },
      { id: 'staff-2', name: 'Битый', role: 'admin' },
    ]);
    const list = await backend.fetchVerifiedStaff();
    expect(fetchMock).toHaveBeenCalledWith('/api/rpc/list_verified_staff', expect.any(Object));
    expect(list).toEqual([
      { id: 'staff-1', name: 'Ирина', role: 'therapist', city: 'Казань', about: 'занятия', verified: true },
    ]);
    expect(list?.[0]).not.toHaveProperty('contact');
  });

  it('ошибка функции считается неудачей', async () => {
    const backend = await loadBackend(true);
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ data: null, error: { message: 'no' } }),
    });
    expect(await backend.submitBooking({ name: 'Мама', contact: 'tg', when: '', note: '', city: '' })).toBe(false);
  });
});
