create table public.cfh_note_activity_details (
 activity_id bigint primary key references public.cfh_global_activity(id) on delete cascade,
 owner_id uuid not null,
 note_id text not null,
 changes jsonb not null
);
alter table public.cfh_note_activity_details enable row level security;
revoke all on public.cfh_note_activity_details from public,anon,authenticated;
grant select on public.cfh_note_activity_details to authenticated;
create policy cfh_note_activity_unlocked_owner on public.cfh_note_activity_details
 for select to authenticated using (
 owner_id=(select auth.uid()) and exists (
  select 1 from public.cfh_notes n where n.owner_id=(select auth.uid())
   and n.id=cfh_note_activity_details.note_id
   and coalesce(jsonb_typeof(n.payload->'passwordLock'),'null')='null'
 )
);
create function public.cfh_note_history_changes(previous jsonb, next_note jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 with fields as (
  select position, label, previous->>key as before_text, next_note->>key as after_text
  from (values (1,'Title','title'),(2,'Text','body'),(3,'Text below checklist','bodyAfter')) f(position,label,key)
 ), previous_items as (
  select distinct on (item->>'id') item->>'id' id, item->>'text' content, ord
  from jsonb_array_elements(case when jsonb_typeof(previous->'items')='array' then previous->'items' else '[]'::jsonb end)
   with ordinality as a(item,ord)
  where item->>'id' is not null order by item->>'id',ord
 ), next_items as (
  select distinct on (item->>'id') item->>'id' id, item->>'text' content, ord
  from jsonb_array_elements(case when jsonb_typeof(next_note->'items')='array' then next_note->'items' else '[]'::jsonb end)
   with ordinality as a(item,ord)
  where item->>'id' is not null order by item->>'id',ord
 ), differences as (
  select position::bigint,label,before_text,after_text from fields
  where nullif(before_text,'') is distinct from nullif(after_text,'')
  union all
  select 3+coalesce(n.ord,p.ord),
   case when p.id is null then 'Checklist item added' when n.id is null then 'Checklist item removed' else 'Checklist item edited' end,
   p.content,n.content
  from previous_items p full join next_items n on n.id=p.id
  where nullif(p.content,'') is distinct from nullif(n.content,'')
 ), bounded as (
  select *,row_number() over (order by position,label,before_text,after_text) seq, count(*) over () total
  from differences
 )
 select jsonb_build_object('entries',coalesce(jsonb_agg(jsonb_build_object('label',label,
  'before',case when length(before_text)>600 then left(before_text,600)||'…' else before_text end,
  'after',case when length(after_text)>600 then left(after_text,600)||'…' else after_text end) order by seq),'[]'::jsonb),
  'omitted',greatest(0,coalesce(max(total),0)-16))
 from bounded where seq<=16
$$;
revoke all on function public.cfh_note_history_changes(jsonb,jsonb) from public,anon,authenticated;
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
end $function$
;
