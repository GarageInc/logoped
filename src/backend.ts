import { apiRpc, backendConfigured } from './api';
import { randomHex } from './ids';
import { DEFAULT_CITY, isNannyKind, type CareNeed, type ChildAge, type Nanny, type Schedule } from './nannies';
import { isStaffRole, type StaffMember } from './staff';
import { readLocal, writeLocal } from './storage';

export { backendConfigured };

type CheckedNannyRow = {
  id: string;
  name: string;
  city?: string;
  district: string;
  ages: ChildAge[];
  schedule: Schedule[];
  rate: number;
  experience_years: number;
  duties: string[];
  about: string;
  kind?: string;
};

export async function fetchVerifiedStaff(): Promise<StaffMember[] | null> {
  if (!backendConfigured()) return null;
  const { data, error } = await apiRpc('list_verified_staff');
  if (error || !Array.isArray(data)) return null;
  return data
    .filter((row) => row && typeof row.id === 'string' && typeof row.name === 'string' && isStaffRole(row.role))
    .map((row) => ({
      id: row.id,
      name: row.name,
      role: row.role,
      city: typeof row.city === 'string' ? row.city : '',
      about: typeof row.about === 'string' ? row.about : '',
      verified: true,
    }));
}

export async function fetchCheckedNannies(): Promise<Nanny[] | null> {
  if (!backendConfigured()) return null;
  const { data, error } = await apiRpc('list_checked_nannies');
  if (error || !Array.isArray(data)) return null;
  return (data as CheckedNannyRow[])
    .filter((row) => row && typeof row.id === 'string' && typeof row.name === 'string')
    .map((row) => ({
      id: row.id,
      name: row.name,
      city: typeof row.city === 'string' && row.city.trim() ? row.city : DEFAULT_CITY,
      district: row.district,
      ages: row.ages,
      schedule: row.schedule,
      rate: row.rate,
      experienceYears: row.experience_years,
      duties: row.duties,
      about: row.about,
      demo: false,
      checked: true,
      kind: isNannyKind(row.kind) ? row.kind : 'nanny',
    }));
}

export async function submitNanny(nanny: Nanny) {
  if (!backendConfigured() || !nanny.contact) return false;
  const { data, error } = await apiRpc('submit_nanny', {
    p_id: nanny.id,
    p_name: nanny.name,
    p_district: nanny.district,
    p_ages: nanny.ages,
    p_schedule: nanny.schedule,
    p_rate: nanny.rate,
    p_about: nanny.about,
    p_contact: nanny.contact,
    p_city: nanny.city || DEFAULT_CITY,
    p_kind: nanny.kind || 'nanny',
  });
  if (error) return false;
  if (typeof data === 'string' && data.trim()) return data.trim();
  return data === true;
}

export async function submitNannyRequest(input: {
  nannyId: string;
  nannyName: string;
  city: string;
  district: string;
  momName: string;
  contact: string;
  note: string;
  need?: CareNeed;
}) {
  if (!backendConfigured()) return false;
  const { data, error } = await apiRpc('submit_nanny_request', {
    p_nanny_id: input.nannyId,
    p_nanny_name: input.nannyName,
    p_district: input.district,
    p_mom_name: input.momName,
    p_contact: input.contact,
    p_note: input.note,
    p_city: input.city || DEFAULT_CITY,
    p_need: input.need || 'sit',
  });
  return !error && data === true;
}

export async function submitBooking(input: { name: string; contact: string; when: string; note: string; city: string }) {
  if (!backendConfigured()) return false;
  const { data, error } = await apiRpc('submit_booking', {
    p_name: input.name,
    p_contact: input.contact,
    p_when: input.when,
    p_note: input.note,
    p_city: input.city || DEFAULT_CITY,
  });
  return !error && data === true;
}

export type RemoteChatMessage = {
  id: string;
  name: string;
  text: string;
  at: number;
  mine: boolean;
};

export async function fetchChatMessages(room: string, senderKey: string): Promise<RemoteChatMessage[] | null> {
  if (!backendConfigured()) return null;
  const { data, error } = await apiRpc('list_chat_messages', { p_room: room });
  if (error || !Array.isArray(data)) return null;
  return data
    .filter((row) => row && typeof row.id === 'string' && typeof row.body === 'string')
    .map((row) => ({
      id: String(row.id),
      name: String(row.name ?? 'Гость'),
      text: String(row.body),
      at: Number(row.sent_at),
      mine: String(row.sender_key) === senderKey,
    }));
}

export async function sendChatMessage(input: {
  id: string;
  room: string;
  name: string;
  text: string;
  senderKey: string;
  at: number;
}) {
  if (!backendConfigured()) return false;
  const { data, error } = await apiRpc('send_chat_message', {
    p_id: input.id,
    p_room: input.room,
    p_name: input.name,
    p_body: input.text,
    p_sender_key: input.senderKey,
    p_sent_at: input.at,
  });
  return !error && data === true;
}

export async function trackEvent(input: { visitorKey: string; event: string }) {
  if (!backendConfigured()) return false;
  const { data, error } = await apiRpc('track_event', {
    p_visitor_key: input.visitorKey,
    p_event: input.event,
  });
  return !error && data === true;
}

export function chatSenderKey() {
  const existing = readLocal('mama-chat-sender');
  if (existing && existing.length >= 8 && existing.length <= 64) return existing;
  const next = randomHex(12);
  if (writeLocal('mama-chat-sender', next)) return next;
  return `guest-${Date.now()}`;
}

export function makeNannyId() {
  return `nanny-${randomHex(8)}`;
}

export function makeStaffId() {
  return `staff-${randomHex(8)}`;
}
