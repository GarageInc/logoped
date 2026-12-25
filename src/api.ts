let backendReady: boolean | null = null;

export async function probeBackend() {
  try {
    const response = await fetch('/api/health', { credentials: 'include' });
    backendReady = response.ok;
  } catch {
    backendReady = false;
  }
  return backendReady;
}

export function backendConfigured() {
  return backendReady === true;
}

export function setBackendConfigured(value: boolean) {
  backendReady = value;
}

export async function apiRpc(name: string, args: Record<string, unknown> = {}) {
  try {
    const response = await fetch(`/api/rpc/${name}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
    const payload = (await response.json()) as { data?: unknown; error?: unknown };
    if (!response.ok || payload.error) return { data: null, error: payload.error ?? { message: 'rpc failed' } };
    return { data: payload.data ?? null, error: null };
  } catch {
    return { data: null, error: { message: 'offline' } };
  }
}

export async function apiAuth(
  path: 'sign-in' | 'sign-up' | 'sign-out' | 'session',
  body?: Record<string, unknown>,
  kind: 'admin' | 'account' = 'account',
) {
  try {
    const session = path === 'session';
    const response = await fetch(session ? `/api/auth/session?kind=${kind}` : `/api/auth/${path}`, {
      method: session ? 'GET' : 'POST',
      credentials: 'include',
      headers: session ? undefined : { 'content-type': 'application/json' },
      body: session ? undefined : JSON.stringify({ kind, ...body }),
    });
    const payload = (await response.json()) as {
      ok?: boolean;
      needsConfirm?: boolean;
      user?: { id: string; email: string };
      reason?: string;
    };
    return { ok: response.ok && payload.ok !== false, status: response.status, ...payload };
  } catch {
    return { ok: false, status: 0, reason: 'offline' };
  }
}
