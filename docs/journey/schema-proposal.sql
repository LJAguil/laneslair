-- Review before production. Entirely additive. No data from other features is copied.
begin;
create table public.journey_entries (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null default gen_random_uuid(),
  revision integer not null default 1 check (revision > 0),
  title text not null check (char_length(trim(title)) between 1 and 200),
  category text not null check (category in ('movie','book','song','tv','anime','album','artist','game','recipe','place','documentary','hobby','event','social','other')),
  creator text not null default '' check (length(creator)<=150),
  edition text not null default '' check (length(edition)<=80),
  season integer check (season is null or (season between 1 and 999 and category in ('tv','anime'))),
  status text not null check (status in ('planned','active','completed','paused','dropped')),
  discovered date not null check (discovered between '1000-01-01' and '9999-12-31'),
  started date check (started >= discovered and started <= '9999-12-31'),
  completed date check (completed >= coalesce(started,discovered) and completed <= '9999-12-31'),
  check ((status='completed') = (completed is not null)),
  check (completed is null or category not in ('tv','anime') or season is not null),
  rating smallint check (rating between 1 and 5),
  favorite boolean not null default false,
  first_time boolean not null default true,
  thoughts text not null default '' check (length(thoughts)<=4000),
  genre text not null default '' check (length(genre)<=80),
  tags text[] not null default '{}' check (cardinality(tags)<=20 and array_position(tags,null) is null and octet_length(tags::text)<=2000),
  extra text[] not null default '{}' check (cardinality(extra)<=14 and array_position(extra,null) is null and extra <@ array['movie','book','song','tv','anime','album','artist','game','recipe','place','documentary','hobby','event','social','other']),
  cover_id integer check (cover_id is null or (cover_id>0 and category='book')),
  primary key (user_id,id)
);
-- Explicit edition distinguishes remakes, performances and other same-name experiences.
create unique index journey_identity on public.journey_entries
  (user_id,category,lower(trim(regexp_replace(normalize(title,NFKC),'[[:space:]]+',' ','g'))),
   lower(trim(regexp_replace(normalize(edition,NFKC),'[[:space:]]+',' ','g'))),coalesce(season,0));

create table public.journey_goals (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 64),
  revision integer not null default 1 check (revision > 0),
  year integer not null check (year between 1000 and 9999),
  title text not null check (length(trim(title)) between 1 and 150),
  target integer not null check (target between 1 and 100000),
  category text not null check (category in ('movie','book','song','tv','anime','album','artist','game','recipe','place','documentary','hobby','event','social','other','any')),
  tag text not null default '' check (length(tag)<=60),
  archived boolean not null default false,
  primary key(user_id,id)
);
create unique index journey_goal_name on public.journey_goals (user_id,year,lower(trim(title)));

create table public.journey_notes (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  revision integer not null default 1 check (revision > 0),
  body text not null check (length(body)<=2000),
  primary key(user_id,id)
);

alter table public.journey_entries enable row level security;
alter table public.journey_goals enable row level security;
alter table public.journey_notes enable row level security;
revoke all on public.journey_entries, public.journey_goals, public.journey_notes from public, anon, authenticated;
grant select,insert,update on public.journey_entries, public.journey_goals, public.journey_notes to authenticated;
grant delete on public.journey_entries, public.journey_notes to authenticated;
create policy own_entries on public.journey_entries for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy own_goals on public.journey_goals for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy own_notes on public.journey_notes for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
