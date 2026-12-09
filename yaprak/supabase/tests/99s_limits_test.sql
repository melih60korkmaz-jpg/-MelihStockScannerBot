\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('fd010000-0000-0000-0000-000000000001','lim1@t.dev');
insert into stories (author_id, kind, body, bg, expires_at) select 'fd010000-0000-0000-0000-000000000001','text','s'||g,'plum', now()+interval '1 day' from generate_series(1,30) g;
do $$ begin
  begin insert into stories (author_id, kind, body, bg, expires_at) values ('fd010000-0000-0000-0000-000000000001','text','31','plum', now()+interval '1 day'); raise exception 'limit yok';
  exception when others then if sqlerrm = 'limit yok' then raise; end if; end;
  raise notice 'LIMITS_OK';
end $$;
rollback;
