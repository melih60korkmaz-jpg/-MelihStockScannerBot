// Sunucu yanıt süresi ölçümü (ağ gecikmesi dahil; bu makineden Supabase'e). Cihaz render süresi ölçülmez.
import { createClient } from '@supabase/supabase-js';
const c = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const run = Date.now().toString(36);
const r = await c.auth.signUp({ email: `yaprak.pf.${run}@gmail.com`, password: 'Test-' + run + '-Aa1!', options: { data: { username: 'pf_' + run, birth_date: '1992-03-03' } } });
const id = r.data.user.id;
const BOOK = '*, profiles!books_author_id_fkey(username, display_name), book_categories!books_category_id_fkey(name)';
const cases = {
  'Ağ gecikmesi (tek hafif sorgu)': () => c.from('book_categories').select('id').limit(1),
  'Keşfet listesi (20 kitap, popüler)': () => c.from('books').select(BOOK).eq('visibility', 'published').order('read_count', { ascending: false }).range(0, 19),
  'Arama (search_books)': () => c.rpc('search_books', { q: 'kitap', p_limit: 20, p_offset: 0 }).select(BOOK),
  'Trend (trending_books)': () => c.rpc('trending_books', { p_days: 7, p_limit: 20 }),
  'Ana sayfa akışı (home_feed)': () => c.rpc('home_feed', { p_limit: 10, p_before: null }),
  'Kitap detayı (tek kitap + yazar)': async () => { const b = (await c.from('books').select('id').eq('visibility', 'published').limit(1)).data[0]; return c.from('books').select(BOOK).eq('id', b.id).single(); },
  'Okuyucu özeti (reader_overview)': () => c.rpc('reader_overview'),
  'Bildirimler (50)': () => c.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
};
const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log('| Sorgu | Ortanca (ms) | En yavaş (ms) | Hata |\n|---|---|---|---|');
for (const [n, f] of Object.entries(cases)) {
  const t = []; let err = '';
  for (let i = 0; i < 7; i++) { const s = performance.now(); const x = await f(); t.push(performance.now() - s); if (x.error) err = x.error.message; }
  console.log(`| ${n} | ${Math.round(med([...t]))} | ${Math.round(Math.max(...t))} | ${err || '-'} |`);
}
