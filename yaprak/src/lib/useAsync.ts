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
/** Teknik (SQL/PostgREST/ağ) hata iletilerini kullanıcıya anlaşılır Türkçe'ye çevirir. Sunucunun kendi Türkçe iletileri aynen geçer. */
export function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : (e as { message?: string })?.message ?? String(e);
  if (/network request failed|failed to fetch|fetch failed|network|timeout|timed out|ECONN|ENOTFOUND/i.test(m)) return 'İnternet bağlantısı yok veya sunucuya ulaşılamıyor.';
  if (/jwt|token.*expired|not authenticated|oturum gerekli|giriş gerekli|invalid refresh token/i.test(m)) return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  if (/row-level security|permission denied|not allowed|forbidden|42501/i.test(m)) return 'Bu işlem için yetkin yok.';
  if (/duplicate key|already exists|23505/i.test(m)) return 'Bu kayıt zaten var.';
  if (/foreign key|23503/i.test(m)) return 'İlgili kayıt bulunamadı veya silinmiş.';
  if (/violates check constraint|23514|value too long|invalid input syntax|null value in column|not-null|23502/i.test(m)) return 'Girdiğin bilgi geçersiz. Lütfen kontrol edip tekrar dene.';
  if (/JSON object requested, multiple \(or no\) rows|PGRST116|0 rows/i.test(m)) return 'İstenen içerik bulunamadı.';
  if (/PGRST|schema cache|does not exist|syntax error|could not find|relation |column |function |statement timeout|57014|500|502|503|internal server/i.test(m)) return 'Sunucuda geçici bir sorun oluştu. Biraz sonra tekrar dene.';
  return m;
}
