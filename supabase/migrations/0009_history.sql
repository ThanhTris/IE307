-- 0009_history: Lịch sử bữa ăn, đồng ý lưu và người tham gia.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0021_history, 0024_history_integration, 0027_dish_session_v4, 0031_history_consent_policy_isolation, 0032_canonical_result_storage, 0036_gm21_canonical_history, 0039_history_consent_read, 0058_gm42_history_participants.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm21_canonical_private.attached_audience()
CREATE FUNCTION gm21_canonical_private.attached_audience() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare detached boolean;
begin
 select c.retention_detached into detached from public.consents c where c.id=new.consent_id for update;
 if not found or detached then
  raise sqlstate '23514' using message='GM21_DETACHED_CONSENT';
 end if;
 return new;
end $$;

-- FUNCTION: gm21_canonical_private.consent_changed()
CREATE FUNCTION gm21_canonical_private.consent_changed() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 delete from gm06_canonical.histories h
 where exists(select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id and a.consent_id=new.id)
 and not gm06_canonical.history_visible(h.history_id,new.user_id,statement_timestamp());
 return new;
end $$;

-- FUNCTION: gm21_canonical_private.revoke_scope()
CREATE FUNCTION gm21_canonical_private.revoke_scope() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare person uuid; scope_value text;
begin
 if tg_op='DELETE' then person:=old.user_id; scope_value:=old.scope;
 elsif not new.enabled then person:=new.user_id; scope_value:=new.scope;
 else return new; end if;
 delete from gm06_canonical.histories h where h.scope=scope_value
  and exists(select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id and a.user_id=person);
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;

-- FUNCTION: gm21_canonical_private.serialize_write()
CREATE FUNCTION gm21_canonical_private.serialize_write() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 return null;
end $$;

-- FUNCTION: gm21_private.authorize(text)
CREATE FUNCTION gm21_private.authorize(op text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare used int;
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid()) then return 'AUTH_REQUIRED';end if;
 delete from gm21_private.windows where expires_at<=statement_timestamp();
 delete from gm21_private.recordings where expires_at<=statement_timestamp();
 insert into gm21_private.windows as w values(auth.uid(),op,statement_timestamp()+interval '1 minute',1)
 on conflict on constraint windows_pkey do update set hits=w.hits+1 returning hits into used;
 if used>60 then return 'RATE_LIMITED';end if;
 return null;
end$$;

-- FUNCTION: gm21_private.capture_presentation()
CREATE FUNCTION gm21_private.capture_presentation() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 insert into gm21_private.presentations(history_id,room_id,room_code,member_count)
 select new.id,r.id,r.code,cardinality(r.roster_user_ids) from public.results s join public.rooms r on r.id=s.room_id
 where s.id=new.result_id and cardinality(r.roster_user_ids) between 2 and 8;
 if not found then raise exception using errcode='23514',message='GM21_HISTORY_PRESENTATION_REQUIRED';end if;
 return new;
end$$;

