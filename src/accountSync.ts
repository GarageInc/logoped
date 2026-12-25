import { currentAccount, loadCloudCabinet, saveCloudCabinet } from './accountApi';
import { mergeAccountSnapshot } from './profileStore';

let timer = 0;
let started = false;
let syncing = false;

async function syncCabinet() {
  if (syncing) return;
  syncing = true;
  try {
    const account = await currentAccount();
    if (!account) return;
    const remote = await loadCloudCabinet();
    const merged = mergeAccountSnapshot(remote);
    await saveCloudCabinet(merged);
  } finally {
    syncing = false;
  }
}

export function startAccountSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void syncCabinet();
  window.addEventListener('mama-profile-changed', () => {
    if (syncing) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void syncCabinet();
    }, 400);
  });
}

export function resetAccountSync() {
  started = false;
  syncing = false;
  if (typeof window !== 'undefined') window.clearTimeout(timer);
  timer = 0;
}
