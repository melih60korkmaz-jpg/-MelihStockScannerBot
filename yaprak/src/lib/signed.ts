import { useEffect, useState } from 'react';
import { supabase } from './supabase';

// post-images kovası özel: görseller imzalı bağlantıyla gösterilir (50 dk önbellek).
const TTL = 3000 * 1000, LIFE = 3600;
const cache = new Map<string, { url: string; at: number }>();
const pathOf = (u: string) => u.split('/post-images/')[1]?.split('?')[0] ?? null;

export async function signPostUrls(urls: string[]): Promise<string[]> {
  const now = Date.now();
  const need = urls.map(pathOf).filter((p): p is string => !!p && !(cache.get(p) && now - cache.get(p)!.at < TTL));
  if (need.length) {
    const r = await supabase.storage.from('post-images').createSignedUrls([...new Set(need)], LIFE);
    for (const it of r.data ?? []) if (it.path && it.signedUrl) cache.set(it.path, { url: it.signedUrl, at: now });
  }
  return urls.map((u) => { const p = pathOf(u); return (p && cache.get(p)?.url) || u; });
}

/** Görsel adreslerini imzalı adrese çevirir; hazır olana kadar boş döner (kırık görsel göstermez). */
export function useSignedUrls(urls: string[]): string[] {
  const key = urls.join('|');
  const [out, setOut] = useState<string[]>(() => urls.map((u) => { const p = pathOf(u); return (p && cache.get(p)?.url) || ''; }).filter(Boolean).length === urls.length ? urls.map((u) => cache.get(pathOf(u)!)!.url) : []);
  useEffect(() => {
    let live = true;
    if (!urls.length) { setOut([]); return; }
    signPostUrls(urls).then((r) => { if (live) setOut(r); }).catch(() => { if (live) setOut(urls); });
    return () => { live = false; };
  }, [key]);
  return out;
}
