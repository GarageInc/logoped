import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc }),
}));

async function loadBackend(configured: boolean) {
  vi.resetModules();
  vi.doMock('@supabase/supabase-js', () => ({
    createClient: () => ({ rpc }),
  }));
  vi.stubEnv('VITE_SUPABASE_URL', configured ? 'https://example.supabase.co' : '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', configured ? 'public-key' : '');
  return import('./backend');
}

beforeEach(() => {
  rpc.mockReset();
});

describe('хранилище', () => {
  it('без ключей ничего не шлёт в облако', async () => {
    const backend = await loadBackend(false);
    expect(backend.backendConfigured()).toBe(false);
    expect(await backend.fetchCheckedNannies()).toBeNull();
    expect(await backend.submitBooking({ name: 'Мама', contact: 'tg', when: '', note: '', city: 'Казань' })).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('читает только проверенные анкеты и прячет пустой город', async () => {
    const backend = await loadBackend(true);
    rpc.mockResolvedValue({
      data: [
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
      ],
      error: null,
    });
    const list = await backend.fetchCheckedNannies();
    expect(rpc).toHaveBeenCalledWith('list_checked_nannies');
    expect(list).toHaveLength(1);
    expect(list?.[0]).toMatchObject({ id: 'nanny-1', city: 'Казань', checked: true, demo: false });
    expect(list?.[0]).not.toHaveProperty('contact');
  });

  it('заявка, анкета, запись и чат идут через закрытые функции', async () => {
    const backend = await loadBackend(true);
    rpc.mockResolvedValue({ data: true, error: null });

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
      contact: 'tg:@nanny',
    });
    await backend.submitNannyRequest({
      nannyId: 'demo-anna',
      nannyName: 'Анна',
      city: 'Казань',
      district: 'Вахитовский',
      momName: 'Мама',
      contact: '7900',
      note: 'вечер',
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

    expect(rpc.mock.calls.map((call) => call[0])).toEqual([
      'submit_nanny',
      'submit_nanny_request',
      'submit_booking',
      'send_chat_message',
      'track_event',
    ]);
    expect(rpc).toHaveBeenCalledWith(
      'submit_nanny',
      expect.objectContaining({ p_city: 'Москва', p_contact: 'tg:@nanny' }),
    );
    expect(rpc).toHaveBeenCalledWith(
      'track_event',
      expect.objectContaining({ p_visitor_key: 'visitor01', p_event: 'visit_new' }),
    );
  });

  it('читает только проверенный персонал без контакта', async () => {
    const backend = await loadBackend(true);
    rpc.mockResolvedValue({
      data: [
        { id: 'staff-1', name: 'Ирина', role: 'therapist', city: 'Казань', about: 'занятия' },
        { id: 'staff-2', name: 'Битый', role: 'admin' },
      ],
      error: null,
    });
    const list = await backend.fetchVerifiedStaff();
    expect(rpc).toHaveBeenCalledWith('list_verified_staff');
    expect(list).toEqual([
      { id: 'staff-1', name: 'Ирина', role: 'therapist', city: 'Казань', about: 'занятия', verified: true },
    ]);
    expect(list?.[0]).not.toHaveProperty('contact');
  });

  it('ошибка функции считается неудачей', async () => {
    const backend = await loadBackend(true);
    rpc.mockResolvedValue({ data: null, error: { message: 'no' } });
    expect(await backend.submitBooking({ name: 'Мама', contact: 'tg', when: '', note: '', city: '' })).toBe(false);
  });
});
