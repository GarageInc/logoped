import { useState } from 'react';
import { readLocal, writeLocal } from './storage';

export const DRAFTS_KEY = 'mama-drafts';

export type DraftMap = Record<string, unknown>;

function loadDrafts(): DraftMap {
  try {
    const raw = readLocal(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as DraftMap) : {};
  } catch {
    return {};
  }
}

export function readDraft<T>(key: string, fallback: T): T {
  const drafts = loadDrafts();
  return key in drafts ? (drafts[key] as T) : fallback;
}

export function writeDraft(key: string, value: unknown) {
  const next = { ...loadDrafts(), [key]: value };
  return writeLocal(DRAFTS_KEY, JSON.stringify(next));
}

function profileField(field: 'name' | 'contact' | 'city') {
  try {
    const raw = readLocal('mama-profile');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { profile?: Record<string, unknown> };
    const value = parsed.profile?.[field];
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}

export function rememberedName() {
  return readDraft('name', '') || readLocal('logoped-name') || readLocal('mama-chat-name') || profileField('name') || '';
}

export function rememberedContact() {
  return readDraft('contact', '') || profileField('contact') || '';
}

export function rememberedCity(fallback: string) {
  return readDraft('city', '') || profileField('city') || fallback;
}

export function rememberName(value: string) {
  writeDraft('name', value);
  writeLocal('logoped-name', value);
  writeLocal('mama-chat-name', value);
}

export function useDraft<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readDraft(key, fallback));
  const setDraft = (next: T | ((current: T) => T)) => {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (item: T) => T)(current) : next;
      writeDraft(key, resolved);
      return resolved;
    });
  };
  return [value, setDraft] as const;
}

export function useRememberedName(fallback = '') {
  const [value, setValue] = useState(() => rememberedName() || fallback);
  const setName = (next: string) => {
    setValue(next);
    rememberName(next);
  };
  return [value, setName] as const;
}
