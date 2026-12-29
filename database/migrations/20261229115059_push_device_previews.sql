-- Opt-in belongs to this installation. Existing devices stay generic.
alter table public.push_devices add column detailed_previews boolean not null default false;
grant update(detailed_previews) on public.push_devices to authenticated;

-- Replacing a subscription must not transfer consent to the replacement.
create function lair_private.reset_push_previews() returns trigger
language plpgsql set search_path='' as $$
begin
  if (new.endpoint,new.p256dh,new.auth) is distinct from (old.endpoint,old.p256dh,old.auth) then
    new.detailed_previews := false;
  end if;
  return new;
end $$;
revoke all on function lair_private.reset_push_previews() from public,anon,authenticated;
create trigger reset_push_previews before update of endpoint,p256dh,auth on public.push_devices
  for each row execute function lair_private.reset_push_previews();

-- Reuse the existing capability check, receipt lock, single attempt and live
-- eligibility checks. Older dispatchers can still use begin_push_delivery.
create function lair_private.begin_push_preview(worker_secret text, delivery uuid, key_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  receipt public.push_deliveries;
  rule public.reminder_rules;
  detailed boolean;
  preview jsonb;
begin
  if not public.begin_push_delivery(worker_secret, delivery) then return null; end if;
  select * into strict receipt from public.push_deliveries where id=delivery;
  select * into strict rule from public.reminder_rules
    where id=receipt.rule_id and user_id=receipt.user_id and revision=receipt.revision;
  select d.detailed_previews into detailed from public.push_devices d
    where d.id=receipt.device_id and d.user_id=receipt.user_id
      and (d.expires_at is null or d.expires_at>clock_timestamp())
      and encode(sha256(convert_to(d.p256dh,'UTF8')),'hex')=key_digest;
  if not found then
    update public.push_deliveries set outcome='skipped' where id=delivery;
    return null;
  end if;

  if detailed and rule.task_id is not null then
    select jsonb_build_object('kind','task','name',left(t.title,160),
      'dueDay',(t.due_at at time zone rule.time_zone)::date,
      'dueTime',case when t.due_has_time then to_char(t.due_at at time zone rule.time_zone,'HH24:MI') end,
      'today',(clock_timestamp() at time zone rule.time_zone)::date)
      into preview from public.tasks t where t.id=rule.task_id and t.user_id=receipt.user_id;
  elsif detailed and rule.habit_id is not null then
    select jsonb_build_object('kind','habit','name',left(h.name,160)) ||
      case when h.track_only then jsonb_build_object('mode','track')
           when h.tracking_type='quantity' then jsonb_build_object('mode','quantity',
             'amount',coalesce(l.amount,0),'target',coalesce(l.target,h.daily_target),'unit',left(h.unit,32))
           else jsonb_build_object('mode','check') end
      into preview from public.habits h
      left join public.habit_logs l on l.habit_id=h.id and l.user_id=h.user_id and l.completed_on=receipt.local_day
      where h.id=rule.habit_id and h.user_id=receipt.user_id;
  end if;
  return jsonb_build_object('ruleId',rule.id,'preview',preview);
end $$;
revoke all on function lair_private.begin_push_preview(text,uuid,text) from public,anon,authenticated;

-- Bind the private function at definition time without opening its schema.
create function public.begin_push_preview(worker_secret text, delivery uuid, key_digest text)
returns jsonb language sql security invoker set search_path=''
return lair_private.begin_push_preview(worker_secret,delivery,key_digest);
revoke all on function public.begin_push_preview(text,uuid,text) from public,anon,authenticated;
grant execute on function lair_private.begin_push_preview(text,uuid,text),
  public.begin_push_preview(text,uuid,text) to anon;
