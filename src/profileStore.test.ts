import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportProfileJson,
  importProfileJson,
  loadProfile,
  migrateProfileToAccount,
  rememberHistory,
  saveProfileCard,
} from './profileStore';

beforeEach(() => {
  localStorage.clear();
});

describe('личный кабинет', () => {
  it('сохраняет карточку и историю в браузере', () => {
    saveProfileCard({ name: 'Элина', role: 'therapist', city: 'Казань', contact: 'tg:@elina' });
    rememberHistory({
      kind: 'lesson',
      title: 'Занятие MamaKabinet-abc12',
      detail: 'Логопед',
      ref: 'MamaKabinet-abc12',
    });
    const snapshot = loadProfile();
    expect(snapshot.profile.name).toBe('Элина');
    expect(snapshot.profile.role).toBe('therapist');
    expect(snapshot.events[0]?.title).toBe('Занятие MamaKabinet-abc12');
  });

  it('подхватывает старую запись к логопеду', () => {
    localStorage.setItem('logoped-booking', 'Заявка: Мама\nКонтакт: tg:@mama');
    const snapshot = loadProfile();
    expect(snapshot.events.some((item) => item.kind === 'booking' && item.detail.includes('Мама'))).toBe(true);
  });

  it('выгружает и загружает историю', () => {
    saveProfileCard({ name: 'Няня', role: 'nanny', city: 'Казань', contact: '900' });
    rememberHistory({ kind: 'nanny_profile', title: 'Анкета няни: Нина', detail: 'Казань', ref: 'n1' });
    const raw = exportProfileJson();
    localStorage.clear();
    expect(importProfileJson(raw)).toBe(true);
    expect(loadProfile().profile.name).toBe('Няня');
    expect(loadProfile().events[0]?.ref).toBe('n1');
  });

  it('чужой файл не принимает', () => {
    expect(importProfileJson('{"hello":true}')).toBe(false);
  });

  it('перенос в аккаунт пока не делает', () => {
    const result = migrateProfileToAccount('account-1');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('accounts-not-ready');
    expect(result.snapshot.version).toBe(1);
  });

  it('повторная загрузка не переписывает старую историю', () => {
    localStorage.setItem('logoped-booking', 'Заявка: Мама');
    localStorage.setItem('logoped-notes', 'Задание: звук Р');
    const first = loadProfile();
    const raw = localStorage.getItem('mama-profile');
    const second = loadProfile();
    expect(localStorage.getItem('mama-profile')).toBe(raw);
    expect(second.profileId).toBe(first.profileId);
    expect(second.updatedAt).toBe(first.updatedAt);
    expect(second.events).toHaveLength(first.events.length);
  });

  it('повторная запись блокнота не плодит события', () => {
    rememberHistory({ kind: 'note', title: 'Блокнот', detail: 'Задание: звук Р', ref: 'notes' });
    const first = loadProfile();
    rememberHistory({ kind: 'note', title: 'Блокнот', detail: 'Задание: звук Р', ref: 'notes' });
    const second = loadProfile();
    expect(second.events.filter((item) => item.ref === 'notes')).toHaveLength(1);
    expect(second.updatedAt).toBe(first.updatedAt);
  });
});
