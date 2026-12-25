import { describe, expect, it } from 'vitest';
import { DRAFTS_KEY, readDraft, rememberName, rememberedName, writeDraft } from './drafts';

describe('черновики браузера', () => {
  it('пишет поле и читает его обратно', () => {
    expect(writeDraft('bookingWhen', 'вечером')).toBe(true);
    expect(readDraft('bookingWhen', '')).toBe('вечером');
    expect(localStorage.getItem(DRAFTS_KEY)).toContain('вечером');
  });

  it('имя одно на кабинет, созвон и чат', () => {
    rememberName('Мама');
    expect(rememberedName()).toBe('Мама');
    expect(localStorage.getItem('logoped-name')).toBe('Мама');
    expect(localStorage.getItem('mama-chat-name')).toBe('Мама');
  });
});
