import { apiAuth, apiRpc, backendConfigured } from './api';
import { isProfileSnapshot, type ProfileSnapshot } from './profileStore';

export function accountsConfigured() {
  return backendConfigured();
}

export async function currentAccount() {
  if (!accountsConfigured()) return null;
  const result = await apiAuth('session', undefined, 'account');
  if (!result.ok || !result.user?.id) return null;
  return { id: result.user.id, email: result.user.email ?? '' };
}

export async function signUpAccount(email: string, password: string) {
  if (!accountsConfigured()) return { ok: false as const, reason: 'no-backend' };
  const result = await apiAuth('sign-up', { email, password }, 'account');
  if (!result.ok) return { ok: false as const, reason: result.reason || 'auth' };
  if (result.needsConfirm) return { ok: true as const, needsConfirm: true };
  return { ok: true as const, needsConfirm: false };
}

export async function signInAccount(email: string, password: string) {
  if (!accountsConfigured()) return { ok: false as const, reason: 'no-backend' };
  const result = await apiAuth('sign-in', { email, password }, 'account');
  if (!result.ok) return { ok: false as const, reason: result.reason || 'auth' };
  return { ok: true as const };
}

export async function signOutAccount() {
  if (!accountsConfigured()) return;
  await apiAuth('sign-out', {}, 'account');
}

export async function loadCloudCabinet(): Promise<ProfileSnapshot | null> {
  if (!accountsConfigured()) return null;
  const { data, error } = await apiRpc('load_account_cabinet');
  if (error || !isProfileSnapshot(data)) return null;
  return data;
}

export async function saveCloudCabinet(snapshot: ProfileSnapshot) {
  if (!accountsConfigured()) return false;
  const { data, error } = await apiRpc('save_account_cabinet', { p_snapshot: snapshot });
  return !error && data === true;
}
