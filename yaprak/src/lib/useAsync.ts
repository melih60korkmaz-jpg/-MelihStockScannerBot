import { useCallback, useEffect, useRef, useState } from 'react';

/** Yükleme / hata / yeniden dene durumunu tek yerde yönetir. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn); fnRef.current = fn;
  const run = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await fnRef.current()); }
    catch (e) { setError(friendly(e)); }
    finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, deps);
  return { data, error, loading, reload: run };
}
export function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/network|fetch|failed to/i.test(m)) return 'İnternet bağlantısı yok veya sunucuya ulaşılamıyor.';
  return m;
}