-- FUNCTION: gm21_private.error(text, integer, text)
CREATE FUNCTION gm21_private.error(code text, status integer, request_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform set_config('response.status',status::text,true);
 return jsonb_build_object('ok',false,'messageKey',code,'error',jsonb_build_object('messageKey',code))
   ||case when request_id is null then '{}'::jsonb else jsonb_build_object('requestId',request_id) end;
end$$;

-- FUNCTION: gm21_private.expired_metadata()
CREATE FUNCTION gm21_private.expired_metadata() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 delete from gm21_private.windows where expires_at<=statement_timestamp();
 delete from gm21_private.recordings where expires_at<=statement_timestamp();
 return null;
end$$;

-- FUNCTION: gm21_private.freeze_recent(uuid, bigint)
CREATE FUNCTION gm21_private.freeze_recent(room uuid, expected_version bigint) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare ids uuid[];r public.rooms%rowtype;
begin
 perform gm17_private.require_room(room,expected_version,false);
 select * into r from public.rooms where id=room;
 if r.state<>'LOBBY' then raise sqlstate 'PT409' using message='ROOM_LOCKED';end if;
 ids:=gm21_private.recent_dishes(room);
 insert into gm21_private.recent_snapshots values(room,gm21_private.group_key(gm21_private.roster(room)),gm21_private.roster(room),ids,r.context_version,statement_timestamp())
 on conflict on constraint recent_snapshots_pkey do update set group_key=excluded.group_key,roster=excluded.roster,dish_ids=excluded.dish_ids,context_version=excluded.context_version,frozen_at=excluded.frozen_at;
 return ids;
end$$;

-- FUNCTION: gm21_private.group_key(uuid[])
CREATE FUNCTION gm21_private.group_key(roster uuid[]) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select encode(sha256(convert_to('gm21-group-v1:'||coalesce(string_agg(id::text,',' order by id),''),'UTF8')),'hex')
 from (select distinct unnest(roster) id) q;
$$;

-- FUNCTION: gm21_private.invalidate(uuid)
CREATE FUNCTION gm21_private.invalidate(room uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype;
begin
 select * into r from public.rooms where id=room for update;
 if not found or r.policy_version='dish-decision-v4' or r.state<>'LOBBY' or r.expires_at<=statement_timestamp() then return; end if;
 if r.evaluated_at is null and not exists(select 1 from public.members where room_id=room and ready)
   and not exists(select 1 from gm21_private.recent_snapshots where room_id=room)
   and not exists(select 1 from public.round_dishes where room_id=room) then return; end if;
 delete from gm21_private.recent_snapshots where room_id=room;
 update public.members set ready=false,version=version+1 where room_id=room and ready;
 update public.rooms set context_version=context_version+1,updated_at=greatest(updated_at,statement_timestamp()),version=version+1 where id=room;
end $$;

-- FUNCTION: gm21_private.prepare_consents(uuid, bigint)
CREATE FUNCTION gm21_private.prepare_consents(room uuid, expected_version bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; m public.members%rowtype; s record; enabled_value boolean;
begin
 perform gm17_private.require_room(room,expected_version,false);
 select * into r from public.rooms where id=room;
 if r.state<>'LOBBY' then raise sqlstate 'PT409' using message='ROOM_LOCKED'; end if;
 for m in select * from public.members where room_id=room and left_at is null order by user_id for update loop
  if r.policy_version='dish-decision-v4' then
   enabled_value:=dish_v4_private.account_history_consent(m.user_id);
   if m.history_consent is distinct from enabled_value then
    update public.members set history_consent=enabled_value,version=version+1 where id=m.id;
   end if;
  else
   enabled_value:=m.history_consent;
  end if;
  if not enabled_value then continue; end if;
  for s in select * from gm21_private.settings where user_id=m.user_id and enabled order by scope loop
   insert into public.consents as existing(id,user_id,room_id,scope,enabled,granted_at,revoked_at,expires_at,version)
   values(gen_random_uuid(),m.user_id,room,s.scope||'_history',true,statement_timestamp(),null,statement_timestamp()+interval '30 days',1)
   on conflict on constraint consents_unique_1 do update
    set enabled=true,granted_at=excluded.granted_at,revoked_at=null,expires_at=excluded.expires_at,version=existing.version+1
    where not existing.enabled or existing.revoked_at is not null or existing.expires_at<=statement_timestamp();
  end loop;
 end loop;
end $$;

-- FUNCTION: gm21_private.recent_dishes(uuid)
CREATE FUNCTION gm21_private.recent_dishes(room uuid) RETURNS uuid[]
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype;users uuid[];out_ids uuid[];
begin
 select * into r from public.rooms where id=room;
 if not found or r.expires_at<=statement_timestamp() then return '{}';end if;
 if r.state<>'LOBBY' then
  select dish_ids into out_ids from gm21_private.recent_snapshots where room_id=room;
  return coalesce(out_ids,'{}');
 end if;
 users:=gm21_private.roster(room);
 if cardinality(users) not between 2 and 8 or exists(
  select 1 from public.members m where m.room_id=room and m.left_at is null and
   (not m.history_consent or exists(select 1 from gm21_private.settings st where st.user_id=m.user_id and st.scope='group' and not st.enabled) or not exists(select 1 from public.consents c where c.user_id=m.user_id and c.room_id=room
      and c.scope='group_history' and c.enabled and c.revoked_at is null and c.granted_at<=statement_timestamp()
      and (c.expires_at is null or c.expires_at>statement_timestamp())))) then return '{}';end if;
 select coalesce(array_agg(dish_id order by finalized_at desc,id desc),'{}') into out_ids from (
  select h.id,h.dish_id,h.finalized_at from public.histories h
  where h.scope='group' and h.group_key=gm21_private.group_key(users)
    and (select array_agg(u order by u) from unnest(h.member_user_ids) u)=users
    and h.finalized_at<=statement_timestamp() and gm17_private.history_valid(h.id)
  order by h.finalized_at desc,h.id desc limit 3) q;
 return out_ids;
end$$;

-- FUNCTION: gm21_private.record_result(uuid)
CREATE FUNCTION gm21_private.record_result(result uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype;s public.results%rowtype;d public.round_dishes%rowtype;users uuid[];
 dish_name_value text;cid uuid;member_user uuid;group_consents uuid[]:='{}';key_value text;count_rows int:=0;n int;
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 delete from gm21_private.recordings where expires_at<=statement_timestamp();
 if exists(select 1 from gm21_private.recordings where result_id=result) then return 0;end if;
 select * into s from public.results where id=result;
 if not found then raise sqlstate 'PT400' using message='INVALID_INPUT';end if;
 select * into r from public.rooms where id=s.room_id for update;
 if r.state<>'DECIDED' or s.winner_round_dish_id is null or s.finalized_at>clock_timestamp() or s.finalized_at+interval '30 days'<=statement_timestamp() then return 0;end if;
 select * into d from public.round_dishes where id=s.winner_round_dish_id and room_id=r.id;
 if not found then raise sqlstate 'PT400' using message='INVALID_INPUT';end if;
 select name into dish_name_value from public.dishes where id=d.dish_id;
 if dish_name_value is null then raise sqlstate 'PT400' using message='INVALID_DISH';end if;
 select array_agg(u order by u) into users from unnest(r.roster_user_ids) u;
 key_value:=gm21_private.group_key(users);
 foreach member_user in array users loop
  if not exists(select 1 from jsonb_array_elements(r.consent_snapshot) c where c->>'userId'=member_user::text and (c->>'historyConsent')::boolean) then continue;end if;
  select c.id into cid from public.consents c where c.room_id=r.id and c.user_id=member_user and c.scope='personal_history'
   and c.enabled and c.revoked_at is null and c.granted_at<=s.finalized_at and (c.expires_at is null or c.expires_at>statement_timestamp());
  if cid is not null and not exists(select 1 from gm21_private.settings st where st.user_id=member_user and st.scope='personal' and not st.enabled) then
   insert into public.histories(id,scope,owner_user_id,member_user_ids,group_key,result_id,dish_id,dish_name,meal_slot,match_tier,finalized_at,expires_at,consent_ids,version)
   values(gen_random_uuid(),'personal',member_user,array[member_user],key_value,s.id,d.dish_id,dish_name_value,r.meal_slot,s.match_tier,s.finalized_at,s.finalized_at+interval '30 days',array[cid],1)
   on conflict on constraint histories_unique_1 do nothing;
   get diagnostics n=row_count;count_rows:=count_rows+n;
  end if;
  select c.id into cid from public.consents c where c.room_id=r.id and c.user_id=member_user and c.scope='group_history'
   and c.enabled and c.revoked_at is null and c.granted_at<=s.finalized_at and (c.expires_at is null or c.expires_at>statement_timestamp());
  if cid is not null and not exists(select 1 from gm21_private.settings st where st.user_id=member_user and st.scope='group' and not st.enabled) then group_consents:=array_append(group_consents,cid);end if;
 end loop;
 if cardinality(group_consents)=cardinality(users) and cardinality(users) between 2 and 8 then
  insert into public.histories(id,scope,owner_user_id,member_user_ids,group_key,result_id,dish_id,dish_name,meal_slot,match_tier,finalized_at,expires_at,consent_ids,version)
  values(gen_random_uuid(),'group',null,users,key_value,s.id,d.dish_id,dish_name_value,r.meal_slot,s.match_tier,s.finalized_at,s.finalized_at+interval '30 days',group_consents,1)
  on conflict on constraint histories_unique_1 do nothing;
  get diagnostics n=row_count;count_rows:=count_rows+n;
 end if;
 insert into gm21_private.recordings values(s.id,s.finalized_at+interval '30 days') on conflict do nothing;
 return count_rows;
end$$;

-- FUNCTION: gm21_private.request_key(text, text)
CREATE FUNCTION gm21_private.request_key(op text, request_id text) RETURNS uuid
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select substr(encode(sha256(convert_to(jsonb_build_array(auth.uid(),op,request_id)::text,'UTF8')),'hex'),1,32)::uuid;
$$;

-- FUNCTION: gm21_private.roster(uuid)
CREATE FUNCTION gm21_private.roster(room uuid) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select coalesce(array_agg(m.user_id order by m.user_id),'{}') from public.members m
 where m.room_id=room and m.left_at is null;
$$;

-- FUNCTION: gm21_private.roster_changed()
CREATE FUNCTION gm21_private.roster_changed() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if TG_OP='UPDATE' and new.left_at is not distinct from old.left_at and new.history_consent is not distinct from old.history_consent then return new;end if;
 if TG_OP='INSERT' and not new.ready and (select count(*) from public.members where room_id=new.room_id and left_at is null)=1
   and not exists(select 1 from gm21_private.recent_snapshots where room_id=new.room_id) then return new;end if;
 perform gm21_private.invalidate(case when TG_OP='DELETE' then old.room_id else new.room_id end);
 return case when TG_OP='DELETE' then old else new end;
end $$;

-- FUNCTION: gm21_private.save_ack(text, text, jsonb)
CREATE FUNCTION gm21_private.save_ack(op text, request_id text, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 insert into public.idempotency(id,user_id,operation,request_id,payload_hash,expected_version,response,created_at,expires_at,version)
 values(gen_random_uuid(),auth.uid(),op,gm21_private.request_key(op,request_id),encode(sha256(convert_to(payload::text,'UTF8')),'hex'),null,
  '{"roomId":null,"resultId":null,"serverVersion":1}',statement_timestamp(),statement_timestamp()+interval '24 hours',1);
 return jsonb_build_object('ok',true,'requestId',request_id,'data',null);
end$$;

-- FUNCTION: gm21_private.start_snapshot()
CREATE FUNCTION gm21_private.start_snapshot() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if old.policy_version='dish-decision-v4' then return new; end if;
 if old.state='LOBBY' and new.state='ROUND_1' then
  insert into gm21_private.recent_snapshots values(old.id,gm21_private.group_key(gm21_private.roster(old.id)),gm21_private.roster(old.id),gm21_private.recent_dishes(old.id),old.context_version,statement_timestamp())
  on conflict on constraint recent_snapshots_pkey do update set group_key=excluded.group_key,roster=excluded.roster,dish_ids=excluded.dish_ids,context_version=excluded.context_version,frozen_at=excluded.frozen_at;
 end if;
 return new;
end $$;

-- FUNCTION: gm21_private.write_ack(text, text, jsonb)
CREATE FUNCTION gm21_private.write_ack(op text, request_id text, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $_$
declare stored public.idempotency%rowtype;hashed text:=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 select * into stored from public.idempotency where user_id=auth.uid() and operation=op and idempotency.request_id=gm21_private.request_key(op,$2);
 if found then
  if stored.payload_hash<>hashed then return gm21_private.error('REQUEST_ID_REUSED',409,request_id);end if;
  if stored.expires_at<=statement_timestamp() then return gm21_private.error('INVALID_INPUT',400,request_id);end if;
  return jsonb_build_object('ok',true,'requestId',request_id,'data',null);
 end if;
 return null;
end$_$;

-- FUNCTION: gm42_private.capture_locked_names()
CREATE FUNCTION gm42_private.capture_locked_names() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 insert into gm42_private.locked_names(room_id,consent_ids,participants)
 select new.id,array_agg(c.id order by roster.ord),jsonb_agg(jsonb_build_object(
  'displayName',m.nickname,'role',case when roster.user_id=new.host_user_id then 'HOST' else 'MEMBER' end
 ) order by roster.ord)
 from unnest(new.roster_user_ids) with ordinality roster(user_id,ord)
 join public.members m on m.room_id=new.id and m.user_id=roster.user_id and m.left_at is null
 join gm21_private.settings settings on settings.user_id=roster.user_id and settings.scope='group' and settings.enabled
 cross join lateral (
  select grant_row.id from public.consents grant_row
  where grant_row.user_id=roster.user_id and grant_row.scope='group_history'
    and (grant_row.room_id=new.id or (grant_row.room_id is null and not grant_row.retention_detached))
    and grant_row.enabled and grant_row.revoked_at is null and grant_row.granted_at<=new.locked_at
    and (grant_row.expires_at is null or grant_row.expires_at>new.locked_at)
  order by (grant_row.room_id=new.id) desc nulls last,grant_row.id limit 1
 ) c
 where exists(select 1 from gm20_canonical_private.sessions s where s.room_id=new.id)
 having count(*)=cardinality(new.roster_user_ids) and count(*) between 2 and 20;
 return new;
end $$;

-- FUNCTION: gm42_private.clear_locked_names()
CREATE FUNCTION gm42_private.clear_locked_names() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 delete from gm42_private.locked_names where room_id=new.id;
 return new;
end $$;

-- FUNCTION: gm42_private.clear_removed_audience()
CREATE FUNCTION gm42_private.clear_removed_audience() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 delete from gm42_private.history_names where history_id=old.history_id;
 return null;
end $$;

-- FUNCTION: gm42_private.invalidate_locked_grant()
CREATE FUNCTION gm42_private.invalidate_locked_grant() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 delete from gm42_private.locked_names where consent_ids @> array[old.id];
 return null;
end $$;

-- FUNCTION: public.delete_history(text, text)
CREATE FUNCTION public.delete_history("requestId" text DEFAULT NULL::text, history_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare answer jsonb;
begin
 answer:=public.delete_history_before_gm21_canonical("requestId",history_id);
 if answer->'ok'='true'::jsonb then
  delete from gm06_canonical.histories h where h.history_id=$2::uuid
   and exists(select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id and a.user_id=auth.uid())
   and exists(select 1 from gm20_canonical_private.result_round_rows m where m.result_id=h.result_id);
 end if;
 return answer;
end $_$;

-- FUNCTION: public.delete_history_before_gm21_canonical(text, text)
CREATE FUNCTION public.delete_history_before_gm21_canonical("requestId" text DEFAULT NULL::text, history_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare reply jsonb;payload jsonb;denial text;old_group text;room uuid;
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid()) then return gm21_private.error('AUTH_REQUIRED',401);end if;
 if "requestId" is null or "requestId"!~'^[A-Za-z0-9_-]{1,128}$' or history_id is null or history_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return gm21_private.error('INVALID_INPUT',400);end if;
 payload:=jsonb_build_object('historyId',history_id::uuid);
 reply:=gm21_private.write_ack('delete_history',"requestId",payload);if reply is not null then return reply;end if;
 denial:=gm21_private.authorize('delete_history');if denial is not null then return gm21_private.error(denial,429,"requestId");end if;
 insert into gm21_private.recordings select h.result_id,h.finalized_at+interval '30 days' from public.histories h where h.id=history_id::uuid and
  ((h.scope='personal' and h.owner_user_id=auth.uid()) or (h.scope='group' and auth.uid()=any(h.member_user_ids))) on conflict do nothing;
 delete from public.histories h where h.id=history_id::uuid and
   ((h.scope='personal' and h.owner_user_id=auth.uid()) or (h.scope='group' and auth.uid()=any(h.member_user_ids))) returning case when h.scope='group' then h.group_key else null end into old_group;
 if old_group is not null then
  for room in select r.id from public.rooms r where r.state='LOBBY' and r.expires_at>statement_timestamp()
   and gm21_private.group_key(gm21_private.roster(r.id))=old_group order by r.id loop perform gm21_private.invalidate(room);perform gm19_private.refresh_lobby_pool(room);end loop;
 end if;
 -- Missing/other owner's ID is the same successful no-op; no existence oracle.
 return gm21_private.save_ack('delete_history',"requestId",payload);
end$_$;

-- FUNCTION: public.get_history(text, text)
CREATE FUNCTION public.get_history(scope text DEFAULT NULL::text, cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare denial text;cursor_id uuid;cursor_time timestamptz;rows jsonb;
begin
 denial:=gm21_private.authorize('get_history');
 if denial is not null then return gm21_private.error(denial,case when denial='RATE_LIMITED' then 429 else 401 end);end if;
 if coalesce(scope,'') not in ('personal','group') or (cursor is not null and cursor!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then return gm21_private.error('INVALID_INPUT',400);end if;
 if cursor is not null then
  cursor_id:=cursor::uuid;
  select h.finalized_at into cursor_time from public.histories h where h.id=cursor_id and h.scope=$1 and gm17_private.history_visible(h.id);
  if not found then return gm21_private.error('INVALID_INPUT',400);end if;
 end if;
 -- Older detached summaries without an authentic display snapshot are not fabricated.
 if exists(select 1 from public.histories h where h.scope=$1 and gm17_private.history_visible(h.id)
  and not exists(select 1 from gm21_private.presentations p where p.history_id=h.id)) then return gm21_private.error('UNKNOWN_ERROR',503);end if;
 select coalesce(jsonb_agg(item order by finalized_at desc,id desc),'[]') into rows from (
  select h.id,h.finalized_at,jsonb_build_object('id',h.id,'roomId',p.room_id,'roomCode',p.room_code,
   'mealDate',to_char(h.finalized_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'winnerName',h.dish_name,'winnerArtworkUrl',null,'memberCount',p.member_count,'scope',h.scope) item
  from public.histories h join gm21_private.presentations p on p.history_id=h.id
  where h.scope=$1 and h.finalized_at<=statement_timestamp() and gm17_private.history_visible(h.id)
    and (cursor_id is null or (h.finalized_at,h.id)<(cursor_time,cursor_id))
  order by h.finalized_at desc,h.id desc limit 50) q;
 return jsonb_build_object('ok',true,'data',rows);
end$_$;

-- FUNCTION: public.get_history_consent()
CREATE FUNCTION public.get_history_consent() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
 denial text;
 personal_value boolean;
 group_value boolean;
begin
 denial:=gm21_private.authorize('get_history_consent');
 if denial is not null then
  return gm21_private.error(denial,case when denial='RATE_LIMITED' then 429 else 401 end);
 end if;

 select coalesce((select s.enabled from gm21_private.settings s
   where s.user_id=auth.uid() and s.scope='personal'),false),
        coalesce((select s.enabled from gm21_private.settings s
   where s.user_id=auth.uid() and s.scope='group'),false)
 into personal_value,group_value;

 return jsonb_build_object('ok',true,'data',jsonb_build_object(
  'personal',personal_value,'group',group_value));
end
$$;

-- COMMENT: public.FUNCTION get_history_consent()
COMMENT ON FUNCTION public.get_history_consent() IS 'Returns only the caller account personal/group history consent; an absent preference is false.';

-- FUNCTION: public.update_history_consent(text, text, jsonb)
CREATE FUNCTION public.update_history_consent("requestId" text DEFAULT NULL::text, scope text DEFAULT NULL::text, consent jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; previous_guard text:=current_setting('dish_v4.writer',true);
begin
 answer:=public.update_history_consent_before_gm21_canonical("requestId",scope,consent);
 perform set_config('dish_v4.writer',coalesce(previous_guard,'off'),true);
 return answer;
exception when others then
 perform set_config('dish_v4.writer',coalesce(previous_guard,'off'),true);
 raise;
end $$;

-- FUNCTION: public.update_history_consent_before_dish_v4(text, text, jsonb)
CREATE FUNCTION public.update_history_consent_before_dish_v4("requestId" text DEFAULT NULL::text, scope text DEFAULT NULL::text, consent jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare reply jsonb;denial text;payload jsonb;enabled_value boolean;room uuid;other_enabled boolean;changed boolean;
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid()) then return gm21_private.error('AUTH_REQUIRED',401);end if;
 if "requestId" is null or "requestId"!~'^[A-Za-z0-9_-]{1,128}$' or coalesce(scope,'') not in ('personal','group') or consent is null or jsonb_typeof(consent)<>'boolean' then return gm21_private.error('INVALID_INPUT',400);end if;
 payload:=jsonb_build_object('scope',scope,'consent',consent);enabled_value:=consent::boolean;
 reply:=gm21_private.write_ack('update_history_consent',"requestId",payload);if reply is not null then return reply;end if;
 denial:=gm21_private.authorize('update_history_consent');if denial is not null then return gm21_private.error(denial,429,"requestId");end if;
 select s.enabled is distinct from enabled_value into changed from gm21_private.settings s where s.user_id=auth.uid() and s.scope=$2;
 changed:=coalesce(changed,true);
 insert into gm21_private.settings as s values(auth.uid(),scope,enabled_value,statement_timestamp(),1)
 on conflict on constraint settings_pkey do update set enabled=excluded.enabled,changed_at=excluded.changed_at,version=s.version+1;
 if not enabled_value then
  insert into gm21_private.recordings select h.result_id,max(h.finalized_at)+interval '30 days' from public.histories h
   where ($2='personal' and h.scope='personal' and h.owner_user_id=auth.uid()) or ($2='group' and h.scope='group' and auth.uid()=any(h.member_user_ids))
   group by h.result_id on conflict do nothing;
  delete from public.histories h where ($2='personal' and h.scope='personal' and h.owner_user_id=auth.uid())
    or ($2='group' and h.scope='group' and auth.uid()=any(h.member_user_ids));
  update public.consents c set enabled=false,revoked_at=statement_timestamp(),version=version+1
   where c.user_id=auth.uid() and c.scope=$2||'_history' and c.enabled;
 end if;
 if changed then
  for room in select r.id from public.rooms r join public.members m on m.room_id=r.id
    where m.user_id=auth.uid() and m.left_at is null and r.state='LOBBY' and r.expires_at>statement_timestamp() order by r.id loop
   select exists(select 1 from gm21_private.settings s where s.user_id=auth.uid() and s.enabled) into other_enabled;
   update public.members set history_consent=other_enabled,version=version+1 where room_id=room and user_id=auth.uid() and history_consent is distinct from other_enabled;
   perform gm21_private.invalidate(room);
   perform gm19_private.refresh_lobby_pool(room);
  end loop;
 end if;
 return gm21_private.save_ack('update_history_consent',"requestId",payload);
end$_$;

-- FUNCTION: public.update_history_consent_before_gm21_canonical(text, text, jsonb)
CREATE FUNCTION public.update_history_consent_before_gm21_canonical("requestId" text DEFAULT NULL::text, scope text DEFAULT NULL::text, consent jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform set_config('dish_v4.writer','on',true);
 return public.update_history_consent_before_dish_v4("requestId",scope,consent);
end $$;


SET default_tablespace = '';

-- TABLE: gm21_private.presentations
CREATE TABLE gm21_private.presentations (
    history_id uuid NOT NULL,
    room_id uuid NOT NULL,
    room_code text NOT NULL,
    member_count integer NOT NULL,
    CONSTRAINT presentations_member_count_check CHECK (((member_count >= 2) AND (member_count <= 8))),
    CONSTRAINT presentations_room_code_check CHECK ((room_code ~ '^[A-HJ-NP-Z2-9]{6}$'::text))
);

ALTER TABLE ONLY gm21_private.presentations FORCE ROW LEVEL SECURITY;

-- TABLE: gm21_private.recent_snapshots
CREATE TABLE gm21_private.recent_snapshots (
    room_id uuid NOT NULL,
    group_key text NOT NULL,
    roster uuid[] NOT NULL,
    dish_ids uuid[] NOT NULL,
    context_version bigint NOT NULL,
    frozen_at timestamp with time zone NOT NULL,
    CONSTRAINT recent_snapshots_dish_ids_check CHECK ((cardinality(dish_ids) <= 3))
);

ALTER TABLE ONLY gm21_private.recent_snapshots FORCE ROW LEVEL SECURITY;

-- TABLE: gm21_private.recordings
CREATE TABLE gm21_private.recordings (
    result_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

ALTER TABLE ONLY gm21_private.recordings FORCE ROW LEVEL SECURITY;

-- TABLE: gm21_private.settings
CREATE TABLE gm21_private.settings (
    user_id uuid NOT NULL,
    scope text NOT NULL,
    enabled boolean NOT NULL,
    changed_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT settings_scope_check CHECK ((scope = ANY (ARRAY['personal'::text, 'group'::text]))),
    CONSTRAINT settings_version_check CHECK ((version > 0))
);

ALTER TABLE ONLY gm21_private.settings FORCE ROW LEVEL SECURITY;

-- TABLE: gm21_private.windows
CREATE TABLE gm21_private.windows (
    user_id uuid NOT NULL,
    operation text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    hits integer NOT NULL
);

ALTER TABLE ONLY gm21_private.windows FORCE ROW LEVEL SECURITY;

-- TABLE: gm42_private.history_names
CREATE TABLE gm42_private.history_names (
    history_id uuid NOT NULL,
    participants jsonb NOT NULL,
    CONSTRAINT history_names_participants_check CHECK (((jsonb_array_length(participants) >= 2) AND (jsonb_array_length(participants) <= 20)))
);

-- TABLE: gm42_private.locked_names
CREATE TABLE gm42_private.locked_names (
    room_id uuid NOT NULL,
    consent_ids uuid[] NOT NULL,
    participants jsonb NOT NULL,
    CONSTRAINT locked_names_participants_check CHECK (((jsonb_array_length(participants) >= 2) AND (jsonb_array_length(participants) <= 20)))
);

-- TABLE: public.consents
CREATE TABLE public.consents (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    room_id uuid,
    scope text NOT NULL,
    enabled boolean NOT NULL,
    granted_at timestamp with time zone,
    revoked_at timestamp with time zone,
    expires_at timestamp with time zone,
    version bigint NOT NULL,
    retention_detached boolean DEFAULT false NOT NULL,
    CONSTRAINT consents_check CHECK (((NOT enabled) OR ((granted_at IS NOT NULL) AND (revoked_at IS NULL)))),
    CONSTRAINT consents_check1 CHECK (((revoked_at IS NULL) OR (granted_at IS NULL) OR (revoked_at >= granted_at))),
    CONSTRAINT consents_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT consents_granted_at_check CHECK (isfinite(granted_at)),
    CONSTRAINT consents_revoked_at_check CHECK (isfinite(revoked_at)),
    CONSTRAINT consents_scope_shape CHECK (((scope IS NULL) OR gm06_private.json_matches(to_jsonb(scope), '{"enum": ["personal_history", "group_history", "notifications"], "type": "string"}'::jsonb))),
    CONSTRAINT consents_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.consents FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE consents
COMMENT ON TABLE public.consents IS 'core.consents GM-06.1 / GM-04.2; self only; group snapshot trusted server';

-- TABLE: public.histories
CREATE TABLE public.histories (
    id uuid NOT NULL,
    scope text NOT NULL,
    owner_user_id uuid,
    member_user_ids uuid[] NOT NULL,
    group_key text NOT NULL,
    result_id uuid NOT NULL,
    dish_id uuid NOT NULL,
    dish_name text NOT NULL,
    meal_slot text NOT NULL,
    match_tier text NOT NULL,
    finalized_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consent_ids uuid[] NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT histories_check CHECK ((expires_at > finalized_at)),
    CONSTRAINT histories_check1 CHECK ((((scope = 'personal'::text) AND (owner_user_id IS NOT NULL) AND (member_user_ids = ARRAY[owner_user_id])) OR ((scope = 'group'::text) AND (owner_user_id IS NULL) AND ((cardinality(member_user_ids) >= 2) AND (cardinality(member_user_ids) <= 8))))),
    CONSTRAINT histories_consent_ids_shape CHECK (((consent_ids IS NULL) OR gm06_private.json_matches(to_jsonb(consent_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT histories_dish_name_shape CHECK (((dish_name IS NULL) OR gm06_private.json_matches(to_jsonb(dish_name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT histories_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT histories_finalized_at_check CHECK (isfinite(finalized_at)),
    CONSTRAINT histories_group_key_shape CHECK (((group_key IS NULL) OR gm06_private.json_matches(to_jsonb(group_key), '{"type": "string", "pattern": "^[0-9a-f]{64}$"}'::jsonb))),
    CONSTRAINT histories_match_tier_shape CHECK (((match_tier IS NULL) OR gm06_private.json_matches(to_jsonb(match_tier), '{"enum": ["PERFECT", "CONSENSUS", "COMPROMISE"], "type": "string"}'::jsonb))),
    CONSTRAINT histories_meal_slot_shape CHECK (((meal_slot IS NULL) OR gm06_private.json_matches(to_jsonb(meal_slot), '{"enum": ["breakfast", "lunch", "dinner", "snack"], "type": "string"}'::jsonb))),
    CONSTRAINT histories_member_user_ids_shape CHECK (((member_user_ids IS NULL) OR gm06_private.json_matches(to_jsonb(member_user_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT histories_scope_shape CHECK (((scope IS NULL) OR gm06_private.json_matches(to_jsonb(scope), '{"enum": ["personal", "group"], "type": "string"}'::jsonb))),
    CONSTRAINT histories_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.histories FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE histories
COMMENT ON TABLE public.histories IS 'core.histories GM-06.1 / GM-04.2; personal owner; group exact roster and all opted in';

-- CONSTRAINT: gm21_private.presentations presentations_pkey
ALTER TABLE ONLY gm21_private.presentations
    ADD CONSTRAINT presentations_pkey PRIMARY KEY (history_id);

-- CONSTRAINT: gm21_private.recent_snapshots recent_snapshots_pkey
ALTER TABLE ONLY gm21_private.recent_snapshots
    ADD CONSTRAINT recent_snapshots_pkey PRIMARY KEY (room_id);

-- CONSTRAINT: gm21_private.recordings recordings_pkey
ALTER TABLE ONLY gm21_private.recordings
    ADD CONSTRAINT recordings_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm21_private.settings settings_pkey
ALTER TABLE ONLY gm21_private.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (user_id, scope);

-- CONSTRAINT: gm21_private.windows windows_pkey
ALTER TABLE ONLY gm21_private.windows
    ADD CONSTRAINT windows_pkey PRIMARY KEY (user_id, operation);

-- CONSTRAINT: gm42_private.history_names history_names_pkey
ALTER TABLE ONLY gm42_private.history_names
    ADD CONSTRAINT history_names_pkey PRIMARY KEY (history_id);

-- CONSTRAINT: gm42_private.locked_names locked_names_pkey
ALTER TABLE ONLY gm42_private.locked_names
    ADD CONSTRAINT locked_names_pkey PRIMARY KEY (room_id);

-- CONSTRAINT: public.consents consents_pkey
ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.consents consents_unique_1
ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_unique_1 UNIQUE (user_id, room_id, scope);

-- CONSTRAINT: public.histories histories_pkey
ALTER TABLE ONLY public.histories
    ADD CONSTRAINT histories_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.histories histories_unique_1
ALTER TABLE ONLY public.histories
    ADD CONSTRAINT histories_unique_1 UNIQUE NULLS NOT DISTINCT (scope, owner_user_id, group_key, result_id);

-- INDEX: gm21_private.gm21_windows_expiry
CREATE INDEX gm21_windows_expiry ON gm21_private.windows USING btree (expires_at);

-- INDEX: public.consents_expires_at_idx
CREATE INDEX consents_expires_at_idx ON public.consents USING btree (expires_at);

-- INDEX: public.consents_room_id_idx
CREATE INDEX consents_room_id_idx ON public.consents USING btree (room_id);

-- INDEX: public.consents_user_id_idx
CREATE INDEX consents_user_id_idx ON public.consents USING btree (user_id);

-- INDEX: public.gm21_active_global_consent
CREATE UNIQUE INDEX gm21_active_global_consent ON public.consents USING btree (user_id, scope) WHERE ((room_id IS NULL) AND (NOT retention_detached));

-- INDEX: public.histories_consent_ids_gin
CREATE INDEX histories_consent_ids_gin ON public.histories USING gin (consent_ids);

-- INDEX: public.histories_dish_id_idx
CREATE INDEX histories_dish_id_idx ON public.histories USING btree (dish_id);

-- INDEX: public.histories_expires_at_idx
CREATE INDEX histories_expires_at_idx ON public.histories USING btree (expires_at);

-- INDEX: public.histories_finalized_at_idx
CREATE INDEX histories_finalized_at_idx ON public.histories USING btree (finalized_at);

-- INDEX: public.histories_member_user_ids_gin
CREATE INDEX histories_member_user_ids_gin ON public.histories USING gin (member_user_ids);

-- INDEX: public.histories_owner_user_id_idx
CREATE INDEX histories_owner_user_id_idx ON public.histories USING btree (owner_user_id);

-- INDEX: public.histories_result_id_idx
CREATE INDEX histories_result_id_idx ON public.histories USING btree (result_id);

-- TRIGGER: gm06_canonical.history_audience gm21_canonical_attached_audience
CREATE TRIGGER gm21_canonical_attached_audience BEFORE INSERT ON gm06_canonical.history_audience FOR EACH ROW EXECUTE FUNCTION gm21_canonical_private.attached_audience();

-- TRIGGER: gm06_canonical.history_audience gm21_canonical_audience_epoch
CREATE TRIGGER gm21_canonical_audience_epoch BEFORE INSERT OR DELETE ON gm06_canonical.history_audience FOR EACH STATEMENT EXECUTE FUNCTION gm21_canonical_private.serialize_write();

-- TRIGGER: gm06_canonical.histories gm21_canonical_history_epoch
CREATE TRIGGER gm21_canonical_history_epoch BEFORE INSERT OR DELETE ON gm06_canonical.histories FOR EACH STATEMENT EXECUTE FUNCTION gm21_canonical_private.serialize_write();

-- TRIGGER: gm06_canonical.history_audience gm42_clear_removed_audience
CREATE TRIGGER gm42_clear_removed_audience AFTER DELETE ON gm06_canonical.history_audience FOR EACH ROW EXECUTE FUNCTION gm42_private.clear_removed_audience();

-- TRIGGER: gm21_private.settings dish_v4_history_consent_revoke
CREATE TRIGGER dish_v4_history_consent_revoke AFTER INSERT OR UPDATE OF enabled ON gm21_private.settings FOR EACH ROW EXECUTE FUNCTION dish_v4_private.revoke_history();

-- TRIGGER: gm21_private.settings gm21_canonical_scope_revoke
CREATE TRIGGER gm21_canonical_scope_revoke AFTER INSERT OR DELETE OR UPDATE OF enabled ON gm21_private.settings FOR EACH ROW EXECUTE FUNCTION gm21_canonical_private.revoke_scope();

-- TRIGGER: gm21_private.settings gm21_canonical_settings_epoch
CREATE TRIGGER gm21_canonical_settings_epoch BEFORE INSERT OR DELETE OR UPDATE ON gm21_private.settings FOR EACH STATEMENT EXECUTE FUNCTION gm21_canonical_private.serialize_write();

-- TRIGGER: public.consents consents_version_guard
CREATE TRIGGER consents_version_guard BEFORE UPDATE ON public.consents FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.consents gm06_canonical_keep_consent
CREATE TRIGGER gm06_canonical_keep_consent BEFORE DELETE ON public.consents FOR EACH ROW EXECUTE FUNCTION gm06_canonical.keep_consent();

-- TRIGGER: public.consents gm06_consents_nested_fk
CREATE CONSTRAINT TRIGGER gm06_consents_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.consents DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"histories","path":["consent_ids","[]"],"target_schema":"public","target":"consents","key":"id"}]');

-- TRIGGER: public.histories gm06_histories_nested_fk
CREATE CONSTRAINT TRIGGER gm06_histories_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.histories DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"histories","path":["member_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"},{"table":"histories","path":["consent_ids","[]"],"target_schema":"public","target":"consents","key":"id"}]');

-- TRIGGER: public.consents gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.consents FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.histories gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.histories FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.consents gm21_canonical_consent_changed
CREATE TRIGGER gm21_canonical_consent_changed AFTER UPDATE OF enabled, revoked_at, expires_at, granted_at, room_id, retention_detached ON public.consents FOR EACH ROW EXECUTE FUNCTION gm21_canonical_private.consent_changed();

-- TRIGGER: public.histories gm21_history_presentation
CREATE TRIGGER gm21_history_presentation AFTER INSERT ON public.histories FOR EACH ROW EXECUTE FUNCTION gm21_private.capture_presentation();

-- TRIGGER: public.idempotency gm21_metadata_retention
CREATE TRIGGER gm21_metadata_retention AFTER DELETE ON public.idempotency FOR EACH STATEMENT EXECUTE FUNCTION gm21_private.expired_metadata();

-- TRIGGER: public.members gm21_roster_change
CREATE TRIGGER gm21_roster_change AFTER INSERT OR DELETE OR UPDATE OF left_at, history_consent ON public.members FOR EACH ROW EXECUTE FUNCTION gm21_private.roster_changed();

-- TRIGGER: public.rooms gm21_start_snapshot
CREATE TRIGGER gm21_start_snapshot BEFORE UPDATE OF state ON public.rooms FOR EACH ROW EXECUTE FUNCTION gm21_private.start_snapshot();

-- TRIGGER: public.rooms gm42_capture_locked_names
CREATE TRIGGER gm42_capture_locked_names AFTER UPDATE OF state ON public.rooms FOR EACH ROW WHEN (((old.state = 'LOBBY'::text) AND (new.state = 'ROUND_1'::text) AND (new.policy_version = 'dish-decision-v4'::text))) EXECUTE FUNCTION gm42_private.capture_locked_names();

-- TRIGGER: public.consents gm42_change_locked_grant
CREATE TRIGGER gm42_change_locked_grant AFTER UPDATE ON public.consents
 FOR EACH ROW WHEN (old.scope='group_history' and
  (old.enabled,old.revoked_at,old.granted_at,old.expires_at,old.room_id,old.retention_detached)
   is distinct from (new.enabled,new.revoked_at,new.granted_at,new.expires_at,new.room_id,new.retention_detached))
 EXECUTE FUNCTION gm42_private.invalidate_locked_grant();

-- TRIGGER: public.rooms gm42_clear_locked_names
CREATE TRIGGER gm42_clear_locked_names AFTER UPDATE OF state ON public.rooms FOR EACH ROW WHEN ((new.state = ANY (ARRAY['DECIDED'::text, 'NO_CONSENSUS'::text, 'CANCELLED'::text, 'EXPIRED'::text]))) EXECUTE FUNCTION gm42_private.clear_locked_names();

-- TRIGGER: public.consents gm42_delete_locked_grant
CREATE TRIGGER gm42_delete_locked_grant AFTER DELETE ON public.consents FOR EACH ROW WHEN ((old.scope = 'group_history'::text)) EXECUTE FUNCTION gm42_private.invalidate_locked_grant();

-- TRIGGER: public.histories histories_version_guard
CREATE TRIGGER histories_version_guard BEFORE UPDATE ON public.histories FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: gm06_canonical.history_audience history_audience_consent_id_fkey
ALTER TABLE ONLY gm06_canonical.history_audience
    ADD CONSTRAINT history_audience_consent_id_fkey FOREIGN KEY (consent_id) REFERENCES public.consents(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm21_private.presentations presentations_history_id_fkey
ALTER TABLE ONLY gm21_private.presentations
    ADD CONSTRAINT presentations_history_id_fkey FOREIGN KEY (history_id) REFERENCES public.histories(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm21_private.recent_snapshots recent_snapshots_room_id_fkey
ALTER TABLE ONLY gm21_private.recent_snapshots
    ADD CONSTRAINT recent_snapshots_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm21_private.settings settings_user_id_fkey
ALTER TABLE ONLY gm21_private.settings
    ADD CONSTRAINT settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm21_private.windows windows_user_id_fkey
ALTER TABLE ONLY gm21_private.windows
    ADD CONSTRAINT windows_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm42_private.history_names history_names_history_id_fkey
ALTER TABLE ONLY gm42_private.history_names
    ADD CONSTRAINT history_names_history_id_fkey FOREIGN KEY (history_id) REFERENCES gm06_canonical.histories(history_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm42_private.locked_names locked_names_room_id_fkey
ALTER TABLE ONLY gm42_private.locked_names
    ADD CONSTRAINT locked_names_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.consents consents_room_id_fk
ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.consents consents_user_id_fk
ALTER TABLE ONLY public.consents
    ADD CONSTRAINT consents_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.histories histories_dish_id_fk
ALTER TABLE ONLY public.histories
    ADD CONSTRAINT histories_dish_id_fk FOREIGN KEY (dish_id) REFERENCES public.dishes(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.histories histories_owner_user_id_fk
ALTER TABLE ONLY public.histories
    ADD CONSTRAINT histories_owner_user_id_fk FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.histories histories_result_ref_fk
ALTER TABLE ONLY public.histories
    ADD CONSTRAINT histories_result_ref_fk FOREIGN KEY (result_id) REFERENCES gm17_private.result_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm21_private.presentations
ALTER TABLE gm21_private.presentations ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm21_private.recent_snapshots
ALTER TABLE gm21_private.recent_snapshots ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm21_private.recordings
ALTER TABLE gm21_private.recordings ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm21_private.settings
ALTER TABLE gm21_private.settings ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm21_private.windows
ALTER TABLE gm21_private.windows ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm42_private.history_names
ALTER TABLE gm42_private.history_names ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm42_private.locked_names
ALTER TABLE gm42_private.locked_names ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.consents
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;

-- POLICY: public.consents gm17_consent_self
CREATE POLICY gm17_consent_self ON public.consents FOR SELECT TO authenticated USING ((user_id = auth.uid()));

-- POLICY: public.histories gm17_history_owner
CREATE POLICY gm17_history_owner ON public.histories FOR SELECT TO authenticated USING (gm17_private.history_visible(id));

-- ROW SECURITY: public.histories
ALTER TABLE public.histories ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm21_canonical_private.attached_audience() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_canonical_private.consent_changed() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_canonical_private.revoke_scope() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_canonical_private.serialize_write() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.authorize(op text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.capture_presentation() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.error(code text, status integer, request_id text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.expired_metadata() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.freeze_recent(room uuid, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.group_key(roster uuid[]) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.invalidate(room uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.prepare_consents(room uuid, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.recent_dishes(room uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.record_result(result uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.request_key(op text, request_id text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.roster(room uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.roster_changed() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.save_ack(op text, request_id text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.start_snapshot() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm21_private.write_ack(op text, request_id text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm42_private.capture_locked_names() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm42_private.capture_locked_names() to public;
revoke all on function gm42_private.clear_locked_names() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm42_private.clear_locked_names() to public;
revoke all on function gm42_private.clear_removed_audience() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm42_private.clear_removed_audience() to public;
revoke all on function gm42_private.invalidate_locked_grant() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm42_private.invalidate_locked_grant() to public;
revoke all on function public.delete_history("requestId" text, history_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.delete_history("requestId" text, history_id text) to authenticated;
revoke all on function public.delete_history_before_gm21_canonical("requestId" text, history_id text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.get_history(scope text, cursor text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_history(scope text, cursor text) to authenticated;
revoke all on function public.get_history_consent() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_history_consent() to authenticated;
revoke all on function public.update_history_consent("requestId" text, scope text, consent jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.update_history_consent("requestId" text, scope text, consent jsonb) to authenticated;
revoke all on function public.update_history_consent_before_dish_v4("requestId" text, scope text, consent jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.update_history_consent_before_gm21_canonical("requestId" text, scope text, consent jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm21_private.presentations from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm21_private.recent_snapshots from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm21_private.recordings from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm21_private.settings from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm21_private.windows from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm42_private.history_names from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm42_private.locked_names from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.consents from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.consents to service_role;
grant select (enabled) on table public.consents to authenticated;
grant select (expires_at) on table public.consents to authenticated;
grant select (granted_at) on table public.consents to authenticated;
grant select (id) on table public.consents to authenticated;
grant select (revoked_at) on table public.consents to authenticated;
grant select (scope) on table public.consents to authenticated;
grant select (user_id) on table public.consents to authenticated;
grant select (version) on table public.consents to authenticated;
revoke all on table public.histories from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.histories to service_role;
grant select (dish_id) on table public.histories to authenticated;
grant select (dish_name) on table public.histories to authenticated;
grant select (expires_at) on table public.histories to authenticated;
grant select (finalized_at) on table public.histories to authenticated;
grant select (id) on table public.histories to authenticated;
grant select (match_tier) on table public.histories to authenticated;
grant select (meal_slot) on table public.histories to authenticated;
grant select (result_id) on table public.histories to authenticated;
grant select (scope) on table public.histories to authenticated;
grant select (version) on table public.histories to authenticated;

commit;
