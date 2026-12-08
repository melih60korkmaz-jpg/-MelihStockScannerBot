import { useCallback, useRef, useState } from 'react';

/** Çift dokunmaya karşı kilit: işlem bitene kadar ikinci çağrı yok sayılır (ref ile eşzamanlı, state ile görsel). */
export function useBusy(): [boolean, (fn: () => Promise<unknown>) => Promise<void>] {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await fn(); } finally { lock.current = false; setBusy(false); }
  }, []);
  return [busy, run];
}
