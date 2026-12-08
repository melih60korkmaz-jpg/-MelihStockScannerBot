import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

// Supabase Realtime ile değişiklikte `reload` çağırır. Kanal kurulamazsa ya da koparsa
// düzenli yoklama (fallbackMs) devreye girer; kanal sağlıklıyken yoklama seyrelir.
export function useRealtimeReload(name: string, table: string, filter: string | undefined, reload: () => unknown, fallbackMs = 8000) {
  const fn = useRef(reload); fn.current = reload;
  useEffect(() => {
    let live = false; let alive = true;
    const ch = supabase.channel(`${name}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => { if (alive) fn.current(); })
      .subscribe((status) => { live = status === 'SUBSCRIBED'; });
    let n = 0;
    const t = setInterval(() => { n++; if (!live || n % 4 === 0) fn.current(); }, fallbackMs);
    return () => { alive = false; clearInterval(t); supabase.removeChannel(ch); };
  }, [name, table, filter, fallbackMs]);
}
