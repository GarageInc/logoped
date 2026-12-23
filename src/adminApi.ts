import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

let client: SupabaseClient | null = null;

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
  return Boolean(url && key);
}

function getAdminClient() {
  if (!adminConfigured()) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'mama-admin-auth',
      },
    });
  }
  return client;
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

export async function adminSignIn(email: string, password: string) {
  const db = getAdminClient();
  if (!db) return { ok: false as const, reason: 'offline' as const };
  const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { ok: false as const, reason: 'auth' as const };
  const admin = await adminWhoami();
  if (!admin) {
    await db.auth.signOut();
    return { ok: false as const, reason: 'denied' as const };
  }
  return { ok: true as const, email: admin };
}

export async function adminSignOut() {
  const db = getAdminClient();
  if (!db) return;
  await db.auth.signOut();
}

export async function adminWhoami() {
  const db = getAdminClient();
  if (!db) return null;
  const { data: sessionData } = await db.auth.getSession();
  if (!sessionData.session) return null;
  const { data, error } = await db.rpc('admin_whoami');
  if (error || !Array.isArray(data) || !data[0] || typeof data[0].email !== 'string') return null;
  return data[0].email;
}

export async function adminListRequests() {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_nanny_requests');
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
  }));
}

export async function adminListBookings() {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_bookings');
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
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_nannies');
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
  }));
}

export async function adminSetNannyChecked(id: string, checked: boolean) {
  const db = getAdminClient();
  if (!db) return false;
  const { data, error } = await db.rpc('admin_set_nanny_checked', { p_id: id, p_checked: checked });
  return !error && data === true;
}

export async function adminListStaff() {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_staff');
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
  const db = getAdminClient();
  if (!db) return false;
  const { data, error } = await db.rpc('admin_save_staff', {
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
  const db = getAdminClient();
  if (!db) return false;
  const { data, error } = await db.rpc('admin_set_staff_verified', { p_id: id, p_verified: verified });
  return !error && data === true;
}

export async function adminListChatRooms() {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_chat_rooms');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    room: String(row.room ?? ''),
    messages: Number(row.messages ?? 0),
    lastAt: String(row.last_at ?? ''),
  }));
}

export async function adminListChatMessages(room: string) {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_chat_messages', { p_room: room });
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    text: String(row.body ?? ''),
    at: Number(row.sent_at ?? 0),
  }));
}

export async function adminListVisitors() {
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_visitors');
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
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_overview');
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
  const db = getAdminClient();
  if (!db) return null;
  const { data, error } = await db.rpc('admin_list_events');
  if (error) return null;
  return asRows<Record<string, unknown>>(data).map((row) => ({
    event: String(row.event ?? ''),
    visitorKey: String(row.visitor_key ?? ''),
    createdAt: String(row.created_at ?? ''),
  }));
}
