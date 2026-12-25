-- Applied as finance_sheet_sync on December 25, 2026 with owner approval. Do not reapply.
begin;
create table public.finance_sheet_sync (
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed_at timestamptz not null,
  last_success_at timestamptz,
  added integer not null check (added >= 0),
  needs_review integer not null check (needs_review >= 0),
  pending integer not null check (pending >= 0)
);
alter table public.finance_sheet_sync enable row level security;
revoke all on public.finance_sheet_sync from public, anon, authenticated, service_role;
grant select, insert, update on public.finance_sheet_sync to authenticated;
create policy sheet_owner on public.finance_sheet_sync for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.finance_sync_sheet(owner_id uuid, entries jsonb, review_count integer, pending_count integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare added_count integer;
begin
  if auth.uid() is null or owner_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
  if entries is null or jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) > 500
    then raise exception 'Invalid batch'; end if;
  if exists(select 1 from jsonb_array_elements(entries) e where nullif(trim(e->>'email_id'),'') is null)
    then raise exception 'Email ID required'; end if;
  insert into public.finance_transactions(user_id,day,raw_merchant,merchant,kind,cents,category,notes,email_id)
    select owner_id,day,raw_merchant,merchant,kind,cents,category,notes,trim(email_id)
    from jsonb_to_recordset(entries) as x(day date,raw_merchant text,merchant text,kind text,
      cents integer,category text,notes text,email_id text)
    on conflict(user_id,email_id) do nothing;
  get diagnostics added_count = row_count;

  insert into public.finance_sheet_sync as current_sync
    (user_id,completed_at,last_success_at,added,needs_review,pending)
    values(owner_id,now(),case when review_count=0 and pending_count=0 then now() end,
      added_count,review_count,pending_count)
    on conflict(user_id) do update set
      completed_at=excluded.completed_at,
      last_success_at=coalesce(excluded.last_success_at,current_sync.last_success_at),
      added=excluded.added, needs_review=excluded.needs_review, pending=excluded.pending
    where excluded.completed_at >= current_sync.completed_at;
  return added_count;
end $$;
revoke all on function public.finance_sync_sheet(uuid,jsonb,integer,integer) from public,anon,service_role;
grant execute on function public.finance_sync_sheet(uuid,jsonb,integer,integer) to authenticated;
commit;
