-- Applied as finance_planning on December 25, 2026. Do not reapply.
begin;

create table public.finance_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  target_cents integer not null check (target_cents > 0),
  allocated_cents integer not null check (allocated_cents between 0 and target_cents),
  monthly_cents integer not null default 0 check (monthly_cents >= 0),
  target_day date not null,
  priority smallint not null check (priority between 1 and 3),
  primary key (user_id, id)
);

create table public.finance_schedule (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  kind text not null check (kind in ('bill','income')),
  cents integer not null check (cents > 0),
  first_day date not null,
  last_day date check (last_day >= first_day),
  frequency text not null check (frequency in ('once','weekly','monthly','yearly')),
  settled_through date,
  primary key (user_id, id)
);

create table public.finance_plan (
  user_id uuid primary key references auth.users(id) on delete cascade,
  end_day date not null,
  accounts text[] not null check (cardinality(accounts) > 0 and array_ndims(accounts) = 1),
  daily_cents integer not null check (daily_cents >= 0),
  buffer_cents integer not null check (buffer_cents >= 0)
);

do $$
declare t text;
begin
  foreach t in array array['finance_goals','finance_schedule','finance_plan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_access on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
commit;
