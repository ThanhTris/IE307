-- 0004_profiles_social: Hồ sơ, bạn bè, mã bạn bè và lời mời kết bạn.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0022_social, 0037_gm22_invitation_admission, 0046_find_partner_by_code, 0052_inbox_friend_accepted, 0066_gm35_profile_display_name.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm22_private.auth_user_profile()
CREATE FUNCTION gm22_private.auth_user_profile() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm22_private'
    AS $$
begin
  perform gm22_private.ensure_profile(new.id, new.raw_user_meta_data->>'display_name');
  return new;
end $$;

-- FUNCTION: gm22_private.cleanup_friend_event()
CREATE FUNCTION gm22_private.cleanup_friend_event() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  delete from public.inbox where event_id in (select id from public.events where friend_invitation_id=old.id);
  delete from public.deliveries where event_id in (select id from public.events where friend_invitation_id=old.id);
  delete from public.events where friend_invitation_id=old.id;
  return old;
end $$;

-- FUNCTION: gm22_private.cleanup_friend_ref()
CREATE FUNCTION gm22_private.cleanup_friend_ref() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if not exists(select 1 from public.room_invitations where friend_id=old.id)
     and not exists(select 1 from public.events e join public.room_invitations i on i.event_id=e.id where i.friend_id=old.id) then
    delete from gm22_private.friend_refs where id=old.id;
  end if;
  return old;
end $$;

