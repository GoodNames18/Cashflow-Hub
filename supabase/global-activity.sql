create table public.cfh_global_activity (
 id bigint generated always as identity primary key, owner_id uuid not null references auth.users(id),
 occurred_at timestamptz not null default clock_timestamp(), category text not null, action text not null,
 label text not null, before_data jsonb, after_data jsonb
);
create index cfh_global_activity_owner_idx on public.cfh_global_activity(owner_id,id desc);
alter table public.cfh_global_activity enable row level security;
revoke all on public.cfh_global_activity from anon,authenticated;
grant select on public.cfh_global_activity to authenticated;
create policy cfh_global_activity_read on public.cfh_global_activity for select to authenticated using(owner_id=(select auth.uid()));
create function public.cfh_global_capture() returns trigger language plpgsql security definer set search_path='' as $$
declare a jsonb; b jsonb; r jsonb; category text; label text; action text; x jsonb; y jsonb;
begin
 if tg_op<>'INSERT' then a=to_jsonb(old); end if;
 if tg_op<>'DELETE' then b=to_jsonb(new); end if;
 r=coalesce(b,a); action=case tg_op when 'INSERT' then 'Added' when 'DELETE' then 'Deleted' else 'Edited' end;
 if tg_table_name='cfh_records' then
 category='Transactions'; label=coalesce(r->>'tab_key','Transaction');
 x=jsonb_build_object('amount',a->'amount','category',a->'category','description',a->'description','deleted',a->'deleted_at');
 y=jsonb_build_object('amount',b->'amount','category',b->'category','description',b->'description','deleted',b->'deleted_at');
 if tg_op='UPDATE' and a->>'deleted_at' is null and b->>'deleted_at' is not null then action='Deleted'; elsif tg_op='UPDATE' and a->>'deleted_at' is not null and b->>'deleted_at' is null then action='Restored'; end if;
 elsif tg_table_name='cfh_notes' then category='Notes'; label='Note changed (content private)';
 elsif tg_table_name in ('cfh_calendar_state','cfh_calendar_events') then category='Calendar'; label=coalesce(r->>'storage_key','Calendar event');
 elsif tg_table_name='cfh_settings' then category='Settings'; label='Setting changed';
 elsif tg_table_name in ('cfh_installment_plans','cfh_installment_payments') then category='Installments'; label='Installment'; x=a-'owner_id'; y=b-'owner_id';
 elsif tg_table_name='cfh_portfolio_records' then category='Investments'; label=coalesce(r->'payload'->>'symbol','Portfolio')||' · '||coalesce(r->'payload'->>'kind','record'); x=(a->'payload')-'notes'-'reference'; y=(b->'payload')-'notes'-'reference';
 elsif tg_table_name='cfh_portfolio_preferences' then category='Investments'; label='Portfolio preferences';
 else return null; end if;
 if tg_op='UPDATE' and (a-'updated_at'-'revision') is not distinct from (b-'updated_at'-'revision') then return null; end if;
 if tg_op='INSERT' then x=null; elsif tg_op='DELETE' then y=null; end if;
 insert into public.cfh_global_activity(owner_id,category,action,label,before_data,after_data) values((r->>'owner_id')::uuid,category,action,label,x,y); return null;
end $$;
revoke all on function public.cfh_global_capture() from public,anon,authenticated;
do $$ declare t text; begin foreach t in array array['cfh_records','cfh_notes','cfh_calendar_state','cfh_calendar_events','cfh_settings','cfh_installment_plans','cfh_installment_payments','cfh_portfolio_records','cfh_portfolio_preferences'] loop execute format('create trigger cfh_global_capture after insert or update or delete on public.%I for each row execute function public.cfh_global_capture()',t); end loop; end $$;
create function public.cfh_log_sync_event(p_action text) returns void language plpgsql security definer set search_path='' as $$ begin if auth.uid() is null or p_action not in ('Offline','Online','Sync failed','Sync recovered','Cashback saved') then raise exception 'Invalid activity'; end if; insert into public.cfh_global_activity(owner_id,category,action,label) values(auth.uid(),case when p_action='Cashback saved' then 'Cashback' else 'Sync' end,p_action,'App status'); end $$;
revoke all on function public.cfh_log_sync_event(text) from public,anon;
grant execute on function public.cfh_log_sync_event(text) to authenticated;
create table public.cfh_cashback_snapshot(owner_id uuid primary key references auth.users(id), rows jsonb not null, updated_at timestamptz not null default now());
alter table public.cfh_cashback_snapshot enable row level security;
revoke all on public.cfh_cashback_snapshot from anon,authenticated;
grant select on public.cfh_cashback_snapshot to authenticated;
create policy cfh_cashback_read on public.cfh_cashback_snapshot for select to authenticated using(owner_id=(select auth.uid()));
