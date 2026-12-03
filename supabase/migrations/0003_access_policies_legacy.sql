-- 0003_access_policies_legacy: Tham chiếu quyền truy cập, retention và RLS của GM-17.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0004_access_policies, 0026_dish_session_policy, 0032_canonical_result_storage, 0064_gm49_delete_account.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm17_private.cleanup()
CREATE FUNCTION gm17_private.cleanup() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform 1 from gm06_private.reference_epoch where singleton for update;
 delete from gm49_private.requests where expires_at<=statement_timestamp();
 return gm17_private.cleanup_before_gm49();
end $$;

-- FUNCTION: gm17_private.cleanup_before_dish_v3()
CREATE FUNCTION gm17_private.cleanup_before_dish_v3() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare now_at timestamptz:=statement_timestamp(); doomed uuid[]; removed bigint; count_rooms bigint; count_history bigint;
begin
  if not pg_try_advisory_xact_lock(170017) then return jsonb_build_object('skipped',true); end if;
  -- Same lock order as upstream reference triggers and downstream write guard.
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  set constraints all deferred;
  delete from public.histories h where h.expires_at<=now_at or h.finalized_at+interval '30 days'<=now_at or not gm17_private.history_valid(h.id);
  get diagnostics count_history=row_count;
  delete from public.idempotency where expires_at<=now_at;
  select coalesce(array_agg(id),'{}') into doomed from public.rooms
    where least(coalesce(terminal_at,expires_at),expires_at)+interval '24 hours'<=now_at;
  delete from public.votes where submission_id in(select id from public.submissions where room_id=any(doomed));
  delete from public.submissions where room_id=any(doomed);
  delete from public.results where room_id=any(doomed);
  delete from public.round_dishes where room_id=any(doomed);
  delete from public.preferences where room_id=any(doomed);
  delete from public.members where room_id=any(doomed);
  -- Keep only the consent metadata needed by retained history; no room context.
  update public.consents c set room_id=null,retention_detached=true,version=version+1 where room_id=any(doomed)
    and exists(select 1 from public.histories h where c.id=any(h.consent_ids));
  delete from public.consents c where room_id=any(doomed) or (room_id is null
    and not exists(select 1 from public.histories h where c.id=any(h.consent_ids))
    and (retention_detached or not enabled or revoked_at is not null or expires_at<=now_at));
  delete from public.room_invitations i where room_id=any(doomed)
    or least(expires_at,coalesce(responded_at,expires_at))+interval '24 hours'<=now_at
    or exists(select 1 from public.rooms r where r.id=i.room_id and r.terminal_at+interval '24 hours'<=now_at);
  delete from public.friend_invitations where least(expires_at,created_at+interval '7 days',coalesce(responded_at,expires_at))+interval '24 hours'<=now_at;
  delete from public.deliveries d where expires_at<=now_at or exists(select 1 from public.events e where e.id=d.event_id and least(e.expires_at,e.created_at+interval '7 days')<=now_at);
  delete from public.inbox i where least(expires_at,created_at+interval '7 days')<=now_at or exists(select 1 from public.events e where e.id=i.event_id and least(e.expires_at,e.created_at+interval '7 days')<=now_at);
  delete from public.events where least(expires_at,created_at+interval '7 days')<=now_at;
  -- Notification refs permit neutral events to finish their shorter independent TTL.
  delete from public.rooms where id=any(doomed);
  get diagnostics count_rooms=row_count;
  update public.devices set active=false,push_token=null,version=version+1
    where push_token is not null and (not active or last_seen_at+interval '30 days'<=now_at);
  delete from public.deliveries where device_id in(select id from public.devices where not active and last_seen_at+interval '30 days'<=now_at);
  delete from public.devices where not active and last_seen_at+interval '30 days'<=now_at;
  delete from gm17_private.result_refs x where not exists(select 1 from public.results r where r.id=x.id)
    and not exists(select 1 from public.histories h where h.result_id=x.id)
    and not exists(select 1 from public.idempotency a where a.result_ref_id=x.id)
    and not exists(select 1 from public.events e where e.result_id=x.id);
  delete from gm17_private.room_refs x where not exists(select 1 from public.rooms r where r.id=x.id)
    and not exists(select 1 from public.idempotency a where a.room_ref_id=x.id)
    and not exists(select 1 from public.events e where e.room_id=x.id);
  delete from gm17_private.invitation_refs x where not exists(select 1 from public.room_invitations i where i.id=x.id)
    and not exists(select 1 from public.events e where e.invitation_id=x.id);
  delete from gm17_private.event_refs x where not exists(select 1 from public.events e where e.id=x.id)
    and not exists(select 1 from public.room_invitations i where i.event_id=x.id);
  set constraints all immediate;
  return jsonb_build_object('skipped',false,'rooms',count_rooms,'histories',count_history);
end $$;

