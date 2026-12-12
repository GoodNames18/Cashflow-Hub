alter table public.cfh_global_activity add column if not exists visible_after timestamptz;
create policy cfh_history_delay on public.cfh_global_activity as restrictive for select to authenticated
using (visible_after is null or visible_after <= statement_timestamp());

create or replace function public.cfh_flush_checklist_history(p_note_id text) returns void
language sql security definer set search_path='' as $$
 update public.cfh_global_activity set visible_after=null
 where owner_id=auth.uid() and category='Notes' and after_data->>'note_id'=p_note_id
 and visible_after>statement_timestamp();
$$;
revoke all on function public.cfh_flush_checklist_history(text) from public,anon;
grant execute on function public.cfh_flush_checklist_history(text) to authenticated;

create or replace function public.cfh_capture_checklist_history(p_owner uuid,p_note text,p_previous jsonb,p_next jsonb,p_meta jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare change record; prior record; activity bigint; before_text text; after_text text; details jsonb; meta jsonb;
 stamp timestamptz:=clock_timestamp(); captured boolean:=false;
begin
 for change in
  with previous_items as (
   select distinct on (item->>'id') item->>'id' id,nullif(item->>'text','') content
   from jsonb_array_elements(case when jsonb_typeof(p_previous->'items')='array' then p_previous->'items' else '[]'::jsonb end) item where item->>'id' is not null
  ), next_items as (
   select distinct on (item->>'id') item->>'id' id,nullif(item->>'text','') content
   from jsonb_array_elements(case when jsonb_typeof(p_next->'items')='array' then p_next->'items' else '[]'::jsonb end) item where item->>'id' is not null
  )
  select coalesce(p.id,n.id) id,p.content old_text,n.content new_text
  from previous_items p full join next_items n on p.id=n.id
  where p.content is distinct from n.content
 loop
  captured:=true;
  meta:=p_meta||jsonb_build_object('checklist_item_id',change.id);
  select h.id,d.changes->'entries'->0->>'before' original into prior
  from public.cfh_global_activity h join public.cfh_note_activity_details d on d.activity_id=h.id
  where h.owner_id=p_owner and h.category='Notes' and h.visible_after>stamp
    and h.after_data->>'note_id'=p_note and h.after_data->>'checklist_item_id'=change.id
  order by h.id desc limit 1 for update of h;
  before_text:=case when found then prior.original else left(change.old_text,600) end;
  after_text:=left(change.new_text,600);
  details:=jsonb_build_object('entries',jsonb_build_array(jsonb_build_object(
   'label',case when before_text is null then 'Checklist item added' when after_text is null then 'Checklist item removed' else 'Checklist item edited' end,
   'before',before_text,'after',after_text)),'omitted',0);
  if prior.id is not null then
   if before_text is not distinct from after_text then
    delete from public.cfh_global_activity where id=prior.id;
   else
    update public.cfh_global_activity set visible_after=stamp+interval '3 seconds' where id=prior.id;
    update public.cfh_note_activity_details set changes=details where activity_id=prior.id;
   end if;
  else
   insert into public.cfh_global_activity(owner_id,category,action,label,before_data,after_data,visible_after)
    values(p_owner,'Notes','Edited','Note changed',meta,meta,stamp+interval '3 seconds') returning id into activity;
   insert into public.cfh_note_activity_details(activity_id,owner_id,note_id,changes)
    values(activity,p_owner,p_note,details);
  end if;
 end loop;
 return captured;
end $$;
revoke all on function public.cfh_capture_checklist_history(uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.cfh_global_capture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb; b jsonb; r jsonb; category text; label text; action text; x jsonb; y jsonb; old_entries jsonb; new_entries jsonb; activity_id bigint; note_changes jsonb;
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
 if tg_op='UPDATE' and y->>'locked'='false' and y->>'checklist_changed'='true'
  and y->>'title_changed'='false' and y->>'text_changed'='false'
  and public.cfh_capture_checklist_history((r->>'owner_id')::uuid,r->>'id',a->'payload',b->'payload',y) then
  return null;
 end if;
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
 insert into public.cfh_global_activity(owner_id,category,action,label,before_data,after_data) values((r->>'owner_id')::uuid,category,action,label,x,y) returning id into activity_id;
 if tg_table_name='cfh_notes' and tg_op<>'DELETE' and coalesce((y->>'locked')::boolean,true)=false then
  note_changes:=public.cfh_note_history_changes(a->'payload',b->'payload');
  if jsonb_array_length(note_changes->'entries')>0 then
   insert into public.cfh_note_activity_details(activity_id,owner_id,note_id,changes)
   values(activity_id,(r->>'owner_id')::uuid,r->>'id',note_changes);
  end if;
 end if;
 return null;
end $function$;
