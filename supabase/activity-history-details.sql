create or replace function public.cfh_history_calendar_fields(entry jsonb) returns jsonb
language sql immutable strict security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb)
 from jsonb_each(entry)
 where key in ('title','date','time','allDay','deadline','repeat','repeatInterval','repeatUnit','repeatUntil','notes')
$$;
revoke all on function public.cfh_history_calendar_fields(jsonb) from public,anon,authenticated;
create or replace function public.cfh_history_note_title(p_id text) returns text
language sql stable security invoker set search_path='' as $$
 select left(payload->>'title',160) from public.cfh_notes
 where owner_id=(select auth.uid()) and id=p_id
 and coalesce(jsonb_typeof(payload->'passwordLock'),'null')='null'
$$;
revoke all on function public.cfh_history_note_title(text) from public,anon,authenticated;
grant execute on function public.cfh_history_note_title(text) to authenticated;
CREATE OR REPLACE FUNCTION public.cfh_global_capture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb; b jsonb; r jsonb; category text; label text; action text; x jsonb; y jsonb; old_entries jsonb; new_entries jsonb;
begin
 if tg_op<>'INSERT' then a=to_jsonb(old); end if;
 if tg_op<>'DELETE' then b=to_jsonb(new); end if;
 r=coalesce(b,a); action=case tg_op when 'INSERT' then 'Added' when 'DELETE' then 'Deleted' else 'Edited' end;
 if tg_table_name='cfh_records' then
 category='Transactions'; label=coalesce(r->>'tab_key','Transaction');
 x=jsonb_build_object('amount',a->'amount','category',a->'category','description',a->'description','deleted',a->'deleted_at');
 y=jsonb_build_object('amount',b->'amount','category',b->'category','description',b->'description','deleted',b->'deleted_at');
 if tg_op='UPDATE' and a->>'deleted_at' is null and b->>'deleted_at' is not null then action='Deleted'; elsif tg_op='UPDATE' and a->>'deleted_at' is not null and b->>'deleted_at' is null then action='Restored'; end if;
 elsif tg_table_name='cfh_notes' then
 category='Notes'; label='Note changed';
 y=jsonb_build_object('note_id',r->>'id','locked',
  coalesce(jsonb_typeof(a->'payload'->'passwordLock') not in ('null'),false)
  or coalesce(jsonb_typeof(b->'payload'->'passwordLock') not in ('null'),false),
  'title_changed',(a->'payload'->'title') is distinct from (b->'payload'->'title'),
  'text_changed',(a->'payload'->'body') is distinct from (b->'payload'->'body') or (a->'payload'->'bodyAfter') is distinct from (b->'payload'->'bodyAfter'),
  'checklist_changed',(a->'payload'->'items') is distinct from (b->'payload'->'items'));
 x=y;
 elsif tg_table_name='cfh_calendar_state' and r->>'storage_key'='cfh_calendar_entries_v1' then
  begin
   old_entries := coalesce((a->>'value')::jsonb,'[]'::jsonb);
   new_entries := coalesce((b->>'value')::jsonb,'[]'::jsonb);
  exception when invalid_text_representation then
   old_entries := null;
   new_entries := null;
  end;
  if jsonb_typeof(old_entries)='array' and jsonb_typeof(new_entries)='array' then
   insert into public.cfh_global_activity(owner_id,category,action,label,before_data,after_data)
   select (r->>'owner_id')::uuid,'Calendar',
    case when prior.entry is null then 'Added' when current.entry is null then 'Deleted' else 'Edited' end,
    case coalesce(current.entry->>'type',prior.entry->>'type') when 'task' then 'Calendar task' else 'Calendar event' end,
    public.cfh_history_calendar_fields(prior.entry), public.cfh_history_calendar_fields(current.entry)
   from (select distinct on (item->>'id') item as entry from jsonb_array_elements(old_entries) item where item->>'id' is not null) prior
   full join (select distinct on (item->>'id') item as entry from jsonb_array_elements(new_entries) item where item->>'id' is not null) current
    on prior.entry->>'id'=current.entry->>'id'
   where prior.entry is distinct from current.entry;
   return null;
  end if;
  category='Calendar'; label='Calendar updated';
 elsif tg_table_name in ('cfh_calendar_state','cfh_calendar_events') then category='Calendar'; label=coalesce(r->>'storage_key','Calendar event');
 elsif tg_table_name='cfh_settings' then category='Settings'; label='Setting changed';
 elsif tg_table_name in ('cfh_installment_plans','cfh_installment_payments') then category='Installments'; label='Installment'; x=a-'owner_id'; y=b-'owner_id';
 elsif tg_table_name='cfh_portfolio_records' then category='Investments'; label=coalesce(r->'payload'->>'symbol','Portfolio')||' · '||coalesce(r->'payload'->>'kind','record'); x=(a->'payload')-'notes'-'reference'; y=(b->'payload')-'notes'-'reference';
 elsif tg_table_name='cfh_portfolio_preferences' then category='Investments'; label='Portfolio preferences';
 else return null; end if;
 if tg_op='UPDATE' and (a-'updated_at'-'revision') is not distinct from (b-'updated_at'-'revision') then return null; end if;
 if tg_op='INSERT' then x=null; elsif tg_op='DELETE' then y=null; end if;
 insert into public.cfh_global_activity(owner_id,category,action,label,before_data,after_data) values((r->>'owner_id')::uuid,category,action,label,x,y); return null;
end $function$
;
