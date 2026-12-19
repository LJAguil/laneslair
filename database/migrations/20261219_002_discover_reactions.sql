create table public.discover_reactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  issue_date date not null,
  story_id text not null check (story_id ~ '^[a-z0-9-]{1,80}$'),
  title text not null check (char_length(title) between 1 and 320),
  section text not null check (char_length(section) between 1 and 80),
  saved boolean not null default false,
  reaction text check (reaction in ('more','less','known','dismissed')),
  primary key (user_id, issue_date, story_id),
  check (saved or reaction is not null)
);

alter table public.discover_reactions enable row level security;
revoke all on public.discover_reactions from public, anon, authenticated;
grant select, insert, update, delete on public.discover_reactions to authenticated;

create policy "Manage own Discover feedback"
  on public.discover_reactions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
