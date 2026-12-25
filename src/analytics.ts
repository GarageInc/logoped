import { backendConfigured, trackEvent } from './backend';
import { randomHex } from './ids';
import { readLocal, writeLocal } from './storage';

const VISITOR_KEY = 'mama-visitor';
const SEEN_KEY = 'mama-visitor-seen';

export type AnalyticsEvent =
  | 'visit_new'
  | 'visit_return'
  | 'open_nannies'
  | 'open_call'
  | 'open_chat'
  | 'submit_booking'
  | 'submit_nanny_request'
  | 'submit_nanny'
  | 'save_profile'
  | 'call_join'
  | 'call_drop'
  | 'call_reconnect'
  | 'call_fail'
  | 'camera_fail'
  | 'chat_send';

export function visitorKey() {
  const existing = readLocal(VISITOR_KEY);
  if (existing && existing.length >= 8 && existing.length <= 64) return existing;
  const next = randomHex(12);
  if (writeLocal(VISITOR_KEY, next)) return next;
  return `guest-${Date.now()}`;
}

export function track(event: AnalyticsEvent) {
  if (!backendConfigured()) return;
  void trackEvent({ visitorKey: visitorKey(), event }).then((ok) => {
    if (!ok) console.warn('Событие сайта сейчас не записалось.');
  });
}

export function trackVisit() {
  const key = visitorKey();
  const seen = readLocal(SEEN_KEY);
  if (!seen) {
    writeLocal(SEEN_KEY, key);
    track('visit_new');
    return;
  }
  track('visit_return');
}
