import { randomHex } from './ids';
import { loadPostedNannies } from './nannies';
import { readLocal, writeLocal } from './storage';

export const PROFILE_KEY = 'mama-profile';
export const PROFILE_VERSION = 1;

export type ProfileRole = 'mama' | 'nanny' | 'therapist';

export type HistoryKind = 'nanny_request' | 'booking' | 'nanny_profile' | 'lesson' | 'chat' | 'note';

export type ProfileCard = {
  name: string;
  role: ProfileRole;
  city: string;
  contact: string;
};

export type HistoryEvent = {
  id: string;
  kind: HistoryKind;
  title: string;
  detail: string;
  at: number;
  ref?: string;
};

export type ProfileSnapshot = {
  version: typeof PROFILE_VERSION;
  profileId: string;
  updatedAt: number;
  profile: ProfileCard;
  events: HistoryEvent[];
};

export type ProfileMigration =
  | {
      ok: false;
      reason: 'not-signed-in';
      snapshot: ProfileSnapshot;
    }
  | {
      ok: true;
      snapshot: ProfileSnapshot;
    };

const HISTORY_LIMIT = 300;

const ROLE_LABEL: Record<ProfileRole, string> = {
  mama: 'Мама',
  nanny: 'Няня',
  therapist: 'Логопед',
};

export function profileRoleLabel(role: ProfileRole) {
  return ROLE_LABEL[role];
}

export function isProfileRole(value: unknown): value is ProfileRole {
  return value === 'mama' || value === 'nanny' || value === 'therapist';
}

function emptyProfile(): ProfileCard {
  return { name: '', role: 'mama', city: '', contact: '' };
}

function emptySnapshot(): ProfileSnapshot {
  return {
    version: PROFILE_VERSION,
    profileId: randomHex(8),
    updatedAt: Date.now(),
    profile: emptyProfile(),
    events: [],
  };
}

function clip(value: string, max: number) {
  return value.trim().slice(0, max);
}

function isHistoryEvent(value: unknown): value is HistoryEvent {
  if (!value || typeof value !== 'object') return false;
  const item = value as HistoryEvent;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    item.id.length <= 64 &&
    (item.kind === 'nanny_request' ||
      item.kind === 'booking' ||
      item.kind === 'nanny_profile' ||
      item.kind === 'lesson' ||
      item.kind === 'chat' ||
      item.kind === 'note') &&
    typeof item.title === 'string' &&
    item.title.length > 0 &&
    item.title.length <= 120 &&
    typeof item.detail === 'string' &&
    item.detail.length <= 2000 &&
    typeof item.at === 'number' &&
    Number.isFinite(item.at) &&
    (item.ref === undefined || (typeof item.ref === 'string' && item.ref.length <= 80))
  );
}

export function isProfileSnapshot(value: unknown): value is ProfileSnapshot {
  return isSnapshot(value);
}

function isSnapshot(value: unknown): value is ProfileSnapshot {
  if (!value || typeof value !== 'object') return false;
  const item = value as ProfileSnapshot;
  return (
    item.version === PROFILE_VERSION &&
    typeof item.profileId === 'string' &&
    item.profileId.length >= 8 &&
    item.profileId.length <= 64 &&
    typeof item.updatedAt === 'number' &&
    Number.isFinite(item.updatedAt) &&
    Boolean(item.profile) &&
    typeof item.profile.name === 'string' &&
    isProfileRole(item.profile.role) &&
    typeof item.profile.city === 'string' &&
    typeof item.profile.contact === 'string' &&
    Array.isArray(item.events) &&
    item.events.every(isHistoryEvent)
  );
}

function readSnapshot(): ProfileSnapshot {
  try {
    const raw = readLocal(PROFILE_KEY);
    if (!raw) return emptySnapshot();
    const parsed = JSON.parse(raw) as unknown;
    return isSnapshot(parsed) ? parsed : emptySnapshot();
  } catch {
    return emptySnapshot();
  }
}

function writeSnapshot(snapshot: ProfileSnapshot) {
  const next = {
    ...snapshot,
    updatedAt: Date.now(),
    events: snapshot.events.slice(0, HISTORY_LIMIT),
  };
  const saved = writeLocal(PROFILE_KEY, JSON.stringify(next));
  if (saved && typeof window !== 'undefined') window.dispatchEvent(new Event('mama-profile-changed'));
  return saved ? next : snapshot;
}

function sameHistory(current: HistoryEvent, next: HistoryEvent) {
  return current.kind === next.kind && current.title === next.title && current.detail === next.detail && current.ref === next.ref;
}

function findByRef(events: HistoryEvent[], next: HistoryEvent) {
  if (!next.ref) return undefined;
  return events.find((item) => item.kind === next.kind && item.ref === next.ref);
}

function upsertEvent(events: HistoryEvent[], next: HistoryEvent) {
  const current = findByRef(events, next);
  if (current && sameHistory(current, next)) return events;
  const kept = current ? { ...next, id: current.id, at: next.at || current.at } : next;
  const rest = next.ref ? events.filter((item) => !(item.kind === next.kind && item.ref === next.ref)) : events;
  return [kept, ...rest].sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT);
}