-- FUNCTION: gm22_private.ensure_profile(uuid, text)
CREATE FUNCTION gm22_private.ensure_profile(user_key uuid, raw_name text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm22_private', 'extensions'
    AS $$
declare code text; name_value text := gm22_private.valid_name(raw_name); seed text := encode(extensions.digest(user_key::text,'sha256'),'hex');
begin
  loop
    code := gm22_private.friend_code();
    begin
      insert into public.profiles(id,user_id,display_name,created_at,version,friend_code,avatar_seed)
      values(gen_random_uuid(),user_key,name_value,statement_timestamp(),1,code,seed)
      on conflict (user_id) do update set friend_code=coalesce(public.profiles.friend_code,excluded.friend_code),
        avatar_seed=coalesce(public.profiles.avatar_seed,excluded.avatar_seed),
        display_name=case when public.profiles.display_name='Khách' then excluded.display_name else public.profiles.display_name end,
        version=public.profiles.version+1;
      exit;
    exception when unique_violation then
      -- A concurrent profile can win either the user or code constraint.
      if exists(select 1 from public.profiles where user_id=user_key and friend_code is not null) then exit; end if;
    end;
  end loop;
end $$;

-- FUNCTION: gm22_private.friend_code()
CREATE FUNCTION gm22_private.friend_code() RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; value text := ''; i integer;
begin
  for i in 0..9 loop
    value := value || substr(alphabet, 1 + (get_byte(extensions.digest(gen_random_uuid()::text::bytea,'sha256'), i % 32) % length(alphabet)), 1);
  end loop;
  return value;
end $$;


SET default_tablespace = '';

-- TABLE: public.friend_invitations
CREATE TABLE public.friend_invitations (
    id uuid NOT NULL,
    sender_user_id uuid NOT NULL,
    recipient_user_id uuid NOT NULL,
    state text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    responded_at timestamp with time zone,
    version bigint NOT NULL,
    CONSTRAINT friend_invitations_check CHECK ((expires_at > created_at)),
    CONSTRAINT friend_invitations_check1 CHECK ((sender_user_id <> recipient_user_id)),
    CONSTRAINT friend_invitations_check2 CHECK (((state <> ALL (ARRAY['accepted'::text, 'rejected'::text])) OR (responded_at IS NOT NULL))),
    CONSTRAINT friend_invitations_check3 CHECK (((responded_at IS NULL) OR ((responded_at >= created_at) AND (responded_at < expires_at)))),
    CONSTRAINT friend_invitations_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT friend_invitations_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT friend_invitations_responded_at_check CHECK (isfinite(responded_at)),
    CONSTRAINT friend_invitations_state_shape CHECK (((state IS NULL) OR gm06_private.json_matches(to_jsonb(state), '{"enum": ["pending", "accepted", "rejected", "cancelled", "expired"], "type": "string"}'::jsonb))),
    CONSTRAINT friend_invitations_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.friend_invitations FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE friend_invitations
COMMENT ON TABLE public.friend_invitations IS 'core.friendInvitations GM-06.1 / GM-04.2; sender/recipient only; accept recipient';

-- FUNCTION: gm22_private.friend_projection(public.friend_invitations)
CREATE FUNCTION gm22_private.friend_projection(inv public.friend_invitations) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select jsonb_build_object('id',inv.id::text,'inviterUserId',inv.sender_user_id::text,
    'inviterName',coalesce(sender.display_name,'Khách'),'inviteeUserId',inv.recipient_user_id::text,
    'status',case when inv.state='pending' and inv.expires_at<=statement_timestamp() then 'expired' else inv.state end,
    'createdAt',inv.created_at,'expiresAt',inv.expires_at)
  from public.profiles sender where sender.user_id=inv.sender_user_id
$$;

-- FUNCTION: gm22_private.notify_friend_accepted()
CREATE FUNCTION gm22_private.notify_friend_accepted() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare key text := 'friend-accepted:' || new.id::text; expiry timestamptz := statement_timestamp() + interval '7 days';
begin
  if old.state = 'pending' and new.state = 'accepted' then
    insert into public.events(id, kind, room_id, invitation_id, friend_invitation_id, result_id, recipient_user_ids, dedupe_key, created_at, expires_at, version)
    values (gen_random_uuid(), 'FRIEND_ACCEPTED', null, null, new.id, null, array[new.sender_user_id], key, statement_timestamp(), expiry, 1)
    on conflict (dedupe_key) do nothing;
    insert into public.inbox(id, owner_user_id, event_id, created_at, expires_at, version)
    select gen_random_uuid(), new.sender_user_id, e.id, e.created_at, e.expires_at, 1
    from public.events e where e.dedupe_key = key
    on conflict (owner_user_id, event_id) do nothing;
  end if;
  return new;
end $$;

-- FUNCTION: gm22_private.register_friend_ref()
CREATE FUNCTION gm22_private.register_friend_ref() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
  insert into gm22_private.friend_refs(id) values(new.id) on conflict do nothing;
  return new;
end $$;

-- FUNCTION: gm22_private.social_error(text, integer, uuid, uuid)
CREATE FUNCTION gm22_private.social_error(code text, status integer, room uuid DEFAULT NULL::uuid, request_key uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm19_private'
    AS $$
  select gm19_private.error(code,status,room,request_key)
$$;

-- FUNCTION: gm22_private.sync_account_display_name()
CREATE FUNCTION gm22_private.sync_account_display_name() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
  name_value text := btrim(new.raw_user_meta_data->>'display_name');
begin
  if jsonb_typeof(new.raw_user_meta_data->'display_name') is distinct from 'string'
    or char_length(name_value) not between 1 and 24
    or name_value ~ '[[:cntrl:]]' or name_value !~ '[^[:space:]]' then
    return new;
  end if;

  update public.profiles
  set display_name = name_value, version = coalesce(version, 0) + 1
  where user_id = new.id and display_name is distinct from name_value;
  return new;
end $$;

-- FUNCTION: gm22_private.valid_name(text)
CREATE FUNCTION gm22_private.valid_name(raw text) RETURNS text
    LANGUAGE sql IMMUTABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select case when raw is not null and length(btrim(raw)) between 1 and 24
    and btrim(raw) !~ '[[:cntrl:]]' then btrim(raw) else 'Khách' end
$$;

-- FUNCTION: public.accept_partner(text, text)
CREATE FUNCTION public.accept_partner("requestId" text, invitation_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; iid uuid; inv public.friend_invitations%rowtype; payload jsonb; payload_key text; ack jsonb; wire jsonb; low uuid; high uuid;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); iid:=invitation_id::uuid; exception when others then return gm22_private.social_error('INVALID_INPUT',400); end;
  payload:=jsonb_build_object('invitationId',iid); payload_key:=gm19_private.hash_payload(payload); ack:=gm19_private.ack_lookup('accept_friend_invite',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('accept_partner',30) then return gm22_private.social_error('RATE_LIMITED',429,null,request_key); end if;
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  select * into inv from public.friend_invitations where id=iid for update;
  if not found or inv.recipient_user_id<>caller then return gm22_private.social_error('NOT_RECIPIENT',403,null,request_key); end if;
  if inv.state<>'pending' then return gm22_private.social_error(case when inv.state in ('rejected','cancelled') then 'INVITE_CANCELLED' else 'INVITE_REJECTED' end,409,null,request_key); end if;
  if inv.expires_at<=statement_timestamp() then return gm22_private.social_error('INVITE_EXPIRED',410,null,request_key); end if;
  low:=least(inv.sender_user_id,inv.recipient_user_id); high:=greatest(inv.sender_user_id,inv.recipient_user_id);
  insert into public.friends(id,low_user_id,high_user_id,accepted_at,version) values(gen_random_uuid(),low,high,statement_timestamp(),1) on conflict (low_user_id,high_user_id) do nothing;
  update public.friend_invitations set state='accepted',responded_at=statement_timestamp(),version=version+1 where id=iid;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',null); perform gm19_private.save_ack('accept_friend_invite',request_key,payload_key,null,null,null,1,wire); return wire;
end $$;

-- FUNCTION: public.find_partner_by_code(text)
CREATE FUNCTION public.find_partner_by_code(friend_code text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private'
    AS $_$
declare caller uuid := gm19_private.require_auth(); clean text := upper(btrim(coalesce(friend_code, ''))); hit record;
begin
  if clean !~ '^[A-HJ-NP-Z2-9]{10}$' then return gm19_private.error('INVALID_INPUT', 400); end if;
  if not gm19_private.allow_call('find_partner_by_code', 30) then return gm19_private.error('RATE_LIMITED', 429); end if;
  select p.display_name, p.friend_code, p.user_id into hit from public.profiles p where p.friend_code = clean;
  if not found then return jsonb_build_object('ok', true, 'data', null); end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'displayName', hit.display_name, 'friendCode', hit.friend_code,
    'self', hit.user_id = caller,
    'alreadyFriends', exists (select 1 from public.friends f where f.low_user_id = least(caller, hit.user_id) and f.high_user_id = greatest(caller, hit.user_id))));
exception when sqlstate 'PT401' then return gm19_private.error('AUTH_REQUIRED', 401);
end $_$;

-- FUNCTION: public.get_my_social_identity()
CREATE FUNCTION public.get_my_social_identity() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); p public.profiles%rowtype;
begin
  if not gm19_private.allow_call('get_my_social_identity',60) then return gm22_private.social_error('RATE_LIMITED',429); end if;
  perform gm22_private.ensure_profile(caller);
  select * into p from public.profiles where user_id=caller;
  return jsonb_build_object('id',p.user_id::text,'displayName',p.display_name,'friendCode',p.friend_code,'avatarSeed',p.avatar_seed);
exception when sqlstate 'PT401' then return gm22_private.social_error('AUTH_REQUIRED',401); end $$;

-- FUNCTION: public.invite_partner(text, text, text)
CREATE FUNCTION public.invite_partner("requestId" text, friend_code text DEFAULT NULL::text, partner_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $_$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; payload jsonb; payload_key text; ack jsonb; target uuid; inv public.friend_invitations%rowtype; wire jsonb; name_value text;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); target:=gm19_private.uuid_or_null(partner_id); exception when others then return gm22_private.social_error('INVALID_INPUT',400); end;
  if ($2 is null) = (target is null) then return gm22_private.social_error('INVALID_INPUT',400); end if;
  if $2 is not null then select p.user_id into target from public.profiles p where p.friend_code=upper(btrim($2)); end if;
  if target is null or target=caller then return gm22_private.social_error('INVALID_INPUT',400, null,request_key); end if;
  if not exists(select 1 from auth.users where id=target) then return gm22_private.social_error('INVALID_INPUT',400,null,request_key); end if;
  payload:=jsonb_build_object('friendCode',$2,'partnerId',target); payload_key:=gm19_private.hash_payload(payload);
  ack:=gm19_private.ack_lookup('create_friend_invite',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('invite_partner',10) then return gm22_private.social_error('RATE_LIMITED',429,null,request_key); end if;
  if exists(select 1 from public.friends where low_user_id=least(caller,target) and high_user_id=greatest(caller,target)) then return gm22_private.social_error('NOT_PARTNER',409,null,request_key); end if;
  update public.friend_invitations set state='expired',responded_at=expires_at-interval '1 microsecond',version=version+1
    where state='pending' and expires_at<=statement_timestamp()
      and least(sender_user_id,recipient_user_id)=least(caller,target)
      and greatest(sender_user_id,recipient_user_id)=greatest(caller,target);
  select * into inv from public.friend_invitations where state='pending' and least(sender_user_id,recipient_user_id)=least(caller,target) and greatest(sender_user_id,recipient_user_id)=greatest(caller,target) for update;
  if not found then
    inv.id:=gen_random_uuid(); inv.sender_user_id:=caller; inv.recipient_user_id:=target; inv.state:='pending'; inv.created_at:=statement_timestamp(); inv.expires_at:=statement_timestamp()+interval '7 days'; inv.version:=1;
    insert into public.friend_invitations(id,sender_user_id,recipient_user_id,state,created_at,expires_at,version) values(inv.id,inv.sender_user_id,inv.recipient_user_id,inv.state,inv.created_at,inv.expires_at,inv.version);
    insert into public.events(id,kind,room_id,invitation_id,friend_invitation_id,result_id,recipient_user_ids,dedupe_key,created_at,expires_at,version)
      values(gen_random_uuid(),'FRIEND_INVITED',null,null,inv.id,null,array[caller,target], 'friend:'||inv.id::text,statement_timestamp(),inv.expires_at,1);
    insert into public.inbox(id,owner_user_id,event_id,created_at,expires_at,version)
      select gen_random_uuid(),target,e.id,e.created_at,e.expires_at,1 from public.events e where e.friend_invitation_id=inv.id;
  end if;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',gm22_private.friend_projection(inv));
  perform gm19_private.save_ack('create_friend_invite',request_key,payload_key,null,null,null,1,wire); return wire;
end $_$;

-- FUNCTION: public.list_friends()
CREATE FUNCTION public.list_friends() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid;
begin
  caller:=gm19_private.require_auth();
  if not gm19_private.allow_call('list_friends',60) then return gm22_private.social_error('RATE_LIMITED',429); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',f.id::text,'friendUserId',other.user_id::text,
      'displayName',other.display_name,'friendCode',other.friend_code,'status','active','since',f.accepted_at) order by other.display_name)
    from public.friends f join public.profiles other on other.user_id=case when f.low_user_id=caller then f.high_user_id else f.low_user_id end
    where caller in (f.low_user_id,f.high_user_id)),'[]'::jsonb);
