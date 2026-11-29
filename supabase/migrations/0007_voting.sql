-- 0007_voting: Phiên chọn món dish_session v2/v3/v4: vòng, cap, tiebreak, phiếu kín.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0019_room_lifecycle, 0023_finalize, 0026_dish_session_policy, 0027_dish_session_v4, 0029_dish_v4_history_consent, 0035_gm20_canonical_writer, 0047_dish_v4_podium_tiebreak, 0049_round_two_cap_ceil, 0051_multi_label_filters, 0054_room_rejoin_round_one, 0055_lobby_ready, 0058_gm42_history_participants, 0060_gm44_active_room, 0062_gm46_has_recent_history.

begin;
set local check_function_bodies = off;

-- FUNCTION: dish_v3_private.cap(integer)
CREATE FUNCTION dish_v3_private.cap(n integer) RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select case when n<1 then 0 else least(3,(n-1)/2) end
$$;

-- FUNCTION: dish_v3_private.fail(text, jsonb)
CREATE FUNCTION dish_v3_private.fail(code text, details jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('ok',false,'error',jsonb_build_object('messageKey',code,'details',details))
$$;

-- FUNCTION: dish_v3_private.finish(uuid)
CREATE FUNCTION dish_v3_private.finish(room_key uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare s dish_v3_private.sessions%rowtype; r public.rooms%rowtype;
 participants integer; total integer; good jsonb; unanimous jsonb; survivors jsonb; choices jsonb;
 winner text; best integer; wants integer; tier text; reason text; final_pool jsonb; stamp timestamptz:=clock_timestamp();
begin
 select * into r from public.rooms where id=room_key for update;
 select * into s from dish_v3_private.sessions where room_id=room_key for update;
 if r.state not in('ROUND_1','ROUND_2') then return; end if;
 select count(*) into participants from dish_v3_private.ballots where room_id=room_key and round=s.round;
 if participants=0 then return; end if;
 select count(*) into total from dish_v3_private.ballots where room_id=room_key and round=1;
 select coalesce(jsonb_agg(d.value order by d.value->>'dishId'),'[]') into good from jsonb_array_elements(s.pool) d
  where not exists(select 1 from dish_v3_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')='NO');
 select coalesce(jsonb_agg(d.value order by d.value->>'dishId'),'[]') into unanimous from jsonb_array_elements(good) d
  where not exists(select 1 from dish_v3_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')<>'WANT');
 if s.round=1 and jsonb_array_length(unanimous)>0 then
  final_pool:=unanimous; reason:='UNANIMOUS_WANT';tier:='PERFECT';
 elsif jsonb_array_length(good)=0 then
  final_pool:='[]';reason:='EMPTY_INTERSECTION';tier:='NO_CONSENSUS';
 elsif s.round=1 and jsonb_array_length(good)>1 then
  update dish_v3_private.sessions set pool2=good,round=2,waiting_started_at=null where room_id=room_key;
  update public.rooms set state='ROUND_2',pool_version=pool_version+1,version=version+1,updated_at=stamp where id=room_key;
  return;
 else
  if s.round=1 then survivors:=good; else
   select coalesce(jsonb_agg(d.value order by d.value->>'dishId'),'[]') into survivors from jsonb_array_elements(s.pool2) d
    where not exists(select 1 from dish_v3_private.ballots b where b.room_id=room_key and b.round=2 and b.votes->>(d.value->>'dishId')='REMOVE');
  end if;
  if jsonb_array_length(survivors)=0 then final_pool:='[]'; reason:='ALL_REMOVED';tier:='NO_CONSENSUS';
  else
   -- Only round-one participants contribute WANT/OK. Missing ballots add zero.
   select max((select count(*) from dish_v3_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')='WANT')) into best from jsonb_array_elements(survivors) d;
   select jsonb_agg(d.value order by d.value->>'dishId') into final_pool from jsonb_array_elements(survivors) d
    where (select count(*) from dish_v3_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')='WANT')=best;
   wants:=best;tier:=case when wants=total then 'PERFECT' when 2*wants>total then 'CONSENSUS' else 'COMPROMISE' end;
   reason:='ACCEPTABLE_FINAL';
  end if;
 end if;
 if jsonb_array_length(final_pool)>0 then
  select jsonb_agg(value->>'dishId' order by value->>'dishId') into choices from jsonb_array_elements(final_pool);
  winner:=gm20_private.select_winner(choices,s.seed);
 end if;
 update dish_v3_private.sessions set result=jsonb_build_object('resultId',gen_random_uuid(),'winner',
  (select value from jsonb_array_elements(final_pool) where value->>'dishId'=winner),
  'reasonCode',reason,'matchTier',tier,'round',s.round,'finalizedAt',stamp,
  'policyVersion','dish-decision-v3') where room_id=room_key;
 update public.rooms set state=case when winner is null then 'NO_CONSENSUS' else 'DECIDED' end,
  version=version+1,updated_at=stamp where id=room_key;
end $$;

-- FUNCTION: dish_v3_private.reconcile(uuid)
CREATE FUNCTION dish_v3_private.reconcile(room_key uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; s dish_v3_private.sessions%rowtype;
begin
 select * into r from public.rooms where id=room_key for update;
 select * into s from dish_v3_private.sessions where room_id=room_key for update;
 if r.state not in('LOBBY','ROUND_1','ROUND_2') then return; end if;
 if r.expires_at<=clock_timestamp() then
  update public.rooms set state='EXPIRED',version=version+1,updated_at=clock_timestamp() where id=room_key;
 elsif s.waiting_started_at+interval '60 seconds'<=clock_timestamp() then perform dish_v3_private.finish(room_key);
 end if;
end $$;

-- FUNCTION: dish_v3_private.tick()
CREATE FUNCTION dish_v3_private.tick() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare k uuid;
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 perform set_config('dish_v3.writer','on',true);
 insert into dish_v3_private.runtime(singleton,last_tick) values(true,statement_timestamp())
  on conflict(singleton) do update set last_tick=excluded.last_tick;
 for k in select r.id from public.rooms r join dish_v3_private.sessions s on s.room_id=r.id
  where r.state in('LOBBY','ROUND_1','ROUND_2') and (r.expires_at<=statement_timestamp() or s.waiting_started_at+interval '60 seconds'<=statement_timestamp())
  order by r.id loop perform dish_v3_private.reconcile(k); end loop;
 delete from dish_v3_private.acks where expires_at<=statement_timestamp();
 if exists(select 1 from dish_v3_private.runtime where last_cleanup is null or last_cleanup<statement_timestamp()-interval '1 minute') then
  perform gm17_private.cleanup();
  update dish_v3_private.runtime set last_cleanup=statement_timestamp() where singleton;
 end if;
 perform set_config('dish_v3.writer','off',true);
end $$;

-- FUNCTION: dish_v3_private.view(uuid)
CREATE FUNCTION dish_v3_private.view(room_key uuid) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('roomId',r.id,'code',r.code,'hostUserId',r.host_user_id,
 'state',r.state,'version',r.version,'round',s.round,'policyVersion','dish-decision-v3',
 'dishCount',s.dish_count,'maxMembers',20,'catalogueVersion',s.catalogue_id,'catalogueSha',s.catalogue_sha,
 'testData',c.test_only,'selection',s.selection,'pool',case when s.round=2 then s.pool2 else s.pool end,
 'members',(select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'displayName',m.nickname) order by m.joined_at,m.user_id),'[]')
  from public.members m where m.room_id=r.id and m.left_at is null),
 'ownBallot',(select votes from dish_v3_private.ballots where room_id=r.id and user_id=auth.uid() and round=s.round),
 'ownWaiting',coalesce((select entered_waiting from dish_v3_private.ballots where room_id=r.id and user_id=auth.uid() and round=s.round),false),
 'submittedCount',(select count(*) from dish_v3_private.ballots where room_id=r.id and round=s.round),
 'waitingStartedAt',s.waiting_started_at,'deadline',s.waiting_started_at+interval '60 seconds',
 'serverTime',clock_timestamp(),'expiresAt',r.expires_at,'result',s.result,
 'removalCap',case when s.round=2 then dish_v3_private.cap(jsonb_array_length(s.pool2)) else 0 end)
 from public.rooms r join dish_v3_private.sessions s on s.room_id=r.id join dish_v3_private.catalogues c on c.id=s.catalogue_id where r.id=room_key
$$;

-- FUNCTION: dish_v3_private.writer_guard()
CREATE FUNCTION dish_v3_private.writer_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare room_key uuid; is_new boolean;
begin
 if tg_table_name='rooms' then room_key:=coalesce(new.id,old.id);
 else room_key:=coalesce(new.room_id,old.room_id); end if;
 select policy_version='dish-decision-v3' into is_new from public.rooms where id=room_key;
 if tg_table_name='rooms' and tg_op='INSERT' then is_new:=new.policy_version='dish-decision-v3'; end if;
 if is_new and current_setting('dish_v3.writer',true) is distinct from 'on' then
  raise sqlstate 'PT409' using message='POLICY_VERSION_REQUIRED';
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

-- FUNCTION: dish_v4_private.account_history_consent(uuid)
CREATE FUNCTION dish_v4_private.account_history_consent(user_key uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select exists(select 1 from gm21_private.settings st where st.user_id=user_key and st.enabled)
$$;

-- FUNCTION: dish_v4_private.admit_member(uuid, uuid, text)
CREATE FUNCTION dish_v4_private.admit_member(room_key uuid, caller uuid, display_name text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; m public.members%rowtype;
begin
 select * into r from public.rooms where id=room_key;
 if found and r.policy_version='dish-decision-v4' and r.state in('ROUND_1','WAITING_1') and r.expires_at>clock_timestamp() then
  select * into m from public.members where room_id=room_key and user_id=caller and left_at is null;
  if found then
   return jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',room_key::text,'code',r.code,'version',r.version,'memberId',m.id::text));
  end if;
 end if;
 return dish_v4_private.admit_member_lobby_only(room_key,caller,display_name);
end $$;

-- FUNCTION: dish_v4_private.admit_member_lobby_only(uuid, uuid, text)
CREATE FUNCTION dish_v4_private.admit_member_lobby_only(room_key uuid, caller uuid, display_name text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; m public.members%rowtype; name_value text:=btrim(display_name); pref jsonb; member_exists boolean; member_id uuid;
begin
 select * into r from public.rooms where id=room_key for update;
 if not found or r.policy_version<>'dish-decision-v4' then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
 if r.expires_at<=clock_timestamp() then return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
 if r.state<>'LOBBY' then return dish_v4_private.fail('ROOM_LOCKED','{}',409); end if;
 if name_value is null or length(name_value) not between 1 and 24 or name_value~'[[:cntrl:]]' then return dish_v4_private.fail('INVALID_INPUT'); end if;
 select * into m from public.members where room_id=room_key and user_id=caller for update;
 member_exists:=found;
 if member_exists and m.left_at is null then return jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',room_key::text,'code',r.code,'version',r.version,'memberId',m.id::text)); end if;
 if (select count(*) from public.members where room_id=room_key and left_at is null)>=20 then return dish_v4_private.fail('ROOM_FULL','{}',409); end if;
 perform set_config('dish_v4.writer','on',true);
 if not member_exists then
  insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
   values(gen_random_uuid(),room_key,caller,name_value,false,false,clock_timestamp(),null,1);
 else
  update public.members set nickname=name_value,left_at=null,ready=false,history_consent=false,joined_at=clock_timestamp(),version=version+1 where id=m.id;
 end if;
 update public.rooms set roster_user_ids=array_append(array_remove(roster_user_ids,caller),caller),version=version+1,updated_at=clock_timestamp() where id=room_key;
 select preferences into pref from dish_v4_private.default_preferences where user_id=caller;
 insert into dish_v4_private.room_preferences(room_id,user_id,preferences,revision) values(room_key,caller,coalesce(pref,dish_v4_private.empty_preferences()),1)
  on conflict(room_id,user_id) do update set preferences=excluded.preferences,revision=dish_v4_private.room_preferences.revision+1,updated_at=clock_timestamp();
 select * into r from public.rooms where id=room_key;
 select id into member_id from public.members where room_id=room_key and user_id=caller and left_at is null;
 return jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',room_key::text,'code',r.code,'version',r.version,'memberId',member_id::text));
end $$;


SET default_tablespace = '';

-- TABLE: dish_v4_private.sessions
CREATE TABLE dish_v4_private.sessions (
    room_id uuid NOT NULL,
    contract_version text NOT NULL,
    policy_version text NOT NULL,
    catalogue_id text NOT NULL,
    catalogue_sha text NOT NULL,
    requested_count integer NOT NULL,
    meal_slot text NOT NULL,
    desired_at timestamp with time zone,
    settings jsonb NOT NULL,
    initial_pool jsonb NOT NULL,
    round_pool jsonb,
    round integer DEFAULT 1 NOT NULL,
    roster uuid[],
    consent_snapshot jsonb,
    waiting_started_at timestamp with time zone,
    result_id uuid,
    finalized_at timestamp with time zone,
    pool_seed text NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT sessions_catalogue_sha_check CHECK ((catalogue_sha ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT sessions_check CHECK ((isfinite(created_at) AND isfinite(desired_at) AND isfinite(waiting_started_at) AND isfinite(finalized_at))),
    CONSTRAINT sessions_consent_snapshot_check CHECK (((consent_snapshot IS NULL) OR (jsonb_typeof(consent_snapshot) = 'array'::text))),
    CONSTRAINT sessions_contract_version_check CHECK ((contract_version = 'dish-session-v4/roadmap-v2/GM-07.B'::text)),
    CONSTRAINT sessions_initial_pool_check CHECK (((jsonb_typeof(initial_pool) = 'array'::text) AND ((jsonb_array_length(initial_pool) >= 5) AND (jsonb_array_length(initial_pool) <= 20)))),
    CONSTRAINT sessions_meal_slot_check CHECK ((meal_slot = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'dinner'::text, 'snack'::text]))),
    CONSTRAINT sessions_policy_version_check CHECK ((policy_version = 'dish-decision-v4/ADR-019-30PCT-MIN1'::text)),
    CONSTRAINT sessions_pool_seed_check CHECK ((pool_seed ~ '^[0-9a-f]{8}$'::text)),
    CONSTRAINT sessions_requested_count_check CHECK (((requested_count >= 5) AND (requested_count <= 20))),
    CONSTRAINT sessions_roster_check CHECK (((roster IS NULL) OR ((cardinality(roster) >= 2) AND (cardinality(roster) <= 20)))),
    CONSTRAINT sessions_round_check CHECK ((round = ANY (ARRAY[1, 2]))),
    CONSTRAINT sessions_round_pool_check CHECK (((round_pool IS NULL) OR ((jsonb_typeof(round_pool) = 'array'::text) AND (jsonb_array_length(round_pool) > 0)))),
    CONSTRAINT sessions_settings_check CHECK ((jsonb_typeof(settings) = 'object'::text))
);

ALTER TABLE ONLY dish_v4_private.sessions FORCE ROW LEVEL SECURITY;

-- FUNCTION: dish_v4_private.current_pool(dish_v4_private.sessions)
CREATE FUNCTION dish_v4_private.current_pool(s dish_v4_private.sessions) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select case when s.round=2 then s.round_pool else s.initial_pool end
$$;

-- FUNCTION: dish_v4_private.dense_podium(jsonb, jsonb, uuid, uuid)
CREATE FUNCTION dish_v4_private.dense_podium(candidates jsonb, round1_pool jsonb, room_key uuid, winner_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare entry jsonb:='[]'; item record; rank_value integer:=0; previous integer;
begin
 if not exists(select 1 from jsonb_array_elements(candidates) c where c.value->>'dishId'=winner_id::text) then
  raise exception 'Winner must be in final candidate set';
 end if;
 for item in
  select c.value as dish,s.score,s.wants
   from jsonb_array_elements(candidates) c
   cross join lateral (
    select coalesce(sum(case b.votes->>(c.value->>'dishId') when 'WANT' then 2 when 'OK' then 1 else 0 end),0)::integer score,
     (count(*) filter(where b.votes->>(c.value->>'dishId')='WANT'))::integer wants
     from dish_v4_private.ballots b where b.room_id=room_key and b.round=1) s
   order by s.score desc,s.wants desc,dish_v4_private.pace_ms(room_key,c.value->>'dishId') asc nulls last,
    (c.value->>'dishId'=winner_id::text) desc,c.value->>'dishId' collate "C"
   limit 3
 loop
  if previous is distinct from item.score then rank_value:=rank_value+1; end if;
  previous:=item.score;
  entry:=entry||jsonb_build_array(jsonb_build_object('dish',item.dish,'score',item.score,'rank',rank_value,
   'isWinner',item.dish->>'dishId'=winner_id::text));
 end loop;
 return entry;
end $$;

-- FUNCTION: dish_v4_private.dispatch(text, jsonb)
CREATE FUNCTION dish_v4_private.dispatch(command text, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare caller uuid; room_key uuid; r public.rooms%rowtype; s dish_v4_private.sessions%rowtype; c dish_v3_private.catalogues%rowtype;
 request_key text; signature text; old_ack dish_v4_private.request_acks%rowtype; answer jsonb; keys text[]; name_value text; room_code text; seed_value text;
 count_value integer; available integer; meal text; desired timestamptz; pref jsonb; consent_value boolean; pool_value jsonb; pool_changed boolean;
 ballot_value jsonb; active_pool jsonb; actual_round integer; pool_version_value bigint; expected bigint; current_revision bigint;
 accepted integer; roster_count integer; result_key uuid; history_key uuid; history_rows jsonb;
 mutating boolean; status_value integer:=400;
begin
 caller:=gm19_private.require_auth();
 if jsonb_typeof(payload) is distinct from 'object' or payload->>'contractVersion'<>'dish-session-v4/roadmap-v2/GM-07.B' then return dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION'); end if;
 if command not in('create','previewJoin','join','snapshot','updateSettings','updatePreferences','getDefaultPreferences','updateDefaultPreferences','start','submit','waiting','finalize','cancel','leave','result','history','deleteHistory') then return dish_v4_private.fail('INVALID_INPUT'); end if;
 keys:=case command
  when 'create' then array['contractVersion','requestId','displayName','settings','preferences']
  when 'previewJoin' then array['contractVersion','requestId','code']
  when 'join' then array['contractVersion','requestId','code','displayName']
  when 'snapshot' then array['contractVersion','roomId']
  when 'updateSettings' then array['contractVersion','requestId','roomId','expectedVersion','settings']
  when 'updatePreferences' then array['contractVersion','requestId','roomId','expectedVersion','preferences']
  when 'getDefaultPreferences' then array['contractVersion']
  when 'updateDefaultPreferences' then array['contractVersion','requestId','expectedRevision','preferences']
  when 'start' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'submit' then array['contractVersion','requestId','roomId','expectedVersion','round','poolVersion','votes']
  when 'waiting' then array['contractVersion','requestId','roomId','expectedVersion','round','poolVersion']
  when 'finalize' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'cancel' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'leave' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'result' then array['contractVersion','roomId']
  when 'history' then array['contractVersion']
  else array['contractVersion','requestId','historyId'] end;
 if exists(select 1 from jsonb_object_keys(payload) k where not k=any(keys)) then return dish_v4_private.fail('UNSUPPORTED_FIELD'); end if;
 if not gm19_private.allow_call('dish_v4_'||command,case when command in('snapshot','history','result','previewJoin') then 120 else 60 end) then return dish_v4_private.fail('RATE_LIMITED','{}',429); end if;
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 perform set_config('dish_v4.writer','on',true);
 mutating:=command not in('snapshot','result','history','previewJoin','getDefaultPreferences');
 if mutating then
  request_key:=payload->>'requestId';
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or request_key is null or request_key !~ '^[A-Za-z0-9_-]{1,128}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  signature:=gm19_private.hash_payload(payload);
  select * into old_ack from dish_v4_private.request_acks a where a.user_id=caller and a.request_id=request_key;
  if found then
   if old_ack.payload_hash<>signature then return dish_v4_private.fail('REQUEST_ID_REUSED','{}',409); end if;
   return old_ack.response;
  end if;
 end if;

 if command='create' then
  if not exists(select 1 from dish_v4_private.runtime where last_tick>clock_timestamp()-interval '15 seconds') then return dish_v4_private.fail('WORKER_NOT_READY','{}',503); end if;
  if jsonb_typeof(payload->'settings') is distinct from 'object' or not(payload->'settings' ?& array['dishCount','mealSlot','desiredAt'])
    or jsonb_typeof(payload->'preferences') is distinct from 'object'
    or not dish_v4_private.valid_preferences(payload->'preferences') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if jsonb_typeof(payload->'settings'->'dishCount') is distinct from 'number' or (payload->'settings'->>'dishCount')::numeric<>trunc((payload->'settings'->>'dishCount')::numeric) or (payload->'settings'->>'dishCount')::numeric not between 10 and 20 then return dish_v4_private.fail('INVALID_INPUT'); end if;
  count_value:=(payload->'settings'->>'dishCount')::integer; meal:=payload->'settings'->>'mealSlot'; name_value:=btrim(payload->>'displayName'); pref:=payload->'preferences';
  if exists(select 1 from jsonb_object_keys(payload->'settings') k where k not in('dishCount','mealSlot','desiredAt'))
    or meal is null or meal not in('breakfast','lunch','dinner','snack') or name_value is null or length(name_value) not between 1 and 24 or name_value~'[[:cntrl:]]' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  desired:=null;
  if payload->'settings' ? 'desiredAt' and jsonb_typeof(payload->'settings'->'desiredAt') not in('string','null') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if payload->'settings'->>'desiredAt' is not null then begin desired:=(payload->'settings'->>'desiredAt')::timestamptz; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end; end if;
  select * into c from dish_v3_private.catalogues where active;
  if not found then return dish_v4_private.fail('CATALOGUE_NOT_READY','{}',503); end if;
  select count(*) into available from jsonb_array_elements(c.cards) d where d.value->'mealSlots' ? meal;
  if available<count_value then return dish_v4_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',available,'requested',count_value),409); end if;
  room_key:=gen_random_uuid(); seed_value:=encode(extensions.gen_random_bytes(4),'hex');
  pool_value:=dish_v4_private.pool_for(c.cards,count_value,meal,seed_value);
  loop room_code:=gm19_private.code(); exit when not exists(select 1 from public.rooms where code=room_code); end loop;
  insert into public.rooms(id,code,host_user_id,state,created_at,updated_at,expires_at,meal_slot,time_hint,budget,avoid_recent,
   anchor_id,coverage_id,radius_m,desired_at,timezone,service_mode,catalogue_version,dataset_version,eligibility_version,context_version,pool_version,
   policy_version,pool_seed,roster_user_ids,consent_snapshot,version)
  values(room_key,room_code,caller,'LOBBY',clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '60 minutes',meal,null,null,false,
   null,null,null,desired,'UTC',null,'1.0.0',null,'dish-only-v4',1,1,'dish-decision-v4',encode(extensions.gen_random_bytes(16),'hex'),array[caller],
   jsonb_build_array(jsonb_build_object('userId',caller,'historyConsent',false)),1);
  insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
   values(gen_random_uuid(),room_key,caller,name_value,false,false,clock_timestamp(),null,1);
  insert into dish_v4_private.sessions(room_id,contract_version,policy_version,catalogue_id,catalogue_sha,requested_count,meal_slot,desired_at,settings,initial_pool,pool_seed)
   values(room_key,'dish-session-v4/roadmap-v2/GM-07.B','dish-decision-v4/ADR-019-30PCT-MIN1',c.id,c.source_sha,count_value,meal,desired,payload->'settings',pool_value,seed_value);
  insert into dish_v4_private.room_preferences(room_id,user_id,preferences,revision) values(room_key,caller,pref,1);
  answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',room_key::text,'code',room_code,'version',1,'expiresAt',(select expires_at from public.rooms where id=room_key)));
 elsif command='previewJoin' then
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or payload->>'requestId' !~ '^[A-Za-z0-9_-]{1,128}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if payload->>'code' is null or payload->>'code' !~ '^[A-HJ-NP-Z2-9]{6}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  select room_ref.id into room_key from public.rooms room_ref where room_ref.code=payload->>'code' and room_ref.policy_version='dish-decision-v4';
  if room_key is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
  select * into r from public.rooms where id=room_key;
  answer:=jsonb_build_object('ok',true,'data',jsonb_strip_nulls(jsonb_build_object('joinable',r.state='LOBBY' and r.expires_at>clock_timestamp() and (select count(*) from public.members where room_id=r.id and left_at is null)<20,
   'roomState',r.state,'memberCount',(select count(*) from public.members where room_id=r.id and left_at is null),'memberLimit',20,
   'mealSlot',r.meal_slot,'dishCount',(select requested_count from dish_v4_private.sessions where room_id=r.id),
   'reasonCode',case when r.expires_at<=clock_timestamp() or r.state='EXPIRED' then 'ROOM_EXPIRED'
     when r.state in('DECIDED','NO_CONSENSUS','CANCELLED') then 'ROOM_TERMINAL'
     when r.state<>'LOBBY' then 'ROOM_LOCKED'
     when (select count(*) from public.members where room_id=r.id and left_at is null)>=20 then 'ROOM_FULL' else null end)));
 elsif command='join' then
  if payload->>'code' is null or payload->>'code' !~ '^[A-HJ-NP-Z2-9]{6}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  select id into room_key from public.rooms where code=payload->>'code' and policy_version='dish-decision-v4';
  if room_key is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
  answer:=dish_v4_private.admit_member(room_key,caller,payload->>'displayName');
  elsif command='history' then
  select coalesce(jsonb_agg(jsonb_build_object('historyId',h.id::text,'roomId',h.room_id::text,'resultId',h.result_id::text,
   'scope',h.scope,'createdAt',h.created_at,'expiresAt',h.expires_at,'result',h.projection) order by h.created_at desc),'[]'::jsonb)
   into history_rows from dish_v4_private.history h where h.expires_at>clock_timestamp()
    and ((h.scope='personal' and h.owner_user_id=caller) or (h.scope='group' and caller=any(h.member_user_ids)));
   answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('items',history_rows));
 elsif command='deleteHistory' then
  begin history_key:=(payload->>'historyId')::uuid; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end;
  delete from dish_v4_private.history h where h.id=history_key and ((h.scope='personal' and h.owner_user_id=caller) or (h.scope='group' and caller=any(h.member_user_ids)));
   answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
  elsif command='getDefaultPreferences' then
   select jsonb_build_object('revision',coalesce(p.revision,0),'preferences',coalesce(p.preferences,dish_v4_private.empty_preferences()))
    into answer from (select caller user_id) u left join dish_v4_private.default_preferences p on p.user_id=u.user_id;
   answer:=jsonb_build_object('ok',true,'data',answer);
 elsif command='updateDefaultPreferences' then
  if jsonb_typeof(payload->'expectedRevision') is distinct from 'number' or (payload->>'expectedRevision')::numeric<0 or trunc((payload->>'expectedRevision')::numeric)<>(payload->>'expectedRevision')::numeric or not dish_v4_private.valid_preferences(payload->'preferences') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  expected:=(payload->>'expectedRevision')::bigint;
  select revision into current_revision from dish_v4_private.default_preferences where user_id=caller for update;
  if coalesce(current_revision,0)<>expected then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
  insert into dish_v4_private.default_preferences(user_id,preferences,revision) values(caller,payload->'preferences',expected+1)
   on conflict(user_id) do update set preferences=excluded.preferences,revision=excluded.revision,updated_at=clock_timestamp();
   answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'revision',expected+1,'preferences',payload->'preferences'));
 else
  begin room_key:=(payload->>'roomId')::uuid; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end;
  if command='snapshot' or command='result' then
   if not exists(select 1 from public.rooms where id=room_key and policy_version='dish-decision-v4') then return dish_v4_private.fail('CONTRACT_MISMATCH','{}',409); end if;
   if not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v4_private.fail('NOT_MEMBER','{}',403); end if;
    if exists(select 1 from public.rooms where id=room_key and state='EXPIRED')
      or exists(select 1 from public.rooms where id=room_key and expires_at<=clock_timestamp() and state in('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')) then return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
   if command='snapshot' then answer:=jsonb_build_object('ok',true,'data',dish_v4_private.view(room_key,caller));
    else select projection into answer from dish_v4_private.results z where z.room_id=room_key;
    if answer is null then return dish_v4_private.fail('RESULT_NOT_READY','{}',409); end if; answer:=jsonb_build_object('ok',true,'data',answer); end if;
  else
   select * into r from public.rooms where id=room_key and policy_version='dish-decision-v4' for update;
   select * into s from dish_v4_private.sessions where room_id=room_key for update;
   if not found or r.id is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
   if not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v4_private.fail('NOT_MEMBER','{}',403); end if;
   if r.expires_at<=clock_timestamp() and r.state in('LOBBY','ROUND_1','ROUND_2') then update public.rooms set state='EXPIRED',version=version+1,updated_at=clock_timestamp() where id=room_key; return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
   if command in('updateSettings','start','cancel','finalize') and r.host_user_id<>caller then return dish_v4_private.fail('NOT_HOST','{}',403); end if;
   if command in('updateSettings','updatePreferences','start','cancel','leave','finalize') then
   if jsonb_typeof(payload->'expectedVersion') is distinct from 'number' or (payload->>'expectedVersion')::numeric<>r.version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
   end if;
   if command in('submit','waiting') then
    if jsonb_typeof(payload->'expectedVersion') is distinct from 'number'
      or (payload->>'expectedVersion')::numeric<>trunc((payload->>'expectedVersion')::numeric)
      or (payload->>'expectedVersion')::bigint<1 or (payload->>'expectedVersion')::bigint>r.version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
   end if;
   if command='updateSettings' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('ROOM_LOCKED','{}',409); end if;
     if jsonb_typeof(payload->'settings') is distinct from 'object' or not(payload->'settings' ?& array['dishCount','mealSlot','desiredAt'])
       or exists(select 1 from jsonb_object_keys(payload->'settings') k where k not in('dishCount','mealSlot','desiredAt'))
       or jsonb_typeof(payload->'settings'->'dishCount') is distinct from 'number' or (payload->'settings'->>'dishCount')::numeric<>trunc((payload->'settings'->>'dishCount')::numeric) or (payload->'settings'->>'dishCount')::numeric not between 10 and 20 then return dish_v4_private.fail('INVALID_INPUT'); end if;
     count_value:=(payload->'settings'->>'dishCount')::numeric::integer; meal:=payload->'settings'->>'mealSlot';
     if meal is null or meal not in('breakfast','lunch','dinner','snack') then return dish_v4_private.fail('INVALID_INPUT'); end if;
     desired:=null;
     if payload->'settings' ? 'desiredAt' and jsonb_typeof(payload->'settings'->'desiredAt') not in('string','null') then return dish_v4_private.fail('INVALID_INPUT'); end if;
     if payload->'settings'->>'desiredAt' is not null then begin desired:=(payload->'settings'->>'desiredAt')::timestamptz; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end; end if;
    select * into c from dish_v3_private.catalogues where id=s.catalogue_id;
    select count(*) into available from jsonb_array_elements(c.cards) d where d.value->'mealSlots' ? meal;
    if available<count_value then return dish_v4_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',available,'requested',count_value),409); end if;
    -- Time-only/equivalent settings do not request a new draw. The pinned seed
    -- is independent of room-version/time edits. Catalogue is
    -- pinned at create; preference ranking remains UNSUPPORTED in this wire.
    pool_value:=s.initial_pool;
    if s.requested_count is distinct from count_value or s.meal_slot is distinct from meal then
     pool_value:=dish_v4_private.pool_for(c.cards,count_value,meal,s.pool_seed);
    end if;
    -- Generated row IDs and ordering are not a content change. If all cards
    -- are the same, retain the original IDs AND order rather than re-keying.
    pool_changed:=(select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(pool_value))
     is distinct from (select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(s.initial_pool));
    if not pool_changed then pool_value:=s.initial_pool; end if;
     update dish_v4_private.sessions set requested_count=count_value,meal_slot=meal,desired_at=desired,settings=payload->'settings',initial_pool=pool_value where room_id=room_key;
    update public.rooms set meal_slot=meal,desired_at=desired,version=version+1,
     pool_version=pool_version+case when pool_changed then 1 else 0 end,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'version',r.version+1,
      'poolVersion',r.pool_version+case when pool_changed then 1 else 0 end,'settings',payload->'settings'));
   elsif command='updatePreferences' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('ROOM_LOCKED','{}',409); end if;
     pref:=payload->'preferences'; if not dish_v4_private.valid_preferences(pref) then return dish_v4_private.fail('INVALID_INPUT'); end if;
    insert into dish_v4_private.room_preferences(room_id,user_id,preferences,revision) values(room_key,caller,pref,1)
     on conflict(room_id,user_id) do update set preferences=excluded.preferences,revision=dish_v4_private.room_preferences.revision+1,updated_at=clock_timestamp();
    update public.rooms set version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'version',r.version+1,'poolVersion',r.pool_version));
   elsif command='start' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if not exists(select 1 from dish_v4_private.runtime where last_tick>clock_timestamp()-interval '15 seconds') then return dish_v4_private.fail('WORKER_NOT_READY','{}',503); end if;
     perform gm21_private.prepare_consents(room_key,r.version);
     select count(*) into roster_count from public.members where room_id=room_key and left_at is null;
    if roster_count<2 then return dish_v4_private.fail('NOT_ENOUGH_MEMBERS','{}',409); end if;
    select array_agg(user_id order by joined_at,user_id),jsonb_agg(jsonb_build_object('userId',user_id::text,'historyConsent',history_consent) order by joined_at,user_id)
     into s.roster,s.consent_snapshot from public.members where room_id=room_key and left_at is null;
    update dish_v4_private.sessions set roster=s.roster,consent_snapshot=s.consent_snapshot where room_id=room_key;
    update public.rooms set state='ROUND_1',locked_at=clock_timestamp(),evaluated_at=clock_timestamp(),roster_user_ids=s.roster,consent_snapshot=s.consent_snapshot,
     version=version+1,updated_at=clock_timestamp() where id=room_key;
    answer:=jsonb_build_object('ok',true,'data',dish_v4_private.view(room_key,caller));
   elsif command in('submit','waiting') then
    if r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if jsonb_typeof(payload->'round') is distinct from 'number' or (payload->>'round')::integer<>s.round
      or jsonb_typeof(payload->'poolVersion') is distinct from 'number' or (payload->>'poolVersion')::bigint<>r.pool_version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
    if s.waiting_started_at is not null and s.waiting_started_at+interval '60 seconds'<=clock_timestamp() then
     perform dish_v4_private.finish(room_key,'TIMEOUT');
     select * into r from public.rooms where id=room_key; select * into s from dish_v4_private.sessions where room_id=room_key;
      if r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') or s.round<>(payload->>'round')::integer then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
    end if;
    active_pool:=dish_v4_private.current_pool(s);
    if command='submit' then
     ballot_value:=payload->'votes';
      ballot_value:=dish_v4_private.normalize_votes(ballot_value,active_pool,s.round);
      if ballot_value is null then return dish_v4_private.fail('INCOMPLETE_BALLOT'); end if;
      if s.round=2 and (select count(*) from jsonb_each_text(ballot_value) where value='REMOVE')>greatest(1,(3*jsonb_array_length(active_pool)+9)/10) then return dish_v4_private.fail('REMOVE_LIMIT','{}',409); end if;
     select votes into pref from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=s.round;
     if found and pref is distinct from ballot_value then return dish_v4_private.fail('ALREADY_SUBMITTED','{}',409); end if;
     if not found then
      insert into dish_v4_private.ballots(room_id,user_id,round,votes) values(room_key,caller,s.round,ballot_value);
      update public.rooms set version=version+1,updated_at=clock_timestamp() where id=room_key;
     end if;
     select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
     if accepted=cardinality(s.roster) then perform dish_v4_private.finish(room_key,'ALL'); end if;
    else
     if not exists(select 1 from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=s.round) then return dish_v4_private.fail('INCOMPLETE_BALLOT'); end if;
      update dish_v4_private.ballots set entered_waiting_at=clock_timestamp() where room_id=room_key and user_id=caller and round=s.round and entered_waiting_at is null;
      update dish_v4_private.sessions set waiting_started_at=coalesce(waiting_started_at,clock_timestamp()) where room_id=room_key;
      update public.rooms set state=case when s.round=1 then 'WAITING_1' else 'WAITING_2' end,version=version+1,updated_at=clock_timestamp()
       where id=room_key and state in('ROUND_1','ROUND_2');
     select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
     if accepted=cardinality(s.roster) then perform dish_v4_private.finish(room_key,'ALL'); end if;
    end if;
    answer:=jsonb_build_object('ok',true,'data',dish_v4_private.view(room_key,caller));
   elsif command='finalize' then
    if r.state not in('WAITING_1','WAITING_2') then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if s.waiting_started_at is null then return dish_v4_private.fail('NOT_READY','{}',409); end if;
    select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
    if accepted<=cardinality(s.roster)/2 then return dish_v4_private.fail('NOT_READY','{}',409); end if;
    perform dish_v4_private.finish(room_key,'HOST');
    answer:=jsonb_build_object('ok',true,'data',dish_v4_private.view(room_key,caller));
    elsif command='cancel' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    update public.rooms set state='CANCELLED',version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
   elsif command='leave' then
    if r.state<>'LOBBY' or r.host_user_id=caller then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    update public.members set left_at=clock_timestamp(),version=version+1 where room_id=room_key and user_id=caller and left_at is null;
    update public.rooms set roster_user_ids=array_remove(roster_user_ids,caller),version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
   else return dish_v4_private.fail('INVALID_INPUT');
   end if;
  end if;
 end if;
 if answer is null then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if mutating and answer->>'ok'='true' then
   if room_key is not null then
    select * into r from public.rooms where id=room_key;
    if command='submit' then
     select * into s from dish_v4_private.sessions where room_id=room_key;
     select accepted_at into desired from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=(payload->>'round')::integer;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'round',(payload->>'round')::integer,'poolVersion',(payload->>'poolVersion')::bigint,'submittedAt',desired));
    elsif command='waiting' then
     select min(entered_waiting_at) into desired from dish_v4_private.ballots where room_id=room_key and round=(payload->>'round')::integer and entered_waiting_at is not null;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'round',(payload->>'round')::integer,'poolVersion',(payload->>'poolVersion')::bigint,'waitingStartedAt',desired,'deadline',desired+interval '60 seconds'));
    elsif command='finalize' then
     select * into s from dish_v4_private.sessions where room_id=room_key;
     if r.state='ROUND_2' then
      answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'outcome','ROUND_ADVANCED','state','ROUND_2','round',2));
     else
      answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'outcome','TERMINAL','state',r.state,'round',s.round,'resultId',s.result_id::text,'finalizedAt',s.finalized_at));
     end if;
    end if;
    answer:=answer||jsonb_build_object('roomId',room_key::text,'version',r.version,'state',r.state);
   end if;
   insert into dish_v4_private.request_acks(user_id,request_id,payload_hash,response,expires_at)
    values(caller,request_key,signature,answer,clock_timestamp()+interval '24 hours');
   answer:=answer||jsonb_build_object('requestId',request_key);
  end if;
 return answer;
