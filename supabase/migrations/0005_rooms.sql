-- 0005_rooms: Phòng: tạo, vào, thiết lập, thành viên, sẵn sàng, vào lại và phòng đang mở.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0019_room_lifecycle, 0022_social, 0023_finalize, 0024_history_integration, 0027_dish_session_v4, 0037_gm22_invitation_admission, 0042_remove_room_member.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm19_private.ack_lookup(text, uuid, text)
CREATE FUNCTION gm19_private.ack_lookup(operation_name text, request_key uuid, payload_key text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private'
    AS $$
declare old gm19_private.acks%rowtype;
begin
  -- GM-06 reference lock precedes every room lock and serializes ACK lookup
  -- with its mutation, including concurrent retries of the same request.
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  delete from gm19_private.acks where expires_at <= statement_timestamp();
  select * into old from gm19_private.acks
    where user_id = auth.uid() and operation = operation_name and request_id = request_key;
  if not found then return jsonb_build_object('kind', 'missing'); end if;
  if old.payload_hash <> payload_key then return jsonb_build_object('kind', 'reused'); end if;
  return jsonb_build_object('kind', 'replay', 'response', old.response);
end $$;

-- FUNCTION: gm19_private.allow_call(text, integer)
CREATE FUNCTION gm19_private.allow_call(operation_name text, limit_value integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private'
    AS $$
declare caller uuid := auth.uid(); now_at timestamptz := statement_timestamp(); used integer;
begin
  if caller is null then return false; end if;
  delete from gm19_private.rate_windows where expires_at <= now_at;
  insert into gm19_private.rate_windows as w(user_id, operation, started_at, hits, expires_at)
    values (caller, operation_name, now_at, 1, now_at + interval '1 minute')
  on conflict (user_id, operation) do update
    set hits = w.hits + 1
  returning hits into used;
  return used <= limit_value;
end $$;

-- FUNCTION: gm19_private.apply_lobby_pool(uuid, jsonb)
CREATE FUNCTION gm19_private.apply_lobby_pool(room_key uuid, data jsonb) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; stored jsonb; fresh jsonb;
begin
  select * into r from public.rooms where id=room_key for update;
  if r.state<>'LOBBY' then return false; end if;
  select coalesce(jsonb_agg(ps.projection-'roundDishId'-'choiceId' order by rd.ordinal),'[]'::jsonb) into stored
    from public.round_dishes rd join gm19_private.pool_snapshots ps on ps.round_dish_id=rd.id where rd.room_id=room_key and rd.round=1;
  select coalesce(jsonb_agg(value-'roundDishId'-'choiceId' order by ord),'[]'::jsonb) into fresh
    from jsonb_array_elements(data->'pool') with ordinality x(value,ord);
  if stored=fresh and data->>'datasetVersion'=r.dataset_version then return false; end if;
  perform gm19_private.persist_pool(room_key,data->'pool',r.pool_version+1,data->>'datasetVersion');
  update public.rooms set pool_version=pool_version+1,pool_seed=data->>'poolSeed',dataset_version=data->>'datasetVersion',
    eligibility_version=data->>'eligibilityVersion',version=version+1,updated_at=statement_timestamp() where id=room_key;
  update public.members set ready=false,version=version+1 where room_id=room_key and left_at is null;
  return true;
end $$;

-- FUNCTION: gm19_private.code()
CREATE FUNCTION gm19_private.code() RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; value text := ''; i integer;
begin
  for i in 0..5 loop
    value := value || substr(alphabet, 1 + (get_byte(extensions.digest(gen_random_uuid()::text::bytea,'sha256'), i) % length(alphabet)), 1);
  end loop;
  return value;
end $$;

-- FUNCTION: gm19_private.context_json(text, jsonb, text, text, text, text, jsonb, boolean)
CREATE FUNCTION gm19_private.context_json(anchor text, radius jsonb, target text, mode text, meal text, hint text, budget_value jsonb, avoid boolean) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
begin
  return jsonb_build_object('anchorId',anchor,'radiusM',(radius#>>'{}')::numeric,'desiredAt',target::timestamptz,
    'serviceMode',mode,'mealSlot',meal,'timeHint',hint,'budget',budget_value,'avoidRecent',avoid);
end $$;

-- FUNCTION: gm19_private.error(text, integer, uuid, uuid)
CREATE FUNCTION gm19_private.error(code text, status integer, room uuid DEFAULT NULL::uuid, request_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private'
    AS $$
begin
  perform set_config('response.status', status::text, true);
  return jsonb_build_object(
    'ok', false,
    'messageKey', code,
    'requestId', request_id,
    'roomId', room,
    'error', jsonb_build_object('messageKey', code),
    'retryAfterSeconds', case when status=429 then 60 else null end
  );
end $$;

-- FUNCTION: gm19_private.hash_payload(jsonb)
CREATE FUNCTION gm19_private.hash_payload(payload jsonb) RETURNS text
    LANGUAGE sql IMMUTABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'extensions'
    AS $_$
  select encode(extensions.digest(convert_to(coalesce($1, 'null'::jsonb)::text, 'UTF8'), 'sha256'), 'hex')
$_$;

-- FUNCTION: gm19_private.persist_pool(uuid, jsonb, bigint, text)
CREATE FUNCTION gm19_private.persist_pool(room_key uuid, pool jsonb, pool_version_key bigint, dataset_version_key text DEFAULT '0.0.0'::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare item jsonb; normalized jsonb := '[]'::jsonb; rd uuid; choice uuid; dish uuid; venue uuid; offering uuid;
  selected_variant text; schedule uuid; schedule_version bigint; profile jsonb; price_value jsonb; found boolean;
begin
  delete from public.round_dishes where room_id = room_key;
  for item in select value from jsonb_array_elements(coalesce(pool,'[]'::jsonb)) loop
    rd := coalesce(gm19_private.uuid_or_null(item->>'roundDishId'),gen_random_uuid());
    choice := coalesce(gm19_private.uuid_or_null(item->>'choiceId'),gen_random_uuid());
    dish := gm19_private.uuid_or_null(item->>'dishId');
    venue := gm19_private.uuid_or_null(item->>'venueId');
    offering := gm19_private.uuid_or_null(coalesce(item->'offeringIds'->>0,item->>'offeringId'));
    if dish is null or venue is null or offering is null then continue; end if;
    select vd.offering_id, vd.variant, vd.schedule_id, coalesce(sg.version,1) into offering,selected_variant,schedule,schedule_version
      from public.venue_dishes vd left join public.schedule_groups sg on sg.schedule_id=vd.schedule_id
      where vd.venue_id=venue and vd.dish_id=dish
        and (vd.offering_id::text in (select jsonb_array_elements_text(coalesce(item->'offeringIds','[]'::jsonb)))
          or vd.offering_id=offering)
      order by (vd.offering_id=offering) desc, vd.offering_id limit 1;
    if schedule is null then continue; end if;
    profile := jsonb_build_object('cuisineIds',coalesce(item->'cuisineIds','[]'::jsonb),
      'categoryIds',coalesce(item->'categoryIds','[]'::jsonb),'mealSlots','[]'::jsonb,
      'timeHints','[]'::jsonb,'temperature',item->'temperature','flavor',item->'flavor','origin',item->'origin');
    price_value := coalesce(item->'price',jsonb_build_object('priceMin',item->'priceMin','priceMax',item->'priceMax',
      'unit',item->'unit','currency',item->'currency','servingSize',item->'servingSize','sourceRef',null));
    insert into public.round_dishes(id,room_id,round,choice_id,dish_id,variant,offering_id,venue_id,ordinal,
      dataset_version,schedule_id,schedule_version,effective_profile,price,pool_version,version)
    values(rd,room_key,1,choice,dish,selected_variant,offering,venue,
      coalesce((item->>'ordinal')::bigint, jsonb_array_length(normalized)),
      dataset_version_key,schedule,schedule_version,profile,price_value,pool_version_key,1)
    on conflict (room_id,round,choice_id) do nothing;
    normalized := normalized || jsonb_build_array(jsonb_set(jsonb_set(item,'{roundDishId}',to_jsonb(rd::text),true),'{choiceId}',to_jsonb(choice::text),true));
    insert into gm19_private.pool_snapshots(round_dish_id,projection)
      values(rd,jsonb_set(jsonb_set(item,'{roundDishId}',to_jsonb(rd::text),true),'{choiceId}',to_jsonb(choice::text),true));
  end loop;
  return normalized;
end $$;

-- FUNCTION: gm19_private.pool_for_room(uuid, uuid[], jsonb)
CREATE FUNCTION gm19_private.pool_for_room(room_key uuid, trusted_recent_dish_ids uuid[] DEFAULT '{}'::uuid[], trusted_context jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare r public.rooms%rowtype; recent uuid[]:='{}'; data jsonb;
begin
 select * into r from public.rooms where id=room_key;
 if found and r.state='LOBBY' then
  if exists(select 1 from public.members where room_id=room_key and user_id=auth.uid() and left_at is null) then
   perform gm21_private.prepare_consents(room_key,r.version);
  end if;
  recent:=gm21_private.recent_dishes(room_key);
 elsif found then
  recent:=gm21_private.recent_dishes(room_key);
 end if;
 -- A not-yet-created room has no group history. Caller cannot supply recents.
 data:=gm19_private.pool_without_history(room_key,recent,trusted_context);
 -- No published dataset is an empty catalogue, with the same sentinel used
 -- by GM19 create_room; never write a null dataset version into an existing room.
 return data||jsonb_build_object('datasetVersion',case when data->>'datasetVersion'~'^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$' then data->>'datasetVersion' else coalesce(r.dataset_version,'0.0.0') end);
end $_$;

-- FUNCTION: gm19_private.pool_without_history(uuid, uuid[], jsonb)
CREATE FUNCTION gm19_private.pool_without_history(room_key uuid, trusted_recent_dish_ids uuid[] DEFAULT '{}'::uuid[], trusted_context jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; p gm18_api_private.policy%rowtype; ctx jsonb; bundle jsonb;
  prefs jsonb; evaluated jsonb; seed text; reasons jsonb:='[]'::jsonb;
begin
  select * into r from public.rooms where id=room_key;
  select * into p from gm18_api_private.policy where singleton;
  ctx:=coalesce(trusted_context,jsonb_build_object('anchorId',r.anchor_id::text,'radiusM',r.radius_m,'desiredAt',r.desired_at,
    'serviceMode',r.service_mode,'mealSlot',r.meal_slot,'timeHint',r.time_hint,
    'budget',case when r.budget is null then null else to_jsonb((r.budget->>'max')::numeric) end,'avoidRecent',r.avoid_recent));
  select coalesce(jsonb_object_agg(m.user_id::text,jsonb_strip_nulls(jsonb_build_object(
    'cuisineIds',coalesce(pr.cuisine_ids,'{}'::uuid[]),'categoryIds',coalesce(pr.category_ids,'{}'::uuid[]),
    'temperature',pr.temperature,'flavor',pr.flavor))),'{}'::jsonb) into prefs
    from public.members m left join public.preferences pr on pr.room_id=m.room_id and pr.user_id=m.user_id
    where m.room_id=room_key and m.left_at is null;
  bundle:=gm18_api_private.read_snapshot();
  seed:=md5((ctx-'budget'-'avoidRecent')::text||(bundle->>'datasetVersion')||p.policy_version);
  evaluated:=gm18_private.evaluate(bundle,jsonb_build_object('context',ctx,'poolSeed',seed,
    'preferencesByParticipant',prefs,'recentDishIds',to_jsonb(trusted_recent_dish_ids)),statement_timestamp(),
    jsonb_build_object('maxRadiusM',p.max_radius_m,'maxFutureSeconds',p.max_future_seconds,'fixtureMode',false));
  if jsonb_array_length(evaluated->'pool')=0 then
    reasons:=case when evaluated->'reasonCodes' ? 'OUT_OF_COVERAGE' then '["OUT_OF_COVERAGE"]'::jsonb
      when jsonb_array_length(evaluated->'needsConfirmationOfferings')>0 then '["AVAILABILITY_UNKNOWN"]'::jsonb
      else '["NO_ELIGIBLE_FOOD"]'::jsonb end;
  end if;
  return jsonb_build_object('pool',gm18_api_private.project_pool(evaluated->'pool',bundle,(ctx->>'desiredAt')::timestamptz),
    'datasetVersion',bundle->>'datasetVersion','eligibilityVersion',evaluated->>'eligibilityVersion',
    'poolSeed',seed,'evaluatedAt',evaluated->'evaluatedAt','reasonCodes',reasons);
end $$;

-- FUNCTION: gm19_private.refresh_lobby_pool(uuid)
CREATE FUNCTION gm19_private.refresh_lobby_pool(room_key uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if exists(select 1 from public.rooms where id=room_key and policy_version='dish-decision-v4') then return false; end if;
 return gm19_private.apply_lobby_pool(room_key,gm19_private.pool_for_room(room_key));
end $$;

-- FUNCTION: gm19_private.replay_or_reused(jsonb, uuid, uuid)
CREATE FUNCTION gm19_private.replay_or_reused(ack jsonb, room uuid, request_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private'
    AS $$
begin
  if ack->>'kind' = 'reused' then return gm19_private.error('REQUEST_ID_REUSED', 409, room, request_id); end if;
  if ack->>'kind' = 'replay' then return ack->'response'; end if;
  return null;
end $$;

-- FUNCTION: gm19_private.request_uuid(text)
CREATE FUNCTION gm19_private.request_uuid(value text) RETURNS uuid
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
begin
  if value is null or length(value)<1 or length(value)>128 or value~'[[:cntrl:]]' then
    raise sqlstate '22023' using message='INVALID_INPUT';
  end if;
  if gm19_private.uuid_or_null(value) is not null then return value::uuid; end if;
  return substring(encode(extensions.digest(convert_to('GM-19.1/request/'||value,'UTF8'),'sha256'),'hex'),1,32)::uuid;
end $$;

-- FUNCTION: gm19_private.require_auth()
CREATE FUNCTION gm19_private.require_auth() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare caller uuid := auth.uid();
begin
  if caller is null or not exists(select 1 from auth.users u where u.id = caller) then
    raise sqlstate 'PT401' using message = 'AUTH_REQUIRED';
  end if;
  return caller;
end $$;

-- FUNCTION: gm19_private.room_guard(uuid, bigint, boolean)
CREATE FUNCTION gm19_private.room_guard(room uuid, expected bigint, host_only boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
  perform gm17_private.require_room(room,expected,host_only);
  return null;
exception
  when sqlstate 'PT401' then return gm19_private.error('AUTH_REQUIRED',401,room);
  when sqlstate 'PT403' then return gm19_private.error(sqlerrm,403,room);
  when sqlstate 'PT409' then return gm19_private.error(sqlerrm,409,room);
  when sqlstate 'PT410' then return gm19_private.error('ROOM_EXPIRED',410,room);
end $$;

-- FUNCTION: gm19_private.save_ack(text, uuid, text, uuid, uuid, bigint, bigint, jsonb)
CREATE FUNCTION gm19_private.save_ack(operation_name text, request_key uuid, payload_key text, room_key uuid, result_key uuid, expected_version_key bigint, server_version_key bigint, response_value jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private', 'public'
    AS $$
declare ack_id uuid:=gen_random_uuid();
begin
  -- The public row preserves the existing schema's reference/TTL contract. The
  -- private ACK holds the complete wire response used for safe replay.
  insert into public.idempotency(id,user_id,operation,request_id,payload_hash,expected_version,response,created_at,expires_at,version)
  values (ack_id,auth.uid(),operation_name,request_key,payload_key,expected_version_key,
    jsonb_build_object('roomId',room_key::text,'resultId',result_key::text,'serverVersion',server_version_key),
    statement_timestamp(),statement_timestamp()+interval '24 hours',server_version_key);
  insert into gm19_private.acks(id,idempotency_id,user_id,operation,request_id,payload_hash,response,room_id,server_version,created_at,expires_at)
  values (gen_random_uuid(),ack_id,auth.uid(),operation_name,request_key,payload_key,response_value,room_key,server_version_key,
    statement_timestamp(),statement_timestamp()+interval '24 hours');
end $$;

-- FUNCTION: gm19_private.uuid_or_null(text)
CREATE FUNCTION gm19_private.uuid_or_null(value text) RETURNS uuid
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
begin
  if value is null or value !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return null; end if;
  return value::uuid;
end $_$;


SET default_tablespace = '';

-- TABLE: public.room_invitations
CREATE TABLE public.room_invitations (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    friend_id uuid NOT NULL,
    sender_user_id uuid NOT NULL,
    recipient_user_id uuid NOT NULL,
    state text NOT NULL,
    event_id uuid NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    responded_at timestamp with time zone,
    version bigint NOT NULL,
    CONSTRAINT room_invitations_check CHECK ((expires_at > created_at)),
    CONSTRAINT room_invitations_check1 CHECK ((sender_user_id <> recipient_user_id)),
    CONSTRAINT room_invitations_check2 CHECK (((state <> ALL (ARRAY['accepted'::text, 'rejected'::text])) OR (responded_at IS NOT NULL))),
    CONSTRAINT room_invitations_check3 CHECK (((responded_at IS NULL) OR ((responded_at >= created_at) AND (responded_at < expires_at)))),
    CONSTRAINT room_invitations_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT room_invitations_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT room_invitations_responded_at_check CHECK (isfinite(responded_at)),
    CONSTRAINT room_invitations_state_shape CHECK (((state IS NULL) OR gm06_private.json_matches(to_jsonb(state), '{"enum": ["pending", "accepted", "rejected", "cancelled", "expired"], "type": "string"}'::jsonb))),
    CONSTRAINT room_invitations_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.room_invitations FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE room_invitations
COMMENT ON TABLE public.room_invitations IS 'core.roomInvitations GM-06.1 / GM-04.2; sender/recipient only; no automatic join/ready';

-- FUNCTION: gm22_private.room_projection(public.room_invitations)
CREATE FUNCTION gm22_private.room_projection(inv public.room_invitations) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select jsonb_build_object('id',inv.id::text,'roomId',inv.room_id::text,'roomCode',r.code,
    'inviterUserId',inv.sender_user_id::text,'inviterName',coalesce(sender.display_name,'Khách'),
    'inviteeUserId',inv.recipient_user_id::text,
    'status',case when inv.state='pending' and inv.expires_at<=statement_timestamp() then 'expired' else inv.state end,
    'createdAt',inv.created_at,'expiresAt',inv.expires_at)
  from public.rooms r join public.profiles sender on sender.user_id=inv.sender_user_id where r.id=inv.room_id
$$;

-- FUNCTION: public.accept_room_invite(text, text, text)
CREATE FUNCTION public.accept_room_invite("requestId" text, invitation_id text, display_name text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private', 'dish_v4_private'
    AS $$
declare
  caller uuid:=gm19_private.require_auth();
  request_key uuid;
  iid uuid;
  pair_key uuid;
  room_key uuid;
  payload jsonb;
  payload_key text;
  ack jsonb;
  probe public.room_invitations%rowtype;
  inv public.room_invitations%rowtype;
  r public.rooms%rowtype;
  m public.members%rowtype;
  name_value text;
  new_version bigint;
  wire jsonb;
  admitted jsonb;
  member_exists boolean;
  pair_exists boolean;
  room_exists boolean;
  admission_at timestamptz;
  previous_v3_writer text:=current_setting('dish_v3.writer',true);
begin
  begin request_key:=gm19_private.request_uuid("requestId"); iid:=invitation_id::uuid;
  exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('invitationId',iid,'displayName',display_name);
  payload_key:=gm19_private.hash_payload(payload);
  -- ACK replay precedes quota and mutable invite/room/pair checks.
  ack:=gm19_private.ack_lookup('accept_room_invite',request_key,payload_key);
  if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('accept_room_invite',30) then return gm19_private.error('RATE_LIMITED',429,null,request_key); end if;

  -- This unlocked read identifies the lock keys only. All authorization and
  -- mutable fields are re-read after taking pair -> room -> invitation locks.
  select * into probe from public.room_invitations i where i.id=iid;
  if not found or probe.recipient_user_id<>caller then
    return gm19_private.error('NOT_RECIPIENT',403,null,request_key);
  end if;
  pair_key:=probe.friend_id;
  room_key:=probe.room_id;
  perform 1 from public.friends f
    where f.id=pair_key
      and f.low_user_id=least(probe.sender_user_id,probe.recipient_user_id)
      and f.high_user_id=greatest(probe.sender_user_id,probe.recipient_user_id)
    for update;
  pair_exists:=found;
  select * into r from public.rooms room_row where room_row.id=room_key for update;
  room_exists:=found;
  select * into inv from public.room_invitations invitation_row where invitation_row.id=iid for update;
  if not found or inv.recipient_user_id<>caller then
    return gm19_private.error('NOT_RECIPIENT',403,room_key,request_key);
  end if;
  if inv.room_id<>room_key or inv.friend_id<>pair_key
    or inv.sender_user_id<>probe.sender_user_id or inv.recipient_user_id<>probe.recipient_user_id then
    return gm19_private.error('INVITE_CANCELLED',409,room_key,request_key);
  end if;
  if inv.state<>'pending' then return gm19_private.error('INVITE_CANCELLED',409,room_key,request_key); end if;
  if not pair_exists then return gm19_private.error('NOT_PARTNER',403,room_key,request_key); end if;
  if not room_exists then
    return gm19_private.error('ROOM_EXPIRED',410,room_key,request_key);
  end if;
  -- Use the server clock after all admission locks and the authoritative
  -- invitation/room reread. statement_timestamp() remains fixed at request
  -- start, so it can incorrectly admit a request that waited past either TTL.
  admission_at:=clock_timestamp();
  if r.expires_at<=admission_at then
    return gm19_private.error('ROOM_EXPIRED',410,room_key,request_key);
  end if;
  if inv.expires_at<=admission_at then
    return gm19_private.error('INVITE_EXPIRED',410,room_key,request_key);
  end if;
  if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,room_key,request_key); end if;
  if not exists(select 1 from public.members active_inviter
      where active_inviter.room_id=room_key and active_inviter.user_id=inv.sender_user_id
        and active_inviter.left_at is null) then
    return gm19_private.error('NOT_MEMBER',403,room_key,request_key);
  end if;
  if display_name is null or length(btrim(display_name))<1 or length(btrim(display_name))>24
    or btrim(display_name)~'[[:cntrl:]]' then
    return gm19_private.error('INVALID_INPUT',400,room_key,request_key);
  end if;

  if r.policy_version='dish-decision-v4' then
    -- GM-07.B and B-supplement share the GM-19/20 admission helper. An active
    -- member is a no-op; a new member snapshots account defaults without
    -- rebuilding the pinned pool or changing poolVersion.
    admitted:=dish_v4_private.admit_member(r.id,caller,display_name);
    if admitted->>'ok'<>'true' then return admitted; end if;
    select room_row.version into new_version from public.rooms room_row where room_row.id=r.id;
  elsif r.policy_version='dish-decision-v3' then
    -- Match v3 direct join: capacity 20, preserve an active member, and do not
    -- run the decision-v2 ready/preference/pool-refresh path.
    select * into m from public.members member_row
      where member_row.room_id=r.id and member_row.user_id=caller for update;
    member_exists:=found;
    if not member_exists or m.left_at is not null then
      if (select count(*) from public.members active_member
          where active_member.room_id=r.id and active_member.left_at is null)>=20 then
        return gm19_private.error('ROOM_FULL',409,r.id,request_key);
      end if;
      perform set_config('dish_v3.writer','on',true);
      if not member_exists then
        insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
          values(gen_random_uuid(),r.id,caller,btrim(display_name),false,false,admission_at,null,1);
      else
        update public.members member_row
          set left_at=null,nickname=btrim(display_name),joined_at=admission_at,version=member_row.version+1
          where member_row.id=m.id;
      end if;
      update public.rooms room_row set version=room_row.version+1,updated_at=admission_at
        where room_row.id=r.id returning room_row.version into new_version;
      perform set_config('dish_v3.writer',coalesce(previous_v3_writer,'off'),true);
    else
      new_version:=r.version;
    end if;
  else
    -- Preserve decision-v2 capacity and its published legacy refresh semantics.
    select * into m from public.members member_row
      where member_row.room_id=r.id and member_row.user_id=caller for update;
    member_exists:=found;
    if not member_exists or m.left_at is not null then
      if (select count(*) from public.members active_member
          where active_member.room_id=r.id and active_member.left_at is null)>=8 then
        return gm19_private.error('ROOM_FULL',409,r.id,request_key);
      end if;
      if not member_exists then
        insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
          values(gen_random_uuid(),r.id,caller,btrim(display_name),false,false,admission_at,null,1);
      else
        update public.members member_row
          set nickname=btrim(display_name),left_at=null,ready=false,version=member_row.version+1
          where member_row.id=m.id;
      end if;
      insert into public.preferences(id,room_id,user_id,cuisine_ids,category_ids,temperature,flavor,updated_at,version)
        values(gen_random_uuid(),r.id,caller,'{}','{}',null,null,admission_at,1)
        on conflict(room_id,user_id) do nothing;
      update public.rooms room_row
        set roster_user_ids=array_append(array_remove(room_row.roster_user_ids,caller),caller),
          version=room_row.version+1,updated_at=admission_at
        where room_row.id=r.id returning room_row.version into new_version;
      perform gm19_private.refresh_lobby_pool(r.id);
      select room_row.version into new_version from public.rooms room_row where room_row.id=r.id;
    else
      new_version:=r.version;
    end if;
  end if;

  update public.room_invitations invitation_row
    set state='accepted',responded_at=admission_at,version=invitation_row.version+1
    where invitation_row.id=iid;
  select * into r from public.rooms room_row where room_row.id=room_key;
  wire:=jsonb_build_object('roomId',r.id::text,'code',r.code,'version',new_version,
    'memberId',(select member_row.id::text from public.members member_row
      where member_row.room_id=r.id and member_row.user_id=caller and member_row.left_at is null));
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',r.id,
    'version',new_version,'state','LOBBY','data',wire);
  perform gm19_private.save_ack('accept_room_invite',request_key,payload_key,r.id,null,null,new_version,wire);
  return wire;
exception when sqlstate 'PT401' then return gm19_private.error('AUTH_REQUIRED',401); end $$;

-- FUNCTION: public.cancel_room(text, text, bigint, boolean)
CREATE FUNCTION public.cancel_room("requestId" text, room_id text, expected_version bigint, confirm_cancel boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; payload jsonb; payload_key text; ack jsonb; r public.rooms%rowtype; new_version bigint;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version,'confirmCancel',confirm_cancel); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('cancel_room',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('cancel_room',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  if confirm_cancel is null then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,false); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update;
  if r.state='LOBBY' and r.host_user_id<>caller then return gm19_private.error('NOT_HOST',403,rid,request_key); end if;
  if r.state not in ('LOBBY','ROUND_1','ROUND_2') then return gm19_private.error('ROOM_TERMINAL',409,rid,request_key); end if;
  if r.state<>'LOBBY' and not confirm_cancel then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  update public.rooms set state='CANCELLED',version=version+1,updated_at=statement_timestamp() where id=rid returning version into new_version;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state','CANCELLED','data',null); perform gm19_private.save_ack('cancel_room',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $$;

-- FUNCTION: public.create_room(text, text, text, jsonb, text, text, text, text, jsonb, boolean)
CREATE FUNCTION public.create_room("requestId" text, display_name text, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text DEFAULT NULL::text, budget jsonb DEFAULT NULL::jsonb, avoid_recent boolean DEFAULT false) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $_$
declare caller uuid; request_key uuid; payload jsonb; payload_key text; ack jsonb; data jsonb; ctx jsonb;
  room_key uuid := gen_random_uuid(); room_code text; coverage uuid; target_at timestamptz; budget_value jsonb; anchor_value uuid; radius_value numeric;
  dataset text; eligibility text; seed text; version_key bigint := 1; pool jsonb; normalized jsonb; member_key uuid := gen_random_uuid();
  consent_key uuid := gen_random_uuid(); existing integer;
begin
  caller := gm19_private.require_auth();
  begin request_key := gm19_private.request_uuid("requestId"); target_at := desired_at::timestamptz; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload := jsonb_build_object('displayName',display_name,'anchorId',anchor_id,'radiusM',radius_m,'desiredAt',desired_at,
    'serviceMode',service_mode,'mealSlot',meal_slot,'timeHint',time_hint,'budget',budget,'avoidRecent',avoid_recent);
  payload_key := gm19_private.hash_payload(payload); ack := gm19_private.ack_lookup('create_room',request_key,payload_key);
  if ack->>'kind' <> 'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('create_room',10) then return gm19_private.error('RATE_LIMITED',429,null,request_key); end if;
  if display_name is null or length(display_name)<1 or length(display_name)>24 or display_name~'[[:cntrl:]]'
     or anchor_id is null or anchor_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     or radius_m is null or jsonb_typeof(radius_m)<>'number' or (radius_m#>>'{}')::numeric<=0 or target_at is null
     or service_mode is null or service_mode not in ('dine_in','takeaway','delivery') or meal_slot is null or meal_slot not in ('breakfast','lunch','dinner','snack')
     or (time_hint is not null and time_hint<>'late_night') then return gm19_private.error('INVALID_INPUT',400,null,request_key); end if;
  if target_at<=statement_timestamp() then return gm19_private.error('DESIRED_TIME_PASSED',400,null,request_key); end if;
  if (radius_m#>>'{}')::numeric > 10000 or target_at>statement_timestamp()+interval '7 days' then return gm19_private.error('INVALID_INPUT',400,null,request_key); end if;
  anchor_value:=anchor_id::uuid; radius_value:=(radius_m#>>'{}')::numeric;
  select pa.coverage_id into coverage from public.public_anchors pa
    where pa.anchor_id=anchor_value and pa.is_public and pa.review_status='published' and not pa.fixture_only;
  if coverage is null then return gm19_private.error('OUT_OF_COVERAGE',400,null,request_key); end if;
  if budget is null or budget='null'::jsonb then budget_value:=null;
  elsif jsonb_typeof(budget)='number' and (budget#>>'{}')::numeric>=0 then
    budget_value:=jsonb_build_object('min',null,'max',(budget#>>'{}')::numeric,'currency','VND','unit','person');
  else return gm19_private.error('INVALID_INPUT',400,null,request_key); end if;
  ctx := gm19_private.context_json(anchor_id,radius_m,desired_at,service_mode,meal_slot,time_hint,budget_value,avoid_recent);
  data := gm19_private.pool_for_room(room_key,'{}',ctx||jsonb_build_object('budget',case when budget_value is null then null else budget_value->'max' end));
  pool := coalesce(data->'pool','[]'::jsonb); seed:=coalesce(data->>'poolSeed',md5(ctx::text));
  dataset:=case when coalesce(data->>'datasetVersion','')~'^[0-9]+\.[0-9]+\.[0-9]+$' then data->>'datasetVersion' else '0.0.0' end;
  eligibility:=coalesce(nullif(data->>'eligibilityVersion',''),'gm18-api-1.0.0');
  for existing in 1..20 loop
    room_code:=gm19_private.code();
    exit when not exists(select 1 from public.rooms where rooms.code=room_code);
  end loop;
  if exists(select 1 from public.rooms where rooms.code=room_code) then return gm19_private.error('ROOM_CODE_UNAVAILABLE',409,null,request_key); end if;
  insert into public.rooms(id,code,host_user_id,state,created_at,updated_at,expires_at,meal_slot,time_hint,budget,avoid_recent,
    anchor_id,coverage_id,radius_m,desired_at,timezone,service_mode,catalogue_version,dataset_version,eligibility_version,
    context_version,pool_version,policy_version,pool_seed,roster_user_ids,consent_snapshot,evaluated_at,locked_at,version,anchor_display_name)
  values(room_key,room_code,caller,'LOBBY',statement_timestamp(),statement_timestamp(),statement_timestamp()+interval '60 minutes',
    meal_slot,time_hint,budget_value,avoid_recent,anchor_value,coverage,radius_value,target_at,'UTC',service_mode,
    '0.0.0',dataset,eligibility,1,1,'decision-v2',seed,array[caller],jsonb_build_array(jsonb_build_object('userId',caller,'historyConsent',false)),
    null,null,version_key,(select pa.name from public.public_anchors pa where pa.anchor_id=anchor_value));
  insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
    values(member_key,room_key,caller,display_name,false,false,statement_timestamp(),null,1);
  insert into public.preferences(id,room_id,user_id,cuisine_ids,category_ids,temperature,flavor,updated_at,version)
    values(gen_random_uuid(),room_key,caller,'{}','{}',null,null,statement_timestamp(),1);
  insert into public.consents(id,user_id,room_id,scope,enabled,granted_at,revoked_at,expires_at,version)
    values(consent_key,caller,room_key,'personal_history',false,null,null,statement_timestamp()+interval '30 days',1);
  normalized:=gm19_private.persist_pool(room_key,pool,1,dataset);
  ctx:=jsonb_set(ctx,'{anchorName}',coalesce((select to_jsonb(pa.name) from public.public_anchors pa where pa.anchor_id=anchor_value),'""'::jsonb),true);
  data:=jsonb_build_object('roomId',room_key::text,'code',room_code,'version',1,'expiresAt',(statement_timestamp()+interval '60 minutes'));
  data:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',room_key,'version',1,'state','LOBBY','data',data);
  perform gm19_private.save_ack('create_room',request_key,payload_key,room_key,null,null,1,data);
  return data;
end $_$;

-- FUNCTION: public.get_room_snapshot(text)
CREATE FUNCTION public.get_room_snapshot(room_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); rid uuid; r public.rooms%rowtype; member_data jsonb; pool_data jsonb; pref_data jsonb; votes_data jsonb; submission_data jsonb; result_data jsonb; current_round integer;
begin
  begin rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  if not exists(select 1 from public.members where public.members.room_id=rid and user_id=caller and left_at is null) then return gm19_private.error('NOT_MEMBER',403); end if;
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  select * into r from public.rooms where id=rid for share; if not found then return gm19_private.error('NOT_MEMBER',403); end if;
  if not exists(select 1 from public.members m where m.room_id=rid and m.user_id=caller and m.left_at is null) then return gm19_private.error('NOT_MEMBER',403); end if;
  if r.expires_at<=clock_timestamp() then return gm19_private.error('ROOM_EXPIRED',410,rid); end if;
  if not gm19_private.allow_call('get_room_snapshot',60) then return gm19_private.error('RATE_LIMITED',429,rid); end if;
  -- Terminal cancellation has no result and must retain the last locked round.
  -- pool_version also changes in the lobby; it cannot identify a voting round.
  select coalesce(max(rd.round),1) into current_round from public.round_dishes rd where rd.room_id=rid;
  select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'displayName',m.nickname,'isHost',m.user_id=r.host_user_id,
      'ready',m.ready,'joinedAt',m.joined_at,'hasSubmitted',exists(select 1 from public.submissions s where s.member_id=m.id and s.round=current_round))), '[]')
    into member_data from public.members m where m.room_id=rid and m.left_at is null;
  select coalesce(jsonb_agg(ps.projection order by rd.ordinal),'[]') into pool_data
    from public.round_dishes rd join gm19_private.pool_snapshots ps on ps.round_dish_id=rd.id
    where rd.room_id=rid and rd.round=current_round;
  select jsonb_strip_nulls(jsonb_build_object('cuisineIds',p.cuisine_ids,'categoryIds',p.category_ids,'temperature',p.temperature,'flavor',p.flavor,'historyConsent',m.history_consent))
    into pref_data from public.preferences p join public.members m on m.room_id=p.room_id and m.user_id=p.user_id where p.room_id=rid and p.user_id=caller and m.left_at is null;
  select coalesce(jsonb_object_agg(v.round_dish_id::text,v.value),'{}') into votes_data from public.votes v join public.submissions s on s.id=v.submission_id join public.members m on m.id=s.member_id where s.room_id=rid and m.user_id=caller and s.round=current_round;
  select jsonb_build_object('round',s.round,'intentId',w.intent_id,'requestId',w.request_id,'submittedAt',s.accepted_at,'voteCount',(select count(*) from public.votes vv where vv.submission_id=s.id)) into submission_data from public.submissions s join public.members m on m.id=s.member_id join gm20_private.submission_wire w on w.submission_id=s.id where s.room_id=rid and m.user_id=caller and s.round=current_round;
  select jsonb_build_object('resultId',rs.id,'roomId',rid,'round',current_round,'winnerRoundDishId',rs.winner_round_dish_id,'winnerDish',ps.projection,'reasonCode',rs.reason_code,'matchTier',rs.match_tier,'finalizedAt',rs.finalized_at,'policyVersion',rs.policy_version) into result_data from public.results rs left join gm19_private.pool_snapshots ps on ps.round_dish_id=rs.winner_round_dish_id where rs.room_id=rid;
  return jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',r.id::text,'code',r.code,'state',r.state,'version',r.version,'hostUserId',r.host_user_id::text,
    'context',jsonb_strip_nulls(jsonb_build_object('anchorId',r.anchor_id::text,'anchorName',r.anchor_display_name,'radiusM',r.radius_m,'desiredAt',r.desired_at,
     'serviceMode',r.service_mode,'mealSlot',r.meal_slot,'timeHint',r.time_hint,'budget',case when r.budget is null then null else to_jsonb((r.budget->>'max')::numeric) end,'avoidRecent',r.avoid_recent)),
    'members',member_data,'ownPreferences',pref_data,'round',current_round,'poolVersion',r.pool_version,'pool',pool_data,'ownVotes',votes_data,'ownSubmission',submission_data,
    'datasetVersion',r.dataset_version,'eligibilityVersion',r.eligibility_version,'evaluatedAt',r.evaluated_at,'result',result_data,'expiresAt',r.expires_at));
end $$;

-- FUNCTION: public.invite_to_room(text, text, text, bigint)
CREATE FUNCTION public.invite_to_room("requestId" text, room_id text, partner_id text, expected_version bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; target uuid; payload jsonb; payload_key text; ack jsonb; guard jsonb; r public.rooms%rowtype; f public.friends%rowtype; inv public.room_invitations%rowtype; event_key uuid; wire jsonb;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; target:=partner_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'partnerId',target,'expectedVersion',expected_version); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('create_room_invite',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('invite_to_room',30) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  select * into f from public.friends where low_user_id=least(caller,target) and high_user_id=greatest(caller,target) for update;
  if not found then return gm19_private.error('NOT_PARTNER',403,rid,request_key); end if;
  guard:=gm19_private.room_guard(rid,expected_version,false); if guard is not null then return guard; end if;
  select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,rid,request_key); end if;
  update public.room_invitations i set state='expired',responded_at=i.expires_at-interval '1 microsecond',version=version+1
    where i.room_id=rid and i.recipient_user_id=target and i.state='pending' and i.expires_at<=statement_timestamp();
  select * into inv from public.room_invitations i where i.room_id=rid and i.recipient_user_id=target and i.state='pending' for update;
  if not found then
    inv.id:=gen_random_uuid(); inv.room_id:=rid; inv.friend_id:=f.id; inv.sender_user_id:=caller; inv.recipient_user_id:=target; inv.state:='pending'; inv.event_id:=gen_random_uuid(); inv.created_at:=statement_timestamp(); inv.expires_at:=least(r.expires_at,statement_timestamp()+interval '7 days'); inv.version:=1;
    insert into public.room_invitations(id,room_id,friend_id,sender_user_id,recipient_user_id,state,event_id,created_at,expires_at,version) values(inv.id,inv.room_id,inv.friend_id,inv.sender_user_id,inv.recipient_user_id,inv.state,inv.event_id,inv.created_at,inv.expires_at,inv.version);
    insert into public.events(id,kind,room_id,invitation_id,friend_invitation_id,result_id,recipient_user_ids,dedupe_key,created_at,expires_at,version)
      values(inv.event_id,'ROOM_INVITED',rid,inv.id,null,null,array[target],'room:'||rid::text||':'||target::text||':'||inv.id::text,inv.created_at,inv.expires_at,1);
    insert into public.inbox(id,owner_user_id,event_id,created_at,expires_at,version) values(gen_random_uuid(),target,inv.event_id,inv.created_at,inv.expires_at,1);
  end if;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',r.version,'state','LOBBY','data',gm22_private.room_projection(inv));
  perform gm19_private.save_ack('create_room_invite',request_key,payload_key,rid,null,expected_version,r.version,wire); return wire;
end $$;

-- FUNCTION: public.join_room(text, text, text)
CREATE FUNCTION public.join_room("requestId" text, code text, display_name text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $_$
declare caller uuid; request_key uuid; payload jsonb; payload_key text; ack jsonb; r public.rooms%rowtype; m public.members%rowtype;
  room_key uuid; version_key bigint; member_key uuid; active_count integer; member_found boolean;
begin
  caller:=gm19_private.require_auth();
  begin request_key:=gm19_private.request_uuid("requestId"); exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('code',code,'displayName',display_name); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('join_room',request_key,payload_key);
  if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('join_room',30) then return gm19_private.error('RATE_LIMITED',429,null,request_key); end if;
  if code is null or code !~ '^[A-HJ-NP-Z2-9]{6}$' or display_name is null or length(display_name)<1 or length(display_name)>24 then return gm19_private.error('INVALID_INPUT',400,null,request_key); end if;
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  select * into r from public.rooms where rooms.code=join_room.code for update;
  if not found then return gm19_private.error('ROOM_NOT_FOUND',404,null,request_key); end if;
  if r.expires_at<=statement_timestamp() then return gm19_private.error('ROOM_EXPIRED',410,r.id,request_key); end if;
  if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,r.id,request_key); end if;
  select * into m from public.members where room_id=r.id and user_id=caller;
  member_found:=found;
  if member_found and m.left_at is null then
    room_key:=r.id; version_key:=r.version; member_key:=m.id;
  else
    select count(*) into active_count from public.members where room_id=r.id and left_at is null;
    if active_count>=8 then return gm19_private.error('ROOM_FULL',409,r.id,request_key); end if;
     if member_found then update public.members set nickname=display_name,ready=false,left_at=null,version=version+1 where id=m.id returning id into member_key;
    else member_key:=gen_random_uuid(); insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
      values(member_key,r.id,caller,display_name,false,false,statement_timestamp(),null,1); end if;
    update public.rooms set roster_user_ids=array_append(array_remove(roster_user_ids,caller),caller),version=version+1,updated_at=statement_timestamp() where id=r.id returning version into version_key;
    room_key:=r.id;
  end if;
  insert into public.preferences(id,room_id,user_id,cuisine_ids,category_ids,temperature,flavor,updated_at,version)
    values(gen_random_uuid(),r.id,caller,'{}','{}',null,null,statement_timestamp(),1)
    on conflict (room_id,user_id) do nothing;
  perform gm19_private.refresh_lobby_pool(room_key);
  select version into version_key from public.rooms where id=room_key;
  payload:=jsonb_build_object('roomId',room_key::text,'code',r.code,'version',version_key,'memberId',member_key::text);
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',room_key,'version',version_key,'state','LOBBY','data',payload);
  perform gm19_private.save_ack('join_room',request_key,payload_key,room_key,null,null,version_key,payload); return payload;
end $_$;

-- FUNCTION: public.leave_room(text, text, bigint)
CREATE FUNCTION public.leave_room("requestId" text, room_id text, expected_version bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; payload jsonb; payload_key text; ack jsonb; r public.rooms%rowtype; new_version bigint; state_value text;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('leave_room',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('leave_room',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,false); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,rid,request_key); end if;
  if r.host_user_id=caller then update public.rooms set state='CANCELLED',version=version+1,updated_at=statement_timestamp() where id=rid returning version,state into new_version,state_value; else update public.members m set left_at=statement_timestamp(),ready=false,version=m.version+1 where m.room_id=rid and m.user_id=caller and m.left_at is null; update public.rooms set roster_user_ids=array_remove(roster_user_ids,caller),version=version+1,updated_at=statement_timestamp() where id=rid returning version,state into new_version,state_value; end if;
  perform gm19_private.refresh_lobby_pool(rid);
  select version into new_version from public.rooms where id=rid;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state',state_value,'data',null); perform gm19_private.save_ack('leave_room',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $$;

-- FUNCTION: public.reject_room_invite(text, text)
CREATE FUNCTION public.reject_room_invite("requestId" text, invitation_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; iid uuid; inv public.room_invitations%rowtype; payload_key text; ack jsonb; wire jsonb;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); iid:=invitation_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload_key:=gm19_private.hash_payload(jsonb_build_object('invitationId',iid)); ack:=gm19_private.ack_lookup('reject_room_invite',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('reject_room_invite',30) then return gm19_private.error('RATE_LIMITED',429,null,request_key); end if;
  select * into inv from public.room_invitations where id=iid for update;
  if not found or inv.recipient_user_id<>caller then return gm19_private.error('NOT_RECIPIENT',403,null,request_key); end if;
  if inv.state<>'pending' then return gm19_private.error('INVITE_CANCELLED',409,inv.room_id,request_key); end if;
  if inv.expires_at<=statement_timestamp() then return gm19_private.error('INVITE_EXPIRED',410,inv.room_id,request_key); end if;
  update public.room_invitations set state='rejected',responded_at=statement_timestamp(),version=version+1 where id=iid;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',inv.room_id,'data',null); perform gm19_private.save_ack('reject_room_invite',request_key,payload_key,inv.room_id,null,null,1,wire); return wire;
end $$;

-- FUNCTION: public.remove_room_member(text, text, text, bigint)
CREATE FUNCTION public.remove_room_member("requestId" text, room_ref text, member_ref text, expected_version bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
  caller uuid;
  request_key uuid;
  room_key uuid;
  target uuid;
  payload_key text;
  ack jsonb;
  guard jsonb;
  r public.rooms%rowtype;
  wire jsonb;
begin
  caller := gm19_private.require_auth();
  begin
    request_key := gm19_private.request_uuid("requestId");
    room_key := gm19_private.uuid_or_null(room_ref);
    target := gm19_private.uuid_or_null(member_ref);
  exception when others then
    return gm19_private.error('INVALID_INPUT', 400);
  end;
  if room_key is null or target is null or expected_version is null then
    return gm19_private.error('INVALID_INPUT', 400, null, request_key);
  end if;

  payload_key := gm19_private.hash_payload(
    jsonb_build_object('roomId', room_key, 'memberUserId', target, 'expectedVersion', expected_version)
  );
  ack := gm19_private.ack_lookup('remove_room_member', request_key, payload_key);
  if ack->>'kind' <> 'missing' then
    return gm19_private.replay_or_reused(ack, room_key, request_key);
  end if;
  if not gm19_private.allow_call('remove_room_member', 30) then
    return gm19_private.error('RATE_LIMITED', 429, room_key, request_key);
  end if;

  -- Membership, host, expiry, version and terminal-state checks (locks the room).
  guard := gm19_private.room_guard(room_key, expected_version, true);
  if guard is not null then return guard; end if;

  select * into r from public.rooms where id = room_key;
  if r.state <> 'LOBBY' then
    return gm19_private.error('INVALID_ROOM_STATE', 409, room_key, request_key);
  end if;
  if target = caller then
    return gm19_private.error('INVALID_INPUT', 400, room_key, request_key);
  end if;
  if not exists (select 1 from public.members m where m.room_id = room_key and m.user_id = target and m.left_at is null) then
    return gm19_private.error('NOT_MEMBER', 404, room_key, request_key);
  end if;

  perform set_config('dish_v4.writer', 'on', true);
  update public.members
     set left_at = clock_timestamp(), version = version + 1
   where room_id = room_key and user_id = target and left_at is null;
  update public.rooms
     set roster_user_ids = array_remove(roster_user_ids, target), version = version + 1, updated_at = clock_timestamp()
   where id = room_key
  returning * into r;

  wire := jsonb_build_object(
    'ok', true,
    'requestId', "requestId",
    'data', jsonb_build_object('accepted', true, 'roomId', room_key::text, 'version', r.version)
  );
  perform gm19_private.save_ack('remove_room_member', request_key, payload_key, room_key, null, expected_version, r.version, wire);
  return wire;
exception
  when sqlstate 'PT401' then
    return gm19_private.error('AUTH_REQUIRED', 401, null, request_key);
end
$$;

-- FUNCTION: public.set_ready(text, text, bigint, boolean)
CREATE FUNCTION public.set_ready("requestId" text, room_id text, expected_version bigint, ready boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; payload jsonb; payload_key text; ack jsonb; new_version bigint; r public.rooms%rowtype; ready_value boolean;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version,'ready',ready); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('set_ready',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('set_ready',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  if ready is null then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,false); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,rid,request_key); end if;
  ready_value:=ready; update public.members m set ready=ready_value,version=m.version+1 where m.room_id=rid and m.user_id=caller and m.left_at is null;
  update public.rooms set version=version+1,updated_at=statement_timestamp() where id=rid returning version into new_version;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state','LOBBY','data',null); perform gm19_private.save_ack('set_ready',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $$;

-- FUNCTION: public.update_context(text, text, bigint, text, jsonb, text, text, text, text, jsonb, boolean)
CREATE FUNCTION public.update_context("requestId" text, room_id text, expected_version bigint, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text DEFAULT NULL::text, budget jsonb DEFAULT NULL::jsonb, avoid_recent boolean DEFAULT false) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $_$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; r public.rooms%rowtype; payload jsonb; payload_key text; ack jsonb; data jsonb; target_at timestamptz; coverage uuid; budget_value jsonb; normalized jsonb; new_version bigint; dataset text; eligibility text; seed text;
  anchor_value uuid; radius_value numeric; desired_value text; mode_value text; meal_value text; hint_value text; budget_input jsonb; avoid_value boolean;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; target_at:=desired_at::timestamptz; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version,'anchorId',anchor_id,'radiusM',radius_m,'desiredAt',desired_at,'serviceMode',service_mode,'mealSlot',meal_slot,'timeHint',time_hint,'budget',budget,'avoidRecent',avoid_recent); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('update_context',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('update_context',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,true); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,rid,request_key); end if;
  if anchor_id is null or anchor_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     or radius_m is null or jsonb_typeof(radius_m)<>'number' or target_at is null
     or service_mode is null or service_mode not in ('dine_in','takeaway','delivery')
     or meal_slot is null or meal_slot not in ('breakfast','lunch','dinner','snack')
     or (time_hint is not null and time_hint<>'late_night') then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  anchor_value:=anchor_id::uuid; radius_value:=(radius_m#>>'{}')::numeric; desired_value:=desired_at; mode_value:=service_mode; meal_value:=meal_slot; hint_value:=time_hint; budget_input:=budget; avoid_value:=avoid_recent;
  select pa.coverage_id into coverage from public.public_anchors pa where pa.anchor_id=anchor_value and pa.is_public and pa.review_status='published' and not pa.fixture_only; if coverage is null then return gm19_private.error('OUT_OF_COVERAGE',400,rid,request_key); end if;
  if target_at<=statement_timestamp() then return gm19_private.error('DESIRED_TIME_PASSED',400,rid,request_key); end if;
  if radius_value<=0 or radius_value>10000 or target_at>statement_timestamp()+interval '7 days' then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  if budget_input is null or budget_input='null'::jsonb then budget_value:=null; elsif jsonb_typeof(budget_input)='number' and (budget_input#>>'{}')::numeric>=0 then budget_value:=jsonb_build_object('min',null,'max',(budget_input#>>'{}')::numeric,'currency','VND','unit','person'); else return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  data:=gm19_private.pool_for_room(rid,'{}',gm19_private.context_json(anchor_value::text,to_jsonb(radius_value),desired_value,mode_value,meal_value,hint_value,budget_input,avoid_value)); seed:=coalesce(data->>'poolSeed',md5(payload::text)); dataset:=case when coalesce(data->>'datasetVersion','')~'^[0-9]+\.[0-9]+\.[0-9]+$' then data->>'datasetVersion' else '0.0.0' end; eligibility:=coalesce(nullif(data->>'eligibilityVersion',''),'gm18-api-1.0.0');
  normalized:=gm19_private.persist_pool(rid,coalesce(data->'pool','[]'::jsonb),r.pool_version+1,dataset);
  update public.rooms rm set anchor_id=anchor_value,anchor_display_name=(select pa.name from public.public_anchors pa where pa.anchor_id=anchor_value),coverage_id=coverage,radius_m=radius_value,desired_at=target_at,service_mode=mode_value,meal_slot=meal_value,time_hint=hint_value,budget=budget_value,avoid_recent=avoid_value,context_version=rm.context_version+1,pool_version=rm.pool_version+1,pool_seed=seed,dataset_version=dataset,eligibility_version=eligibility,evaluated_at=null,version=rm.version+1,updated_at=statement_timestamp() where rm.id=rid returning rm.version into new_version;
  update public.members m set ready=false,version=m.version+1 where m.room_id=rid and m.left_at is null;
  perform gm19_private.refresh_lobby_pool(rid);
  select version into new_version from public.rooms where id=rid;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state','LOBBY','data',null); perform gm19_private.save_ack('update_context',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $_$;

-- FUNCTION: public.update_preferences(text, text, bigint, uuid[], uuid[], text, jsonb, boolean)
CREATE FUNCTION public.update_preferences("requestId" text, room_id text, expected_version bigint, cuisine_ids uuid[], category_ids uuid[], temperature text DEFAULT NULL::text, flavor jsonb DEFAULT NULL::jsonb, history_consent boolean DEFAULT false) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; rid uuid; r public.rooms%rowtype; payload jsonb; payload_key text; ack jsonb; new_version bigint;
  cuisine_value uuid[]; category_value uuid[]; temperature_value text; flavor_value jsonb; history_value boolean;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); rid:=room_id::uuid; exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('roomId',rid,'expectedVersion',expected_version,'cuisineIds',cuisine_ids,'categoryIds',category_ids,'temperature',temperature,'flavor',flavor,'historyConsent',history_consent); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('update_preferences',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,rid,request_key); end if;
  if not gm19_private.allow_call('update_preferences',60) then return gm19_private.error('RATE_LIMITED',429,rid,request_key); end if;
  ack:=gm19_private.room_guard(rid,expected_version,false); if ack is not null then return ack; end if; select * into r from public.rooms where id=rid for update; if r.state<>'LOBBY' then return gm19_private.error('ROOM_LOCKED',409,rid,request_key); end if;
  cuisine_value:=cuisine_ids; category_value:=category_ids; temperature_value:=temperature; flavor_value:=flavor; history_value:=history_consent;
  if cuisine_value is null or category_value is null or history_value is null
    or not gm18_api_private.taxonomy_ids_valid(to_jsonb(cuisine_value),'cuisine')
    or not gm18_api_private.taxonomy_ids_valid(to_jsonb(category_value),'category')
    or (temperature_value is not null and temperature_value not in ('hot','warm','cold','ambient','unknown'))
    or not gm06_private.flavor_valid(flavor_value)
    or not exists(select 1 from public.members m where m.room_id=rid and m.user_id=caller and m.left_at is null) then return gm19_private.error('INVALID_INPUT',400,rid,request_key); end if;
  update public.preferences p set cuisine_ids=cuisine_value,category_ids=category_value,temperature=temperature_value,flavor=flavor_value,updated_at=statement_timestamp(),version=p.version+1 where p.room_id=rid and p.user_id=caller;
  update public.members m set ready=false,history_consent=history_value,version=m.version+1 where m.room_id=rid and m.user_id=caller and m.left_at is null;
  perform gm19_private.refresh_lobby_pool(rid);
  update public.rooms set version=version+1,updated_at=statement_timestamp() where id=rid returning version into new_version;
  payload:=jsonb_build_object('ok',true,'requestId',"requestId",'roomId',rid,'version',new_version,'state','LOBBY','data',null);
  perform gm19_private.save_ack('update_preferences',request_key,payload_key,rid,null,expected_version,new_version,payload); return payload;
end $$;

-- TABLE: gm19_private.acks
CREATE TABLE gm19_private.acks (
    id uuid NOT NULL,
    idempotency_id uuid NOT NULL,
    user_id uuid NOT NULL,
    operation text NOT NULL,
    request_id uuid NOT NULL,
    payload_hash text NOT NULL,
    response jsonb NOT NULL,
    room_id uuid,
    server_version bigint NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT acks_payload_hash_check CHECK ((payload_hash ~ '^[0-9a-f]{64}$'::text))
);

ALTER TABLE ONLY gm19_private.acks FORCE ROW LEVEL SECURITY;

-- TABLE: gm19_private.pool_snapshots
CREATE TABLE gm19_private.pool_snapshots (
    round_dish_id uuid NOT NULL,
    projection jsonb NOT NULL
);

-- TABLE: gm19_private.rate_windows
CREATE TABLE gm19_private.rate_windows (
    user_id uuid NOT NULL,
    operation text NOT NULL,
    started_at timestamp with time zone NOT NULL,
    hits integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT rate_windows_hits_check CHECK ((hits > 0))
);

ALTER TABLE ONLY gm19_private.rate_windows FORCE ROW LEVEL SECURITY;

-- TABLE: public.idempotency
CREATE TABLE public.idempotency (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    operation text NOT NULL,
    request_id uuid NOT NULL,
    payload_hash text NOT NULL,
    expected_version bigint,
    response jsonb NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    room_ref_id uuid GENERATED ALWAYS AS (((response ->> 'roomId'::text))::uuid) STORED,
    result_ref_id uuid GENERATED ALWAYS AS (((response ->> 'resultId'::text))::uuid) STORED,
    CONSTRAINT idempotency_check CHECK ((expires_at > created_at)),
    CONSTRAINT idempotency_check1 CHECK (((operation <> ALL (ARRAY['update_preferences'::text, 'update_context'::text, 'set_ready'::text, 'start_room'::text, 'submit_ballot'::text, 'cancel_room'::text, 'leave_room'::text, 'create_room_invite'::text])) OR (expected_version IS NOT NULL))),
    CONSTRAINT idempotency_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT idempotency_expected_version_shape CHECK (((expected_version IS NULL) OR gm06_private.json_matches(to_jsonb(expected_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT idempotency_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT idempotency_operation_shape CHECK (((operation IS NULL) OR (operation = ANY (ARRAY['mark_all_partner_inbox_read'::text, 'remove_room_member'::text, 'mark_partner_inbox_item_read'::text])) OR gm06_private.json_matches(to_jsonb(operation), '{"enum": ["create_room", "join_room", "update_preferences", "update_context", "set_ready", "start_room", "submit_ballot", "cancel_room", "leave_room", "create_friend_invite", "accept_friend_invite", "reject_friend_invite", "unfriend", "create_room_invite", "accept_room_invite", "reject_room_invite", "register_push_device", "unregister_push_device", "delete_history", "update_history_consent"], "type": "string"}'::jsonb))),
    CONSTRAINT idempotency_payload_hash_shape CHECK (((payload_hash IS NULL) OR gm06_private.json_matches(to_jsonb(payload_hash), '{"type": "string", "pattern": "^[0-9a-f]{64}$"}'::jsonb))),
    CONSTRAINT idempotency_response_shape CHECK (((response IS NULL) OR gm06_private.json_matches(response, '{"type": "object", "required": ["roomId", "resultId", "serverVersion"], "properties": {"roomId": {"anyOf": [{"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, {"type": "null"}]}, "resultId": {"anyOf": [{"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, {"type": "null"}]}, "serverVersion": {"type": "integer", "minimum": 1}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT idempotency_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.idempotency FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE idempotency
COMMENT ON TABLE public.idempotency IS 'core.idempotency GM-06.1 / GM-04.2; trusted RPC only; caller receives own ACK';

-- TABLE: public.members
CREATE TABLE public.members (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    nickname text NOT NULL,
    ready boolean NOT NULL,
    history_consent boolean NOT NULL,
    joined_at timestamp with time zone NOT NULL,
    left_at timestamp with time zone,
    version bigint NOT NULL,
    CONSTRAINT members_check CHECK ((left_at >= joined_at)),
    CONSTRAINT members_joined_at_check CHECK (isfinite(joined_at)),
    CONSTRAINT members_left_at_check CHECK (isfinite(left_at)),
    CONSTRAINT members_nickname_shape CHECK (((nickname IS NULL) OR gm06_private.json_matches(to_jsonb(nickname), '{"type": "string", "pattern": "\\S", "maxLength": 24, "minLength": 1}'::jsonb))),
    CONSTRAINT members_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.members FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE members
COMMENT ON TABLE public.members IS 'core.members GM-06.1 / GM-04.2; member roster; own mutation RPC';

-- TABLE: public.preferences
CREATE TABLE public.preferences (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    cuisine_ids uuid[] NOT NULL,
    category_ids uuid[] NOT NULL,
    temperature text,
    flavor jsonb,
    updated_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT preferences_category_ids_shape CHECK (((category_ids IS NULL) OR gm06_private.json_matches(to_jsonb(category_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT preferences_cuisine_ids_shape CHECK (((cuisine_ids IS NULL) OR gm06_private.json_matches(to_jsonb(cuisine_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT preferences_flavor_check CHECK (gm06_private.flavor_valid(flavor)),
    CONSTRAINT preferences_flavor_shape CHECK (((flavor IS NULL) OR gm06_private.json_matches(flavor, '{"type": "object", "required": ["spicy", "salty", "sweet", "sour"], "properties": {"sour": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "salty": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "spicy": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "sweet": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT preferences_temperature_shape CHECK (((temperature IS NULL) OR gm06_private.json_matches(to_jsonb(temperature), '{"enum": ["hot", "warm", "cold", "ambient", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT preferences_updated_at_check CHECK (isfinite(updated_at)),
    CONSTRAINT preferences_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.preferences FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE preferences
COMMENT ON TABLE public.preferences IS 'core.preferences GM-06.1 / GM-04.2; self only; host cannot read others';

-- TABLE: public.rooms
CREATE TABLE public.rooms (
    id uuid NOT NULL,
    code text NOT NULL,
    host_user_id uuid NOT NULL,
    state text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    meal_slot text NOT NULL,
    time_hint text,
    budget jsonb,
    avoid_recent boolean NOT NULL,
    anchor_id uuid,
    coverage_id uuid,
    radius_m numeric,
    desired_at timestamp with time zone,
    timezone text NOT NULL,
    service_mode text,
    catalogue_version text NOT NULL,
    dataset_version text,
    eligibility_version text NOT NULL,
    context_version bigint NOT NULL,
    pool_version bigint NOT NULL,
    policy_version text NOT NULL,
    pool_seed text NOT NULL,
    roster_user_ids uuid[] NOT NULL,
    consent_snapshot jsonb NOT NULL,
    evaluated_at timestamp with time zone,
    locked_at timestamp with time zone,
    version bigint NOT NULL,
    terminal_at timestamp with time zone,
    anchor_display_name text,
    CONSTRAINT dish_v3_legacy_context CHECK (((policy_version <> 'decision-v2'::text) OR ((anchor_id IS NOT NULL) AND (coverage_id IS NOT NULL) AND (radius_m > (0)::numeric) AND (desired_at IS NOT NULL) AND (service_mode IS NOT NULL) AND (dataset_version IS NOT NULL)))),
    CONSTRAINT dish_v3_roster_limits CHECK (((state <> ALL (ARRAY['ROUND_1'::text, 'WAITING_1'::text, 'ROUND_2'::text, 'WAITING_2'::text, 'DECIDED'::text, 'NO_CONSENSUS'::text])) OR ((locked_at IS NOT NULL) AND (evaluated_at IS NOT NULL) AND ((cardinality(roster_user_ids) >= 2) AND (cardinality(roster_user_ids) <=
CASE
    WHEN (policy_version = ANY (ARRAY['dish-decision-v3'::text, 'dish-decision-v4'::text])) THEN 20
    ELSE 8
END)) AND (jsonb_array_length(consent_snapshot) = cardinality(roster_user_ids)) AND ((policy_version = ANY (ARRAY['dish-decision-v3'::text, 'dish-decision-v4'::text])) OR (desired_at >= locked_at))))),
    CONSTRAINT rooms_budget_check CHECK (((budget IS NULL) OR ((budget -> 'min'::text) = 'null'::jsonb) OR ((budget -> 'max'::text) = 'null'::jsonb) OR (((budget ->> 'min'::text))::numeric <= ((budget ->> 'max'::text))::numeric))),
    CONSTRAINT rooms_budget_shape CHECK (((budget IS NULL) OR gm06_private.json_matches(budget, '{"type": "object", "required": ["min", "max", "currency", "unit"], "properties": {"max": {"anyOf": [{"type": "number", "minimum": 0}, {"type": "null"}]}, "min": {"anyOf": [{"type": "number", "minimum": 0}, {"type": "null"}]}, "unit": {"const": "person"}, "currency": {"const": "VND"}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT rooms_catalogue_version_shape CHECK (((catalogue_version IS NULL) OR gm06_private.json_matches(to_jsonb(catalogue_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT rooms_check CHECK ((expires_at > created_at)),
    CONSTRAINT rooms_check1 CHECK ((updated_at >= created_at)),
    CONSTRAINT rooms_check2 CHECK (((locked_at IS NULL) OR gm06_private.roster_valid(roster_user_ids, consent_snapshot))),
    CONSTRAINT rooms_check4 CHECK (((state <> 'LOBBY'::text) OR (locked_at IS NULL))),
    CONSTRAINT rooms_code_shape CHECK (((code IS NULL) OR gm06_private.json_matches(to_jsonb(code), '{"type": "string", "pattern": "^[A-HJ-NP-Z2-9]{6}$"}'::jsonb))),
    CONSTRAINT rooms_consent_snapshot_shape CHECK (((consent_snapshot IS NULL) OR gm06_private.json_matches(consent_snapshot, '{"type": "array", "items": {"type": "object", "required": ["userId", "historyConsent"], "properties": {"userId": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "historyConsent": {"type": "boolean"}}, "additionalProperties": false}}'::jsonb))),
    CONSTRAINT rooms_context_version_shape CHECK (((context_version IS NULL) OR gm06_private.json_matches(to_jsonb(context_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT rooms_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT rooms_dataset_version_shape CHECK (((dataset_version IS NULL) OR gm06_private.json_matches(to_jsonb(dataset_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT rooms_desired_at_check CHECK (isfinite(desired_at)),
    CONSTRAINT rooms_eligibility_version_shape CHECK (((eligibility_version IS NULL) OR gm06_private.json_matches(to_jsonb(eligibility_version), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT rooms_evaluated_at_check CHECK (isfinite(evaluated_at)),
    CONSTRAINT rooms_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT rooms_locked_at_check CHECK (isfinite(locked_at)),
    CONSTRAINT rooms_meal_slot_shape CHECK (((meal_slot IS NULL) OR gm06_private.json_matches(to_jsonb(meal_slot), '{"enum": ["breakfast", "lunch", "dinner", "snack"], "type": "string"}'::jsonb))),
    CONSTRAINT rooms_policy_version_shape CHECK ((policy_version = ANY (ARRAY['decision-v2'::text, 'dish-decision-v3'::text, 'dish-decision-v4'::text]))),
    CONSTRAINT rooms_pool_seed_shape CHECK (((pool_seed IS NULL) OR gm06_private.json_matches(to_jsonb(pool_seed), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT rooms_pool_version_shape CHECK (((pool_version IS NULL) OR gm06_private.json_matches(to_jsonb(pool_version), '{"type": "integer", "minimum": 1}'::jsonb))),
    CONSTRAINT rooms_radius_m_check CHECK (((radius_m)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT rooms_radius_m_check1 CHECK ((radius_m > (0)::numeric)),
    CONSTRAINT rooms_radius_m_shape CHECK (((radius_m IS NULL) OR gm06_private.json_matches(to_jsonb(radius_m), '{"type": "number", "minimum": 0}'::jsonb))),
    CONSTRAINT rooms_roster_user_ids_shape CHECK (((roster_user_ids IS NULL) OR gm06_private.json_matches(to_jsonb(roster_user_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT rooms_service_mode_shape CHECK (((service_mode IS NULL) OR gm06_private.json_matches(to_jsonb(service_mode), '{"enum": ["dine_in", "takeaway", "delivery"], "type": "string"}'::jsonb))),
    CONSTRAINT rooms_state_shape CHECK ((state = ANY (ARRAY['LOBBY'::text, 'ROUND_1'::text, 'WAITING_1'::text, 'ROUND_2'::text, 'WAITING_2'::text, 'DECIDED'::text, 'NO_CONSENSUS'::text, 'CANCELLED'::text, 'EXPIRED'::text]))),
    CONSTRAINT rooms_terminal_time CHECK (((terminal_at IS NULL) OR (isfinite(terminal_at) AND (terminal_at >= created_at)))),
    CONSTRAINT rooms_time_hint_shape CHECK (((time_hint IS NULL) OR gm06_private.json_matches(to_jsonb(time_hint), '{"enum": ["late_night"], "type": "string"}'::jsonb))),
    CONSTRAINT rooms_timezone_check CHECK (gm06_private.timezone_valid(timezone)),
    CONSTRAINT rooms_timezone_shape CHECK (((timezone IS NULL) OR gm06_private.json_matches(to_jsonb(timezone), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT rooms_updated_at_check CHECK (isfinite(updated_at)),
    CONSTRAINT rooms_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.rooms FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE rooms
COMMENT ON TABLE public.rooms IS 'core.rooms GM-06.1 / GM-04.2; member snapshot via RPC; consent/roster lock server_only';

-- CONSTRAINT: gm19_private.acks acks_pkey
ALTER TABLE ONLY gm19_private.acks
    ADD CONSTRAINT acks_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm19_private.acks acks_user_id_operation_request_id_key
ALTER TABLE ONLY gm19_private.acks
    ADD CONSTRAINT acks_user_id_operation_request_id_key UNIQUE (user_id, operation, request_id);

-- CONSTRAINT: gm19_private.pool_snapshots pool_snapshots_pkey
ALTER TABLE ONLY gm19_private.pool_snapshots
    ADD CONSTRAINT pool_snapshots_pkey PRIMARY KEY (round_dish_id);

-- CONSTRAINT: gm19_private.rate_windows rate_windows_pkey
ALTER TABLE ONLY gm19_private.rate_windows
    ADD CONSTRAINT rate_windows_pkey PRIMARY KEY (user_id, operation);

-- CONSTRAINT: public.idempotency idempotency_pkey
ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.idempotency idempotency_unique_1
ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_unique_1 UNIQUE NULLS NOT DISTINCT (user_id, operation, request_id);

-- CONSTRAINT: public.members members_id_room_id_key
ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_id_room_id_key UNIQUE (id, room_id);

-- CONSTRAINT: public.members members_pkey
ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.members members_unique_1
ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_unique_1 UNIQUE NULLS NOT DISTINCT (room_id, user_id);

-- CONSTRAINT: public.preferences preferences_pkey
ALTER TABLE ONLY public.preferences
    ADD CONSTRAINT preferences_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.preferences preferences_unique_1
ALTER TABLE ONLY public.preferences
    ADD CONSTRAINT preferences_unique_1 UNIQUE NULLS NOT DISTINCT (room_id, user_id);

-- CONSTRAINT: public.room_invitations room_invitations_pkey
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.room_invitations room_invitations_unique_1
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_unique_1 UNIQUE NULLS NOT DISTINCT (event_id);

-- CONSTRAINT: public.rooms rooms_pkey
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.rooms rooms_unique_1
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_unique_1 UNIQUE NULLS NOT DISTINCT (code);

-- INDEX: public.idempotency_expires_at_idx
CREATE INDEX idempotency_expires_at_idx ON public.idempotency USING btree (expires_at);

-- INDEX: public.idempotency_user_id_idx
CREATE INDEX idempotency_user_id_idx ON public.idempotency USING btree (user_id);

-- INDEX: public.members_room_id_idx
CREATE INDEX members_room_id_idx ON public.members USING btree (room_id);

-- INDEX: public.members_user_id_idx
CREATE INDEX members_user_id_idx ON public.members USING btree (user_id);

-- INDEX: public.preferences_category_ids_gin
CREATE INDEX preferences_category_ids_gin ON public.preferences USING gin (category_ids);

-- INDEX: public.preferences_cuisine_ids_gin
CREATE INDEX preferences_cuisine_ids_gin ON public.preferences USING gin (cuisine_ids);

-- INDEX: public.preferences_room_id_idx
CREATE INDEX preferences_room_id_idx ON public.preferences USING btree (room_id);

-- INDEX: public.preferences_user_id_idx
CREATE INDEX preferences_user_id_idx ON public.preferences USING btree (user_id);

-- INDEX: public.room_invitations_event_id_idx
CREATE INDEX room_invitations_event_id_idx ON public.room_invitations USING btree (event_id);

-- INDEX: public.room_invitations_expires_at_idx
CREATE INDEX room_invitations_expires_at_idx ON public.room_invitations USING btree (expires_at);

-- INDEX: public.room_invitations_friend_id_idx
CREATE INDEX room_invitations_friend_id_idx ON public.room_invitations USING btree (friend_id);

-- INDEX: public.room_invitations_pending_room_recipient_uq
CREATE UNIQUE INDEX room_invitations_pending_room_recipient_uq ON public.room_invitations USING btree (room_id, recipient_user_id) WHERE (state = 'pending'::text);

-- INDEX: public.room_invitations_recipient_user_id_idx
CREATE INDEX room_invitations_recipient_user_id_idx ON public.room_invitations USING btree (recipient_user_id);

-- INDEX: public.room_invitations_room_id_idx
CREATE INDEX room_invitations_room_id_idx ON public.room_invitations USING btree (room_id);

-- INDEX: public.room_invitations_sender_user_id_idx
CREATE INDEX room_invitations_sender_user_id_idx ON public.room_invitations USING btree (sender_user_id);

-- INDEX: public.rooms_anchor_id_idx
CREATE INDEX rooms_anchor_id_idx ON public.rooms USING btree (anchor_id);

-- INDEX: public.rooms_coverage_id_idx
CREATE INDEX rooms_coverage_id_idx ON public.rooms USING btree (coverage_id);

-- INDEX: public.rooms_desired_at_idx
CREATE INDEX rooms_desired_at_idx ON public.rooms USING btree (desired_at);

-- INDEX: public.rooms_expires_at_idx
CREATE INDEX rooms_expires_at_idx ON public.rooms USING btree (expires_at);

-- INDEX: public.rooms_host_user_id_idx
CREATE INDEX rooms_host_user_id_idx ON public.rooms USING btree (host_user_id);

-- INDEX: public.rooms_roster_user_ids_gin
CREATE INDEX rooms_roster_user_ids_gin ON public.rooms USING gin (roster_user_ids);

-- INDEX: public.rooms_terminal_at_idx
CREATE INDEX rooms_terminal_at_idx ON public.rooms USING btree (terminal_at);

-- TRIGGER: public.preferences gm06_preferences_nested_fk
CREATE CONSTRAINT TRIGGER gm06_preferences_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.preferences DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"preferences","path":["cuisine_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"preferences","path":["category_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"}]');

-- TRIGGER: public.idempotency gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.idempotency FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.preferences gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.preferences FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.rooms gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.rooms FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.rooms gm06_rooms_nested_fk
CREATE CONSTRAINT TRIGGER gm06_rooms_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.rooms DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"rooms","path":["roster_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"},{"table":"rooms","path":["consent_snapshot","[]","userId"],"target_schema":"auth","target":"users","key":"id"}]');

-- TRIGGER: public.room_invitations gm17_invitation_ref
CREATE TRIGGER gm17_invitation_ref AFTER INSERT ON public.room_invitations FOR EACH ROW EXECUTE FUNCTION gm17_private.register_reference('invitation_refs');

-- TRIGGER: public.rooms gm17_room_ref
CREATE TRIGGER gm17_room_ref AFTER INSERT ON public.rooms FOR EACH ROW EXECUTE FUNCTION gm17_private.register_reference('room_refs');

-- TRIGGER: public.rooms gm17_terminal_clock
CREATE TRIGGER gm17_terminal_clock BEFORE INSERT OR UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION gm17_private.terminal_clock();

-- TRIGGER: public.idempotency idempotency_version_guard
CREATE TRIGGER idempotency_version_guard BEFORE UPDATE ON public.idempotency FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.members members_version_guard
CREATE TRIGGER members_version_guard BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.preferences preferences_relation_guard
CREATE CONSTRAINT TRIGGER preferences_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.preferences DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.preferences preferences_version_guard
CREATE TRIGGER preferences_version_guard BEFORE UPDATE ON public.preferences FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.room_invitations room_invitations_version_guard
CREATE TRIGGER room_invitations_version_guard BEFORE UPDATE ON public.room_invitations FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.rooms rooms_version_guard
CREATE TRIGGER rooms_version_guard BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: gm19_private.acks acks_idempotency_id_fkey
ALTER TABLE ONLY gm19_private.acks
    ADD CONSTRAINT acks_idempotency_id_fkey FOREIGN KEY (idempotency_id) REFERENCES public.idempotency(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm19_private.acks acks_user_id_fkey
ALTER TABLE ONLY gm19_private.acks
    ADD CONSTRAINT acks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm19_private.rate_windows rate_windows_user_id_fkey
ALTER TABLE ONLY gm19_private.rate_windows
    ADD CONSTRAINT rate_windows_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.idempotency idempotency_result_ref_fk
ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_result_ref_fk FOREIGN KEY (result_ref_id) REFERENCES gm17_private.result_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.idempotency idempotency_room_ref_fk
ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_room_ref_fk FOREIGN KEY (room_ref_id) REFERENCES gm17_private.room_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.idempotency idempotency_user_id_fk
ALTER TABLE ONLY public.idempotency
    ADD CONSTRAINT idempotency_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.members members_room_id_fk
ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.members members_user_id_fk
ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.preferences preferences_room_id_fk
ALTER TABLE ONLY public.preferences
    ADD CONSTRAINT preferences_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.preferences preferences_user_id_fk
ALTER TABLE ONLY public.preferences
    ADD CONSTRAINT preferences_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.room_invitations room_invitations_event_ref_fk
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_event_ref_fk FOREIGN KEY (event_id) REFERENCES gm17_private.event_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.room_invitations room_invitations_friend_ref_fk
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_friend_ref_fk FOREIGN KEY (friend_id) REFERENCES gm22_private.friend_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.room_invitations room_invitations_recipient_user_id_fk
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_recipient_user_id_fk FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.room_invitations room_invitations_room_id_fk
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.room_invitations room_invitations_sender_user_id_fk
ALTER TABLE ONLY public.room_invitations
    ADD CONSTRAINT room_invitations_sender_user_id_fk FOREIGN KEY (sender_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.rooms rooms_anchor_id_coverage_id_fkey
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_anchor_id_coverage_id_fkey FOREIGN KEY (anchor_id, coverage_id) REFERENCES public.public_anchors(anchor_id, coverage_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.rooms rooms_anchor_id_fk
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_anchor_id_fk FOREIGN KEY (anchor_id) REFERENCES public.public_anchors(anchor_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.rooms rooms_coverage_id_fk
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_coverage_id_fk FOREIGN KEY (coverage_id) REFERENCES public.coverage_areas(area_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.rooms rooms_dataset_version_fkey
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_dataset_version_fkey FOREIGN KEY (dataset_version) REFERENCES public.dataset_versions(dataset_version) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.rooms rooms_host_user_id_fk
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_host_user_id_fk FOREIGN KEY (host_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm19_private.acks
ALTER TABLE gm19_private.acks ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm19_private.rate_windows
ALTER TABLE gm19_private.rate_windows ENABLE ROW LEVEL SECURITY;

-- POLICY: public.members gm17_member_roster
CREATE POLICY gm17_member_roster ON public.members FOR SELECT TO authenticated USING (gm17_private.is_member(room_id));

-- POLICY: public.preferences gm17_preferences_self
CREATE POLICY gm17_preferences_self ON public.preferences FOR SELECT TO authenticated USING (((user_id = auth.uid()) AND gm17_private.is_member(room_id)));

-- POLICY: public.room_invitations gm17_room_invite_pair
CREATE POLICY gm17_room_invite_pair ON public.room_invitations FOR SELECT TO authenticated USING (gm17_private.invitation_live(id));

-- POLICY: public.rooms gm17_room_member
CREATE POLICY gm17_room_member ON public.rooms FOR SELECT TO authenticated USING (gm17_private.is_member(id));

-- ROW SECURITY: public.idempotency
ALTER TABLE public.idempotency ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.members
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.preferences
ALTER TABLE public.preferences ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.room_invitations
ALTER TABLE public.room_invitations ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.rooms
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm19_private.ack_lookup(operation_name text, request_key uuid, payload_key text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.allow_call(operation_name text, limit_value integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.apply_lobby_pool(room_key uuid, data jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.code() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.context_json(anchor text, radius jsonb, target text, mode text, meal text, hint text, budget_value jsonb, avoid boolean) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.error(code text, status integer, room uuid, request_id uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.hash_payload(payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.persist_pool(room_key uuid, pool jsonb, pool_version_key bigint, dataset_version_key text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.pool_for_room(room_key uuid, trusted_recent_dish_ids uuid[], trusted_context jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.pool_without_history(room_key uuid, trusted_recent_dish_ids uuid[], trusted_context jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.refresh_lobby_pool(room_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.replay_or_reused(ack jsonb, room uuid, request_id uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.request_uuid(value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.require_auth() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.room_guard(room uuid, expected bigint, host_only boolean) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.save_ack(operation_name text, request_key uuid, payload_key text, room_key uuid, result_key uuid, expected_version_key bigint, server_version_key bigint, response_value jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm19_private.uuid_or_null(value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.room_invitations from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.room_invitations to service_role;
grant select (created_at) on table public.room_invitations to authenticated;
grant select (expires_at) on table public.room_invitations to authenticated;
grant select (id) on table public.room_invitations to authenticated;
grant select (recipient_user_id) on table public.room_invitations to authenticated;
grant select (responded_at) on table public.room_invitations to authenticated;
grant select (room_id) on table public.room_invitations to authenticated;
grant select (sender_user_id) on table public.room_invitations to authenticated;
grant select (state) on table public.room_invitations to authenticated;
grant select (version) on table public.room_invitations to authenticated;
revoke all on function gm22_private.room_projection(inv public.room_invitations) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.room_projection(inv public.room_invitations) to public;
revoke all on function public.accept_room_invite("requestId" text, invitation_id text, display_name text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.accept_room_invite("requestId" text, invitation_id text, display_name text) to authenticated;
revoke all on function public.cancel_room("requestId" text, room_id text, expected_version bigint, confirm_cancel boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.cancel_room("requestId" text, room_id text, expected_version bigint, confirm_cancel boolean) to authenticated;
revoke all on function public.create_room("requestId" text, display_name text, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, budget jsonb, avoid_recent boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.create_room("requestId" text, display_name text, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, budget jsonb, avoid_recent boolean) to authenticated;
revoke all on function public.get_room_snapshot(room_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_room_snapshot(room_id text) to authenticated;
revoke all on function public.invite_to_room("requestId" text, room_id text, partner_id text, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.invite_to_room("requestId" text, room_id text, partner_id text, expected_version bigint) to authenticated;
revoke all on function public.join_room("requestId" text, code text, display_name text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.join_room("requestId" text, code text, display_name text) to authenticated;
revoke all on function public.leave_room("requestId" text, room_id text, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.leave_room("requestId" text, room_id text, expected_version bigint) to authenticated;
revoke all on function public.reject_room_invite("requestId" text, invitation_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.reject_room_invite("requestId" text, invitation_id text) to authenticated;
revoke all on function public.remove_room_member("requestId" text, room_ref text, member_ref text, expected_version bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.remove_room_member("requestId" text, room_ref text, member_ref text, expected_version bigint) to authenticated;
revoke all on function public.set_ready("requestId" text, room_id text, expected_version bigint, ready boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.set_ready("requestId" text, room_id text, expected_version bigint, ready boolean) to authenticated;
revoke all on function public.update_context("requestId" text, room_id text, expected_version bigint, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, budget jsonb, avoid_recent boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.update_context("requestId" text, room_id text, expected_version bigint, anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, budget jsonb, avoid_recent boolean) to authenticated;
revoke all on function public.update_preferences("requestId" text, room_id text, expected_version bigint, cuisine_ids uuid[], category_ids uuid[], temperature text, flavor jsonb, history_consent boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.update_preferences("requestId" text, room_id text, expected_version bigint, cuisine_ids uuid[], category_ids uuid[], temperature text, flavor jsonb, history_consent boolean) to authenticated;
revoke all on table gm19_private.acks from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm19_private.pool_snapshots from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm19_private.rate_windows from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.idempotency from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.idempotency to service_role;
revoke all on table public.members from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.members to service_role;
grant select (id) on table public.members to authenticated;
grant select (joined_at) on table public.members to authenticated;
grant select (left_at) on table public.members to authenticated;
grant select (nickname) on table public.members to authenticated;
grant select (ready) on table public.members to authenticated;
grant select (room_id) on table public.members to authenticated;
grant select (user_id) on table public.members to authenticated;
grant select (version) on table public.members to authenticated;
revoke all on table public.preferences from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.preferences to service_role;
grant select (category_ids) on table public.preferences to authenticated;
grant select (cuisine_ids) on table public.preferences to authenticated;
grant select (flavor) on table public.preferences to authenticated;
grant select (id) on table public.preferences to authenticated;
grant select (room_id) on table public.preferences to authenticated;
grant select (temperature) on table public.preferences to authenticated;
grant select (updated_at) on table public.preferences to authenticated;
grant select (user_id) on table public.preferences to authenticated;
grant select (version) on table public.preferences to authenticated;
revoke all on table public.rooms from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.rooms to service_role;
grant select (anchor_id) on table public.rooms to authenticated;
grant select (avoid_recent) on table public.rooms to authenticated;
grant select (budget) on table public.rooms to authenticated;
grant select (catalogue_version) on table public.rooms to authenticated;
grant select (code) on table public.rooms to authenticated;
grant select (context_version) on table public.rooms to authenticated;
grant select (coverage_id) on table public.rooms to authenticated;
grant select (created_at) on table public.rooms to authenticated;
grant select (dataset_version) on table public.rooms to authenticated;
grant select (desired_at) on table public.rooms to authenticated;
grant select (eligibility_version) on table public.rooms to authenticated;
grant select (evaluated_at) on table public.rooms to authenticated;
grant select (expires_at) on table public.rooms to authenticated;
grant select (host_user_id) on table public.rooms to authenticated;
grant select (id) on table public.rooms to authenticated;
grant select (locked_at) on table public.rooms to authenticated;
grant select (meal_slot) on table public.rooms to authenticated;
grant select (policy_version) on table public.rooms to authenticated;
grant select (pool_version) on table public.rooms to authenticated;
grant select (radius_m) on table public.rooms to authenticated;
grant select (service_mode) on table public.rooms to authenticated;
grant select (state) on table public.rooms to authenticated;
grant select (time_hint) on table public.rooms to authenticated;
grant select (timezone) on table public.rooms to authenticated;
grant select (updated_at) on table public.rooms to authenticated;
grant select (version) on table public.rooms to authenticated;

commit;