function readChatPreview(room: string) {
  try {
    const raw = readLocal(`mama-chat-${room}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const last = parsed[parsed.length - 1] as { text?: unknown; at?: unknown };
    const text = typeof last?.text === 'string' ? last.text : '';
    const at = typeof last?.at === 'number' && Number.isFinite(last.at) ? last.at : Date.now();
    if (!text.trim()) return null;
    return { at, detail: `${parsed.length} сообщ. Последнее: ${text}`.slice(0, 2000) };
  } catch {
    return null;
  }
}

function localKeys() {
  const keys: string[] = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) keys.push(key);
    }
  } catch {
    return keys;
  }
  return keys;
}

export function syncLegacyHistory(snapshot = readSnapshot()) {
  let events = snapshot.events;
  const booking = readLocal('logoped-booking');
  if (booking?.trim()) {
    events = upsertEvent(events, {
      id: 'legacy-booking',
      kind: 'booking',
      title: 'Запись к логопеду',
      detail: booking.trim().slice(0, 2000),
      at: snapshot.updatedAt,
      ref: 'booking',
    });
  }
  for (const key of localKeys()) {
    if (!key.startsWith('mama-nanny-request-')) continue;
    const detail = readLocal(key)?.trim();
    if (!detail) continue;
    const ref = key.slice('mama-nanny-request-'.length);
    events = upsertEvent(events, {
      id: `legacy-request-${ref}`.slice(0, 64),
      kind: 'nanny_request',
      title: 'Заявка няне',
      detail: detail.slice(0, 2000),
      at: snapshot.updatedAt,
      ref,
    });
  }
  for (const nanny of loadPostedNannies()) {
    events = upsertEvent(events, {
      id: `legacy-nanny-${nanny.id}`.slice(0, 64),
      kind: 'nanny_profile',
      title: `Анкета: ${nanny.name}`,
      detail: `${nanny.city}, ${nanny.district}`,
      at: snapshot.updatedAt,
      ref: nanny.id,
    });
  }
  for (const key of localKeys()) {
    if (!key.startsWith('mama-chat-') || key === 'mama-chat-sender' || key === 'mama-chat-name') continue;
    const room = key.slice('mama-chat-'.length);
    const preview = readChatPreview(room);
    if (!preview) continue;
    events = upsertEvent(events, {
      id: `legacy-chat-${room}`.slice(0, 64),
      kind: 'chat',
      title: `Чат ${room}`,
      detail: preview.detail,
      at: preview.at,
      ref: room,
    });
  }
  const notes = readLocal('logoped-notes')?.trim();
  if (notes && notes !== 'Домашнее задание:') {
    events = upsertEvent(events, {
      id: 'legacy-note',
      kind: 'note',
      title: 'Блокнот',
      detail: notes.slice(0, 2000),
      at: snapshot.updatedAt,
      ref: 'notes',
    });
  }
  if (events === snapshot.events) return snapshot;
  return writeSnapshot({ ...snapshot, events });
}

export function loadProfile() {
  const raw = readLocal(PROFILE_KEY);
  let snapshot = readSnapshot();
  if (!raw) snapshot = writeSnapshot(snapshot);
  return syncLegacyHistory(snapshot);
}

export function saveProfileCard(profile: ProfileCard) {
  const current = loadProfile();
  return writeSnapshot({
    ...current,
    profile: {
      name: clip(profile.name, 80),
      role: isProfileRole(profile.role) ? profile.role : 'mama',
      city: clip(profile.city, 80),
      contact: clip(profile.contact, 80),
    },
  });
}

export function rememberChatRoom(room: string, messages: { text: string; at: number }[]) {
  if (!room.trim() || messages.length === 0) return loadProfile();
  const last = messages[messages.length - 1];
  return rememberHistory({
    kind: 'chat',
    title: `Чат ${room.trim()}`,
    detail: `${messages.length} сообщ. Последнее: ${last.text}`,
    ref: room.trim(),
    at: last.at,
  });
}

export function rememberHistory(input: {
  kind: HistoryKind;
  title: string;
  detail: string;
  ref?: string;
  at?: number;
}) {
  const current = loadProfile();
  const event: HistoryEvent = {
    id: randomHex(6),
    kind: input.kind,
    title: clip(input.title, 120) || 'Запись',
    detail: input.detail.trim().slice(0, 2000),
    at: input.at ?? Date.now(),
    ref: input.ref,
  };
  const events = upsertEvent(current.events, event);
  if (events === current.events) return current;
  return writeSnapshot({
    ...current,
    events,
  });
}

export function exportProfileJson() {
  return JSON.stringify(loadProfile(), null, 2);
}

export function importProfileJson(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isSnapshot(parsed)) return false;
    writeSnapshot(parsed);
    return true;
  } catch {
    return false;
  }
}

export function migrateProfileToAccount(accountId: string): ProfileMigration {
  const snapshot = loadProfile();
  if (!accountId.trim()) {
    return { ok: false, reason: 'not-signed-in', snapshot };
  }
  return { ok: true, snapshot };
}

function eventKey(item: HistoryEvent) {
  return item.ref ? `${item.kind}:${item.ref}` : item.id;
}

export function mergeHistoryEvents(left: HistoryEvent[], right: HistoryEvent[]) {
  const merged = new Map<string, HistoryEvent>();
  for (const item of [...left, ...right]) {
    const key = eventKey(item);
    const current = merged.get(key);
    if (!current || item.at >= current.at) merged.set(key, item);
  }
  return [...merged.values()].sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT);
}

function snapshotBlank(snapshot: ProfileSnapshot) {
  return (
    !snapshot.profile.name.trim() &&
    !snapshot.profile.city.trim() &&
    !snapshot.profile.contact.trim() &&
    snapshot.events.length === 0
  );
}

export function mergeAccountSnapshot(remote: ProfileSnapshot | null) {
  const local = loadProfile();
  if (!remote || !isSnapshot(remote)) return local;
  const newer =
    snapshotBlank(local) && !snapshotBlank(remote)
      ? remote
      : snapshotBlank(remote)
        ? local
        : remote.updatedAt > local.updatedAt
          ? remote
          : local;
  const next = {
    ...newer,
    profileId: local.profileId,
    events: mergeHistoryEvents(local.events, remote.events),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
  writeSnapshot(next);
  return next;
}