exception
 when sqlstate 'PT401' then return dish_v4_private.fail('AUTH_REQUIRED','{}',401);
 when invalid_text_representation or numeric_value_out_of_range then return dish_v4_private.fail('INVALID_INPUT');
 when unique_violation then return dish_v4_private.fail('CONFLICT','{}',409);
end $_$;

-- FUNCTION: dish_v4_private.empty_preferences()
CREATE FUNCTION dish_v4_private.empty_preferences() RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('cuisineIds','[]'::jsonb,'categoryIds','[]'::jsonb,'temperature',null,'flavor',null,'budget',null,'avoidRecent',false)
$$;

-- FUNCTION: dish_v4_private.fail(text, jsonb, integer)
CREATE FUNCTION dish_v4_private.fail(code text, details jsonb DEFAULT '{}'::jsonb, status integer DEFAULT 400) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform set_config('response.status',status::text,true);
 return jsonb_build_object('ok',false,'error',jsonb_build_object('messageKey',code,'details',coalesce(details,'{}'::jsonb)));
end $$;

-- FUNCTION: dish_v4_private.finish(uuid, text)
CREATE FUNCTION dish_v4_private.finish(room_key uuid, source text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if exists(select 1 from gm20_canonical_private.sessions where room_id=room_key) then return gm20_canonical_private.finish(room_key,source); end if;
 return dish_v4_private.finish_baseline_0111(room_key,source);
end $$;

-- FUNCTION: dish_v4_private.finish_baseline_0111(uuid, text)
CREATE FUNCTION dish_v4_private.finish_baseline_0111(room_key uuid, source text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; s dish_v4_private.sessions%rowtype; active_pool jsonb; eligible jsonb:='[]'; unanimous jsonb:='[]'; remaining jsonb:='[]'; winner_set jsonb:='[]'; podium jsonb:='[]';
 accepted integer; roster_count integer; participant_count integer; best integer; want_count integer; score_value integer; winner uuid; result_key uuid; finish_time timestamptz:=clock_timestamp();
 reason text; tier text; result_value jsonb; choice_ids jsonb; event_key uuid; person uuid; candidate jsonb;
begin
 select * into r from public.rooms where id=room_key for update;
 select * into s from dish_v4_private.sessions where room_id=room_key for update;
 if not found or r.policy_version<>'dish-decision-v4' or r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') or s.result_id is not null then return null; end if;
 roster_count:=cardinality(s.roster);
 select count(*) into accepted from dish_v4_private.ballots b where b.room_id=room_key and b.round=s.round;
 if accepted=0 then return null; end if;
 if source='ALL' and accepted<>roster_count then return null; end if;
 if source='TIMEOUT' and (s.waiting_started_at is null or s.waiting_started_at+interval '60 seconds'>finish_time) then return null; end if;
 if source not in('ALL','HOST','TIMEOUT') then raise exception 'Invalid finalize source'; end if;
 active_pool:=dish_v4_private.current_pool(s);
 select count(*) into participant_count from dish_v4_private.ballots b where b.room_id=room_key and b.round=1;
 select coalesce(jsonb_agg(d.value order by d.value->>'dishId' collate "C"),'[]'::jsonb) into eligible
  from jsonb_array_elements(s.initial_pool) d where not exists(
   select 1 from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')='NO');
 select coalesce(jsonb_agg(d.value order by d.value->>'dishId' collate "C"),'[]'::jsonb) into unanimous
  from jsonb_array_elements(eligible) d where not exists(
   select 1 from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>(d.value->>'dishId')<>'WANT');
 if s.round=1 then
  if jsonb_array_length(unanimous)>0 then
   remaining:=eligible; winner_set:=unanimous; reason:='UNANIMOUS_WANT';
  elsif jsonb_array_length(eligible)=0 then
   reason:='EMPTY_INTERSECTION'; tier:='NO_CONSENSUS';
  else
   select coalesce(jsonb_agg(jsonb_set(value,'{roundDishId}',to_jsonb(gen_random_uuid()::text),true) order by value->>'dishId' collate "C"),'[]'::jsonb)
    into remaining from jsonb_array_elements(eligible);
   update dish_v4_private.sessions set round=2,round_pool=remaining,waiting_started_at=null where room_id=room_key;
   update public.rooms set state='ROUND_2',pool_version=pool_version+1,version=version+1,updated_at=finish_time where id=room_key;
   return null;
  end if;
 else
  if jsonb_array_length(unanimous)>0 then raise exception 'Round two after a round-one winner'; end if;
  select coalesce(jsonb_agg(d.value order by d.value->>'dishId' collate "C"),'[]'::jsonb) into remaining
   from jsonb_array_elements(s.round_pool) d where not exists(
    select 1 from dish_v4_private.ballots b where b.room_id=room_key and b.round=2 and b.votes->>(d.value->>'dishId')='REMOVE');
  if jsonb_array_length(remaining)=0 then reason:='ALL_REMOVED'; tier:='NO_CONSENSUS';
  else
   for candidate in select value from jsonb_array_elements(remaining) loop
    select coalesce(sum(case when b.votes->>(candidate->>'dishId')='WANT' then 2 when b.votes->>(candidate->>'dishId')='OK' then 1 else 0 end),0)::integer
     into score_value from dish_v4_private.ballots b where b.room_id=room_key and b.round=1;
    if best is null or score_value>best then best:=score_value; winner_set:=jsonb_build_array(candidate);
    elsif score_value=best then winner_set:=winner_set||jsonb_build_array(candidate); end if;
   end loop;
   reason:='ACCEPTABLE_FINAL';
  end if;
 end if;
 if reason in('EMPTY_INTERSECTION','ALL_REMOVED') then
  result_key:=gen_random_uuid();
  result_value:=jsonb_build_object('resultId',result_key::text,'contractVersion',s.contract_version,'policyVersion',s.policy_version,'status','NO_CONSENSUS','reasonCode',reason,'winner',null,'topDishes','[]'::jsonb,
   'scoreVersion',null,'rankingVersion',null,'round',s.round,'finalizedAt',finish_time);
  insert into dish_v4_private.results(id,room_id,winner_dish_id,reason_code,match_tier,terminal_round,score_version,ranking_version,top_dishes,projection,finalized_at)
   values(result_key,room_key,null,reason,'NO_CONSENSUS',s.round,null,null,'[]'::jsonb,result_value,finish_time);
 else
  select max((select coalesce(sum(case when b.votes->>(d.value->>'dishId')='WANT' then 2 when b.votes->>(d.value->>'dishId')='OK' then 1 else 0 end),0)::integer
    from dish_v4_private.ballots b where b.room_id=room_key and b.round=1)) into best from jsonb_array_elements(winner_set) d;
  select coalesce(jsonb_agg(d.value->>'dishId' order by d.value->>'dishId' collate "C"),'[]'::jsonb) into choice_ids from jsonb_array_elements(winner_set) d
   where (select coalesce(sum(case when b.votes->>(d.value->>'dishId')='WANT' then 2 when b.votes->>(d.value->>'dishId')='OK' then 1 else 0 end),0)::integer from dish_v4_private.ballots b where b.room_id=room_key and b.round=1)=best;
  winner:=dish_v4_private.pick_winner(room_key,choice_ids,s.pool_seed);
  if s.round=2 then remaining:=remaining; end if;
  podium:=dish_v4_private.dense_podium(remaining,s.initial_pool,room_key,winner);
  select count(*) into want_count from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>winner::text='WANT';
  tier:=case when want_count=participant_count then 'PERFECT' when 2*want_count>participant_count then 'CONSENSUS' else 'COMPROMISE' end;
  select value into candidate from jsonb_array_elements(remaining) where value->>'dishId'=winner::text;
  result_key:=gen_random_uuid();
  result_value:=jsonb_build_object('resultId',result_key::text,'contractVersion',s.contract_version,'policyVersion',s.policy_version,'status','DECIDED','reasonCode',reason,
   'winner',candidate,'topDishes',podium,'scoreVersion','want2-ok1-round1-v1','rankingVersion','score-desc-dense-rank-v1',
   'round',s.round,'finalizedAt',finish_time);
  insert into dish_v4_private.results(id,room_id,winner_dish_id,reason_code,match_tier,terminal_round,score_version,ranking_version,top_dishes,projection,finalized_at)
   values(result_key,room_key,winner,reason,tier,s.round,'want2-ok1-round1-v1','score-desc-dense-rank-v1',podium,result_value,finish_time);
 end if;
 update dish_v4_private.sessions set result_id=result_key,finalized_at=finish_time where room_id=room_key;
 update public.rooms set state=case when winner is null then 'NO_CONSENSUS' else 'DECIDED' end,version=version+1,updated_at=finish_time where id=room_key;
 perform dish_v4_private.save_history(room_key,result_key,result_value,s.roster,s.consent_snapshot,finish_time);
 event_key:=gen_random_uuid();
 insert into public.events(id,kind,room_id,invitation_id,result_id,dish_v4_result_id,recipient_user_ids,dedupe_key,created_at,expires_at,version)
  values(event_key,'ROOM_RESULT_READY',room_key,null,null,result_key,s.roster,'dish-v4-result:'||result_key,finish_time,finish_time+interval '7 days',1);
 foreach person in array s.roster loop
  insert into public.inbox(id,owner_user_id,event_id,read_at,created_at,expires_at,version)
   values(gen_random_uuid(),person,event_key,null,finish_time,finish_time+interval '7 days',1);
 end loop;
 return result_key;
end $$;

-- FUNCTION: dish_v4_private.has_locked_history_consent(uuid, uuid, text, timestamp with time zone)
CREATE FUNCTION dish_v4_private.has_locked_history_consent(room_key uuid, user_key uuid, scope_value text, locked_at_value timestamp with time zone) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select exists(
  select 1 from public.consents c
  join gm21_private.settings st on st.user_id=c.user_id and st.enabled and st.scope=scope_value
  where c.user_id=user_key and c.room_id=room_key and c.scope=scope_value||'_history'
   and c.enabled and c.revoked_at is null and c.granted_at<=locked_at_value
   and (c.expires_at is null or c.expires_at>locked_at_value)
 )
$$;

-- FUNCTION: dish_v4_private.member_history_default()
CREATE FUNCTION dish_v4_private.member_history_default() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare policy_value text;
begin
 select r.policy_version into policy_value from public.rooms r where r.id=new.room_id;
 if policy_value='dish-decision-v4' and new.left_at is null then
  new.history_consent:=dish_v4_private.account_history_consent(new.user_id);
 end if;
 return new;
end $$;

-- FUNCTION: dish_v4_private.normalize_votes(jsonb, jsonb, integer)
CREATE FUNCTION dish_v4_private.normalize_votes(votes jsonb, pool jsonb, round_value integer) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare item jsonb; dish jsonb; id text; choice text; allowed text[]:=case when round_value=1 then array['WANT','OK','NO'] else array['KEEP','REMOVE'] end; result jsonb:='{}';
begin
 if jsonb_typeof(votes) is distinct from 'array' or jsonb_array_length(votes)<>jsonb_array_length(pool) then return null; end if;
 for item in select value from jsonb_array_elements(votes) loop
  if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in('roundDishId','choice'))
    or jsonb_typeof(item->'roundDishId')<>'string' or jsonb_typeof(item->'choice')<>'string' then return null; end if;
  id:=null;
  select p.value->>'dishId' into id from jsonb_array_elements(pool) p where p.value->>'roundDishId'=item->>'roundDishId';
  choice:=item->>'choice';
  if id is null or choice<>all(allowed) or result ? id then return null; end if;
  result:=result||jsonb_build_object(id,choice);
 end loop;
 return result;
end $$;

-- FUNCTION: dish_v4_private.pace_ms(uuid, text)
CREATE FUNCTION dish_v4_private.pace_ms(room_key uuid, dish text) RETURNS numeric
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select avg((p.pace->>dish)::numeric) from dish_v4_private.ballot_pace p
  where p.room_id=room_key and p.round=1 and p.pace ? dish
$$;

-- FUNCTION: dish_v4_private.pick_winner(uuid, jsonb, text)
CREATE FUNCTION dish_v4_private.pick_winner(room_key uuid, choice_ids jsonb, seed text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare narrowed jsonb;
begin
 with c as (select v.value as id from jsonb_array_elements_text(choice_ids) v),
  w as (select c.id,
   (select count(*) from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>c.id='WANT')::integer wants,
   dish_v4_private.pace_ms(room_key,c.id) pace from c),
  w1 as (select * from w where wants=(select max(wants) from w)),
  w2 as (select * from w1 where pace is not distinct from (select min(pace) from w1))
 select coalesce(jsonb_agg(id order by id collate "C"),'[]'::jsonb) into narrowed from w2;
 return gm20_private.select_winner(narrowed,seed)::uuid;
end $$;

-- FUNCTION: dish_v4_private.pin_history_consent_scopes()
CREATE FUNCTION dish_v4_private.pin_history_consent_scopes() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if old.policy_version<>'dish-decision-v4' or old.state<>'LOBBY' or new.state<>'ROUND_1' then return new; end if;
 update dish_v4_private.sessions s
 set consent_snapshot=coalesce((
  select jsonb_agg(jsonb_build_object(
   'userId',m.user_id::text,
   'historyConsent',dish_v4_private.has_locked_history_consent(new.id,m.user_id,'personal',new.locked_at)
    or dish_v4_private.has_locked_history_consent(new.id,m.user_id,'group',new.locked_at),
   'personalHistoryConsent',dish_v4_private.has_locked_history_consent(new.id,m.user_id,'personal',new.locked_at),
   'groupHistoryConsent',dish_v4_private.has_locked_history_consent(new.id,m.user_id,'group',new.locked_at)
  ) order by m.joined_at,m.user_id)
  from public.members m where m.room_id=new.id and m.left_at is null
 ),'[]'::jsonb)
 where s.room_id=new.id;
 return new;
end $$;

-- FUNCTION: dish_v4_private.revoke_history()
CREATE FUNCTION dish_v4_private.revoke_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if new.enabled=false and (tg_op='INSERT' or old.enabled is distinct from new.enabled) then
  if new.scope='personal' then delete from dish_v4_private.history where scope='personal' and owner_user_id=new.user_id;
  elsif new.scope='group' then delete from dish_v4_private.history where scope='group' and new.user_id=any(member_user_ids);
  end if;
 end if;
 return new;
end $$;

-- FUNCTION: dish_v4_private.save_history(uuid, uuid, jsonb, uuid[], jsonb, timestamp with time zone)
CREATE FUNCTION dish_v4_private.save_history(room_key uuid, result_key uuid, projection_value jsonb, roster_value uuid[], consents jsonb, finish_time timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare person uuid; all_consented boolean:=true; history_expiry timestamptz:=finish_time+interval '30 days';
 personal_expiry timestamptz; consent_expiry timestamptz; personal_opted boolean; group_opted boolean; locked_at_value timestamptz;
begin
 select r.locked_at into locked_at_value from public.rooms r where r.id=room_key;
 if locked_at_value is null then return; end if;
 perform 1 from public.consents c where c.user_id=any(roster_value)
  and (c.room_id=room_key or (c.room_id is null and not c.retention_detached)) order by c.id for update;
 for person in select unnest(roster_value) loop
  select coalesce((entry.value->>'personalHistoryConsent')::boolean,(entry.value->>'historyConsent')::boolean,false),
         coalesce((entry.value->>'groupHistoryConsent')::boolean,(entry.value->>'historyConsent')::boolean,false)
   into personal_opted,group_opted
   from jsonb_array_elements(consents) entry(value) where entry.value->>'userId'=person::text;
  personal_opted:=coalesce(personal_opted,false); group_opted:=coalesce(group_opted,false);
  consent_expiry:=null;
  if personal_opted then
   select c.expires_at into consent_expiry from public.consents c where c.user_id=person and c.scope='personal_history'
    and (c.room_id=room_key or (c.room_id is null and not c.retention_detached)) and c.enabled and c.revoked_at is null
    and c.granted_at<=locked_at_value and (c.expires_at is null or c.expires_at>finish_time)
    and exists(select 1 from gm21_private.settings st where st.user_id=person and st.scope='personal' and st.enabled)
    order by (c.room_id=room_key) desc nulls last limit 1;
  end if;
  if personal_opted and found then
   personal_expiry:=least(finish_time+interval '30 days',coalesce(consent_expiry,'infinity'));
   insert into dish_v4_private.history(id,room_id,result_id,scope,owner_user_id,member_user_ids,projection,created_at,expires_at,consent_snapshot)
    values(gen_random_uuid(),room_key,result_key,'personal',person,array[person],projection_value,finish_time,personal_expiry,consents);
  end if;
  consent_expiry:=null;
  if group_opted then
   select c.expires_at into consent_expiry from public.consents c where c.user_id=person and c.scope='group_history'
    and (c.room_id=room_key or (c.room_id is null and not c.retention_detached)) and c.enabled and c.revoked_at is null
    and c.granted_at<=locked_at_value and (c.expires_at is null or c.expires_at>finish_time)
    and exists(select 1 from gm21_private.settings st where st.user_id=person and st.scope='group' and st.enabled)
    order by (c.room_id=room_key) desc nulls last limit 1;
  end if;
  if not group_opted or not found then all_consented:=false;
  else history_expiry:=least(history_expiry,coalesce(consent_expiry,'infinity')); end if;
 end loop;
 if all_consented and cardinality(roster_value)>=2 then
  insert into dish_v4_private.history(id,room_id,result_id,scope,owner_user_id,member_user_ids,projection,created_at,expires_at,consent_snapshot)
   values(gen_random_uuid(),room_key,result_key,'group',null,roster_value,projection_value,finish_time,history_expiry,consents);
 end if;
end $$;

-- FUNCTION: dish_v4_private.tick()
CREATE FUNCTION dish_v4_private.tick() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform dish_v4_private.tick_baseline_0111();
 delete from gm20_canonical_private.request_acks where expires_at<=clock_timestamp();
 delete from gm20_canonical_private.terminal_outbox where expires_at<=clock_timestamp();
end $$;

-- FUNCTION: dish_v4_private.tick_baseline_0111()
CREATE FUNCTION dish_v4_private.tick_baseline_0111() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare room_key uuid; stamp timestamptz:=clock_timestamp();
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 insert into dish_v4_private.runtime(singleton,last_tick) values(true,stamp)
  on conflict(singleton) do update set last_tick=excluded.last_tick;
 perform set_config('dish_v4.writer','on',true);
 for room_key in select s.room_id from dish_v4_private.sessions s join public.rooms r on r.id=s.room_id
  where r.policy_version='dish-decision-v4' and r.state in('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')
   and (r.expires_at<=stamp or s.waiting_started_at+interval '60 seconds'<=stamp) order by s.room_id loop
  if exists(select 1 from public.rooms where id=room_key and expires_at<=stamp and state in('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')) then
   update public.rooms set state='EXPIRED',version=version+1,updated_at=stamp where id=room_key;
  else perform dish_v4_private.finish(room_key,'TIMEOUT'); end if;
 end loop;
 delete from dish_v4_private.request_acks where expires_at<=stamp;
 delete from dish_v4_private.history where expires_at<=stamp;
 delete from dish_v4_private.results where finalized_at<=stamp-interval '30 days';
end $$;

-- FUNCTION: dish_v4_private.valid_preferences(jsonb)
CREATE FUNCTION dish_v4_private.valid_preferences(value jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare flavor_item record; budget_value jsonb;
begin
 if jsonb_typeof(value) is distinct from 'object' or not(value ?& array['cuisineIds','categoryIds','temperature','flavor','budget','avoidRecent']) then return false; end if;
 if exists(select 1 from jsonb_object_keys(value) k where k not in('cuisineIds','categoryIds','temperature','flavor','budget','avoidRecent')) then return false; end if;
 if value ? 'cuisineIds' and (jsonb_typeof(value->'cuisineIds')<>'array' or exists(select 1 from jsonb_array_elements(value->'cuisineIds') x(value) where jsonb_typeof(x.value)<>'string' or gm19_private.uuid_or_null(x.value#>>'{}') is null)
   or (select count(*)<>count(distinct x.value#>>'{}') from jsonb_array_elements(value->'cuisineIds') x(value))) then return false; end if;
 if value ? 'categoryIds' and (jsonb_typeof(value->'categoryIds')<>'array' or exists(select 1 from jsonb_array_elements(value->'categoryIds') x(value) where jsonb_typeof(x.value)<>'string' or gm19_private.uuid_or_null(x.value#>>'{}') is null)
   or (select count(*)<>count(distinct x.value#>>'{}') from jsonb_array_elements(value->'categoryIds') x(value))) then return false; end if;
 if value ? 'temperature' and (jsonb_typeof(value->'temperature') not in('string','null') or coalesce(value->>'temperature','unknown') not in('hot','warm','cold','ambient','unknown')) then return false; end if;
 if jsonb_typeof(value->'flavor') not in('object','null') then return false; end if;
 if jsonb_typeof(value->'flavor')='object' then
  if not(value->'flavor' ?& array['spicy','salty','sweet','sour']) or exists(select 1 from jsonb_object_keys(value->'flavor') k where not k=any(array['spicy','salty','sweet','sour','fatty'])) then return false; end if;
  for flavor_item in
   select entry.flavor_key,entry.flavor_value
   from pg_catalog.jsonb_each($1->'flavor') as entry(flavor_key,flavor_value)
  loop
   if jsonb_typeof(flavor_item.flavor_value)<>'object' or not(flavor_item.flavor_value ?& array['present','intensity'])
    or jsonb_typeof(flavor_item.flavor_value->'present') not in('boolean','null')
    or jsonb_typeof(flavor_item.flavor_value->'intensity')<>'string'
    or flavor_item.flavor_value->>'intensity' not in('none','low','medium','high','unknown')
    or exists(select 1 from jsonb_object_keys(flavor_item.flavor_value) k where not k=any(array['present','intensity'])) then return false; end if;
  end loop;
 end if;
 budget_value:=value->'budget';
 if jsonb_typeof(budget_value) not in('object','null') then return false; end if;
 if jsonb_typeof(budget_value)='object' and (not(budget_value ?& array['maximum','currency','unit'])
  or exists(select 1 from jsonb_object_keys(budget_value) k where not k=any(array['maximum','currency','unit']))
  or jsonb_typeof(budget_value->'maximum')<>'number' or (budget_value->>'maximum')::numeric<0
  or jsonb_typeof(budget_value->'currency')<>'string' or budget_value->>'currency' !~ '^[A-Z]{3}$'
  or jsonb_typeof(budget_value->'unit')<>'string' or budget_value->>'unit' not in('portion','item','person','group','kg','menu_item_unspecified')) then return false; end if;
 if jsonb_typeof(value->'avoidRecent')<>'boolean' then return false; end if;
 return true;
end $_$;

-- FUNCTION: dish_v4_private.view(uuid, uuid)
CREATE FUNCTION dish_v4_private.view(room_key uuid, caller uuid) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object(
  'contractVersion',s.contract_version,'policyVersion',s.policy_version,'catalogueVersion',s.catalogue_id,'catalogueSha',s.catalogue_sha,
  'roomId',r.id::text,'code',r.code,'hostUserId',r.host_user_id::text,'state',r.state,
  'version',r.version,'poolVersion',r.pool_version,'round',s.round,'dishCount',s.requested_count,'expiresAt',r.expires_at,'serverTime',clock_timestamp(),
  'settings',jsonb_build_object('dishCount',s.requested_count,'mealSlot',s.meal_slot,'desiredAt',s.desired_at),
  'memberCount',coalesce(cardinality(s.roster),(select count(*) from public.members m where m.room_id=r.id and m.left_at is null)),
  'members',(select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id::text,'displayName',m.nickname,
     'role',case when m.user_id=r.host_user_id then 'HOST' else 'MEMBER' end,
     'submissionStatus',case when s.roster is null then 'NOT_SUBMITTED' when exists(select 1 from dish_v4_private.ballots b where b.room_id=r.id and b.user_id=m.user_id and b.round=s.round) then 'ACCEPTED' else 'NOT_SUBMITTED' end)
     order by m.joined_at,m.user_id),'[]'::jsonb) from public.members m where m.room_id=r.id and m.left_at is null),
  'pool',case when r.state='NO_CONSENSUS' then '[]'::jsonb else dish_v4_private.current_pool(s) end,
  'ownBallot',(select coalesce(jsonb_agg(jsonb_build_object('roundDishId',d.value->>'roundDishId','choice',b.votes->>(d.value->>'dishId')) order by d.value->>'dishId' collate "C"),'[]'::jsonb)
    from dish_v4_private.ballots b cross join jsonb_array_elements(dish_v4_private.current_pool(s)) d where b.room_id=r.id and b.user_id=caller and b.round=s.round),
  'ownWaiting',exists(select 1 from dish_v4_private.ballots b where b.room_id=r.id and b.user_id=caller and b.round=s.round and b.entered_waiting_at is not null),
  'ownPreferences',coalesce((select p.preferences from dish_v4_private.room_preferences p where p.room_id=r.id and p.user_id=caller),dish_v4_private.empty_preferences()),
  'ownPreferenceRevision',(select p.revision from dish_v4_private.room_preferences p where p.room_id=r.id and p.user_id=caller),
  'preferenceRanking','UNSUPPORTED',
  'submittedCount',(select count(*) from dish_v4_private.ballots b where b.room_id=r.id and b.round=s.round),
  'waitingStartedAt',case when r.state in('WAITING_1','WAITING_2') then s.waiting_started_at else null end,
  'deadline',case when r.state in('WAITING_1','WAITING_2') and s.waiting_started_at is not null then s.waiting_started_at+interval '60 seconds' else null end,
  'canEndWaiting',r.host_user_id=caller and r.state in('WAITING_1','WAITING_2') and s.waiting_started_at is not null and (select count(*) from dish_v4_private.ballots b where b.room_id=r.id and b.round=s.round)>coalesce(cardinality(s.roster),0)/2,
  'removalCap',case when s.round=2 and r.state in('ROUND_2','WAITING_2') then greatest(1,(3*jsonb_array_length(s.round_pool)+9)/10) else null end,
  'result',(select projection from dish_v4_private.results z where z.id=s.result_id))
 from public.rooms r join dish_v4_private.sessions s on s.room_id=r.id where r.id=room_key
$$;

-- FUNCTION: dish_v4_private.writer_guard()
CREATE FUNCTION dish_v4_private.writer_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare room_key uuid; version_value text;
begin
 if tg_table_name='rooms' then room_key:=coalesce(new.id,old.id); version_value:=case when tg_op='INSERT' then new.policy_version else old.policy_version end;
 else room_key:=coalesce(new.room_id,old.room_id); select policy_version into version_value from public.rooms where id=room_key; end if;
 if tg_table_name='rooms' and tg_op='INSERT' then version_value:=new.policy_version; end if;
 if version_value='dish-decision-v4' and current_setting('dish_v4.writer',true) is distinct from 'on' then
  raise sqlstate 'PT409' using message='POLICY_VERSION_REQUIRED';
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

-- FUNCTION: public.dish_session(text, jsonb)
CREATE FUNCTION public.dish_session(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
 answer jsonb;
 caller uuid:=auth.uid();
 at_time timestamptz;
 has_recent boolean;
begin
 answer:=public.dish_session_before_gm46(command,payload);
 if command is distinct from 'getDefaultPreferences'
    or payload->>'contractVersion' is distinct from 'dish-session-v4/roadmap-v2/GM-07.B-supplement'
    or answer->>'ok' is distinct from 'true' then
  return answer;
 end if;

 -- Match the personal history eligibility used by start (0057).
 at_time:=clock_timestamp();
 select exists(
  select 1 from gm21_private.settings s
  join gm06_canonical.histories h on h.owner_user_id=s.user_id and h.scope='personal'
  join gm06_canonical.results r using(result_id)
  where s.user_id=caller and s.scope='personal' and s.enabled
   and h.expires_at>at_time and r.winner_dish_id is not null
 ) into has_recent;
 return jsonb_set(answer,'{data,hasRecentHistory}',to_jsonb(has_recent));
end $$;

-- FUNCTION: public.dish_session_baseline_0111(text, jsonb)
CREATE FUNCTION public.dish_session_baseline_0111(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; contract text;
begin
 if jsonb_typeof(payload) is distinct from 'object' then return dish_v4_private.fail('INVALID_INPUT'); end if;
 contract:=payload->>'contractVersion';
 if contract='dish-session-v4/roadmap-v2/GM-07.B' then
  answer:=dish_v4_private.dispatch(command,payload);
 elsif contract='dish-session-v3/ADR-019' then
  answer:=public.dish_session_unversioned_legacy(command,payload-'contractVersion');
 elsif contract is null then
  answer:=public.dish_session_unversioned_legacy(command,payload);
 else
  answer:=dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION');
 end if;
 if payload ? 'requestId' and jsonb_typeof(payload->'requestId')='string' then answer:=answer||jsonb_build_object('requestId',payload->>'requestId'); end if;
 return answer;
end $$;

-- FUNCTION: public.dish_session_before_gm42(text, jsonb)
CREATE FUNCTION public.dish_session_before_gm42(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare caller uuid:=auth.uid(); room_key uuid; r public.rooms%rowtype; want boolean; answer jsonb; avoid text; new_version bigint; contract text; req_id text;
begin
 if jsonb_typeof(payload) is distinct from 'object' or command not in('setReady','start','updatePreferences') then
  return public.dish_session_before_ready(command,payload);
 end if;
 room_key:=gm19_private.uuid_or_null(payload->>'roomId');
 if command='setReady' then
  if caller is null then return dish_v4_private.fail('AUTH_REQUIRED','{}',401); end if;
  if payload->>'contractVersion' is distinct from 'dish-session-v4/roadmap-v2/GM-07.B-supplement' then return dish_v4_private.fail('CONTRACT_MISMATCH','{}',409); end if;
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or payload->>'requestId' !~ '^[A-Za-z0-9_-]{1,128}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if room_key is null or jsonb_typeof(payload->'ready') is distinct from 'boolean'
    or exists(select 1 from jsonb_object_keys(payload) k where k not in('contractVersion','requestId','roomId','ready')) then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if not gm19_private.allow_call('dish_v4_setReady',60) then return dish_v4_private.fail('RATE_LIMITED','{}',429); end if;
  want:=(payload->>'ready')::boolean;
  -- Match dispatch lock hierarchy: reference_epoch before rooms prevents AB/BA deadlocks.
  perform 1 from gm06_private.reference_epoch where singleton for update;
  select * into r from public.rooms where id=room_key and policy_version='dish-decision-v4' for update;
  if not found then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
  if not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v4_private.fail('NOT_MEMBER','{}',403); end if;
  if r.state='EXPIRED' or (r.state='LOBBY' and r.expires_at<=clock_timestamp()) then return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
  if r.state<>'LOBBY' then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
  if caller=r.host_user_id then want:=true; end if;
  perform set_config('dish_v4.writer','on',true);
  update public.members set ready=want,version=version+1 where room_id=room_key and user_id=caller and left_at is null and ready is distinct from want;
  if found and caller<>r.host_user_id then update public.rooms set version=version+1,updated_at=clock_timestamp() where id=room_key; end if;
  select version into new_version from public.rooms where id=room_key;
  return jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'version',new_version,'ready',want));
 end if;
 if command='start' then
  contract:=payload->>'contractVersion';
  req_id:=payload->>'requestId';
  avoid:='';
  if room_key is not null and caller is not null then
   -- Acquire reference_epoch before locking rooms to match dish_v4_private/gm20_canonical_private dispatch order.
   perform 1 from gm06_private.reference_epoch where singleton for update;
   select * into r from public.rooms where id=room_key and policy_version='dish-decision-v4' for update;
   if found then
    if contract in('dish-session-v4/roadmap-v2/GM-07.B','dish-session-v4/roadmap-v2/GM-07.B-supplement')
      and jsonb_typeof(payload->'requestId')='string'
      and req_id ~ '^[A-Za-z0-9_-]{1,128}$'
      and jsonb_typeof(payload->'expectedVersion')='number'
      and not exists(select 1 from jsonb_object_keys(payload) k where k not in('contractVersion','requestId','roomId','expectedVersion'))
      and not exists(select 1 from gm20_canonical_private.request_acks a where a.user_id=caller and a.request_id=req_id and a.expires_at>clock_timestamp())
      and not exists(select 1 from dish_v4_private.request_acks a where a.user_id=caller and a.request_id=req_id and a.expires_at>clock_timestamp())
      and r.state='LOBBY'
      and r.expires_at>clock_timestamp()
      and r.host_user_id=caller
      and (payload->>'expectedVersion')::numeric=r.version
      and exists(
        select 1 from public.members m
        where m.room_id=room_key and m.left_at is null and m.user_id<>r.host_user_id and not m.ready)
    then
     return dish_v4_private.fail('MEMBERS_NOT_READY','{}',409);
    end if;
    select coalesce(string_agg(distinct w.dish_id,','),'') into avoid from public.members m
     join dish_v4_private.room_preferences p on p.room_id=m.room_id and p.user_id=m.user_id and p.preferences->>'avoidRecent'='true'
     join gm21_private.settings gs on gs.user_id=m.user_id and gs.scope='personal' and gs.enabled
     cross join lateral (select z.winner_dish_id::text dish_id from gm06_canonical.histories h join gm06_canonical.results z on z.result_id=h.result_id
       where h.scope='personal' and h.owner_user_id=m.user_id and h.expires_at>clock_timestamp() and z.winner_dish_id is not null
       order by z.finalized_at desc limit 3) w
     where m.room_id=room_key and m.left_at is null;
   end if;
   perform set_config('dish_v4.avoid_dishes',avoid,true);
  end if;
  answer:=public.dish_session_before_ready(command,payload);
  perform set_config('dish_v4.avoid_dishes','',true);
  return answer;
 end if;
 answer:=public.dish_session_before_ready(command,payload);
 if answer->>'ok'='true' and room_key is not null and caller is not null then
  perform set_config('dish_v4.writer','on',true);
  update public.members set ready=true,version=version+1
   where room_id=room_key and user_id=caller and left_at is null and not ready
     and exists(select 1 from public.rooms where id=room_key and policy_version='dish-decision-v4' and state='LOBBY');
 end if;
 return answer;
end $_$;

-- FUNCTION: public.dish_session_before_gm44(text, jsonb)
CREATE FUNCTION public.dish_session_before_gm44(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; items jsonb; caller uuid:=auth.uid(); at_time timestamptz;
begin
 answer:=public.dish_session_before_gm42(command,payload);
 if command is distinct from 'history' or answer->>'ok' is distinct from 'true'
    or jsonb_typeof(answer#>'{data,items}') is distinct from 'array' then
  return answer;
 end if;
 at_time:=clock_timestamp();
 select coalesce(jsonb_agg(case when names.participants is null then item
   else item||jsonb_build_object('participants',names.participants) end order by ord),'[]'::jsonb) into items
 from jsonb_array_elements(answer#>'{data,items}') with ordinality rows(item,ord)
 left join lateral (
  select n.participants from gm06_canonical.histories h join gm42_private.history_names n using(history_id)
  where h.result_id=(item->>'resultId')::uuid and h.scope='group'
    and gm06_canonical.history_visible(h.history_id,caller,at_time)
 ) names on true;
 return jsonb_set(answer,'{data,items}',items);
end $$;

-- FUNCTION: public.dish_session_before_gm46(text, jsonb)
CREATE FUNCTION public.dish_session_before_gm46(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
 caller uuid;
 room jsonb;
 as_of timestamptz;
begin
 if command is distinct from 'activeRoom' then
  return public.dish_session_before_gm44(command,payload);
 end if;

 caller:=auth.uid();
 if caller is null or not exists(select 1 from auth.users u where u.id=caller) then
  return dish_v4_private.fail('AUTH_REQUIRED','{}',401);
 end if;
 if jsonb_typeof(payload) is distinct from 'object'
    or payload->>'contractVersion' is distinct from 'dish-session-v4/roadmap-v2/GM-07.B-supplement' then
  return dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION');
 end if;
 if payload-'contractVersion'<>'{}'::jsonb then
  return dish_v4_private.fail('INVALID_INPUT');
 end if;
 if not gm19_private.allow_call('dish_v4_activeRoom',120) then
  return dish_v4_private.fail('RATE_LIMITED','{}',429);
 end if;

 as_of:=clock_timestamp();
 select jsonb_build_object('roomId',r.id,'code',r.code,'state',r.state,'version',r.version)
 into room
 from public.members m join public.rooms r on r.id=m.room_id
 where m.user_id=caller and m.left_at is null
   and r.policy_version='dish-decision-v4'
   and r.expires_at>as_of
   and r.state in ('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')
 order by m.joined_at desc,r.id asc
 limit 1;
 return jsonb_build_object('ok',true,'data',room);
end $$;

-- FUNCTION: public.dish_session_before_pace(text, jsonb)
CREATE FUNCTION public.dish_session_before_pace(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; room_key uuid;
begin
 if jsonb_typeof(payload) is distinct from 'object' then return dish_v4_private.fail('INVALID_INPUT'); end if;
 if payload->>'contractVersion'='dish-session-v4/roadmap-v2/GM-07.B-supplement' then
  answer:=gm20_canonical_private.dispatch(command,payload);
 else
  room_key:=gm19_private.uuid_or_null(payload->>'roomId');
  if room_key is null and payload ? 'code' then select id into room_key from public.rooms where code=payload->>'code'; end if;
  if exists(select 1 from gm20_canonical_private.sessions where room_id=room_key) then return dish_v4_private.fail('CONTRACT_MISMATCH','{}',409); end if;
  answer:=public.dish_session_baseline_0111(command,payload);
 end if;
 if jsonb_typeof(payload->'requestId')='string' then answer:=answer||jsonb_build_object('requestId',payload->>'requestId'); end if;
 return answer;
end $$;

-- FUNCTION: public.dish_session_before_ready(text, jsonb)
CREATE FUNCTION public.dish_session_before_ready(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; r public.rooms%rowtype;
begin
 answer:=public.dish_session_before_rejoin(command,payload);
 if command is distinct from 'previewJoin' or jsonb_typeof(payload) is distinct from 'object'
   or answer->>'ok' is distinct from 'true' or answer#>>'{data,reasonCode}' is distinct from 'ROOM_LOCKED' then return answer; end if;
 select * into r from public.rooms where code=payload->>'code' and policy_version='dish-decision-v4';
 if found and r.state in('ROUND_1','WAITING_1') and r.expires_at>clock_timestamp()
   and exists(select 1 from public.members where room_id=r.id and user_id=auth.uid() and left_at is null) then
  return jsonb_set(answer,'{data}',(answer->'data')-'reasonCode'||jsonb_build_object('joinable',true));
 end if;
 return answer;
end $$;

-- FUNCTION: public.dish_session_before_rejoin(text, jsonb)
CREATE FUNCTION public.dish_session_before_rejoin(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; raw_pace jsonb; room_key uuid; caller uuid; pool jsonb; stored jsonb:='{}'; item jsonb; dish_id text; ms numeric;
begin
 if command is distinct from 'submit' or jsonb_typeof(payload) is distinct from 'object' or not payload ? 'pace' then
  return public.dish_session_before_pace(command,payload);
 end if;
 raw_pace:=payload->'pace';
 answer:=public.dish_session_before_pace(command,payload-'pace');
 if answer->>'ok' is distinct from 'true' or payload->>'round' is distinct from '1' then return answer; end if;
 -- The decision time only breaks ties: a malformed or missing value is ignored, it never fails the vote.
 begin
  caller:=auth.uid(); room_key:=gm19_private.uuid_or_null(payload->>'roomId');
  select s.initial_pool into pool from dish_v4_private.sessions s where s.room_id=room_key;
  if caller is not null and pool is not null and jsonb_typeof(raw_pace)='array' and jsonb_array_length(raw_pace)<=20 then
   for item in select v.value from jsonb_array_elements(raw_pace) v loop
    if jsonb_typeof(item)='object' and jsonb_typeof(item->'roundDishId')='string' and jsonb_typeof(item->'ms')='number' then
     dish_id:=null;
     select p.value->>'dishId' into dish_id from jsonb_array_elements(pool) p where p.value->>'roundDishId'=item->>'roundDishId';
     if dish_id is not null then
      ms:=least(greatest(round((item->>'ms')::numeric),0),60000);
      stored:=stored||jsonb_build_object(dish_id,ms);
     end if;
    end if;
   end loop;
   if stored<>'{}'::jsonb then
    insert into dish_v4_private.ballot_pace(room_id,user_id,round,pace) values(room_key,caller,1,stored) on conflict do nothing;
   end if;
  end if;
 exception when others then null;
 end;
 return answer;
end $$;

-- FUNCTION: public.dish_session_unversioned_legacy(text, jsonb)
CREATE FUNCTION public.dish_session_unversioned_legacy(command text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare caller uuid; room_key uuid; r public.rooms%rowtype; s dish_v3_private.sessions%rowtype;
 request_key text; signature text; old dish_v3_private.acks%rowtype; response jsonb; c dish_v3_private.catalogues%rowtype;
 count_value integer; pool_value jsonb; vote_value jsonb; name_value text; code_value text; now_at timestamptz:=statement_timestamp();
 key text; amount integer; active_pool jsonb; existing_ballot jsonb;
 candidates jsonb; meal text; cuisines jsonb; categories jsonb;
 allowed_keys text[];
begin
 caller:=gm19_private.require_auth();
 if command is null or command not in('create','join','snapshot','start','submit','waiting','finalize','cancel','leave') or jsonb_typeof(payload) is distinct from 'object' then return dish_v3_private.fail('INVALID_INPUT'); end if;
 allowed_keys:=case command
  when 'create' then array['requestId','displayName','dishCount','mealSlot','cuisineIds','categoryIds']
  when 'join' then array['requestId','code','displayName']
  when 'snapshot' then array['roomId']
  when 'submit' then array['requestId','roomId','round','poolVersion','votes','expectedVersion']
  when 'waiting' then array['requestId','roomId','round','poolVersion','expectedVersion']
  else array['requestId','roomId','expectedVersion'] end;
 if exists(select 1 from jsonb_object_keys(payload) k where not k=any(allowed_keys)) then return dish_v3_private.fail('INVALID_INPUT'); end if;
 if not gm19_private.allow_call('dish_session_'||command,case when command='snapshot' then 120 when command='create' then 10 else 60 end) then return dish_v3_private.fail('RATE_LIMITED'); end if;
 -- Required order for the core's nested-FK serialization.
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 now_at:=clock_timestamp();
 perform set_config('dish_v3.writer','on',true);
 if command<>'snapshot' then
  request_key:=payload->>'requestId';
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or request_key is null or length(btrim(request_key)) not between 1 and 128 or request_key~'[[:cntrl:]]' then return dish_v3_private.fail('INVALID_INPUT'); end if;
  signature:=gm19_private.hash_payload(jsonb_build_object('command',command,'payload',payload));
  select * into old from dish_v3_private.acks where user_id=caller and request_id=request_key;
  if found then
   if old.payload_hash<>signature then return dish_v3_private.fail('REQUEST_ID_REUSED'); end if;
   return old.response;
  end if;
 end if;
 if command='create' then
  if not exists(select 1 from dish_v3_private.runtime where last_tick>now_at-interval '15 seconds') then return dish_v3_private.fail('WORKER_NOT_READY'); end if;
  if jsonb_typeof(payload->'dishCount') is distinct from 'number' or (payload->>'dishCount')::numeric<>trunc((payload->>'dishCount')::numeric) or (payload->>'dishCount')::numeric not between 10 and 20 then return dish_v3_private.fail('INVALID_INPUT'); end if;
  count_value:=(payload->>'dishCount')::integer;name_value:=btrim(payload->>'displayName');
  meal:=payload->>'mealSlot';
  cuisines:=coalesce(payload->'cuisineIds','[]'::jsonb);
  categories:=coalesce(payload->'categoryIds','[]'::jsonb);
  if meal is null or meal not in('breakfast','lunch','dinner','snack') or jsonb_typeof(cuisines)<>'array' or jsonb_typeof(categories)<>'array'
   then return dish_v3_private.fail('INVALID_INPUT'); end if;
  if exists(select 1 from jsonb_array_elements(cuisines||categories) f where jsonb_typeof(f.value)<>'string' or gm19_private.uuid_or_null(f.value#>>'{}') is null)
   then return dish_v3_private.fail('INVALID_INPUT'); end if;
  if name_value is null or length(name_value) not between 1 and 24 or name_value~'[[:cntrl:]]' then return dish_v3_private.fail('INVALID_INPUT'); end if;
  select * into c from dish_v3_private.catalogues where active;
  if not found then return dish_v3_private.fail('CATALOGUE_NOT_READY'); end if;
  select coalesce(jsonb_agg(d.value),'[]') into candidates from jsonb_array_elements(c.cards) d
   where d.value->'mealSlots' ? meal
   and (jsonb_array_length(cuisines)=0 or exists(select 1 from jsonb_array_elements_text(cuisines) f where d.value->'cuisineIds' ? f.value))
   and (jsonb_array_length(categories)=0 or exists(select 1 from jsonb_array_elements_text(categories) f where d.value->'categoryIds' ? f.value));
  if jsonb_array_length(candidates)<count_value then return dish_v3_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',jsonb_array_length(candidates),'requested',count_value)); end if;
  room_key:=gen_random_uuid();
  select jsonb_agg(value order by ordering) into pool_value from
   (select value,encode(extensions.digest(value->>'dishId'||room_key::text,'sha256'),'hex') ordering from jsonb_array_elements(candidates) order by ordering limit count_value) d;
  loop code_value:=gm19_private.code(); exit when not exists(select 1 from public.rooms where code=code_value); end loop;
  insert into public.rooms(id,code,host_user_id,state,created_at,updated_at,expires_at,meal_slot,avoid_recent,
   timezone,catalogue_version,dataset_version,eligibility_version,context_version,pool_version,policy_version,pool_seed,roster_user_ids,consent_snapshot,version)
  values(room_key,code_value,caller,'LOBBY',now_at,now_at,now_at+interval '60 minutes',meal,false,'UTC','1.0.0',null,'dish-only-v3',1,1,'dish-decision-v3',
   encode(extensions.gen_random_bytes(16),'hex'),array[caller],jsonb_build_array(jsonb_build_object('userId',caller,'historyConsent',false)),1);
  insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,version) values(gen_random_uuid(),room_key,caller,name_value,false,false,now_at,1);
  insert into dish_v3_private.sessions(room_id,dish_count,catalogue_id,catalogue_sha,pool,seed)
   values(room_key,count_value,c.id,c.source_sha,pool_value,encode(extensions.gen_random_bytes(4),'hex'));
  update dish_v3_private.sessions set selection=jsonb_build_object('mealSlot',meal,'cuisineIds',cuisines,'categoryIds',categories) where room_id=room_key;
 else
  if command='join' then
   if payload->>'code' is null or payload->>'code' !~ '^[A-HJ-NP-Z2-9]{6}$' then return dish_v3_private.fail('INVALID_INPUT'); end if;
   select id into room_key from public.rooms where code=payload->>'code' and policy_version='dish-decision-v3';
  else room_key:=gm19_private.uuid_or_null(payload->>'roomId'); end if;
  select * into r from public.rooms where id=room_key and policy_version='dish-decision-v3' for update;
  if not found then return dish_v3_private.fail('ROOM_NOT_FOUND'); end if;
  if command<>'join' and not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v3_private.fail('NOT_MEMBER'); end if;
  perform dish_v3_private.reconcile(room_key);
  select * into r from public.rooms where id=room_key;
  select * into s from dish_v3_private.sessions where room_id=room_key for update;
  if command='snapshot' then return jsonb_build_object('ok',true,'data',dish_v3_private.view(room_key)); end if;
  if r.state in('DECIDED','NO_CONSENSUS','CANCELLED','EXPIRED') then
   return dish_v3_private.fail('ROOM_TERMINAL');
  end if;
  if command='join' then
   if exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then null;
   else
    if r.state<>'LOBBY' then return dish_v3_private.fail('ROOM_LOCKED'); end if;
    if (select count(*) from public.members where room_id=room_key and left_at is null)>=20 then return dish_v3_private.fail('ROOM_FULL'); end if;
    name_value:=btrim(payload->>'displayName');
    if name_value is null or length(name_value) not between 1 and 24 or name_value~'[[:cntrl:]]' then return dish_v3_private.fail('INVALID_INPUT'); end if;
    insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,version) values(gen_random_uuid(),room_key,caller,name_value,false,false,now_at,1)
     on conflict(room_id,user_id) do update set left_at=null,nickname=excluded.nickname,joined_at=excluded.joined_at,version=public.members.version+1;
    update public.rooms set version=version+1,updated_at=now_at where id=room_key;
   end if;
  else
   if command in('start','finalize','cancel') and r.host_user_id<>caller then return dish_v3_private.fail('NOT_HOST'); end if;
   -- Submit/waiting bind to the actual round/pool and replay their immutable intent.
   if command in('submit','waiting') then
    if payload->'round' is distinct from to_jsonb(s.round) or payload->'poolVersion' is distinct from to_jsonb(r.pool_version) then return dish_v3_private.fail('VERSION_CONFLICT'); end if;
   elsif payload->'expectedVersion' is distinct from to_jsonb(r.version) then return dish_v3_private.fail('VERSION_CONFLICT'); end if;
   if command='start' then
    if not exists(select 1 from dish_v3_private.runtime where last_tick>now_at-interval '15 seconds') then return dish_v3_private.fail('WORKER_NOT_READY'); end if;
    if r.state<>'LOBBY' then return dish_v3_private.fail('INVALID_ROOM_STATE'); end if;
    if (select count(*) from public.members where room_id=room_key and left_at is null)<2 then return dish_v3_private.fail('NOT_ENOUGH_MEMBERS'); end if;
    update public.rooms set state='ROUND_1',locked_at=now_at,evaluated_at=now_at,version=version+1,updated_at=now_at,
     roster_user_ids=(select array_agg(user_id order by user_id) from public.members where room_id=room_key and left_at is null),
     consent_snapshot=(select jsonb_agg(jsonb_build_object('userId',user_id,'historyConsent',false) order by user_id) from public.members where room_id=room_key and left_at is null) where id=room_key;
   elsif command='cancel' then
    update public.rooms set state='CANCELLED',version=version+1,updated_at=now_at where id=room_key;
   elsif command='leave' then
    if r.state<>'LOBBY' or r.host_user_id=caller then return dish_v3_private.fail('INVALID_ROOM_STATE'); end if;
    update public.members set left_at=now_at,version=version+1 where room_id=room_key and user_id=caller;
    update public.rooms set version=version+1,updated_at=now_at where id=room_key;
    response:=jsonb_build_object('ok',true,'data',null);
   elsif command in('submit','waiting','finalize') then
    if r.state not in('ROUND_1','ROUND_2') then return dish_v3_private.fail('INVALID_ROOM_STATE'); end if;
    active_pool:=case when s.round=1 then s.pool else s.pool2 end;
    if command='submit' then
     vote_value:=payload->'votes';
     if jsonb_typeof(vote_value) is distinct from 'object' or (select count(*) from jsonb_object_keys(vote_value))<>jsonb_array_length(active_pool) then return dish_v3_private.fail('INCOMPLETE_BALLOT'); end if;
     for key in select value->>'dishId' from jsonb_array_elements(active_pool) loop
      if (vote_value->>key) is null or jsonb_typeof(vote_value->key)<>'string' or
       (s.round=1 and vote_value->>key not in('WANT','OK','NO')) or (s.round=2 and vote_value->>key not in('KEEP','REMOVE')) then return dish_v3_private.fail('INVALID_INPUT'); end if;
     end loop;
     if s.round=2 and (select count(*) from jsonb_each_text(vote_value) where value='REMOVE')>dish_v3_private.cap(jsonb_array_length(active_pool)) then return dish_v3_private.fail('REMOVE_LIMIT'); end if;
     select votes into existing_ballot from dish_v3_private.ballots where room_id=room_key and user_id=caller and round=s.round;
     if found and existing_ballot<>vote_value then return dish_v3_private.fail('ALREADY_SUBMITTED'); end if;
     if existing_ballot is null then
      insert into dish_v3_private.ballots(room_id,user_id,round,votes) values(room_key,caller,s.round,vote_value);
      update public.rooms set version=version+1,updated_at=now_at where id=room_key;
     end if;
    elsif command='waiting' then
     if not exists(select 1 from dish_v3_private.ballots where room_id=room_key and user_id=caller and round=s.round) then return dish_v3_private.fail('INCOMPLETE_BALLOT'); end if;
     update dish_v3_private.ballots set entered_waiting=true where room_id=room_key and user_id=caller and round=s.round and not entered_waiting;
     get diagnostics amount=row_count;
     if amount>0 then
      update dish_v3_private.sessions set waiting_started_at=coalesce(waiting_started_at,now_at) where room_id=room_key;
      update public.rooms set version=version+1,updated_at=now_at where id=room_key;
     end if;
     if (select count(*) from dish_v3_private.ballots where room_id=room_key and round=s.round and entered_waiting)=cardinality(r.roster_user_ids) then perform dish_v3_private.finish(room_key); end if;
    else
     if not exists(select 1 from dish_v3_private.ballots where room_id=room_key and round=s.round) then return dish_v3_private.fail('NO_SUBMISSIONS'); end if;
     perform dish_v3_private.finish(room_key);
    end if;
   end if;
  end if;
 end if;
 response:=coalesce(response,jsonb_build_object('ok',true,'data',dish_v3_private.view(room_key)));
 insert into dish_v3_private.acks(user_id,request_id,payload_hash,response,expires_at) values(caller,request_key,signature,response,now_at+interval '24 hours');
 perform set_config('dish_v3.writer','off',true);
 return response;
exception when invalid_text_representation or numeric_value_out_of_range then return dish_v3_private.fail('INVALID_INPUT');
end $_$;

-- FUNCTION: public.start_round(text, text, bigint)
CREATE FUNCTION public.start_round("requestId" text, room_id text, expected_version bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $_$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; payload jsonb; payload_key text; ack jsonb; r public.rooms%rowtype; data jsonb; active_count integer; not_ready integer; new_version bigint; roster uuid[]; consent jsonb; target_at text;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('start_room',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('start_room',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,true); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('INVALID_ROOM_STATE',409,rid,request_key); end if;
  select count(*) into active_count from public.members m where m.room_id=rid and m.left_at is null; select count(*) into not_ready from public.members m where m.room_id=rid and m.left_at is null and not m.ready; if active_count<2 or not_ready>0 then return gm19_private.error('NOT_READY',409,rid,request_key); end if;
  if r.desired_at<=statement_timestamp() then
    update public.members set ready=false,version=version+1 where public.members.room_id=rid and left_at is null;
    update public.rooms set version=version+1,updated_at=statement_timestamp() where id=rid;
    return gm19_private.error('DESIRED_TIME_PASSED',400,rid,request_key);
  end if;
  target_at:=to_char(r.desired_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  data:=gm19_private.pool_for_room(rid);
  if gm19_private.apply_lobby_pool(rid,data) then
    if jsonb_array_length(coalesce(data->'pool','[]'::jsonb))=0 then
      return gm19_private.error('NO_ELIGIBLE_FOOD',409,rid,request_key);
    end if;
    return gm19_private.error('CONTEXT_CHANGED',409,rid,request_key);
  end if;
  if jsonb_array_length(coalesce(data->'pool','[]'::jsonb))=0 then
    return gm19_private.error('NO_ELIGIBLE_FOOD',409,rid,request_key);
  end if;
  select coalesce(array_agg(m.user_id order by m.joined_at),'{}') into roster from public.members m where m.room_id=rid and m.left_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'historyConsent',m.history_consent) order by m.joined_at),'[]') into consent from public.members m where m.room_id=rid and m.left_at is null;
  update public.rooms set state='ROUND_1',locked_at=statement_timestamp(),evaluated_at=coalesce((data->>'evaluatedAt')::timestamptz,statement_timestamp()),dataset_version=case when data->>'datasetVersion'~'^[0-9]+\.[0-9]+\.[0-9]+$' then data->>'datasetVersion' else dataset_version end,eligibility_version=coalesce(data->>'eligibilityVersion',eligibility_version),roster_user_ids=roster,consent_snapshot=consent,version=version+1,updated_at=statement_timestamp() where id=rid returning version into new_version;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state','ROUND_1','data',null); perform gm19_private.save_ack('start_room',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $_$;

-- FUNCTION: public.submit_ballot(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)
CREATE FUNCTION public.submit_ballot("requestId" jsonb DEFAULT NULL::jsonb, room_id jsonb DEFAULT NULL::jsonb, round jsonb DEFAULT NULL::jsonb, pool_version jsonb DEFAULT NULL::jsonb, intent_id jsonb DEFAULT NULL::jsonb, expected_version jsonb DEFAULT NULL::jsonb, votes jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare caller uuid:=gm19_private.require_auth(); req text; intent text; request_key uuid; rid uuid; rn integer; pv bigint; ev bigint; r public.rooms%rowtype; member_key uuid; old public.submissions%rowtype; wire gm20_private.submission_wire%rowtype; payload_key text; ack jsonb; semantic text; normalized jsonb; item jsonb; submission_key uuid; result_key uuid; response_value jsonb; receipt jsonb; all_submitted boolean; previous_version bigint;
begin
 if not gm20_private.wire_id("requestId") or not gm20_private.wire_id(intent_id) or jsonb_typeof(room_id) is distinct from 'string' or gm19_private.uuid_or_null(room_id#>>'{}') is null or "round" is null or "round" not in ('1'::jsonb,'2'::jsonb) or jsonb_typeof(pool_version) is distinct from 'number' or jsonb_typeof(expected_version) is distinct from 'number' then return gm20_private.error('INVALID_INPUT',400); end if;
 if (pool_version#>>'{}')::numeric not between 1 and 9007199254740991 or (expected_version#>>'{}')::numeric not between 1 and 9007199254740991 or trunc((pool_version#>>'{}')::numeric)<>(pool_version#>>'{}')::numeric or trunc((expected_version#>>'{}')::numeric)<>(expected_version#>>'{}')::numeric then return gm20_private.error('INVALID_INPUT',400); end if;
 req:="requestId"#>>'{}'; intent:=intent_id#>>'{}'; request_key:=gm19_private.request_uuid(req); rid:=(room_id#>>'{}')::uuid; rn:=("round"#>>'{}')::integer; pv:=(pool_version#>>'{}')::bigint; ev:=(expected_version#>>'{}')::bigint;
 payload_key:=gm19_private.hash_payload(jsonb_build_object('requestId',req,'roomId',room_id,'round',"round",'poolVersion',pool_version,'intentId',intent_id,'expectedVersion',expected_version,'votes',votes));
 ack:=gm19_private.ack_lookup('submit_ballot',request_key,payload_key);
 if ack->>'kind'='reused' then return gm20_private.error('REQUEST_ID_REUSED',409,rid,req); end if;
 if ack->>'kind'='replay' then return ack->'response'; end if;
 -- The private cache may expire before the retention job removes its public key.
 -- Reclaim only this caller's expired attempt, under the reference lock acquired above.
 delete from public.idempotency i where i.user_id=caller and i.operation='submit_ballot'
   and i.request_id=request_key and i.expires_at<=statement_timestamp();
 select * into r from public.rooms where id=rid for update;
 select id into member_key from public.members where public.members.room_id=rid and user_id=caller and left_at is null;
 if r.id is null or member_key is null or not caller=any(r.roster_user_ids) then return gm20_private.error('NOT_MEMBER',403,rid,req); end if;
 select * into old from public.submissions where public.submissions.room_id=rid and member_id=member_key and public.submissions.round=rn;
 if old.id is null then
  if r.expires_at<=clock_timestamp() then return gm20_private.error('ROOM_EXPIRED',410,rid,req); end if;
  if ev<>r.version or pv<>r.pool_version or rn<>(select coalesce(max(rd.round),1) from public.round_dishes rd where rd.room_id=rid) then return gm20_private.error('VERSION_CONFLICT',409,rid,req); end if;
  if r.state in ('DECIDED','NO_CONSENSUS','CANCELLED','EXPIRED') then return gm20_private.error('ROOM_TERMINAL',409,rid,req); end if;
  if r.state not in ('ROUND_1','ROUND_2') then return gm20_private.error('INVALID_ROOM_STATE',409,rid,req); end if;
 end if;
 if jsonb_typeof(votes) is distinct from 'array' then return gm20_private.error('INVALID_INPUT',400,rid,req); end if;
 if jsonb_array_length(votes)>8 then return gm20_private.error('INVALID_INPUT',400,rid,req); end if;
 for item in select value from jsonb_array_elements(votes) loop
  if jsonb_typeof(item)<>'object' or not item ?& array['roundDishId','vote'] or exists(select 1 from jsonb_object_keys(item) k where k not in ('roundDishId','vote')) or jsonb_typeof(item->'roundDishId')<>'string' or gm19_private.uuid_or_null(item->>'roundDishId') is null or jsonb_typeof(item->'vote')<>'string' then return gm20_private.error('INVALID_INPUT',400,rid,req); end if;
  if not (item->>'vote'=any(case when rn=1 then array['WANT','OK','NO'] else array['KEEP','REMOVE'] end)) then return gm20_private.error('INVALID_INPUT',400,rid,req); end if;
  if not exists(select 1 from public.round_dishes rd where rd.id=(item->>'roundDishId')::uuid and rd.room_id=rid and rd.round=rn) then return gm20_private.error('INVALID_DISH',400,rid,req); end if;
 end loop;
 if (select count(*)<>count(distinct (value->>'roundDishId')::uuid) from jsonb_array_elements(votes)) then return gm20_private.error('INVALID_INPUT',400,rid,req); end if;
 if jsonb_array_length(votes)<>(select count(*) from public.round_dishes rd where rd.room_id=rid and rd.round=rn) then return gm20_private.error('INCOMPLETE_BALLOT',400,rid,req); end if;
 select coalesce(jsonb_agg(jsonb_build_object('roundDishId',(value->>'roundDishId')::uuid,'vote',value->>'vote') order by (value->>'roundDishId')::uuid),'[]') into normalized from jsonb_array_elements(votes);
 semantic:=gm19_private.hash_payload(jsonb_build_object('roomId',rid,'caller',caller,'round',rn,'poolVersion',pv,'votes',normalized));
 if old.id is not null then
  select * into wire from gm20_private.submission_wire where submission_id=old.id;
  if wire.intent_id is distinct from intent or wire.semantic_hash is distinct from semantic then return gm20_private.error('ALREADY_SUBMITTED',409,rid,req); end if;
  response_value:=jsonb_set(jsonb_set(wire.original_ack,'{requestId}',to_jsonb(req)),'{data,receipt,requestId}',to_jsonb(req));
  select id into result_key from public.results where public.results.room_id=rid;
  perform gm19_private.save_ack('submit_ballot',request_key,payload_key,rid,result_key,ev,(response_value->>'version')::bigint,response_value);
  return response_value;
 end if;
 if exists(select 1 from public.submissions where member_id=member_key and public.submissions.intent_id=gm19_private.request_uuid(intent)) then return gm20_private.error('ALREADY_SUBMITTED',409,rid,req); end if;
 if not gm19_private.allow_call('submit_ballot',60) then return gm20_private.error('RATE_LIMITED',429,rid,req); end if;
 if r.expires_at<=clock_timestamp() then return gm20_private.error('ROOM_EXPIRED',410,rid,req); end if;
 submission_key:=gen_random_uuid(); previous_version:=r.version;
 insert into public.submissions(id,room_id,member_id,round,intent_id,request_id,payload_hash,pool_version,accepted_at,version)
 values(submission_key,rid,member_key,rn,gm19_private.request_uuid(intent),request_key,semantic,pv,clock_timestamp(),1);
 insert into public.votes(id,submission_id,round_dish_id,value,version) select gen_random_uuid(),submission_key,(value->>'roundDishId')::uuid,value->>'vote',1 from jsonb_array_elements(normalized);
 result_key:=gm20_private.finalize(rid,rn);
 select * into r from public.rooms where id=rid;
 if r.version=previous_version then update public.rooms set version=version+1,updated_at=clock_timestamp() where id=rid returning * into r; end if;
 select count(*)=cardinality(r.roster_user_ids) into all_submitted from public.submissions s join public.members m on m.id=s.member_id where s.room_id=rid and s.round=rn and m.user_id=any(r.roster_user_ids);
 select jsonb_build_object('round',rn,'intentId',intent,'requestId',req,'submittedAt',accepted_at,'voteCount',jsonb_array_length(normalized)) into receipt from public.submissions where id=submission_key;
 response_value:=jsonb_build_object('ok',true,'requestId',req,'roomId',rid,'version',r.version,'state',r.state,'data',jsonb_build_object('accepted',true,'round',rn,'allMembersSubmitted',all_submitted,'roomVersion',r.version,'receipt',receipt));
 insert into gm20_private.submission_wire values(submission_key,intent,req,semantic,response_value);
 perform gm19_private.save_ack('submit_ballot',request_key,payload_key,rid,result_key,ev,r.version,response_value);
 return response_value;
exception when sqlstate 'PT401' then raise; when others then
 -- This block is a subtransaction: all business mutations roll back before ACK failure.
 return gm20_private.error('UNKNOWN_ERROR',503,rid,req);
end $$;

-- TABLE: dish_v3_private.acks
CREATE TABLE dish_v3_private.acks (
    user_id uuid NOT NULL,
    request_id text NOT NULL,
    payload_hash text NOT NULL,
    response jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

ALTER TABLE ONLY dish_v3_private.acks FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v3_private.ballots
CREATE TABLE dish_v3_private.ballots (
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    round integer NOT NULL,
    votes jsonb NOT NULL,
    entered_waiting boolean DEFAULT false NOT NULL,
    CONSTRAINT ballots_round_check CHECK ((round = ANY (ARRAY[1, 2])))
);

ALTER TABLE ONLY dish_v3_private.ballots FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v3_private.runtime
CREATE TABLE dish_v3_private.runtime (
    singleton boolean NOT NULL,
    last_tick timestamp with time zone NOT NULL,
    last_cleanup timestamp with time zone,
    CONSTRAINT runtime_singleton_check CHECK (singleton)
);

ALTER TABLE ONLY dish_v3_private.runtime FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v3_private.sessions
CREATE TABLE dish_v3_private.sessions (
    room_id uuid NOT NULL,
    dish_count integer NOT NULL,
    catalogue_id text NOT NULL,
    catalogue_sha text NOT NULL,
    pool jsonb NOT NULL,
    pool2 jsonb,
    round integer DEFAULT 1 NOT NULL,
    waiting_started_at timestamp with time zone,
    result jsonb,
    seed text NOT NULL,
    selection jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT sessions_dish_count_check CHECK (((dish_count >= 10) AND (dish_count <= 20))),
    CONSTRAINT sessions_round_check CHECK ((round = ANY (ARRAY[1, 2]))),
    CONSTRAINT sessions_seed_check CHECK ((seed ~ '^[a-f0-9]{8}$'::text))
);

ALTER TABLE ONLY dish_v3_private.sessions FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.ballot_pace
CREATE TABLE dish_v4_private.ballot_pace (
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    round integer NOT NULL,
    pace jsonb NOT NULL,
    CONSTRAINT ballot_pace_pace_check CHECK ((jsonb_typeof(pace) = 'object'::text)),
    CONSTRAINT ballot_pace_round_check CHECK ((round = 1))
);

ALTER TABLE ONLY dish_v4_private.ballot_pace FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.ballots
CREATE TABLE dish_v4_private.ballots (
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    round integer NOT NULL,
    votes jsonb NOT NULL,
    accepted_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    entered_waiting_at timestamp with time zone,
    CONSTRAINT ballots_check CHECK ((isfinite(accepted_at) AND isfinite(entered_waiting_at))),
    CONSTRAINT ballots_round_check CHECK ((round = ANY (ARRAY[1, 2]))),
    CONSTRAINT ballots_votes_check CHECK ((jsonb_typeof(votes) = 'object'::text))
);

ALTER TABLE ONLY dish_v4_private.ballots FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.default_preferences
CREATE TABLE dish_v4_private.default_preferences (
    user_id uuid NOT NULL,
    preferences jsonb NOT NULL,
    revision bigint NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT default_preferences_preferences_check CHECK ((jsonb_typeof(preferences) = 'object'::text)),
    CONSTRAINT default_preferences_revision_check CHECK ((revision >= 1)),
    CONSTRAINT default_preferences_updated_at_check CHECK (isfinite(updated_at))
);

ALTER TABLE ONLY dish_v4_private.default_preferences FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.history
CREATE TABLE dish_v4_private.history (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    result_id uuid NOT NULL,
    scope text NOT NULL,
    owner_user_id uuid,
    member_user_ids uuid[] NOT NULL,
    projection jsonb NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consent_snapshot jsonb NOT NULL,
    CONSTRAINT history_check CHECK ((((scope = 'personal'::text) AND (owner_user_id IS NOT NULL) AND (cardinality(member_user_ids) = 1)) OR ((scope = 'group'::text) AND (owner_user_id IS NULL) AND ((cardinality(member_user_ids) >= 2) AND (cardinality(member_user_ids) <= 20))))),
    CONSTRAINT history_check1 CHECK ((isfinite(created_at) AND isfinite(expires_at) AND (expires_at > created_at))),
    CONSTRAINT history_projection_check CHECK ((jsonb_typeof(projection) = 'object'::text)),
    CONSTRAINT history_scope_check CHECK ((scope = ANY (ARRAY['personal'::text, 'group'::text])))
);

ALTER TABLE ONLY dish_v4_private.history FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.request_acks
CREATE TABLE dish_v4_private.request_acks (
    user_id uuid NOT NULL,
    request_id text NOT NULL,
    payload_hash text NOT NULL,
    response jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT request_acks_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT request_acks_payload_hash_check CHECK ((payload_hash ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT request_acks_response_check CHECK ((jsonb_typeof(response) = 'object'::text))
);

ALTER TABLE ONLY dish_v4_private.request_acks FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.results
CREATE TABLE dish_v4_private.results (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    winner_dish_id uuid,
    reason_code text NOT NULL,
    match_tier text NOT NULL,
    terminal_round integer NOT NULL,
    score_version text,
    ranking_version text,
    top_dishes jsonb NOT NULL,
    projection jsonb NOT NULL,
    finalized_at timestamp with time zone NOT NULL,
    CONSTRAINT results_check CHECK ((((reason_code = ANY (ARRAY['EMPTY_INTERSECTION'::text, 'ALL_REMOVED'::text])) AND (winner_dish_id IS NULL) AND (jsonb_array_length(top_dishes) = 0) AND (score_version IS NULL) AND (ranking_version IS NULL)) OR ((reason_code = ANY (ARRAY['UNANIMOUS_WANT'::text, 'ACCEPTABLE_FINAL'::text])) AND (winner_dish_id IS NOT NULL) AND ((jsonb_array_length(top_dishes) >= 1) AND (jsonb_array_length(top_dishes) <= 3)) AND (score_version = 'want2-ok1-round1-v1'::text) AND (ranking_version = 'score-desc-dense-rank-v1'::text)))),
    CONSTRAINT results_finalized_at_check CHECK (isfinite(finalized_at)),
    CONSTRAINT results_match_tier_check CHECK ((match_tier = ANY (ARRAY['PERFECT'::text, 'CONSENSUS'::text, 'COMPROMISE'::text, 'NO_CONSENSUS'::text]))),
    CONSTRAINT results_projection_check CHECK ((jsonb_typeof(projection) = 'object'::text)),
    CONSTRAINT results_reason_code_check CHECK ((reason_code = ANY (ARRAY['UNANIMOUS_WANT'::text, 'ACCEPTABLE_FINAL'::text, 'EMPTY_INTERSECTION'::text, 'ALL_REMOVED'::text]))),
    CONSTRAINT results_terminal_round_check CHECK ((terminal_round = ANY (ARRAY[1, 2]))),
    CONSTRAINT results_top_dishes_check CHECK (((jsonb_typeof(top_dishes) = 'array'::text) AND (jsonb_array_length(top_dishes) <= 3)))
);

ALTER TABLE ONLY dish_v4_private.results FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.room_preferences
CREATE TABLE dish_v4_private.room_preferences (
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    preferences jsonb NOT NULL,
    revision bigint NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT room_preferences_preferences_check CHECK ((jsonb_typeof(preferences) = 'object'::text)),
    CONSTRAINT room_preferences_revision_check CHECK ((revision >= 1)),
    CONSTRAINT room_preferences_updated_at_check CHECK (isfinite(updated_at))
);

ALTER TABLE ONLY dish_v4_private.room_preferences FORCE ROW LEVEL SECURITY;

-- TABLE: dish_v4_private.runtime
CREATE TABLE dish_v4_private.runtime (
    singleton boolean NOT NULL,
    last_tick timestamp with time zone NOT NULL,
    CONSTRAINT runtime_last_tick_check CHECK (isfinite(last_tick)),
    CONSTRAINT runtime_singleton_check CHECK (singleton)
);

ALTER TABLE ONLY dish_v4_private.runtime FORCE ROW LEVEL SECURITY;

-- TABLE: public.round_dishes
CREATE TABLE public.round_dishes (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    round bigint NOT NULL,
    choice_id uuid NOT NULL,
    dish_id uuid NOT NULL,
    variant text,
    offering_id uuid NOT NULL,
    venue_id uuid NOT NULL,
    ordinal bigint NOT NULL,
    dataset_version text NOT NULL,
    schedule_id uuid NOT NULL,
    schedule_version bigint NOT NULL,
    effective_profile jsonb,
    price jsonb NOT NULL,
    pool_version bigint NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT round_dishes_dataset_version_shape CHECK (((dataset_version IS NULL) OR gm06_private.json_matches(to_jsonb(dataset_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT round_dishes_effective_profile_check CHECK (gm06_private.flavor_valid((effective_profile -> 'flavor'::text))),
    CONSTRAINT round_dishes_effective_profile_shape CHECK (((effective_profile IS NULL) OR gm06_private.json_matches(effective_profile, '{"type": "object", "required": [], "properties": {"flavor": {"anyOf": [{"type": "object", "required": ["spicy", "salty", "sweet", "sour"], "properties": {"sour": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "salty": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "spicy": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "sweet": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}}, "additionalProperties": false}, {"type": "null"}]}, "origin": {"anyOf": [{"enum": ["north", "central", "south", "unknown", "not_applicable"], "type": "string"}, {"type": "null"}]}, "mealSlots": {"type": "array", "items": {"enum": ["breakfast", "lunch", "dinner", "snack"], "type": "string"}, "uniqueItems": true}, "timeHints": {"type": "array", "items": {"enum": ["late_night"], "type": "string"}, "uniqueItems": true}, "cuisineIds": {"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}, "categoryIds": {"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}, "temperature": {"anyOf": [{"enum": ["hot", "warm", "cold", "ambient", "unknown"], "type": "string"}, {"type": "null"}]}}, "minProperties": 1, "additionalProperties": false}'::jsonb))),
    CONSTRAINT round_dishes_ordinal_shape CHECK (((ordinal IS NULL) OR gm06_private.json_matches(to_jsonb(ordinal), '{"type": "integer", "maximum": 7, "minimum": 0}'::jsonb))),
    CONSTRAINT round_dishes_pool_version_shape CHECK (((pool_version IS NULL) OR gm06_private.json_matches(to_jsonb(pool_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT round_dishes_price_check CHECK ((((price -> 'priceMin'::text) = 'null'::jsonb) OR ((price -> 'priceMax'::text) = 'null'::jsonb) OR (((price ->> 'priceMin'::text))::numeric <= ((price ->> 'priceMax'::text))::numeric))),
    CONSTRAINT round_dishes_price_check1 CHECK (((((price -> 'priceMin'::text) = 'null'::jsonb) AND ((price -> 'priceMax'::text) = 'null'::jsonb)) OR (((price ->> 'unit'::text) IS NOT NULL) AND ((price ->> 'currency'::text) IS NOT NULL) AND ((price ->> 'sourceRef'::text) IS NOT NULL)))),
    CONSTRAINT round_dishes_price_shape CHECK (((price IS NULL) OR gm06_private.json_matches(price, '{"type": "object", "required": ["priceMin", "priceMax", "unit", "currency", "servingSize", "sourceRef"], "properties": {"unit": {"anyOf": [{"enum": ["portion", "item", "person", "group", "kg", "menu_item_unspecified"], "type": "string"}, {"type": "null"}]}, "currency": {"anyOf": [{"enum": ["VND", "USD", "THB", "KRW", "JPY", "CNY", "EUR", "other"], "type": "string"}, {"type": "null"}]}, "priceMax": {"anyOf": [{"type": "number", "minimum": 0}, {"type": "null"}]}, "priceMin": {"anyOf": [{"type": "number", "minimum": 0}, {"type": "null"}]}, "sourceRef": {"anyOf": [{"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, {"type": "null"}]}, "servingSize": {"anyOf": [{"type": "string", "pattern": "\\S", "minLength": 1}, {"type": "null"}]}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT round_dishes_round_shape CHECK (((round IS NULL) OR gm06_private.json_matches(to_jsonb(round), '{"type": "integer", "maximum": 2, "minimum": 1}'::jsonb))),
    CONSTRAINT round_dishes_schedule_version_shape CHECK (((schedule_version IS NULL) OR gm06_private.json_matches(to_jsonb(schedule_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT round_dishes_variant_shape CHECK (((variant IS NULL) OR gm06_private.json_matches(to_jsonb(variant), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT round_dishes_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.round_dishes FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE round_dishes
COMMENT ON TABLE public.round_dishes IS 'core.roundDishes GM-06.1 / GM-04.2; member locked pool via snapshot';

-- TABLE: public.submissions
CREATE TABLE public.submissions (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    member_id uuid NOT NULL,
    round bigint NOT NULL,
    intent_id uuid NOT NULL,
    request_id uuid NOT NULL,
    payload_hash text NOT NULL,
    pool_version bigint NOT NULL,
    accepted_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT submissions_accepted_at_check CHECK (isfinite(accepted_at)),
    CONSTRAINT submissions_payload_hash_shape CHECK (((payload_hash IS NULL) OR gm06_private.json_matches(to_jsonb(payload_hash), '{"type": "string", "pattern": "^[0-9a-f]{64}$"}'::jsonb))),
    CONSTRAINT submissions_pool_version_shape CHECK (((pool_version IS NULL) OR gm06_private.json_matches(to_jsonb(pool_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT submissions_round_shape CHECK (((round IS NULL) OR gm06_private.json_matches(to_jsonb(round), '{"type": "integer", "maximum": 2, "minimum": 1}'::jsonb))),
    CONSTRAINT submissions_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.submissions FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE submissions
COMMENT ON TABLE public.submissions IS 'core.submissions GM-06.1 / GM-04.2; self/trusted finalize only; host no raw ballot';

-- TABLE: public.votes
CREATE TABLE public.votes (
    id uuid NOT NULL,
    submission_id uuid NOT NULL,
    round_dish_id uuid NOT NULL,
    value text NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT votes_value_shape CHECK (((value IS NULL) OR gm06_private.json_matches(to_jsonb(value), '{"enum": ["WANT", "OK", "NO", "KEEP", "REMOVE"], "type": "string"}'::jsonb))),
    CONSTRAINT votes_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.votes FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE votes
COMMENT ON TABLE public.votes IS 'core.votes GM-06.1 / GM-04.2; self/trusted finalize only';

-- CONSTRAINT: dish_v3_private.acks acks_pkey
ALTER TABLE ONLY dish_v3_private.acks
    ADD CONSTRAINT acks_pkey PRIMARY KEY (user_id, request_id);

-- CONSTRAINT: dish_v3_private.ballots ballots_pkey
ALTER TABLE ONLY dish_v3_private.ballots
    ADD CONSTRAINT ballots_pkey PRIMARY KEY (room_id, user_id, round);

-- CONSTRAINT: dish_v3_private.runtime runtime_pkey
ALTER TABLE ONLY dish_v3_private.runtime
    ADD CONSTRAINT runtime_pkey PRIMARY KEY (singleton);

-- CONSTRAINT: dish_v3_private.sessions sessions_pkey
ALTER TABLE ONLY dish_v3_private.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (room_id);

-- CONSTRAINT: dish_v4_private.ballot_pace ballot_pace_pkey
ALTER TABLE ONLY dish_v4_private.ballot_pace
    ADD CONSTRAINT ballot_pace_pkey PRIMARY KEY (room_id, user_id, round);

-- CONSTRAINT: dish_v4_private.ballots ballots_pkey
ALTER TABLE ONLY dish_v4_private.ballots
    ADD CONSTRAINT ballots_pkey PRIMARY KEY (room_id, user_id, round);

-- CONSTRAINT: dish_v4_private.default_preferences default_preferences_pkey
ALTER TABLE ONLY dish_v4_private.default_preferences
    ADD CONSTRAINT default_preferences_pkey PRIMARY KEY (user_id);

-- CONSTRAINT: dish_v4_private.history history_pkey
ALTER TABLE ONLY dish_v4_private.history
    ADD CONSTRAINT history_pkey PRIMARY KEY (id);

-- CONSTRAINT: dish_v4_private.request_acks request_acks_pkey
ALTER TABLE ONLY dish_v4_private.request_acks
    ADD CONSTRAINT request_acks_pkey PRIMARY KEY (user_id, request_id);

-- CONSTRAINT: dish_v4_private.results results_pkey
ALTER TABLE ONLY dish_v4_private.results
    ADD CONSTRAINT results_pkey PRIMARY KEY (id);

-- CONSTRAINT: dish_v4_private.results results_room_id_key
ALTER TABLE ONLY dish_v4_private.results
    ADD CONSTRAINT results_room_id_key UNIQUE (room_id);

-- CONSTRAINT: dish_v4_private.room_preferences room_preferences_pkey
ALTER TABLE ONLY dish_v4_private.room_preferences
    ADD CONSTRAINT room_preferences_pkey PRIMARY KEY (room_id, user_id);

-- CONSTRAINT: dish_v4_private.runtime runtime_pkey
ALTER TABLE ONLY dish_v4_private.runtime
    ADD CONSTRAINT runtime_pkey PRIMARY KEY (singleton);

-- CONSTRAINT: dish_v4_private.sessions sessions_pkey
ALTER TABLE ONLY dish_v4_private.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (room_id);

-- CONSTRAINT: public.round_dishes round_dishes_pkey
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.round_dishes round_dishes_unique_1
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_unique_1 UNIQUE NULLS NOT DISTINCT (room_id, round, choice_id);

-- CONSTRAINT: public.round_dishes round_dishes_unique_2
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_unique_2 UNIQUE NULLS NOT DISTINCT (room_id, round, dish_id, variant);

-- CONSTRAINT: public.round_dishes round_dishes_unique_3
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_unique_3 UNIQUE NULLS NOT DISTINCT (room_id, round, ordinal);

-- CONSTRAINT: public.submissions submissions_pkey
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.submissions submissions_unique_1
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_unique_1 UNIQUE NULLS NOT DISTINCT (room_id, round, member_id);

-- CONSTRAINT: public.submissions submissions_unique_2
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_unique_2 UNIQUE NULLS NOT DISTINCT (member_id, intent_id);

-- CONSTRAINT: public.votes votes_pkey
ALTER TABLE ONLY public.votes
    ADD CONSTRAINT votes_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.votes votes_unique_1
ALTER TABLE ONLY public.votes
    ADD CONSTRAINT votes_unique_1 UNIQUE NULLS NOT DISTINCT (submission_id, round_dish_id);

-- INDEX: dish_v4_private.dish_v4_history_members
CREATE INDEX dish_v4_history_members ON dish_v4_private.history USING gin (member_user_ids);

-- INDEX: dish_v4_private.dish_v4_history_owner
CREATE INDEX dish_v4_history_owner ON dish_v4_private.history USING btree (owner_user_id, created_at DESC);

-- INDEX: public.round_dishes_dish_id_idx
CREATE INDEX round_dishes_dish_id_idx ON public.round_dishes USING btree (dish_id);

-- INDEX: public.round_dishes_offering_id_idx
CREATE INDEX round_dishes_offering_id_idx ON public.round_dishes USING btree (offering_id);

-- INDEX: public.round_dishes_room_id_idx
CREATE INDEX round_dishes_room_id_idx ON public.round_dishes USING btree (room_id);

-- INDEX: public.round_dishes_schedule_id_idx
CREATE INDEX round_dishes_schedule_id_idx ON public.round_dishes USING btree (schedule_id);

-- INDEX: public.round_dishes_venue_id_idx
CREATE INDEX round_dishes_venue_id_idx ON public.round_dishes USING btree (venue_id);

-- INDEX: public.submissions_member_id_idx
CREATE INDEX submissions_member_id_idx ON public.submissions USING btree (member_id);

-- INDEX: public.submissions_room_id_idx
CREATE INDEX submissions_room_id_idx ON public.submissions USING btree (room_id);

-- INDEX: public.votes_round_dish_id_idx
CREATE INDEX votes_round_dish_id_idx ON public.votes USING btree (round_dish_id);

-- INDEX: public.votes_submission_id_idx
CREATE INDEX votes_submission_id_idx ON public.votes USING btree (submission_id);

-- TRIGGER: public.members dish_v3_members_guard
CREATE TRIGGER dish_v3_members_guard BEFORE INSERT OR DELETE OR UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION dish_v3_private.writer_guard();

-- TRIGGER: public.rooms dish_v3_rooms_guard
CREATE TRIGGER dish_v3_rooms_guard BEFORE INSERT OR DELETE OR UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION dish_v3_private.writer_guard();

-- TRIGGER: public.members dish_v4_member_history_default
CREATE TRIGGER dish_v4_member_history_default BEFORE INSERT OR UPDATE OF user_id, left_at, history_consent ON public.members FOR EACH ROW EXECUTE FUNCTION dish_v4_private.member_history_default();

-- TRIGGER: public.members dish_v4_members_guard
CREATE TRIGGER dish_v4_members_guard BEFORE INSERT OR DELETE OR UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION dish_v4_private.writer_guard();

-- TRIGGER: public.rooms dish_v4_pin_history_consent_scopes
CREATE TRIGGER dish_v4_pin_history_consent_scopes AFTER UPDATE OF state ON public.rooms FOR EACH ROW EXECUTE FUNCTION dish_v4_private.pin_history_consent_scopes();

-- TRIGGER: public.rooms dish_v4_rooms_guard
CREATE TRIGGER dish_v4_rooms_guard BEFORE INSERT OR DELETE OR UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION dish_v4_private.writer_guard();

-- TRIGGER: public.round_dishes gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.round_dishes FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.round_dishes gm06_round_dishes_nested_fk
CREATE CONSTRAINT TRIGGER gm06_round_dishes_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.round_dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"round_dishes","path":["effective_profile","cuisineIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"round_dishes","path":["effective_profile","categoryIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"round_dishes","path":["price","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.round_dishes round_dishes_relation_guard
CREATE CONSTRAINT TRIGGER round_dishes_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.round_dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.round_dishes round_dishes_version_guard
CREATE TRIGGER round_dishes_version_guard BEFORE UPDATE ON public.round_dishes FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.submissions submissions_relation_guard
CREATE CONSTRAINT TRIGGER submissions_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.submissions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.submissions submissions_version_guard
CREATE TRIGGER submissions_version_guard BEFORE UPDATE ON public.submissions FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.votes votes_relation_guard
CREATE CONSTRAINT TRIGGER votes_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.votes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.votes votes_version_guard
CREATE TRIGGER votes_version_guard BEFORE UPDATE ON public.votes FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: dish_v3_private.acks acks_user_id_fkey
ALTER TABLE ONLY dish_v3_private.acks
    ADD CONSTRAINT acks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

-- FK CONSTRAINT: dish_v3_private.ballots ballots_room_id_fkey
ALTER TABLE ONLY dish_v3_private.ballots
    ADD CONSTRAINT ballots_room_id_fkey FOREIGN KEY (room_id) REFERENCES dish_v3_private.sessions(room_id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v3_private.ballots ballots_user_id_fkey
ALTER TABLE ONLY dish_v3_private.ballots
    ADD CONSTRAINT ballots_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

-- FK CONSTRAINT: dish_v3_private.sessions sessions_catalogue_id_fkey
ALTER TABLE ONLY dish_v3_private.sessions
    ADD CONSTRAINT sessions_catalogue_id_fkey FOREIGN KEY (catalogue_id) REFERENCES dish_v3_private.catalogues(id);

-- FK CONSTRAINT: dish_v3_private.sessions sessions_room_id_fkey
ALTER TABLE ONLY dish_v3_private.sessions
    ADD CONSTRAINT sessions_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.ballot_pace ballot_pace_room_id_user_id_round_fkey
ALTER TABLE ONLY dish_v4_private.ballot_pace
    ADD CONSTRAINT ballot_pace_room_id_user_id_round_fkey FOREIGN KEY (room_id, user_id, round) REFERENCES dish_v4_private.ballots(room_id, user_id, round) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.ballots ballots_room_id_fkey
ALTER TABLE ONLY dish_v4_private.ballots
    ADD CONSTRAINT ballots_room_id_fkey FOREIGN KEY (room_id) REFERENCES dish_v4_private.sessions(room_id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.ballots ballots_user_id_fkey
ALTER TABLE ONLY dish_v4_private.ballots
    ADD CONSTRAINT ballots_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

-- FK CONSTRAINT: dish_v4_private.default_preferences default_preferences_user_id_fkey
ALTER TABLE ONLY dish_v4_private.default_preferences
    ADD CONSTRAINT default_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.sessions dish_v4_result_fk
ALTER TABLE ONLY dish_v4_private.sessions
    ADD CONSTRAINT dish_v4_result_fk FOREIGN KEY (result_id) REFERENCES dish_v4_private.results(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: dish_v4_private.history history_owner_user_id_fkey
ALTER TABLE ONLY dish_v4_private.history
    ADD CONSTRAINT history_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id);

-- FK CONSTRAINT: dish_v4_private.history history_result_id_fkey
ALTER TABLE ONLY dish_v4_private.history
    ADD CONSTRAINT history_result_id_fkey FOREIGN KEY (result_id) REFERENCES dish_v4_private.results(id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.request_acks request_acks_user_id_fkey
ALTER TABLE ONLY dish_v4_private.request_acks
    ADD CONSTRAINT request_acks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

-- FK CONSTRAINT: dish_v4_private.room_preferences room_preferences_room_id_fkey
ALTER TABLE ONLY dish_v4_private.room_preferences
    ADD CONSTRAINT room_preferences_room_id_fkey FOREIGN KEY (room_id) REFERENCES dish_v4_private.sessions(room_id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.room_preferences room_preferences_user_id_fkey
ALTER TABLE ONLY dish_v4_private.room_preferences
    ADD CONSTRAINT room_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: dish_v4_private.sessions sessions_catalogue_id_fkey
ALTER TABLE ONLY dish_v4_private.sessions
    ADD CONSTRAINT sessions_catalogue_id_fkey FOREIGN KEY (catalogue_id) REFERENCES dish_v3_private.catalogues(id);

-- FK CONSTRAINT: dish_v4_private.sessions sessions_room_id_fkey
ALTER TABLE ONLY dish_v4_private.sessions
    ADD CONSTRAINT sessions_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm19_private.pool_snapshots pool_snapshots_round_dish_id_fkey
ALTER TABLE ONLY gm19_private.pool_snapshots
    ADD CONSTRAINT pool_snapshots_round_dish_id_fkey FOREIGN KEY (round_dish_id) REFERENCES public.round_dishes(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.round_dishes round_dishes_dish_id_fk
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_dish_id_fk FOREIGN KEY (dish_id) REFERENCES public.dishes(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.round_dishes round_dishes_offering_id_fk
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_offering_id_fk FOREIGN KEY (offering_id) REFERENCES public.venue_dishes(offering_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.round_dishes round_dishes_room_id_fk
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.round_dishes round_dishes_schedule_id_fk
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_schedule_id_fk FOREIGN KEY (schedule_id) REFERENCES public.schedule_groups(schedule_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.round_dishes round_dishes_venue_id_fk
ALTER TABLE ONLY public.round_dishes
    ADD CONSTRAINT round_dishes_venue_id_fk FOREIGN KEY (venue_id) REFERENCES public.venues(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.submissions submissions_member_id_fk
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_member_id_fk FOREIGN KEY (member_id) REFERENCES public.members(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.submissions submissions_member_id_room_id_fkey
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_member_id_room_id_fkey FOREIGN KEY (member_id, room_id) REFERENCES public.members(id, room_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.submissions submissions_room_id_fk
ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.votes votes_round_dish_id_fk
ALTER TABLE ONLY public.votes
    ADD CONSTRAINT votes_round_dish_id_fk FOREIGN KEY (round_dish_id) REFERENCES public.round_dishes(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.votes votes_submission_id_fk
ALTER TABLE ONLY public.votes
    ADD CONSTRAINT votes_submission_id_fk FOREIGN KEY (submission_id) REFERENCES public.submissions(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: dish_v3_private.acks
ALTER TABLE dish_v3_private.acks ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v3_private.ballots
ALTER TABLE dish_v3_private.ballots ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v3_private.runtime
ALTER TABLE dish_v3_private.runtime ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v3_private.sessions
ALTER TABLE dish_v3_private.sessions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.ballot_pace
ALTER TABLE dish_v4_private.ballot_pace ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.ballots
ALTER TABLE dish_v4_private.ballots ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.default_preferences
ALTER TABLE dish_v4_private.default_preferences ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.history
ALTER TABLE dish_v4_private.history ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.request_acks
ALTER TABLE dish_v4_private.request_acks ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.results
ALTER TABLE dish_v4_private.results ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.room_preferences
ALTER TABLE dish_v4_private.room_preferences ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.runtime
ALTER TABLE dish_v4_private.runtime ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: dish_v4_private.sessions
ALTER TABLE dish_v4_private.sessions ENABLE ROW LEVEL SECURITY;

-- POLICY: public.round_dishes gm17_pool_member
CREATE POLICY gm17_pool_member ON public.round_dishes FOR SELECT TO authenticated USING (gm17_private.is_member(room_id));

-- POLICY: public.submissions gm17_submission_self
CREATE POLICY gm17_submission_self ON public.submissions FOR SELECT TO authenticated USING (gm17_private.owns_submission(id));

-- POLICY: public.votes gm17_votes_self
CREATE POLICY gm17_votes_self ON public.votes FOR SELECT TO authenticated USING (gm17_private.owns_submission(submission_id));

-- ROW SECURITY: public.round_dishes
ALTER TABLE public.round_dishes ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.submissions
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.votes
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function dish_v3_private.cap(n integer) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.cap(n integer) to public;
revoke all on function dish_v3_private.fail(code text, details jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.fail(code text, details jsonb) to public;
revoke all on function dish_v3_private.finish(room_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.finish(room_key uuid) to public;
revoke all on function dish_v3_private.reconcile(room_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.reconcile(room_key uuid) to public;
revoke all on function dish_v3_private.tick() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.tick() to public;
revoke all on function dish_v3_private.view(room_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.view(room_key uuid) to public;
revoke all on function dish_v3_private.writer_guard() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.writer_guard() to public;
revoke all on function dish_v4_private.account_history_consent(user_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.admit_member(room_key uuid, caller uuid, display_name text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.admit_member_lobby_only(room_key uuid, caller uuid, display_name text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.sessions from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.current_pool(s dish_v4_private.sessions) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.dense_podium(candidates jsonb, round1_pool jsonb, room_key uuid, winner_id uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.dispatch(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.empty_preferences() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.fail(code text, details jsonb, status integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.finish(room_key uuid, source text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.finish_baseline_0111(room_key uuid, source text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.has_locked_history_consent(room_key uuid, user_key uuid, scope_value text, locked_at_value timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.member_history_default() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.normalize_votes(votes jsonb, pool jsonb, round_value integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.pace_ms(room_key uuid, dish text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.pick_winner(room_key uuid, choice_ids jsonb, seed text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.pin_history_consent_scopes() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.revoke_history() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.save_history(room_key uuid, result_key uuid, projection_value jsonb, roster_value uuid[], consents jsonb, finish_time timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.tick() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.tick_baseline_0111() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.valid_preferences(value jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.view(room_key uuid, caller uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.writer_guard() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.dish_session(command text, payload jsonb) to authenticated;
revoke all on function public.dish_session_baseline_0111(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_gm42(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_gm44(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_gm46(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_pace(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_ready(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_before_rejoin(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.dish_session_unversioned_legacy(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.start_round("requestId" text, room_id text, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.start_round("requestId" text, room_id text, expected_version bigint) to authenticated;
revoke all on function public.submit_ballot("requestId" jsonb, room_id jsonb, round jsonb, pool_version jsonb, intent_id jsonb, expected_version jsonb, votes jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.submit_ballot("requestId" jsonb, room_id jsonb, round jsonb, pool_version jsonb, intent_id jsonb, expected_version jsonb, votes jsonb) to authenticated;
revoke all on table dish_v3_private.acks from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v3_private.ballots from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v3_private.runtime from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v3_private.sessions from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.ballot_pace from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.ballots from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.default_preferences from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.history from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.request_acks from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.results from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.room_preferences from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table dish_v4_private.runtime from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.round_dishes from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.round_dishes to service_role;
grant select (choice_id) on table public.round_dishes to authenticated;
grant select (dataset_version) on table public.round_dishes to authenticated;
grant select (dish_id) on table public.round_dishes to authenticated;
grant select (effective_profile) on table public.round_dishes to authenticated;
grant select (id) on table public.round_dishes to authenticated;
grant select (offering_id) on table public.round_dishes to authenticated;
grant select (ordinal) on table public.round_dishes to authenticated;
grant select (pool_version) on table public.round_dishes to authenticated;
grant select (price) on table public.round_dishes to authenticated;
grant select (room_id) on table public.round_dishes to authenticated;
grant select (round) on table public.round_dishes to authenticated;
grant select (schedule_id) on table public.round_dishes to authenticated;
grant select (schedule_version) on table public.round_dishes to authenticated;
grant select (variant) on table public.round_dishes to authenticated;
grant select (venue_id) on table public.round_dishes to authenticated;
grant select (version) on table public.round_dishes to authenticated;
revoke all on table public.submissions from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.submissions to service_role;
grant select (accepted_at) on table public.submissions to authenticated;
grant select (id) on table public.submissions to authenticated;
grant select (member_id) on table public.submissions to authenticated;
grant select (pool_version) on table public.submissions to authenticated;
grant select (request_id) on table public.submissions to authenticated;
grant select (room_id) on table public.submissions to authenticated;
grant select (round) on table public.submissions to authenticated;
grant select (version) on table public.submissions to authenticated;
revoke all on table public.votes from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.votes to service_role;
grant select (id) on table public.votes to authenticated;
grant select (round_dish_id) on table public.votes to authenticated;
grant select (submission_id) on table public.votes to authenticated;
grant select (value) on table public.votes to authenticated;
grant select (version) on table public.votes to authenticated;

commit;