exception when sqlstate 'PT401' then return gm22_private.social_error('AUTH_REQUIRED',401); end $$;

-- FUNCTION: public.reject_partner(text, text)
CREATE FUNCTION public.reject_partner("requestId" text, invitation_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare caller uuid:=gm19_private.require_auth(); request_key uuid; iid uuid; inv public.friend_invitations%rowtype; payload_key text; ack jsonb; wire jsonb;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); iid:=invitation_id::uuid; exception when others then return gm22_private.social_error('INVALID_INPUT',400); end;
  payload_key:=gm19_private.hash_payload(jsonb_build_object('invitationId',iid)); ack:=gm19_private.ack_lookup('reject_friend_invite',request_key,payload_key); if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('reject_partner',30) then return gm22_private.social_error('RATE_LIMITED',429,null,request_key); end if;
  select * into inv from public.friend_invitations where id=iid for update;
  if not found or inv.recipient_user_id<>caller then return gm22_private.social_error('NOT_RECIPIENT',403,null,request_key); end if;
  if inv.state<>'pending' then return gm22_private.social_error('INVITE_CANCELLED',409,null,request_key); end if;
  if inv.expires_at<=statement_timestamp() then return gm22_private.social_error('INVITE_EXPIRED',410,null,request_key); end if;
  update public.friend_invitations set state='rejected',responded_at=statement_timestamp(),version=version+1 where id=iid;
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',null); perform gm19_private.save_ack('reject_friend_invite',request_key,payload_key,null,null,null,1,wire); return wire;
end $$;

