create index chat_appeals_resolved_by_idx on public.chat_appeals (resolved_by) where resolved_by is not null;
