-- Applied as finance_foundation on December 25, 2026. Do not reapply.
begin;

create function public.finance_valid_splits(parts jsonb, total integer)
returns boolean language plpgsql immutable strict security invoker set search_path = '' as $$
declare part jsonb; allocated bigint := 0;
begin
  if jsonb_typeof(parts) <> 'array' then return false; end if;
  if jsonb_array_length(parts) = 0 then return true; end if;
  for part in select value from jsonb_array_elements(parts) loop
    if jsonb_typeof(part->'category') is distinct from 'string'
       or length(trim(part->>'category')) not between 1 and 80
       or jsonb_typeof(part->'cents') is distinct from 'number'
       or (part->>'cents') !~ '^[1-9][0-9]{0,9}$' then return false; end if;
    allocated := allocated + (part->>'cents')::bigint;
  end loop;
  return allocated = total;
end $$;

create table public.finance_transactions (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null default gen_random_uuid(),
  day date not null,
  raw_merchant text not null check (length(trim(raw_merchant)) between 1 and 240),
  merchant text not null check (length(trim(merchant)) between 1 and 240),
  kind text not null check (kind in ('expense','income','refund','transfer','withdrawal')),
  cents integer not null check (cents > 0),
  category text check (length(trim(category)) between 1 and 80),
  splits jsonb not null default '[]' check (public.finance_valid_splits(splits,cents)),
  notes text not null default '' check (length(notes) <= 4000),
  email_id text check (email_id = trim(email_id) and length(email_id) between 1 and 320),
  primary key(user_id,id), unique(user_id,email_id),
  check (splits = '[]' or category is null)
);
create index finance_transaction_dates on public.finance_transactions(user_id, day, id);

create table public.finance_rules (
  user_id uuid not null references auth.users on delete cascade,
  match_key text not null check (length(trim(match_key)) between 1 and 240),
  merchant text not null check (length(trim(merchant)) between 1 and 240),
  category text not null check (length(trim(category)) between 1 and 80),
  primary key(user_id,match_key)
);
create table public.finance_budgets (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null default gen_random_uuid(),
  category text not null check (length(trim(category)) between 1 and 80),
  start_day date not null, end_day date not null check(end_day >= start_day),
  limit_cents integer check (limit_cents >= 0),
  cost_type text not null check (cost_type in ('fixed','variable')),
  primary key(user_id,id)
);
create table public.finance_balances (
  user_id uuid not null references auth.users on delete cascade,
  account text not null check (length(trim(account)) between 1 and 100),
  day date not null, cents integer not null,
  basis text not null check (basis in ('confirmed','estimated')),
  primary key(user_id,account,day)
);
create table public.finance_imports (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null default gen_random_uuid(),
  completed_at timestamptz not null default now(),
  added integer not null check(added >= 0),
  skipped_duplicates integer not null check(skipped_duplicates >= 0),
  primary key(user_id,id)
);

do $$
declare t text;
begin
  foreach t in array array['finance_transactions','finance_rules','finance_budgets','finance_balances','finance_imports'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
    execute format('grant select, insert, update, delete on public.%I to authenticated',t);
    execute format('create policy owner_access on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',t);
  end loop;
end $$;

-- Single transaction for rows and receipt. A simultaneous import cannot overwrite an edit.
create function public.finance_import_csv(owner_id uuid, entries jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare added_count integer;
begin
  if auth.uid() is null or owner_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
  if jsonb_array_length(entries) not between 1 and 500 then raise exception 'Invalid batch size'; end if;
  if exists(select 1 from jsonb_array_elements(entries) e where nullif(trim(e->>'email_id'),'') is null)
    then raise exception 'Email ID required'; end if;
  insert into public.finance_transactions(user_id,day,raw_merchant,merchant,kind,cents,category,notes,email_id)
    select owner_id,day,raw_merchant,merchant,kind,cents,category,notes,trim(email_id)
    from jsonb_to_recordset(entries) as x(day date,raw_merchant text,merchant text,kind text,
      cents integer,category text,notes text,email_id text)
    on conflict(user_id,email_id) do nothing;
  get diagnostics added_count = row_count;
  insert into public.finance_imports(user_id,added,skipped_duplicates)
    values(owner_id,added_count,jsonb_array_length(entries)-added_count);
  return added_count;
end $$;
revoke all on function public.finance_import_csv(uuid,jsonb), public.finance_valid_splits(jsonb,integer) from public,anon,service_role;
grant execute on function public.finance_import_csv(uuid,jsonb), public.finance_valid_splits(jsonb,integer) to authenticated;
commit;
