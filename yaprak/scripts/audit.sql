\pset format unaligned
\pset tuples_only on
select '== TABLOLAR (public) ==';
select count(*) || ' tablo' from information_schema.tables where table_schema='public' and table_type='BASE TABLE';
select '== RLS KAPALI TABLOLAR (boş olmalı) ==';
select coalesce(string_agg(relname, ', '), '(yok)') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;
select '== POLİTİKASIZ RLS TABLOLARI (yalnızca RPC ile erişilenler beklenir) ==';
select coalesce(string_agg(relname, ', '), '(yok)') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname);
select '== POLİTİKA SAYISI ==';
select count(*) from pg_policies where schemaname='public';
select '== FOREIGN KEY SAYISI ==';
select count(*) from information_schema.table_constraints where table_schema='public' and constraint_type='FOREIGN KEY';
select '== FK SÜTUNU İNDEKSSİZ OLANLAR (ilk sütun olarak) ==';
select coalesce(string_agg(distinct c.conrelid::regclass || '.' || a.attname, ', '), '(yok)')
from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
where c.contype='f' and c.connamespace='public'::regnamespace
 and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1]);
select '== anon KULLANICISININ YAZMA YETKİSİ OLAN TABLOLAR (boş olmalı) ==';
select coalesce(string_agg(distinct table_name, ', '), '(yok)') from information_schema.role_table_grants where table_schema='public' and grantee='anon' and privilege_type in ('INSERT','UPDATE','DELETE');
select '== SECURITY DEFINER FONKSİYONLAR: search_path ayarsız olanlar (boş olmalı) ==';
select coalesce(string_agg(p.proname, ', '), '(yok)') from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) x where x like 'search_path=%');