-- FUNCTION: gm17_private.cleanup_before_gm06_canonical()
CREATE FUNCTION gm17_private.cleanup_before_gm06_canonical() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare answer jsonb; previous text:=current_setting('dish_v3.writer',true);
begin
 perform set_config('dish_v3.writer','on',true);
 delete from dish_v3_private.acks where expires_at<=statement_timestamp();
 answer:=gm17_private.cleanup_before_dish_v3();
 perform set_config('dish_v3.writer',coalesce(previous,'off'),true);
 return answer;
end $$;

-- FUNCTION: gm17_private.cleanup_before_gm49()
CREATE FUNCTION gm17_private.cleanup_before_gm49() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare now_at timestamptz:=statement_timestamp(); answer jsonb; previous_v4 text:=current_setting('dish_v4.writer',true);
begin
 if not pg_try_advisory_xact_lock(170017) then return jsonb_build_object('skipped',true); end if;
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 set constraints all deferred;
 delete from gm06_canonical.histories h where not exists(
  select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id and
  gm06_canonical.history_visible(h.history_id,a.user_id,now_at));
 delete from gm06_canonical.results r where r.retain_until<=now_at and not exists(
  select 1 from gm06_canonical.histories h where h.result_id=r.result_id);
 update public.consents c set room_id=null,retention_detached=true,version=version+1
 where room_id in(select id from public.rooms where least(coalesce(terminal_at,expires_at),expires_at)+interval '24 hours'<=now_at)
 and exists(select 1 from gm06_canonical.history_audience a where a.consent_id=c.id);
 -- The shared retention chain may remove v4 rooms too; use its trusted writer
 -- guard only for this call and restore the transaction's previous setting.
 perform set_config('dish_v4.writer','on',true);
 answer:=gm17_private.cleanup_before_gm06_canonical();
 perform set_config('dish_v4.writer',coalesce(previous_v4,'off'),true);
 return answer;
end $$;

