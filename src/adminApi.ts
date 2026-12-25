import { apiAuth, apiRpc, backendConfigured } from './api';

export type AdminRequest = {
  id: string;
  nannyId: string;
  nannyName: string;
  city: string;
  district: string;
  momName: string;
  contact: string;
  note: string;
  createdAt: string;
  status: string;
  need: string;
};

export type AdminBooking = {
  id: string;
  name: string;
  contact: string;
  city: string;
  whenText: string;
  note: string;
  createdAt: string;
};

export type AdminNanny = {
  id: string;
  name: string;
  city: string;
  district: string;
  ages: string[];
  schedule: string[];
  rate: number;
  about: string;
  checked: boolean;
  contact: string;
  createdAt: string;
  kind: string;
  available: boolean;
  bindCode: string;
};

export type AdminChatRoom = {
  room: string;
  messages: number;
  lastAt: string;
};

export type AdminChatMessage = {
  id: string;
  name: string;
  text: string;
  at: number;
};

export type AdminVisitor = {
  visitorKey: string;
  firstSeen: string;
  lastSeen: string;
  visits: number;
  events: number;
};

export type AdminOverview = {
  nannyRequests: number;
  bookings: number;
  nanniesWaiting: number;
  nanniesChecked: number;
  chatRooms: number;
  visitors: number;
  visitorsNew: number;
  visitorsReturn: number;
  callJoins: number;
  callDrops: number;
};

export type AdminEvent = {
  event: string;
  visitorKey: string;
  createdAt: string;
};

export type AdminStaff = {
  id: string;
  name: string;
  role: 'therapist' | 'staff';
  city: string;
  about: string;
  contact: string;
  verified: boolean;
  createdAt: string;
};

export function adminConfigured() {
  return backendConfigured();
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

async function adminRpc(name: string, args: Record<string, unknown> = {}) {
  if (!adminConfigured()) return { data: null, error: { message: 'offline' } };
  return apiRpc(name, args);
}

export async function adminSignIn(email: string, password: string) {
  if (!adminConfigured()) return { ok: false as const, reason: 'offline' as const };
  const signed = await apiAuth('sign-in', { email, password }, 'admin');
  if (!signed.ok) return { ok: false as const, reason: 'auth' as const };
  const admin = await adminWhoami();
  if (!admin) {
    await adminSignOut();
    return { ok: false as const, reason: 'denied' as const };
  }
  return { ok: true as const, email: admin };
}

export async function adminSignOut() {
  if (!adminConfigured()) return;
  await apiAuth('sign-out', {}, 'admin');
}

export async function adminWhoami() {
  if (!adminConfigured()) return null;
  const session = await apiAuth('session', undefined, 'admin');
  if (!session.ok) return null;
  const { data, error } = await adminRpc('admin_whoami');
  if (error || !Array.isArray(data) || !data[0] || typeof data[0].email !== 'string') return null;
  return data[0].email;
}

export async function adminListRequests() {
  const { data, error } = await adminRpc('admin_list_nanny_requests');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    id: String(row.id ?? ''),
    nannyId: String(row.nanny_id ?? ''),
    nannyName: String(row.nanny_name ?? ''),
    city: String(row.city ?? ''),
    district: String(row.district ?? ''),
    momName: String(row.mom_name ?? ''),
    contact: String(row.contact ?? ''),
    note: String(row.note ?? ''),
    createdAt: String(row.created_at ?? ''),
    status: String(row.status ?? 'new'),
    need: String(row.need ?? 'sit'),
  }));
}

export async function adminListBookings() {
  const { data, error } = await adminRpc('admin_list_bookings');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    contact: String(row.contact ?? ''),
    city: String(row.city ?? ''),
    whenText: String(row.when_text ?? ''),
    note: String(row.note ?? ''),
    createdAt: String(row.created_at ?? ''),
  }));
}

export async function adminListNannies() {
  const { data, error } = await adminRpc('admin_list_nannies');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    city: String(row.city ?? ''),
    district: String(row.district ?? ''),
    ages: Array.isArray(row.ages) ? row.ages.map(String) : [],
    schedule: Array.isArray(row.schedule) ? row.schedule.map(String) : [],
    rate: Number(row.rate ?? 0),
    about: String(row.about ?? ''),
    checked: Boolean(row.checked),
    contact: String(row.contact ?? ''),
    createdAt: String(row.created_at ?? ''),
    kind: String(row.kind ?? 'nanny'),
    available: row.available !== false,
    bindCode: String(row.bind_code ?? ''),
  }));
}

export async function adminSetNannyChecked(id: string, checked: boolean) {
  const { data, error } = await adminRpc('admin_set_nanny_checked', { p_id: id, p_checked: checked });
  return !error && data === true;
}

export async function adminListStaff() {
  const { data, error } = await adminRpc('admin_list_staff');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row): AdminStaff => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    role: row.role === 'staff' ? 'staff' : 'therapist',
    city: String(row.city ?? ''),
    about: String(row.about ?? ''),
    contact: String(row.contact ?? ''),
    verified: Boolean(row.verified),
    createdAt: String(row.created_at ?? ''),
  }));
}

export async function adminSaveStaff(input: {
  id: string;
  name: string;
  role: 'therapist' | 'staff';
  city: string;
  about: string;
  contact: string;
}) {
  const { data, error } = await adminRpc('admin_save_staff', {
    p_id: input.id,
    p_name: input.name,
    p_role: input.role,
    p_city: input.city,
    p_about: input.about,
    p_contact: input.contact,
  });
  return !error && data === true;
}

export async function adminSetStaffVerified(id: string, verified: boolean) {
  const { data, error } = await adminRpc('admin_set_staff_verified', { p_id: id, p_verified: verified });
  return !error && data === true;
}

export async function adminListChatRooms() {
  const { data, error } = await adminRpc('admin_list_chat_rooms');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    room: String(row.room ?? ''),
    messages: Number(row.messages ?? 0),
    lastAt: String(row.last_at ?? ''),
  }));
}

export async function adminListChatMessages(room: string) {
  const { data, error } = await adminRpc('admin_list_chat_messages', { p_room: room });
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    text: String(row.body ?? ''),
    at: Number(row.sent_at ?? 0),
  }));
}

export async function adminListVisitors() {
  const { data, error } = await adminRpc('admin_list_visitors');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    visitorKey: String(row.visitor_key ?? ''),
    firstSeen: String(row.first_seen ?? ''),
    lastSeen: String(row.last_seen ?? ''),
    visits: Number(row.visits ?? 0),
    events: Number(row.events ?? 0),
  }));
}

export async function adminOverview(): Promise<AdminOverview | null> {
  const { data, error } = await adminRpc('admin_overview');
  const row = asRows<Record<string, unknown>>(data)[0];
  if (error || !row) return null;
  return {
    nannyRequests: Number(row.nanny_requests ?? 0),
    bookings: Number(row.bookings ?? 0),
    nanniesWaiting: Number(row.nannies_waiting ?? 0),
    nanniesChecked: Number(row.nannies_checked ?? 0),
    chatRooms: Number(row.chat_rooms ?? 0),
    visitors: Number(row.visitors ?? 0),
    visitorsNew: Number(row.visitors_new ?? 0),
    visitorsReturn: Number(row.visitors_return ?? 0),
    callJoins: Number(row.call_joins ?? 0),
    callDrops: Number(row.call_drops ?? 0),
  };
}

export async function adminListEvents() {
  const { data, error } = await adminRpc('admin_list_events');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    event: String(row.event ?? ''),
    visitorKey: String(row.visitor_key ?? ''),
    createdAt: String(row.created_at ?? ''),
  }));
}
