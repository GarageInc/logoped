const HISTORY_KINDS = new Set(['nanny_request', 'booking', 'nanny_profile', 'lesson', 'chat', 'note']);
const ROLES = new Set(['mama', 'nanny', 'therapist']);

function isHistoryEvent(value) {
  if (!value || typeof value !== 'object') return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 64 &&
    HISTORY_KINDS.has(value.kind) &&
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    value.title.length <= 120 &&
    typeof value.detail === 'string' &&
    value.detail.length <= 2000 &&
    typeof value.at === 'number' &&
    Number.isFinite(value.at) &&
    (value.ref === undefined || (typeof value.ref === 'string' && value.ref.length <= 80))
  );
}

export function isAccountSnapshot(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.version !== 1) return false;
  if (typeof value.profileId !== 'string' || value.profileId.length < 8 || value.profileId.length > 64) return false;
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) return false;
  const profile = value.profile;
  if (!profile || typeof profile !== 'object') return false;
  if (typeof profile.name !== 'string' || profile.name.length > 80) return false;
  if (!ROLES.has(profile.role)) return false;
  if (typeof profile.city !== 'string' || profile.city.length > 80) return false;
  if (typeof profile.contact !== 'string' || profile.contact.length > 80) return false;
  if (!Array.isArray(value.events) || value.events.length > 300) return false;
  return value.events.every(isHistoryEvent);
}
