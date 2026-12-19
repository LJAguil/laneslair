-- Existing habits stay goal-based. Keep each log's historical target intact.
alter table public.habits add column track_only boolean not null default false;

-- Explicit reminders for trackers stop after any positive entry that day.
-- The saved goal and weekly quota only apply in goal mode.
create or replace function lair_private.reminder_ready(rule public.reminder_rules, at_time timestamptz) returns boolean
language sql stable set search_path='' as $$
 select rule.enabled and exists(
   select 1 from public.notification_preferences p
   cross join lateral (select lair_private.reminder_day(rule,at_time) as day) d
   cross join lateral (select (d.day+rule.local_time) at time zone rule.time_zone as due) s
   where p.user_id=rule.user_id and not p.paused
   and s.due<=at_time and s.due>at_time-interval '10 minutes'
   and (s.due at time zone rule.time_zone)::time=rule.local_time
   and (p.quiet_start is null or not (
     case when p.quiet_start<p.quiet_end then
       (s.due at time zone p.time_zone)::time>=p.quiet_start and (s.due at time zone p.time_zone)::time<p.quiet_end
     else (s.due at time zone p.time_zone)::time>=p.quiet_start or (s.due at time zone p.time_zone)::time<p.quiet_end end
   ))
   and (p.quiet_start is null or not (
     case when p.quiet_start<p.quiet_end then
       (at_time at time zone p.time_zone)::time>=p.quiet_start and (at_time at time zone p.time_zone)::time<p.quiet_end
     else (at_time at time zone p.time_zone)::time>=p.quiet_start or (at_time at time zone p.time_zone)::time<p.quiet_end end
   ))
   and (rule.task_id is null or exists(select 1 from public.tasks t where t.id=rule.task_id
     and t.user_id=rule.user_id and t.status::text in ('todo','in_progress')
     and (t.project_id is null or not exists(select 1 from public.projects pr where pr.id=t.project_id and pr.status::text='archived'))))
   and (rule.habit_id is null or exists(select 1 from public.habits h where h.id=rule.habit_id and h.user_id=rule.user_id and h.is_active
     and not exists(select 1 from public.habit_logs l where l.habit_id=h.id and l.user_id=h.user_id and l.completed_on=d.day
       and (case when h.track_only then l.amount>0 else l.amount>=l.target end))
     and (h.track_only or h.frequency='daily' or (select count(*) from public.habit_logs l where l.habit_id=h.id and l.user_id=h.user_id
       and l.completed_on between date_trunc('week',d.day)::date and date_trunc('week',d.day)::date+6 and l.amount>=l.target)<h.target_per_week)))
 );
$$;
