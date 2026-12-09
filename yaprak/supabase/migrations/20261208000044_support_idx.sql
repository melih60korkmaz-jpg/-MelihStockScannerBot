create index support_requests_replied_by_idx on public.support_requests (replied_by) where replied_by is not null;
