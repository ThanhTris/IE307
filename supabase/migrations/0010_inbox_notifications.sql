-- 0010_inbox_notifications: Hộp thư, thông báo, thiết bị và sự kiện.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0025_notifications, 0038_gm23_canonical_notifications, 0041_gm28_inbox_read_all, 0043_inbox_sender_names, 0044_inbox_mark_item_read, 0045_inbox_hide_answered_invites, 0052_inbox_friend_accepted, 0053_inbox_realtime, 0059_gm43_result_notification_metadata.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm23_private.device_deliveries()
CREATE FUNCTION gm23_private.device_deliveries() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare event_row record;
begin
  if new.active and new.permission='granted' and new.push_token is not null then
    for event_row in select e.id,e.expires_at from public.events e
      where e.kind in ('ROOM_INVITED','ROOM_RESULT_READY') and new.user_id=any(e.recipient_user_ids) and e.expires_at>clock_timestamp() loop
      perform gm23_private.ensure_delivery(event_row.id,new.user_id,new.id,new.registration_generation,event_row.expires_at);
    end loop;
  end if;
  return new;
end $$;

-- FUNCTION: gm23_private.ensure_delivery(uuid, uuid, uuid, bigint, timestamp with time zone)
CREATE FUNCTION gm23_private.ensure_delivery(event_key uuid, recipient uuid, device_key uuid, generation_key bigint, expiry timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare delivery_key uuid;
begin
  if expiry<=clock_timestamp() then return; end if;
  insert into public.deliveries(id,event_id,recipient_user_id,device_id,state,attempts,ticket_id,receipt_id,last_attempt_at,expires_at,version)
    values(gen_random_uuid(),event_key,recipient,device_key,'pending',0,null,null,null,least(expiry,clock_timestamp()+interval '7 days'),1)
    on conflict (event_id,recipient_user_id,device_id) do update set
      state=case when public.deliveries.state in ('expired','failed') and public.deliveries.expires_at>clock_timestamp()
        and exists(select 1 from gm23_private.delivery_meta existing_meta where existing_meta.delivery_id=public.deliveries.id and existing_meta.registration_generation is distinct from generation_key)
        then 'pending' else public.deliveries.state end,
      attempts=case when public.deliveries.state in ('expired','failed') and public.deliveries.expires_at>clock_timestamp()
        and exists(select 1 from gm23_private.delivery_meta existing_meta where existing_meta.delivery_id=public.deliveries.id and existing_meta.registration_generation is distinct from generation_key)
        then 0 else public.deliveries.attempts end,
      ticket_id=case when public.deliveries.state in ('expired','failed') and public.deliveries.expires_at>clock_timestamp()
        and exists(select 1 from gm23_private.delivery_meta existing_meta where existing_meta.delivery_id=public.deliveries.id and existing_meta.registration_generation is distinct from generation_key)
        then null else public.deliveries.ticket_id end,
      receipt_id=case when public.deliveries.state in ('expired','failed') and public.deliveries.expires_at>clock_timestamp()
        and exists(select 1 from gm23_private.delivery_meta existing_meta where existing_meta.delivery_id=public.deliveries.id and existing_meta.registration_generation is distinct from generation_key)
        then null else public.deliveries.receipt_id end,
      last_attempt_at=case when public.deliveries.state in ('expired','failed') and public.deliveries.expires_at>clock_timestamp()
        and exists(select 1 from gm23_private.delivery_meta existing_meta where existing_meta.delivery_id=public.deliveries.id and existing_meta.registration_generation is distinct from generation_key)
        then null else public.deliveries.last_attempt_at end,
      expires_at=least(public.deliveries.expires_at,excluded.expires_at),
      version=public.deliveries.version+1
    returning id into delivery_key;
  if delivery_key is not null then
    insert into gm23_private.delivery_meta(delivery_id,registration_generation,next_attempt_at)
      values(delivery_key,generation_key,clock_timestamp()) on conflict (delivery_id) do update set
        registration_generation=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation then excluded.registration_generation else gm23_private.delivery_meta.registration_generation end,
        next_attempt_at=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation
          and exists(select 1 from public.deliveries delivery_state where delivery_state.id=delivery_key and delivery_state.state='pending') then clock_timestamp() else gm23_private.delivery_meta.next_attempt_at end,
        lease_id=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation
          and exists(select 1 from public.deliveries delivery_state where delivery_state.id=delivery_key and delivery_state.state='pending') then null else gm23_private.delivery_meta.lease_id end,
        lease_until=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation
          and exists(select 1 from public.deliveries delivery_state where delivery_state.id=delivery_key and delivery_state.state='pending') then null else gm23_private.delivery_meta.lease_until end,
        last_error=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation
          and exists(select 1 from public.deliveries delivery_state where delivery_state.id=delivery_key and delivery_state.state='pending') then null else gm23_private.delivery_meta.last_error end,
        version=case when gm23_private.delivery_meta.registration_generation is distinct from excluded.registration_generation then gm23_private.delivery_meta.version+1 else gm23_private.delivery_meta.version end;
  end if;
end $$;

-- FUNCTION: gm23_private.error(text, integer, uuid, uuid)
CREATE FUNCTION gm23_private.error(code text, status integer, room uuid DEFAULT NULL::uuid, request_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm23_private'
    AS $$
begin
  perform set_config('response.status',status::text,true);
  return jsonb_build_object('ok',false,'messageKey',code,'requestId',request_id,
    'roomId',room,'error',jsonb_build_object('messageKey',code),
    'retryAfterSeconds',case when status=429 then 60 else null end);
end $$;

-- FUNCTION: gm23_private.event_deliveries()
CREATE FUNCTION gm23_private.event_deliveries() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare person uuid; device_row record;
begin
  if new.kind not in ('ROOM_INVITED','ROOM_RESULT_READY') then return new; end if;
  foreach person in array new.recipient_user_ids loop
    for device_row in select id,registration_generation from public.devices
      where user_id=person and active and permission='granted' and push_token is not null loop
      perform gm23_private.ensure_delivery(new.id,person,device_row.id,device_row.registration_generation,new.expires_at);
    end loop;
  end loop;
  return new;
end $$;

-- FUNCTION: gm23_private.expo_token(text)
CREATE FUNCTION gm23_private.expo_token(value text) RETURNS boolean
    LANGUAGE sql IMMUTABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
  select value is not null and length(value) between 20 and 256
    and value !~ '[[:cntrl:]]'
    and value ~ '^(ExponentPushToken|ExpoPushToken)\[[^]]+\]$'
$_$;

-- FUNCTION: gm23_private.jwt_session()
CREATE FUNCTION gm23_private.jwt_session() RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare claims jsonb; value text;
begin
  claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
  value:=claims->>'session_id';
  return gm19_private.uuid_or_null(value);
exception when others then return null;
end $$;

-- FUNCTION: gm23_private.materialize_terminal(uuid)
CREATE FUNCTION gm23_private.materialize_terminal(key uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare source gm20_canonical_private.terminal_outbox%rowtype; audience uuid[]; event_key uuid; person uuid;
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 select * into source from gm20_canonical_private.terminal_outbox where result_id=key for update;
 if not found or source.expires_at<=clock_timestamp() then return; end if;
 if exists(select 1 from gm23_private.canonical_notifications where result_id=key) then return; end if;
 select array_agg(user_id order by user_id) into audience from gm20_canonical_private.outbox_audience where result_id=key;
 if audience is null or audience is distinct from (select array_agg(user_id order by user_id) from gm06_canonical.result_members where result_id=key) then
  raise sqlstate '23514' using message='GM23_CANONICAL_AUDIENCE_MISMATCH';
 end if;
 event_key:=gen_random_uuid();
 insert into public.events(id,kind,room_id,invitation_id,result_id,recipient_user_ids,dedupe_key,created_at,expires_at,version)
 values(event_key,'ROOM_RESULT_READY',source.room_ref_id,null,key,audience,'gm23-canonical-result:'||key,source.created_at,least(source.expires_at,source.created_at+interval '7 days'),1);
 insert into gm23_private.canonical_notifications values(key,event_key,source.status,source.contract_version,source.version);
 foreach person in array audience loop
  insert into public.inbox(id,owner_user_id,event_id,read_at,created_at,expires_at,version)
  values(gen_random_uuid(),person,event_key,null,source.created_at,least(source.expires_at,source.created_at+interval '7 days'),1)
  on conflict(owner_user_id,event_id) do nothing;
 end loop;
end $$;

-- FUNCTION: gm23_private.notification_metadata(uuid)
CREATE FUNCTION gm23_private.notification_metadata(event_key uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select coalesce(
  (select jsonb_build_object('status',n.status,'contractVersion',n.contract_version,'eventVersion',n.event_version)
   from gm23_private.canonical_notifications n where n.event_id=event_key),
  (select jsonb_build_object('status',r.projection->>'status',
    'contractVersion',r.projection->>'contractVersion','eventVersion',e.version)
   from public.events e join dish_v4_private.results r on r.id=e.dish_v4_result_id and r.room_id=e.room_id
   where e.id=event_key and e.kind='ROOM_RESULT_READY'
     and r.projection->>'status' in ('DECIDED','NO_CONSENSUS')
     and nullif(r.projection->>'contractVersion','') is not null)
 )
$$;

-- FUNCTION: gm23_private.service_only()
CREATE FUNCTION gm23_private.service_only() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare claims jsonb; role_value text;
begin
  -- PostgREST exposes the role both as the legacy scalar GUC and, depending
  -- on the gateway version, only inside request.jwt.claims. Accept either
  -- representation but never trust a caller supplied body field.
  role_value:=nullif(current_setting('request.jwt.claim.role',true),'');
  if role_value is null then
    claims:=coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
    role_value:=claims->>'role';
  end if;
  if role_value<>'service_role' then
    raise sqlstate 'PT403' using message='SENDER_FORBIDDEN';
  end if;
end $$;

-- FUNCTION: gm23_private.session_valid(uuid, uuid)
CREATE FUNCTION gm23_private.session_valid(user_key uuid, session_key uuid) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if session_key is null then return false; end if;
  -- The disposable SQL fixture has only auth.users/auth.uid. Real GoTrue
  -- installations expose auth.sessions, where not_after is checked.
  if to_regclass('auth.sessions') is null then return exists(select 1 from auth.users where id=user_key);
  end if;
  return exists(select 1 from auth.sessions s where s.id=session_key and s.user_id=user_key
    and (s.not_after is null or s.not_after>clock_timestamp()));
end $$;

-- FUNCTION: gm23_private.terminal_notification()
CREATE FUNCTION gm23_private.terminal_notification() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin perform gm23_private.materialize_terminal(new.result_id); return new; end $$;

-- FUNCTION: public.claim_push_deliveries(integer)
CREATE FUNCTION public.claim_push_deliveries(batch_size integer DEFAULT 100) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare delivery_row record; meta gm23_private.delivery_meta%rowtype; lease uuid; rows jsonb:='[]'::jsonb; now_at timestamptz:=clock_timestamp();
begin
  perform gm23_private.service_only();
  if batch_size is null or batch_size<1 or batch_size>100 then raise sqlstate '22023' using message='INVALID_INPUT'; end if;
  for delivery_row in select delivery_src.id,delivery_src.event_id,delivery_src.recipient_user_id,delivery_src.device_id,delivery_src.attempts,delivery_src.expires_at,event_src.kind,event_src.room_id,event_src.invitation_id,coalesce(event_src.dish_v4_result_id,event_src.result_id) as result_id,event_src.dedupe_key,device_src.push_token,device_src.registration_generation,device_src.session_id
    from public.deliveries delivery_src join public.events event_src on event_src.id=delivery_src.event_id join public.devices device_src on device_src.id=delivery_src.device_id
    join gm23_private.delivery_meta meta_src on meta_src.delivery_id=delivery_src.id
    where (event_src.kind='ROOM_RESULT_READY' or (event_src.kind='ROOM_INVITED' and exists(select 1 from public.room_invitations live_inv join public.rooms live_room on live_room.id=live_inv.room_id where live_inv.id=event_src.invitation_id and live_inv.state='pending' and live_inv.expires_at>now_at and live_room.state='LOBBY' and live_room.expires_at>now_at))) and event_src.expires_at>now_at and delivery_src.state='pending' and delivery_src.ticket_id is null and delivery_src.expires_at>now_at
      and meta_src.next_attempt_at<=now_at and (meta_src.lease_until is null or meta_src.lease_until<=now_at)
      and device_src.active and device_src.permission='granted' and device_src.push_token is not null
      and gm23_private.session_valid(device_src.user_id,device_src.session_id)
    order by delivery_src.id for update of delivery_src,meta_src skip locked limit batch_size loop
    lease:=gen_random_uuid();
    update gm23_private.delivery_meta set lease_id=lease,lease_until=now_at+interval '120 seconds',
      registration_generation=delivery_row.registration_generation,last_error=null,version=gm23_private.delivery_meta.version+1 where gm23_private.delivery_meta.delivery_id=delivery_row.id returning * into meta;
    update public.deliveries set attempts=public.deliveries.attempts+1,last_attempt_at=now_at,version=public.deliveries.version+1 where public.deliveries.id=delivery_row.id;
    rows:=rows||jsonb_build_array(jsonb_build_object('deliveryId',delivery_row.id,'leaseId',lease,'leaseUntil',meta.lease_until,'eventId',delivery_row.event_id,
      'kind',delivery_row.kind,'roomId',delivery_row.room_id,'invitationId',delivery_row.invitation_id,'resultId',delivery_row.result_id,
      'dedupeKey',delivery_row.dedupe_key,'token',delivery_row.push_token,'registrationGeneration',delivery_row.registration_generation,
      'attempt',delivery_row.attempts+1,'expiresAt',delivery_row.expires_at)||coalesce(gm23_private.notification_metadata(delivery_row.event_id),'{}'::jsonb));
  end loop;
  return rows;
exception when sqlstate 'PT403' then raise;
end $$;

-- FUNCTION: public.claim_push_receipts(integer)
CREATE FUNCTION public.claim_push_receipts(batch_size integer DEFAULT 100) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare receipt_row record; m gm23_private.delivery_meta%rowtype; lease uuid; rows jsonb:='[]'::jsonb; now_at timestamptz:=clock_timestamp();
begin
  perform gm23_private.service_only();
  if batch_size is null or batch_size<1 or batch_size>100 then raise sqlstate '22023' using message='INVALID_INPUT'; end if;
  for receipt_row in select delivery_src.id,delivery_src.ticket_id,delivery_src.expires_at
    from public.deliveries delivery_src join gm23_private.delivery_meta meta_src on meta_src.delivery_id=delivery_src.id
    where delivery_src.ticket_id is not null and delivery_src.receipt_id is null and delivery_src.expires_at>now_at
      and meta_src.provider_ticket_at<=now_at-interval '15 minutes'
      and (meta_src.lease_until is null or meta_src.lease_until<=now_at)
    order by delivery_src.id for update of delivery_src,meta_src skip locked limit batch_size loop
    lease:=gen_random_uuid();
    update gm23_private.delivery_meta set lease_id=lease,lease_until=now_at+interval '120 seconds',version=gm23_private.delivery_meta.version+1 where gm23_private.delivery_meta.delivery_id=receipt_row.id returning * into m;
    rows:=rows||jsonb_build_array(jsonb_build_object('deliveryId',receipt_row.id,'leaseId',lease,'leaseUntil',m.lease_until,'ticketId',receipt_row.ticket_id,'expiresAt',receipt_row.expires_at));
  end loop;
  return rows;
end $$;

-- FUNCTION: public.complete_push_delivery(uuid, uuid, text)
CREATE FUNCTION public.complete_push_delivery(delivery_id uuid, lease_id uuid, ticket_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare m gm23_private.delivery_meta%rowtype; d public.deliveries%rowtype;
begin
  perform gm23_private.service_only();
  if ticket_id is null or length(btrim(ticket_id))<1 or length(ticket_id)>256 then raise sqlstate '22023' using message='INVALID_INPUT'; end if;
  select * into m from gm23_private.delivery_meta where gm23_private.delivery_meta.delivery_id=complete_push_delivery.delivery_id for update;
  if not found or m.lease_id is distinct from complete_push_delivery.lease_id or m.lease_until<=clock_timestamp() then return jsonb_build_object('ok',false,'messageKey','LEASE_LOST'); end if;
  select * into d from public.deliveries where id=complete_push_delivery.delivery_id for update;
  if d.id is null or not exists(select 1 from public.devices dev where dev.id=d.device_id and dev.registration_generation=m.registration_generation and dev.active) then
    update public.deliveries set state='expired',version=public.deliveries.version+1 where public.deliveries.id=d.id; return jsonb_build_object('ok',false,'messageKey','REGISTRATION_REVOKED');
  end if;
  update public.deliveries set ticket_id=complete_push_delivery.ticket_id,version=public.deliveries.version+1 where public.deliveries.id=d.id;
  update gm23_private.delivery_meta set provider_ticket_at=clock_timestamp(),lease_id=null,lease_until=null,version=gm23_private.delivery_meta.version+1 where gm23_private.delivery_meta.delivery_id=d.id;
  return jsonb_build_object('ok',true);
end $$;

-- FUNCTION: public.fail_push_delivery(uuid, uuid, text, integer)
CREATE FUNCTION public.fail_push_delivery(delivery_id uuid, lease_id uuid, reason text, retry_after_seconds integer DEFAULT NULL::integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare m gm23_private.delivery_meta%rowtype; d public.deliveries%rowtype; delay_seconds integer;
begin
  perform gm23_private.service_only();
  select * into m from gm23_private.delivery_meta where gm23_private.delivery_meta.delivery_id=fail_push_delivery.delivery_id for update;
  if not found or m.lease_id is distinct from fail_push_delivery.lease_id or m.lease_until<=clock_timestamp() then return jsonb_build_object('ok',false,'messageKey','LEASE_LOST'); end if;
  select * into d from public.deliveries where id=fail_push_delivery.delivery_id for update;
  if d.id is null then return jsonb_build_object('ok',false,'messageKey','DELIVERY_GONE'); end if;
  delay_seconds:=greatest(60,least(3600,coalesce(retry_after_seconds,(power(2,greatest(d.attempts-1,0))::integer*60))));
  if d.expires_at<=clock_timestamp() or d.attempts>=5 or lower(coalesce(reason,'')) in ('devicenotregistered','invalidcredential','invalidinput') then
    update public.deliveries set state=case when d.expires_at<=clock_timestamp() then 'expired' else 'failed' end,version=public.deliveries.version+1 where public.deliveries.id=d.id;
  end if;
  if lower(coalesce(reason,''))='devicenotregistered' then
    update public.devices set active=false,push_token=null,permission='unknown',registration_generation=public.devices.registration_generation+1,version=public.devices.version+1
      where public.devices.id=d.device_id and public.devices.registration_generation=m.registration_generation;
  end if;
  update gm23_private.delivery_meta set last_error=left(coalesce(reason,'provider_error'),256),next_attempt_at=clock_timestamp()+make_interval(secs=>delay_seconds),lease_id=null,lease_until=null,version=gm23_private.delivery_meta.version+1 where gm23_private.delivery_meta.delivery_id=d.id;
  return jsonb_build_object('ok',true,'retryAfterSeconds',delay_seconds);
end $$;

-- FUNCTION: public.list_partner_inbox(text)
CREATE FUNCTION public.list_partner_inbox(cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare rows jsonb;
begin
  rows := public.list_partner_inbox_before_notification_text(cursor);
  if jsonb_typeof(rows) <> 'array' then return rows; end if;
  return coalesce((
    select jsonb_agg(
      case
        when src.kind = 'FRIEND_ACCEPTED' then jsonb_build_object(
          'id', v->'id', 'eventId', v->'eventId', 'type', 'friend_accepted',
          'title', 'Kết bạn thành công',
          'body', coalesce(accepter.name, 'Một người bạn') || ' đã chấp nhận lời mời kết bạn của bạn',
          'read', v->'read', 'metadata', jsonb_build_object('invitationId', src.friend_invitation_id::text), 'createdAt', v->'createdAt')
        when v->>'type' = 'room_invite' and room_sender.name is not null
          then jsonb_set(jsonb_set(v, '{title}', to_jsonb(room_sender.name)), '{body}', to_jsonb('rủ bạn đi ăn'::text))
        when v->>'type' = 'room_result' and res.status = 'DECIDED' and res.dish is not null
          then jsonb_set(jsonb_set(v, '{title}', to_jsonb('Đã chốt món'::text)), '{body}', to_jsonb('Nhóm chọn: ' || res.dish))
        when v->>'type' = 'room_result' and res.status = 'NO_CONSENSUS'
          then jsonb_set(jsonb_set(v, '{title}', to_jsonb('Chưa chốt được món'::text)), '{body}', to_jsonb('Phòng kết thúc mà chưa có món chung'::text))
        else v
      end order by ord)
    from jsonb_array_elements(rows) with ordinality t(v, ord)
    left join lateral (
      select e.kind, e.friend_invitation_id
      from public.inbox i join public.events e on e.id = i.event_id
      where i.id::text = v->>'id'
    ) src on true
    left join lateral (
      select p.display_name as name
      from public.friend_invitations f join public.profiles p on p.user_id = f.recipient_user_id
      where src.kind = 'FRIEND_ACCEPTED' and f.id = src.friend_invitation_id
    ) accepter on true
    left join lateral (
      select p.display_name as name
      from public.room_invitations r join public.profiles p on p.user_id = r.sender_user_id
      where v->>'type' = 'room_invite' and r.id::text = v->'metadata'->>'invitationId'
    ) room_sender on true
    left join lateral (
      select * from (
        select r.status,
          (select d->>'name' from jsonb_array_elements(r.locked_pool) d where d->>'dishId' = r.winner_dish_id::text limit 1) as dish
        from gm06_canonical.results r
        where v->>'type' = 'room_result' and r.result_id::text = v->'metadata'->>'resultId'
        union all
        select case when r4.winner_dish_id is null then 'NO_CONSENSUS' else 'DECIDED' end, r4.projection->'winner'->>'name'
        from dish_v4_private.results r4
        where v->>'type' = 'room_result' and r4.id::text = v->'metadata'->>'resultId'
      ) found limit 1
    ) res on true
  ), '[]'::jsonb);
end $$;

-- FUNCTION: public.list_partner_inbox_before_gm23_canonical(text)
CREATE FUNCTION public.list_partner_inbox_before_gm23_canonical(cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); cursor_id uuid;
begin
 if not gm19_private.allow_call('list_partner_inbox',60) then return gm22_private.social_error('RATE_LIMITED',429); end if;
 if cursor is not null then begin cursor_id:=cursor::uuid; exception when others then return gm22_private.social_error('INVALID_INPUT',400); end; end if;
 if cursor_id is not null and not exists(select 1 from public.inbox where id=cursor_id and owner_user_id=caller) then return gm22_private.social_error('NOT_MEMBER',403); end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',q.id::text,'eventId',q.event_id::text,
  'type',case when q.kind='FRIEND_INVITED' then 'friend_invite' when q.kind='ROOM_INVITED' then 'room_invite' else 'room_result' end,
  'title',case when q.kind='FRIEND_INVITED' then 'Lời mời kết bạn' when q.kind='ROOM_INVITED' then 'Lời mời vào phòng' else 'Kết quả phòng đã sẵn sàng' end,
  'body',case when q.kind='FRIEND_INVITED' then 'Bạn có lời mời kết bạn mới' when q.kind='ROOM_INVITED' then 'Bạn có lời mời vào phòng mới' else 'Phòng của bạn đã có kết quả' end,
  'read',q.read_at is not null,'metadata',case when q.kind='FRIEND_INVITED' then jsonb_build_object('invitationId',q.friend_invitation_id::text)
   when q.kind='ROOM_INVITED' then jsonb_build_object('invitationId',q.invitation_id::text,'roomId',q.room_id::text)
   else jsonb_build_object('roomId',q.room_id::text,'resultId',coalesce(q.dish_v4_result_id,q.result_id)::text) end,'createdAt',q.created_at) order by q.id desc)
  from (select i.id,i.event_id,i.read_at,i.created_at,e.kind,e.friend_invitation_id,e.invitation_id,e.room_id,e.result_id,e.dish_v4_result_id
   from public.inbox i join public.events e on e.id=i.event_id where i.owner_user_id=caller and i.expires_at>statement_timestamp()
    and (cursor_id is null or i.id<cursor_id) order by i.id desc limit 50) q),'[]'::jsonb);
exception when sqlstate 'PT401' then return gm22_private.social_error('AUTH_REQUIRED',401); end $$;

-- FUNCTION: public.list_partner_inbox_before_hide_answered(text)
CREATE FUNCTION public.list_partner_inbox_before_hide_answered(cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare rows jsonb;
begin
  rows := public.list_partner_inbox_before_sender_names(cursor);
  if jsonb_typeof(rows) <> 'array' then return rows; end if;
  return coalesce((
    select jsonb_agg(
      case
        when v->>'type' = 'friend_invite' and sender.name is not null
          then jsonb_set(jsonb_set(v, '{title}', to_jsonb(sender.name)), '{body}', to_jsonb('muốn kết bạn với bạn'::text))
        when v->>'type' = 'room_invite' and room_sender.name is not null
          then jsonb_set(jsonb_set(v, '{title}', to_jsonb(room_sender.name)), '{body}', to_jsonb('mời bạn vào phòng'::text))
        else v
      end order by ord)
    from jsonb_array_elements(rows) with ordinality t(v, ord)
    left join lateral (
      select p.display_name as name
      from public.friend_invitations f join public.profiles p on p.user_id = f.sender_user_id
      where v->>'type' = 'friend_invite' and f.id::text = v->'metadata'->>'invitationId'
    ) sender on true
    left join lateral (
      select p.display_name as name
      from public.room_invitations r join public.profiles p on p.user_id = r.sender_user_id
      where v->>'type' = 'room_invite' and r.id::text = v->'metadata'->>'invitationId'
    ) room_sender on true
  ), '[]'::jsonb);
end $$;

-- FUNCTION: public.list_partner_inbox_before_notification_text(text)
CREATE FUNCTION public.list_partner_inbox_before_notification_text(cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare rows jsonb;
begin
  rows := public.list_partner_inbox_before_hide_answered(cursor);
  if jsonb_typeof(rows) <> 'array' then return rows; end if;
  return coalesce((
    select jsonb_agg(v order by ord)
    from jsonb_array_elements(rows) with ordinality t(v, ord)
    where case v->>'type'
      when 'friend_invite' then exists (select 1 from public.friend_invitations f
        where f.id::text = v->'metadata'->>'invitationId' and f.state = 'pending' and f.expires_at > statement_timestamp())
      when 'room_invite' then exists (select 1 from public.room_invitations r
        where r.id::text = v->'metadata'->>'invitationId' and r.state = 'pending' and r.expires_at > statement_timestamp())
      else true end
  ), '[]'::jsonb);
end $$;

-- FUNCTION: public.list_partner_inbox_before_sender_names(text)
CREATE FUNCTION public.list_partner_inbox_before_sender_names(cursor text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare rows jsonb;
begin
 rows:=public.list_partner_inbox_before_gm23_canonical(cursor);
 if jsonb_typeof(rows)<>'array' then return rows; end if;
 return coalesce((select jsonb_agg(case when gm23_private.notification_metadata((v->>'eventId')::uuid) is null then v
 else jsonb_set(v,'{metadata}',coalesce(v->'metadata','{}')||gm23_private.notification_metadata((v->>'eventId')::uuid)) end order by ord)
 from jsonb_array_elements(rows) with ordinality t(v,ord)),'[]');
end $$;

-- FUNCTION: public.mark_all_partner_inbox_read(text)
CREATE FUNCTION public.mark_all_partner_inbox_read("requestId" text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
  caller uuid;
  request_key uuid;
  payload_key text;
  ack jsonb;
  wire jsonb;
  cutoff timestamptz;
begin
  caller := gm19_private.require_auth();
  begin
    request_key := gm19_private.request_uuid("requestId");
  exception when sqlstate '22023' then
    return gm19_private.error('INVALID_INPUT', 400);
  end;

  -- The command has no mutable body fields. Hash the operation discriminator;
  -- requestId is the idempotency key and is intentionally not part of the body.
  payload_key := gm19_private.hash_payload(
    jsonb_build_object('operation', 'mark_all_partner_inbox_read')
  );
  ack := gm19_private.ack_lookup('mark_all_partner_inbox_read', request_key, payload_key);
  if ack->>'kind' <> 'missing' then
    return gm19_private.replay_or_reused(ack, null, request_key);
  end if;
  if not gm19_private.allow_call('mark_all_partner_inbox_read', 30) then
    return gm19_private.error('RATE_LIMITED', 429, null, request_key);
  end if;

  -- One database timestamp defines the set. Later inbox entries cannot be
  -- swept into a retry because retries return the stored ACK above.
  cutoff := clock_timestamp();
  update public.inbox as inbox_row
     set read_at = cutoff,
         version = inbox_row.version + 1
   where inbox_row.owner_user_id = caller
     and inbox_row.read_at is null
     and inbox_row.created_at <= cutoff
     and inbox_row.expires_at > cutoff;

  wire := jsonb_build_object(
    'ok', true,
    'requestId', "requestId",
    'data', null
  );
  perform gm19_private.save_ack(
    'mark_all_partner_inbox_read', request_key, payload_key,
    null, null, null, 1, wire
  );
  return wire;
exception
  when sqlstate 'PT401' then
    return gm19_private.error('AUTH_REQUIRED', 401, null, request_key);
end
$$;

-- FUNCTION: public.mark_partner_inbox_item_read(text, text)
CREATE FUNCTION public.mark_partner_inbox_item_read("requestId" text, event_ref text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
  caller uuid;
  request_key uuid;
  event_key uuid;
  payload_key text;
  ack jsonb;
  wire jsonb;
begin
  caller := gm19_private.require_auth();
  begin
    request_key := gm19_private.request_uuid("requestId");
    event_key := gm19_private.uuid_or_null(event_ref);
  exception when others then
    return gm19_private.error('INVALID_INPUT', 400);
  end;
  if event_key is null then
    return gm19_private.error('INVALID_INPUT', 400, null, request_key);
  end if;

  payload_key := gm19_private.hash_payload(jsonb_build_object('operation', 'mark_partner_inbox_item_read', 'eventId', event_key));
  ack := gm19_private.ack_lookup('mark_partner_inbox_item_read', request_key, payload_key);
  if ack->>'kind' <> 'missing' then
    return gm19_private.replay_or_reused(ack, null, request_key);
  end if;
  if not gm19_private.allow_call('mark_partner_inbox_item_read', 120) then
    return gm19_private.error('RATE_LIMITED', 429, null, request_key);
  end if;

  update public.inbox as inbox_row
     set read_at = clock_timestamp(), version = inbox_row.version + 1
   where inbox_row.owner_user_id = caller and inbox_row.event_id = event_key and inbox_row.read_at is null;

  wire := jsonb_build_object('ok', true, 'requestId', "requestId", 'data', null);
  perform gm19_private.save_ack('mark_partner_inbox_item_read', request_key, payload_key, null, null, null, 1, wire);
  return wire;
exception
  when sqlstate 'PT401' then
    return gm19_private.error('AUTH_REQUIRED', 401, null, request_key);
end
$$;

-- FUNCTION: public.record_push_receipt(uuid, text, text, text)
CREATE FUNCTION public.record_push_receipt(delivery_id uuid, receipt_id text, receipt_status text, reason text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm23_private'
    AS $$
declare d public.deliveries%rowtype; m gm23_private.delivery_meta%rowtype;
begin
  perform gm23_private.service_only();
  if receipt_id is null or receipt_status not in ('ok','error') then raise sqlstate '22023' using message='INVALID_INPUT'; end if;
  select * into d from public.deliveries where id=record_push_receipt.delivery_id for update;
  if d.id is null or d.ticket_id is null then return jsonb_build_object('ok',false,'messageKey','RECEIPT_NOT_READY'); end if;
  -- Expo receipt IDs are the provider tickets returned by complete_push_delivery.
  -- A delayed receipt for an older token must never mutate the current ticket
  -- or revoke a device that has already rotated to a new registration.
  if d.ticket_id is distinct from record_push_receipt.receipt_id then
    return jsonb_build_object('ok',true,'ignored',true,'messageKey','STALE_RECEIPT');
  end if;
  select * into m from gm23_private.delivery_meta where gm23_private.delivery_meta.delivery_id=d.id for update;
  update public.deliveries set receipt_id=record_push_receipt.receipt_id,state=case when receipt_status='ok' then 'sent' else 'failed' end,version=public.deliveries.version+1 where public.deliveries.id=d.id;
  update gm23_private.delivery_meta set last_error=case when receipt_status='error' then left(reason,256) else null end,version=gm23_private.delivery_meta.version+1 where gm23_private.delivery_meta.delivery_id=d.id;
  if lower(coalesce(reason,''))='devicenotregistered' then
     update public.devices set active=false,push_token=null,permission='unknown',registration_generation=public.devices.registration_generation+1,version=public.devices.version+1
       where public.devices.id=d.device_id and public.devices.registration_generation=m.registration_generation;
  end if;
  return jsonb_build_object('ok',true);
end $$;

-- FUNCTION: public.register_push_device(text, text, text, text)
CREATE FUNCTION public.register_push_device("requestId" text, device_id text, token text, permission text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm23_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); req uuid; session_key uuid; normalized text; active_value boolean; stored_token text;
  payload jsonb; payload_key text; ack jsonb; current public.devices%rowtype; other public.devices%rowtype; new_generation bigint; wire jsonb; unchanged boolean;
begin
  begin req:=gm19_private.request_uuid("requestId"); session_key:=gm23_private.jwt_session(); exception when others then return gm23_private.error('INVALID_INPUT',400); end;
  if device_id is null or length(btrim(device_id))<1 or length(btrim(device_id))>256 or device_id~'[[:cntrl:]]' then return gm23_private.error('INVALID_INPUT',400,null,req); end if;
  if permission not in ('granted','denied','provisional','unknown') then return gm23_private.error('INVALID_INPUT',400,null,req); end if;
  normalized:=case when permission='granted' then 'granted' when permission='denied' then 'denied' else 'unknown' end;
  active_value:=normalized='granted'; stored_token:=case when active_value then token else null end;
  if active_value and not gm23_private.expo_token(stored_token) then return gm23_private.error('INVALID_INPUT',400,null,req); end if;
  if not gm23_private.session_valid(caller,session_key) then return gm23_private.error('AUTH_REQUIRED',401,null,req); end if;
  payload:=jsonb_build_object('deviceId',device_id,'token',stored_token,'permission',normalized);
  payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('register_push_device',req,payload_key);
  if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,req); end if;
  if not gm19_private.allow_call('register_push_device',30) then return gm23_private.error('RATE_LIMITED',429,null,req); end if;
  -- A token has one active owner. Rotate the old owner before the unique index is touched.
  if stored_token is not null then
    for other in select * from public.devices where push_token=stored_token and active
      and not(user_id=caller and device_key=device_id) for update loop
      update public.deliveries set state='expired',version=public.deliveries.version+1
        where public.deliveries.device_id=other.id and public.deliveries.state='pending';
      update public.devices set active=false,push_token=null,permission='unknown',
        registration_generation=public.devices.registration_generation+1,version=public.devices.version+1 where public.devices.id=other.id;
    end loop;
  end if;
  select * into current from public.devices where user_id=caller and device_key=device_id for update;
  if found then
    unchanged:=current.active is not distinct from active_value
      and current.push_token is not distinct from stored_token
      and current.permission is not distinct from normalized
      and current.session_id is not distinct from session_key;
    new_generation:=case when unchanged then current.registration_generation else current.registration_generation+1 end;
    if not unchanged then
       update public.deliveries set state='expired',version=public.deliveries.version+1
        where public.deliveries.device_id=current.id and public.deliveries.state='pending';
    end if;
    update public.devices set session_id=session_key,push_token=stored_token,permission=normalized,active=active_value,
      registration_generation=new_generation,last_seen_at=clock_timestamp(),version=public.devices.version+1 where public.devices.id=current.id;
  else
    new_generation:=1;
    insert into public.devices(id,user_id,device_key,platform,push_token,permission,active,created_at,last_seen_at,version,session_id,registration_generation)
      values(gen_random_uuid(),caller,btrim(device_id),'android',stored_token,normalized,active_value,clock_timestamp(),clock_timestamp(),1,session_key,new_generation);
  end if;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',null);
  perform gm19_private.save_ack('register_push_device',req,payload_key,null,null,null,1,wire);
  return wire;
exception when sqlstate 'PT401' then return gm23_private.error('AUTH_REQUIRED',401,null,req);
end $$;

-- FUNCTION: public.unregister_push_device(text, text)
CREATE FUNCTION public.unregister_push_device("requestId" text, device_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm23_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); req uuid; current public.devices%rowtype; payload_key text; ack jsonb; wire jsonb;
begin
  begin req:=gm19_private.request_uuid("requestId"); exception when others then return gm23_private.error('INVALID_INPUT',400); end;
  if device_id is null or length(btrim(device_id))<1 or length(btrim(device_id))>256 or device_id~'[[:cntrl:]]' then return gm23_private.error('INVALID_INPUT',400,null,req); end if;
  payload_key:=gm19_private.hash_payload(jsonb_build_object('deviceId',device_id)); ack:=gm19_private.ack_lookup('unregister_push_device',req,payload_key);
  if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,req); end if;
  if not gm19_private.allow_call('unregister_push_device',30) then return gm23_private.error('RATE_LIMITED',429,null,req); end if;
  select * into current from public.devices where user_id=caller and device_key=device_id for update;
  if found then
    update public.deliveries set state='expired',version=public.deliveries.version+1 where public.deliveries.device_id=current.id and public.deliveries.state='pending';
    update public.devices set active=false,push_token=null,permission='unknown',session_id=null,
      registration_generation=public.devices.registration_generation+1,last_seen_at=clock_timestamp(),version=public.devices.version+1 where public.devices.id=current.id;
  end if;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',null);
  perform gm19_private.save_ack('unregister_push_device',req,payload_key,null,null,null,1,wire); return wire;
exception when sqlstate 'PT401' then return gm23_private.error('AUTH_REQUIRED',401,null,req);
end $$;


SET default_tablespace = '';

-- TABLE: gm23_private.canonical_notifications
CREATE TABLE gm23_private.canonical_notifications (
    result_id uuid NOT NULL,
    event_id uuid NOT NULL,
    status text NOT NULL,
    contract_version text NOT NULL,
    event_version integer NOT NULL,
    CONSTRAINT canonical_notifications_event_version_check CHECK ((event_version >= 1)),
    CONSTRAINT canonical_notifications_status_check CHECK ((status = ANY (ARRAY['DECIDED'::text, 'NO_CONSENSUS'::text])))
);

ALTER TABLE ONLY gm23_private.canonical_notifications FORCE ROW LEVEL SECURITY;

-- TABLE: gm23_private.delivery_meta
CREATE TABLE gm23_private.delivery_meta (
    delivery_id uuid NOT NULL,
    registration_generation bigint DEFAULT 1 NOT NULL,
    lease_id uuid,
    lease_until timestamp with time zone,
    next_attempt_at timestamp with time zone DEFAULT transaction_timestamp() NOT NULL,
    provider_ticket_at timestamp with time zone,
    last_error text,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT delivery_meta_lease_until_check CHECK (isfinite(lease_until)),
    CONSTRAINT delivery_meta_next_attempt_at_check CHECK (isfinite(next_attempt_at)),
    CONSTRAINT delivery_meta_provider_ticket_at_check CHECK (isfinite(provider_ticket_at)),
    CONSTRAINT delivery_meta_registration_generation_check CHECK ((registration_generation >= 1)),
    CONSTRAINT delivery_meta_version_check CHECK ((version >= 1))
);

ALTER TABLE ONLY gm23_private.delivery_meta FORCE ROW LEVEL SECURITY;

-- TABLE: public.deliveries
CREATE TABLE public.deliveries (
    id uuid NOT NULL,
    event_id uuid NOT NULL,
    recipient_user_id uuid NOT NULL,
    device_id uuid,
    state text NOT NULL,
    attempts bigint NOT NULL,
    ticket_id text,
    receipt_id text,
    last_attempt_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT deliveries_attempts_shape CHECK (((attempts IS NULL) OR gm06_private.json_matches(to_jsonb(attempts), '{"type": "integer", "minimum": 0}'::jsonb))),
    CONSTRAINT deliveries_check CHECK (((attempts > 0) OR ((ticket_id IS NULL) AND (receipt_id IS NULL) AND (last_attempt_at IS NULL)))),
    CONSTRAINT deliveries_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT deliveries_last_attempt_at_check CHECK (isfinite(last_attempt_at)),
    CONSTRAINT deliveries_receipt_id_shape CHECK (((receipt_id IS NULL) OR gm06_private.json_matches(to_jsonb(receipt_id), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT deliveries_state_shape CHECK (((state IS NULL) OR gm06_private.json_matches(to_jsonb(state), '{"enum": ["pending", "sent", "failed", "expired"], "type": "string"}'::jsonb))),
    CONSTRAINT deliveries_ticket_id_shape CHECK (((ticket_id IS NULL) OR gm06_private.json_matches(to_jsonb(ticket_id), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT deliveries_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.deliveries FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE deliveries
COMMENT ON TABLE public.deliveries IS 'core.deliveries GM-06.1 / GM-04.2; trusted sender only';

-- TABLE: public.devices
CREATE TABLE public.devices (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    device_key text NOT NULL,
    platform text NOT NULL,
    push_token text,
    permission text NOT NULL,
    active boolean NOT NULL,
    created_at timestamp with time zone NOT NULL,
    last_seen_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    session_id uuid,
    registration_generation bigint DEFAULT 1 NOT NULL,
    CONSTRAINT devices_check CHECK ((last_seen_at >= created_at)),
    CONSTRAINT devices_check1 CHECK (((NOT active) OR ((permission = 'granted'::text) AND (push_token IS NOT NULL)))),
    CONSTRAINT devices_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT devices_device_key_shape CHECK (((device_key IS NULL) OR gm06_private.json_matches(to_jsonb(device_key), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT devices_last_seen_at_check CHECK (isfinite(last_seen_at)),
    CONSTRAINT devices_permission_shape CHECK (((permission IS NULL) OR gm06_private.json_matches(to_jsonb(permission), '{"enum": ["granted", "denied", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT devices_platform_shape CHECK (((platform IS NULL) OR gm06_private.json_matches(to_jsonb(platform), '{"enum": ["android"], "type": "string"}'::jsonb))),
    CONSTRAINT devices_push_token_shape CHECK (((push_token IS NULL) OR gm06_private.json_matches(to_jsonb(push_token), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT devices_registration_generation_shape CHECK ((registration_generation >= 1)),
    CONSTRAINT devices_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.devices FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE devices
COMMENT ON TABLE public.devices IS 'core.devices GM-06.1 / GM-04.2; owner/trusted sender only';

-- TABLE: public.events
CREATE TABLE public.events (
    id uuid NOT NULL,
    kind text NOT NULL,
    room_id uuid,
    invitation_id uuid,
    result_id uuid,
    recipient_user_ids uuid[] NOT NULL,
    dedupe_key text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    friend_invitation_id uuid,
    dish_v4_result_id uuid,
    CONSTRAINT events_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT events_dedupe_key_shape CHECK (((dedupe_key IS NULL) OR gm06_private.json_matches(to_jsonb(dedupe_key), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT events_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT events_kind_shape CHECK ((kind = ANY (ARRAY['ROOM_INVITED'::text, 'ROOM_RESULT_READY'::text, 'FRIEND_INVITED'::text, 'FRIEND_ACCEPTED'::text]))),
    CONSTRAINT events_recipient_user_ids_check CHECK ((cardinality(recipient_user_ids) > 0)),
    CONSTRAINT events_recipient_user_ids_shape CHECK (((recipient_user_ids IS NULL) OR gm06_private.json_matches(to_jsonb(recipient_user_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT events_result_reference_shape CHECK ((((kind = 'ROOM_INVITED'::text) AND (invitation_id IS NOT NULL) AND (result_id IS NULL) AND (dish_v4_result_id IS NULL)) OR ((kind = 'ROOM_RESULT_READY'::text) AND (invitation_id IS NULL) AND (((result_id IS NOT NULL) AND (dish_v4_result_id IS NULL)) OR ((result_id IS NULL) AND (dish_v4_result_id IS NOT NULL)))) OR ((kind = ANY (ARRAY['FRIEND_INVITED'::text, 'FRIEND_ACCEPTED'::text])) AND (room_id IS NULL) AND (invitation_id IS NULL) AND (friend_invitation_id IS NOT NULL) AND (result_id IS NULL) AND (dish_v4_result_id IS NULL)))),
    CONSTRAINT events_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.events FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE events
COMMENT ON TABLE public.events IS 'core.events GM-06.1 / GM-04.2; trusted sender only; minimal ref payload';

-- TABLE: public.inbox
CREATE TABLE public.inbox (
    id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    event_id uuid NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT inbox_check CHECK ((expires_at > created_at)),
    CONSTRAINT inbox_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT inbox_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT inbox_read_at_check CHECK (isfinite(read_at)),
    CONSTRAINT inbox_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.inbox FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE inbox
COMMENT ON TABLE public.inbox IS 'core.inbox GM-06.1 / GM-04.2; owner only';

-- CONSTRAINT: gm23_private.canonical_notifications canonical_notifications_event_id_key
ALTER TABLE ONLY gm23_private.canonical_notifications
    ADD CONSTRAINT canonical_notifications_event_id_key UNIQUE (event_id);

-- CONSTRAINT: gm23_private.canonical_notifications canonical_notifications_pkey
ALTER TABLE ONLY gm23_private.canonical_notifications
    ADD CONSTRAINT canonical_notifications_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm23_private.delivery_meta delivery_meta_pkey
ALTER TABLE ONLY gm23_private.delivery_meta
    ADD CONSTRAINT delivery_meta_pkey PRIMARY KEY (delivery_id);

-- CONSTRAINT: public.deliveries deliveries_pkey
ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.deliveries deliveries_unique_1
ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_unique_1 UNIQUE NULLS NOT DISTINCT (event_id, recipient_user_id, device_id);

-- CONSTRAINT: public.devices devices_pkey
ALTER TABLE ONLY public.devices
    ADD CONSTRAINT devices_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.devices devices_unique_1
ALTER TABLE ONLY public.devices
    ADD CONSTRAINT devices_unique_1 UNIQUE NULLS NOT DISTINCT (user_id, device_key);

-- CONSTRAINT: public.events events_pkey
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.events events_unique_1
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_unique_1 UNIQUE NULLS NOT DISTINCT (dedupe_key);

-- CONSTRAINT: public.inbox inbox_pkey
ALTER TABLE ONLY public.inbox
    ADD CONSTRAINT inbox_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.inbox inbox_unique_1
ALTER TABLE ONLY public.inbox
    ADD CONSTRAINT inbox_unique_1 UNIQUE NULLS NOT DISTINCT (owner_user_id, event_id);

-- INDEX: gm23_private.gm23_delivery_meta_due_idx
CREATE INDEX gm23_delivery_meta_due_idx ON gm23_private.delivery_meta USING btree (next_attempt_at, lease_until);

-- INDEX: gm23_private.gm23_delivery_meta_lease_idx
CREATE INDEX gm23_delivery_meta_lease_idx ON gm23_private.delivery_meta USING btree (lease_until);

-- INDEX: public.deliveries_device_id_idx
CREATE INDEX deliveries_device_id_idx ON public.deliveries USING btree (device_id);

-- INDEX: public.deliveries_event_id_idx
CREATE INDEX deliveries_event_id_idx ON public.deliveries USING btree (event_id);

-- INDEX: public.deliveries_expires_at_idx
CREATE INDEX deliveries_expires_at_idx ON public.deliveries USING btree (expires_at);

-- INDEX: public.deliveries_recipient_user_id_idx
CREATE INDEX deliveries_recipient_user_id_idx ON public.deliveries USING btree (recipient_user_id);

-- INDEX: public.devices_active_token_uq
CREATE UNIQUE INDEX devices_active_token_uq ON public.devices USING btree (push_token) WHERE (active AND (push_token IS NOT NULL));

-- INDEX: public.devices_user_id_idx
CREATE INDEX devices_user_id_idx ON public.devices USING btree (user_id);

-- INDEX: public.events_expires_at_idx
CREATE INDEX events_expires_at_idx ON public.events USING btree (expires_at);

-- INDEX: public.events_friend_invitation_id_idx
CREATE INDEX events_friend_invitation_id_idx ON public.events USING btree (friend_invitation_id);

-- INDEX: public.events_invitation_id_idx
CREATE INDEX events_invitation_id_idx ON public.events USING btree (invitation_id);

-- INDEX: public.events_recipient_user_ids_gin
CREATE INDEX events_recipient_user_ids_gin ON public.events USING gin (recipient_user_ids);

-- INDEX: public.events_result_id_idx
CREATE INDEX events_result_id_idx ON public.events USING btree (result_id);

-- INDEX: public.events_room_id_idx
CREATE INDEX events_room_id_idx ON public.events USING btree (room_id);

-- INDEX: public.inbox_event_id_idx
CREATE INDEX inbox_event_id_idx ON public.inbox USING btree (event_id);

-- INDEX: public.inbox_expires_at_idx
CREATE INDEX inbox_expires_at_idx ON public.inbox USING btree (expires_at);

-- INDEX: public.inbox_owner_user_id_idx
CREATE INDEX inbox_owner_user_id_idx ON public.inbox USING btree (owner_user_id);

-- TRIGGER: gm20_canonical_private.terminal_outbox gm23_terminal_notification
CREATE CONSTRAINT TRIGGER gm23_terminal_notification AFTER INSERT ON gm20_canonical_private.terminal_outbox DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm23_private.terminal_notification();

-- TRIGGER: gm23_private.canonical_notifications gm23_canonical_frozen
CREATE TRIGGER gm23_canonical_frozen BEFORE UPDATE ON gm23_private.canonical_notifications FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: public.deliveries deliveries_version_guard
CREATE TRIGGER deliveries_version_guard BEFORE UPDATE ON public.deliveries FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.devices devices_version_guard
CREATE TRIGGER devices_version_guard BEFORE UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.events events_version_guard
CREATE TRIGGER events_version_guard BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.events gm06_events_nested_fk
CREATE CONSTRAINT TRIGGER gm06_events_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.events DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"events","path":["recipient_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"}]');

-- TRIGGER: public.events gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.events FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.events gm17_event_ref
CREATE TRIGGER gm17_event_ref AFTER INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION gm17_private.register_reference('event_refs');

-- TRIGGER: public.devices gm23_device_delivery
CREATE TRIGGER gm23_device_delivery AFTER INSERT OR UPDATE OF active, push_token, permission, registration_generation ON public.devices FOR EACH ROW EXECUTE FUNCTION gm23_private.device_deliveries();

-- TRIGGER: public.events gm23_event_delivery
CREATE TRIGGER gm23_event_delivery AFTER INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION gm23_private.event_deliveries();

-- TRIGGER: public.inbox inbox_version_guard
CREATE TRIGGER inbox_version_guard BEFORE UPDATE ON public.inbox FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: gm23_private.canonical_notifications canonical_notifications_event_id_fkey
ALTER TABLE ONLY gm23_private.canonical_notifications
    ADD CONSTRAINT canonical_notifications_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm23_private.canonical_notifications canonical_notifications_result_id_fkey
ALTER TABLE ONLY gm23_private.canonical_notifications
    ADD CONSTRAINT canonical_notifications_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm17_private.result_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: gm23_private.delivery_meta delivery_meta_delivery_id_fkey
ALTER TABLE ONLY gm23_private.delivery_meta
    ADD CONSTRAINT delivery_meta_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES public.deliveries(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.deliveries deliveries_device_id_fk
ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_device_id_fk FOREIGN KEY (device_id) REFERENCES public.devices(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.deliveries deliveries_event_id_fk
ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_event_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.deliveries deliveries_recipient_user_id_fk
ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_recipient_user_id_fk FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.devices devices_user_id_fk
ALTER TABLE ONLY public.devices
    ADD CONSTRAINT devices_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.events events_dish_v4_result_id_fkey
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_dish_v4_result_id_fkey FOREIGN KEY (dish_v4_result_id) REFERENCES dish_v4_private.results(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.events events_friend_invitation_fk
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_friend_invitation_fk FOREIGN KEY (friend_invitation_id) REFERENCES public.friend_invitations(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.events events_invitation_ref_fk
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_invitation_ref_fk FOREIGN KEY (invitation_id) REFERENCES gm17_private.invitation_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.events events_result_ref_fk
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_result_ref_fk FOREIGN KEY (result_id) REFERENCES gm17_private.result_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.events events_room_ref_fk
ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_room_ref_fk FOREIGN KEY (room_id) REFERENCES gm17_private.room_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.inbox inbox_event_id_fk
ALTER TABLE ONLY public.inbox
    ADD CONSTRAINT inbox_event_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.inbox inbox_owner_user_id_fk
ALTER TABLE ONLY public.inbox
    ADD CONSTRAINT inbox_owner_user_id_fk FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm23_private.canonical_notifications
ALTER TABLE gm23_private.canonical_notifications ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm23_private.delivery_meta
ALTER TABLE gm23_private.delivery_meta ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.deliveries
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.devices
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.events
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

-- POLICY: public.devices gm17_device_self
CREATE POLICY gm17_device_self ON public.devices FOR SELECT TO authenticated USING ((user_id = auth.uid()));

-- POLICY: public.inbox gm17_inbox_self
CREATE POLICY gm17_inbox_self ON public.inbox FOR SELECT TO authenticated USING (((owner_user_id = auth.uid()) AND (expires_at > statement_timestamp()) AND ((created_at + '7 days'::interval) > statement_timestamp())));

-- ROW SECURITY: public.inbox
ALTER TABLE public.inbox ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm23_private.device_deliveries() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.ensure_delivery(event_key uuid, recipient uuid, device_key uuid, generation_key bigint, expiry timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.error(code text, status integer, room uuid, request_id uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.event_deliveries() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.expo_token(value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.jwt_session() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.materialize_terminal(key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.notification_metadata(event_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.service_only() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.session_valid(user_key uuid, session_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm23_private.terminal_notification() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.claim_push_deliveries(batch_size integer) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.claim_push_deliveries(batch_size integer) to service_role;
revoke all on function public.claim_push_receipts(batch_size integer) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.claim_push_receipts(batch_size integer) to service_role;
revoke all on function public.complete_push_delivery(delivery_id uuid, lease_id uuid, ticket_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.complete_push_delivery(delivery_id uuid, lease_id uuid, ticket_id text) to service_role;
revoke all on function public.fail_push_delivery(delivery_id uuid, lease_id uuid, reason text, retry_after_seconds integer) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.fail_push_delivery(delivery_id uuid, lease_id uuid, reason text, retry_after_seconds integer) to service_role;
revoke all on function public.list_partner_inbox(cursor text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.list_partner_inbox(cursor text) to authenticated;
revoke all on function public.list_partner_inbox_before_gm23_canonical(cursor text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.list_partner_inbox_before_hide_answered(cursor text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.list_partner_inbox_before_notification_text(cursor text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.list_partner_inbox_before_sender_names(cursor text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.mark_all_partner_inbox_read("requestId" text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.mark_all_partner_inbox_read("requestId" text) to authenticated;
revoke all on function public.mark_partner_inbox_item_read("requestId" text, event_ref text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.mark_partner_inbox_item_read("requestId" text, event_ref text) to authenticated;
revoke all on function public.record_push_receipt(delivery_id uuid, receipt_id text, receipt_status text, reason text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.record_push_receipt(delivery_id uuid, receipt_id text, receipt_status text, reason text) to service_role;
revoke all on function public.register_push_device("requestId" text, device_id text, token text, permission text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.register_push_device("requestId" text, device_id text, token text, permission text) to authenticated;
revoke all on function public.unregister_push_device("requestId" text, device_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.unregister_push_device("requestId" text, device_id text) to authenticated;
revoke all on table gm23_private.canonical_notifications from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm23_private.delivery_meta from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.deliveries from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.deliveries to service_role;
revoke all on table public.devices from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.devices to service_role;
grant select (active) on table public.devices to authenticated;
grant select (created_at) on table public.devices to authenticated;
grant select (id) on table public.devices to authenticated;
grant select (last_seen_at) on table public.devices to authenticated;
grant select (permission) on table public.devices to authenticated;
grant select (platform) on table public.devices to authenticated;
grant select (version) on table public.devices to authenticated;
revoke all on table public.events from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.events to service_role;
revoke all on table public.inbox from anon, authenticated, gm06_publisher, public, service_role;
grant select on table public.inbox to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.inbox to service_role;
grant select (created_at) on table public.inbox to authenticated;
grant select (event_id) on table public.inbox to authenticated;
grant select (expires_at) on table public.inbox to authenticated;
grant select (id) on table public.inbox to authenticated;
grant select (owner_user_id) on table public.inbox to authenticated;
grant select (read_at) on table public.inbox to authenticated;
grant select (version) on table public.inbox to authenticated;

commit;