-- FUNCTION: public.unfriend(text, text)
CREATE FUNCTION public.unfriend("requestId" text, partner_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    AS $$
declare
  caller uuid:=gm19_private.require_auth();
  request_key uuid;
  target uuid;
  pair_key uuid;
  room_key uuid;
  invitation_key uuid;
  payload_key text;
  ack jsonb;
  wire jsonb;
begin
  begin request_key:=gm19_private.request_uuid("requestId"); target:=partner_id::uuid;
  exception when others then return gm19_private.error('INVALID_INPUT',400); end;
  payload_key:=gm19_private.hash_payload(jsonb_build_object('partnerId',target));
  ack:=gm19_private.ack_lookup('unfriend',request_key,payload_key);
  if ack->>'kind'<>'missing' then return gm19_private.replay_or_reused(ack,null,request_key); end if;
  if not gm19_private.allow_call('unfriend',30) then return gm19_private.error('RATE_LIMITED',429,null,request_key); end if;

  -- Shared lock order: request reference (ack_lookup) -> canonical pair ->
  -- room UUID order -> invitation UUID order. This agrees with accept/invite.
  select f.id into pair_key from public.friends f
    where f.low_user_id=least(caller,target) and f.high_user_id=greatest(caller,target)
    for update;
  for room_key in
    select distinct i.room_id from public.room_invitations i
    where i.state='pending'
      and ((i.sender_user_id=caller and i.recipient_user_id=target)
        or (i.sender_user_id=target and i.recipient_user_id=caller))
    order by i.room_id
  loop
    perform 1 from public.rooms r where r.id=room_key for update;
  end loop;
  for invitation_key in
    select i.id from public.room_invitations i
    where i.state='pending'
      and ((i.sender_user_id=caller and i.recipient_user_id=target)
        or (i.sender_user_id=target and i.recipient_user_id=caller))
    order by i.id
  loop
    perform 1 from public.room_invitations i where i.id=invitation_key for update;
  end loop;

  delete from public.friends where id=pair_key;
  update public.room_invitations i
    set state='cancelled',responded_at=statement_timestamp(),version=i.version+1
    where i.state='pending'
      and ((i.sender_user_id=caller and i.recipient_user_id=target)
        or (i.sender_user_id=target and i.recipient_user_id=caller));
  wire:=jsonb_build_object('ok',true,'requestId',"requestId",'data',null);
  perform gm19_private.save_ack('unfriend',request_key,payload_key,null,null,null,1,wire);
  return wire;
end $$;

-- TABLE: gm22_private.friend_refs
CREATE TABLE gm22_private.friend_refs (
    id uuid NOT NULL
);

ALTER TABLE ONLY gm22_private.friend_refs FORCE ROW LEVEL SECURITY;

-- TABLE: public.friends
CREATE TABLE public.friends (
    id uuid NOT NULL,
    low_user_id uuid NOT NULL,
    high_user_id uuid NOT NULL,
    accepted_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT friends_accepted_at_check CHECK (isfinite(accepted_at)),
    CONSTRAINT friends_check CHECK ((low_user_id < high_user_id)),
    CONSTRAINT friends_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.friends FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE friends
COMMENT ON TABLE public.friends IS 'core.friends GM-06.1 / GM-04.2; two parties only';

-- TABLE: public.profiles
CREATE TABLE public.profiles (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    display_name text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    friend_code text,
    avatar_seed text,
    CONSTRAINT profiles_avatar_seed_shape CHECK (avatar_seed is null or (length(avatar_seed) between 1 and 64 and avatar_seed !~ '[[:cntrl:]]')),
    CONSTRAINT profiles_created_at_check CHECK (isfinite(created_at)),
    CONSTRAINT profiles_display_name_shape CHECK (((display_name IS NULL) OR gm06_private.json_matches(to_jsonb(display_name), '{"type": "string", "pattern": "\\S", "maxLength": 24, "minLength": 1}'::jsonb))),
    CONSTRAINT profiles_friend_code_shape CHECK (((friend_code IS NULL) OR (friend_code ~ '^[A-HJ-NP-Z2-9]{10}$'::text))),
    CONSTRAINT profiles_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.profiles FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE profiles
COMMENT ON TABLE public.profiles IS 'core.profiles GM-06.1 / GM-04.2; self';

-- CONSTRAINT: gm22_private.friend_refs friend_refs_pkey
ALTER TABLE ONLY gm22_private.friend_refs
    ADD CONSTRAINT friend_refs_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.friend_invitations friend_invitations_pkey
ALTER TABLE ONLY public.friend_invitations
    ADD CONSTRAINT friend_invitations_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.friends friends_pkey
ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.friends friends_unique_1
ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_unique_1 UNIQUE NULLS NOT DISTINCT (low_user_id, high_user_id);

-- CONSTRAINT: public.profiles profiles_pkey
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.profiles profiles_unique_1
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_unique_1 UNIQUE NULLS NOT DISTINCT (user_id);

-- INDEX: public.friend_invitations_expires_at_idx
CREATE INDEX friend_invitations_expires_at_idx ON public.friend_invitations USING btree (expires_at);

-- INDEX: public.friend_invitations_pending_pair_uq
CREATE UNIQUE INDEX friend_invitations_pending_pair_uq ON public.friend_invitations USING btree (LEAST(sender_user_id, recipient_user_id), GREATEST(sender_user_id, recipient_user_id)) WHERE (state = 'pending'::text);

-- INDEX: public.friend_invitations_recipient_user_id_idx
CREATE INDEX friend_invitations_recipient_user_id_idx ON public.friend_invitations USING btree (recipient_user_id);

-- INDEX: public.friend_invitations_sender_user_id_idx
CREATE INDEX friend_invitations_sender_user_id_idx ON public.friend_invitations USING btree (sender_user_id);

-- INDEX: public.friends_high_user_id_idx
CREATE INDEX friends_high_user_id_idx ON public.friends USING btree (high_user_id);

-- INDEX: public.friends_low_user_id_idx
CREATE INDEX friends_low_user_id_idx ON public.friends USING btree (low_user_id);

-- INDEX: public.profiles_friend_code_idx
CREATE INDEX profiles_friend_code_idx ON public.profiles USING btree (friend_code);

-- INDEX: public.profiles_friend_code_uq
CREATE UNIQUE INDEX profiles_friend_code_uq ON public.profiles USING btree (friend_code) WHERE (friend_code IS NOT NULL);

-- INDEX: public.profiles_user_id_idx
CREATE INDEX profiles_user_id_idx ON public.profiles USING btree (user_id);

-- TRIGGER: public.friend_invitations friend_invitations_version_guard
CREATE TRIGGER friend_invitations_version_guard BEFORE UPDATE ON public.friend_invitations FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.friends friends_version_guard
CREATE TRIGGER friends_version_guard BEFORE UPDATE ON public.friends FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.friend_invitations gm22_friend_accepted_notice
CREATE TRIGGER gm22_friend_accepted_notice AFTER UPDATE OF state ON public.friend_invitations FOR EACH ROW EXECUTE FUNCTION gm22_private.notify_friend_accepted();

-- TRIGGER: public.friend_invitations gm22_friend_invite_cleanup
CREATE TRIGGER gm22_friend_invite_cleanup BEFORE DELETE ON public.friend_invitations FOR EACH ROW EXECUTE FUNCTION gm22_private.cleanup_friend_event();

-- TRIGGER: public.friends gm22_friend_ref
CREATE TRIGGER gm22_friend_ref AFTER INSERT ON public.friends FOR EACH ROW EXECUTE FUNCTION gm22_private.register_friend_ref();

-- TRIGGER: public.friends gm22_friend_ref_cleanup
CREATE TRIGGER gm22_friend_ref_cleanup AFTER DELETE ON public.friends FOR EACH ROW EXECUTE FUNCTION gm22_private.cleanup_friend_ref();

-- TRIGGER: public.profiles profiles_version_guard
CREATE TRIGGER profiles_version_guard BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: public.friend_invitations friend_invitations_recipient_user_id_fk
ALTER TABLE ONLY public.friend_invitations
    ADD CONSTRAINT friend_invitations_recipient_user_id_fk FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.friend_invitations friend_invitations_sender_user_id_fk
ALTER TABLE ONLY public.friend_invitations
    ADD CONSTRAINT friend_invitations_sender_user_id_fk FOREIGN KEY (sender_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.friends friends_high_user_id_fk
ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_high_user_id_fk FOREIGN KEY (high_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.friends friends_low_user_id_fk
ALTER TABLE ONLY public.friends
    ADD CONSTRAINT friends_low_user_id_fk FOREIGN KEY (low_user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.profiles profiles_user_id_fk
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm22_private.friend_refs
ALTER TABLE gm22_private.friend_refs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.friend_invitations
ALTER TABLE public.friend_invitations ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.friends
ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;

-- POLICY: public.friend_invitations gm17_friend_invite_pair
CREATE POLICY gm17_friend_invite_pair ON public.friend_invitations FOR SELECT TO authenticated USING ((((auth.uid() = sender_user_id) OR (auth.uid() = recipient_user_id)) AND (expires_at > statement_timestamp()) AND ((created_at + '7 days'::interval) > statement_timestamp())));

-- POLICY: public.friends gm17_friend_pair
CREATE POLICY gm17_friend_pair ON public.friends FOR SELECT TO authenticated USING (((auth.uid() = low_user_id) OR (auth.uid() = high_user_id)));

-- POLICY: public.profiles gm17_profile_self
CREATE POLICY gm17_profile_self ON public.profiles FOR SELECT TO authenticated USING ((user_id = auth.uid()));

-- ROW SECURITY: public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Trigger trên auth.users
CREATE TRIGGER gm22_profile_on_auth_user AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION gm22_private.auth_user_profile();
CREATE TRIGGER gm35_sync_account_display_name AFTER UPDATE OF raw_user_meta_data ON auth.users FOR EACH ROW WHEN (((old.raw_user_meta_data -> 'display_name'::text) IS DISTINCT FROM (new.raw_user_meta_data -> 'display_name'::text))) EXECUTE FUNCTION gm22_private.sync_account_display_name();

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm22_private.auth_user_profile() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.auth_user_profile() to public;
revoke all on function gm22_private.cleanup_friend_event() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.cleanup_friend_event() to public;
revoke all on function gm22_private.cleanup_friend_ref() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.cleanup_friend_ref() to public;
revoke all on function gm22_private.ensure_profile(user_key uuid, raw_name text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.ensure_profile(user_key uuid, raw_name text) to public;
revoke all on function gm22_private.friend_code() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.friend_code() to public;
revoke all on table public.friend_invitations from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.friend_invitations to service_role;
grant select (created_at) on table public.friend_invitations to authenticated;
grant select (expires_at) on table public.friend_invitations to authenticated;
grant select (id) on table public.friend_invitations to authenticated;
grant select (recipient_user_id) on table public.friend_invitations to authenticated;
grant select (responded_at) on table public.friend_invitations to authenticated;
grant select (sender_user_id) on table public.friend_invitations to authenticated;
grant select (state) on table public.friend_invitations to authenticated;
grant select (version) on table public.friend_invitations to authenticated;
revoke all on function gm22_private.friend_projection(inv public.friend_invitations) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.friend_projection(inv public.friend_invitations) to public;
revoke all on function gm22_private.notify_friend_accepted() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm22_private.register_friend_ref() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.register_friend_ref() to public;
revoke all on function gm22_private.social_error(code text, status integer, room uuid, request_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.social_error(code text, status integer, room uuid, request_key uuid) to public;
revoke all on function gm22_private.sync_account_display_name() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm22_private.valid_name(raw text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.valid_name(raw text) to public;
revoke all on function public.accept_partner("requestId" text, invitation_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.accept_partner("requestId" text, invitation_id text) to authenticated;
revoke all on function public.find_partner_by_code(friend_code text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.find_partner_by_code(friend_code text) to authenticated;
revoke all on function public.get_my_social_identity() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_my_social_identity() to authenticated;
revoke all on function public.invite_partner("requestId" text, friend_code text, partner_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.invite_partner("requestId" text, friend_code text, partner_id text) to authenticated;
revoke all on function public.list_friends() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.list_friends() to anon;
grant execute on function public.list_friends() to authenticated;
revoke all on function public.reject_partner("requestId" text, invitation_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.reject_partner("requestId" text, invitation_id text) to authenticated;
revoke all on function public.unfriend("requestId" text, partner_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.unfriend("requestId" text, partner_id text) to authenticated;
revoke all on table gm22_private.friend_refs from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.friends from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.friends to service_role;
grant select (accepted_at) on table public.friends to authenticated;
grant select (high_user_id) on table public.friends to authenticated;
grant select (id) on table public.friends to authenticated;
grant select (low_user_id) on table public.friends to authenticated;
grant select (version) on table public.friends to authenticated;
revoke all on table public.profiles from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.profiles to service_role;
grant select (avatar_seed) on table public.profiles to authenticated;
grant select (created_at) on table public.profiles to authenticated;
grant select (display_name) on table public.profiles to authenticated;
grant select (friend_code) on table public.profiles to authenticated;
grant select (id) on table public.profiles to authenticated;
grant select (user_id) on table public.profiles to authenticated;
grant select (version) on table public.profiles to authenticated;

commit;
