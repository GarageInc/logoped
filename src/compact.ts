import { useEffect, useState } from 'react';

export const COMPACT_QUERY = '(max-width: 980px)';

export function isCompactViewport() {
  return typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches;
}

export function useCompact() {
  const [compact, setCompact] = useState(isCompactViewport);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const onChange = () => setCompact(media.matches);
    media.addEventListener('change', onChange);
    setCompact(media.matches);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return compact;
}
