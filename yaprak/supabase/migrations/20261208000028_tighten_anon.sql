-- Oturumsuz (anon) rol hiçbir tabloya yazamaz; yazan RPC'ler yalnızca giriş yapmış kullanıcıya açık.
revoke insert, update, delete, truncate on all tables in schema public from anon;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;
do $$ declare fname text; f text; begin
  foreach fname in array array['join_club_by_code','club_invite_code','set_member_role','join_club','rls_auto_enable','record_read','log_reading','award_badges','set_birth_date','recalc_book_rating'] loop
    for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=fname loop
      execute format('revoke execute on function %s from anon, public', f);
      if f not like 'rls_auto_enable%' then execute format('grant execute on function %s to authenticated', f); end if;
    end loop;
  end loop;
end $$;