-- FUNCTION: gm17_private.history_valid(uuid)
CREATE FUNCTION gm17_private.history_valid(history uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select exists(select 1 from public.histories h where h.id=history
    and h.expires_at>statement_timestamp() and h.finalized_at+interval '30 days'>statement_timestamp()
    and cardinality(h.consent_ids)=cardinality(h.member_user_ids)
    and not exists(select 1 from unnest(h.member_user_ids) u(id) where not exists(
      select 1 from public.consents c where c.id=any(h.consent_ids) and c.user_id=u.id
      and c.scope=case when h.scope='personal' then 'personal_history' else 'group_history' end
      and c.enabled and c.revoked_at is null and c.granted_at<=h.finalized_at
      and (c.expires_at is null or c.expires_at>statement_timestamp())))
    and not exists(select 1 from unnest(h.consent_ids) ci(id) where not exists(
      select 1 from public.consents c where c.id=ci.id and c.user_id=any(h.member_user_ids))));
$$;

-- FUNCTION: gm17_private.history_visible(uuid)
CREATE FUNCTION gm17_private.history_visible(history uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select exists(select 1 from public.histories h where h.id=history and auth.uid() is not null
    and ((h.scope='personal' and h.owner_user_id=auth.uid()) or (h.scope='group' and auth.uid()=any(h.member_user_ids)))
    and gm17_private.history_valid(h.id));
$$;

-- FUNCTION: gm17_private.invitation_live(uuid)
CREATE FUNCTION gm17_private.invitation_live(invitation uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select exists(select 1 from public.room_invitations i join public.rooms r on r.id=i.room_id join public.friends f on f.id=i.friend_id
    where i.id=invitation and auth.uid() in (i.sender_user_id,i.recipient_user_id)
    and i.expires_at>statement_timestamp() and r.expires_at>statement_timestamp()
    and r.state='LOBBY' and f.low_user_id=least(i.sender_user_id,i.recipient_user_id)
    and f.high_user_id=greatest(i.sender_user_id,i.recipient_user_id));
$$;

-- FUNCTION: gm17_private.is_member(uuid)
CREATE FUNCTION gm17_private.is_member(room uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select auth.uid() is not null and exists(select 1 from public.rooms r join public.members m on m.room_id=r.id
    where r.id=room and m.user_id=auth.uid() and m.left_at is null and r.expires_at>statement_timestamp());
$$;

-- FUNCTION: gm17_private.owns_submission(uuid)
CREATE FUNCTION gm17_private.owns_submission(submission uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select exists(select 1 from public.submissions s join public.members m on m.id=s.member_id and m.room_id=s.room_id
    where s.id=submission and m.user_id=auth.uid() and gm17_private.is_member(s.room_id));
$$;

-- FUNCTION: gm17_private.register_reference()
CREATE FUNCTION gm17_private.register_reference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
begin
  -- TG_ARGV is installed only by this migration, never supplied by a caller.
  execute format('insert into gm17_private.%I(id) values($1)',TG_ARGV[0]) using new.id;
  return new;
end $_$;

-- FUNCTION: gm17_private.require_room(uuid, bigint, boolean)
CREATE FUNCTION gm17_private.require_room(room uuid, expected_version bigint, host_only boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype;
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message='AUTH_REQUIRED'; end if;
  if not exists(select 1 from public.members m where m.room_id=room and m.user_id=auth.uid() and m.left_at is null) then
    raise sqlstate 'PT403' using message='NOT_MEMBER';
  end if;
  -- All GM-06 related writes acquire reference_epoch BEFORE locking a room.
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  select * into r from public.rooms where id=room for update;
  if not found then raise sqlstate 'PT403' using message='NOT_MEMBER'; end if;
  if not exists(select 1 from public.members m where m.room_id=room and m.user_id=auth.uid() and m.left_at is null) then
    raise sqlstate 'PT403' using message='NOT_MEMBER';
  end if;
  if r.expires_at<=statement_timestamp() then raise sqlstate 'PT410' using message='ROOM_EXPIRED'; end if;
  if host_only and r.host_user_id<>auth.uid() then raise sqlstate 'PT403' using message='NOT_HOST'; end if;
  if expected_version is null or expected_version<>r.version then raise sqlstate 'PT409' using message='VERSION_CONFLICT'; end if;
  if r.state in ('DECIDED','NO_CONSENSUS','CANCELLED','EXPIRED') then raise sqlstate 'PT409' using message='ROOM_TERMINAL'; end if;
end $$;

-- FUNCTION: gm17_private.terminal_clock()
CREATE FUNCTION gm17_private.terminal_clock() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
  if TG_OP='UPDATE' and old.terminal_at is not null then
    if new.terminal_at is distinct from old.terminal_at or new.state is distinct from old.state then
      raise exception using errcode='23514',message='GM17_TERMINAL_IMMUTABLE';
    end if;
  elsif new.state in ('DECIDED','NO_CONSENSUS','CANCELLED','EXPIRED') then
    new.terminal_at := case when new.state='EXPIRED' then new.expires_at else statement_timestamp() end;
  else
    new.terminal_at := null;
  end if;
  return new;
end $$;


SET default_tablespace = '';

-- TABLE: gm17_private.event_refs
CREATE TABLE gm17_private.event_refs (
    id uuid NOT NULL
);

ALTER TABLE ONLY gm17_private.event_refs FORCE ROW LEVEL SECURITY;

-- TABLE: gm17_private.invitation_refs
CREATE TABLE gm17_private.invitation_refs (
    id uuid NOT NULL
);

ALTER TABLE ONLY gm17_private.invitation_refs FORCE ROW LEVEL SECURITY;

-- TABLE: gm17_private.result_refs
CREATE TABLE gm17_private.result_refs (
    id uuid NOT NULL
);

ALTER TABLE ONLY gm17_private.result_refs FORCE ROW LEVEL SECURITY;

-- TABLE: gm17_private.room_refs
CREATE TABLE gm17_private.room_refs (
    id uuid NOT NULL
);

ALTER TABLE ONLY gm17_private.room_refs FORCE ROW LEVEL SECURITY;

-- CONSTRAINT: gm17_private.event_refs event_refs_pkey
ALTER TABLE ONLY gm17_private.event_refs
    ADD CONSTRAINT event_refs_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm17_private.invitation_refs invitation_refs_pkey
ALTER TABLE ONLY gm17_private.invitation_refs
    ADD CONSTRAINT invitation_refs_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm17_private.result_refs result_refs_pkey
ALTER TABLE ONLY gm17_private.result_refs
    ADD CONSTRAINT result_refs_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm17_private.room_refs room_refs_pkey
ALTER TABLE ONLY gm17_private.room_refs
    ADD CONSTRAINT room_refs_pkey PRIMARY KEY (id);

-- ROW SECURITY: gm17_private.event_refs
ALTER TABLE gm17_private.event_refs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm17_private.invitation_refs
ALTER TABLE gm17_private.invitation_refs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm17_private.result_refs
ALTER TABLE gm17_private.result_refs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm17_private.room_refs
ALTER TABLE gm17_private.room_refs ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm17_private.cleanup() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.cleanup_before_dish_v3() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.cleanup_before_gm06_canonical() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.cleanup_before_gm49() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.history_valid(history uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.history_visible(history uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm17_private.history_visible(history uuid) to authenticated;
revoke all on function gm17_private.invitation_live(invitation uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm17_private.invitation_live(invitation uuid) to authenticated;
revoke all on function gm17_private.is_member(room uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm17_private.is_member(room uuid) to authenticated;
revoke all on function gm17_private.owns_submission(submission uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm17_private.owns_submission(submission uuid) to authenticated;
revoke all on function gm17_private.register_reference() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.require_room(room uuid, expected_version bigint, host_only boolean) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm17_private.terminal_clock() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm17_private.event_refs from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm17_private.invitation_refs from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm17_private.result_refs from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm17_private.room_refs from anon, authenticated, gm06_publisher, public, service_role;

commit;
