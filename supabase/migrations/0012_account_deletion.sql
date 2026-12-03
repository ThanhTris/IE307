-- 0012_account_deletion: Xóa tài khoản và dữ liệu cá nhân.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0064_gm49_delete_account.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm49_private.active_room(uuid)
CREATE FUNCTION gm49_private.active_room(person uuid) RETURNS boolean
    LANGUAGE sql
    SET search_path TO 'pg_catalog'
    AS $$
 select exists(
  select 1 from public.rooms r
  where r.state in ('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')
   and r.expires_at>clock_timestamp()
   and (r.host_user_id=person or person=any(r.roster_user_ids) or exists(
     select 1 from public.members m where m.room_id=r.id and m.user_id=person and m.left_at is null)));
$$;

-- FUNCTION: gm49_private.before_user_delete()
CREATE FUNCTION gm49_private.before_user_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
 intent gm49_private.requests%rowtype;
 person constant uuid:=old.id;
 rooms uuid[];
 invites uuid[];
 friend_invites uuid[];
 removed_events uuid[];
 v3_guard text:=current_setting('dish_v3.writer',true);
 v4_guard text:=current_setting('dish_v4.writer',true);
begin
 select * into intent from gm49_private.requests q where q.person=old.id;
 if not found then return old; end if;
 -- GoTrue may already hold the auth row lock. Fail fast if a writer holds
 -- reference_epoch, rather than waiting for a lock it may need us to release.
 perform 1 from gm06_private.reference_epoch where singleton for update nowait;
 if intent.expires_at<=clock_timestamp() or (not intent.admin and to_regclass('auth.sessions') is null)
    or (not intent.admin and not gm23_private.session_valid(person,intent.session_key)) then
  raise exception using message='AUTH_REQUIRED';
 end if;
 if gm49_private.active_room(person) then raise exception using message='ACTIVE_ROOM'; end if;

 perform set_config('dish_v3.writer','on',true);
 perform set_config('dish_v4.writer','on',true);

 select array(select r.id from public.rooms r
  where (r.state in ('DECIDED','NO_CONSENSUS','CANCELLED','EXPIRED') or r.expires_at<=clock_timestamp())
   and (r.host_user_id=person or person=any(r.roster_user_ids) or exists(
    select 1 from public.members m where m.room_id=r.id and m.user_id=person))) into rooms;

 perform gm49_private.redact_histories(person);
 delete from gm06_canonical.history_receipts h where h.owner_user_id=person;
 delete from gm06_canonical.result_members m where m.user_id=person;
 -- Legacy summaries which embed a deleted member have no independent
 -- audience rows. Purge those copies, retaining other users' own summaries.
 delete from public.histories h where h.owner_user_id=person or person=any(h.member_user_ids);
 delete from dish_v4_private.history h where h.owner_user_id=person or person=any(h.member_user_ids);
 update dish_v4_private.history h set consent_snapshot=(
  select coalesce(jsonb_agg(e.value order by e.ord),'[]')
  from jsonb_array_elements(h.consent_snapshot) with ordinality e(value,ord)
  where e.value->>'userId' is distinct from person::text
 ) where h.consent_snapshot @> jsonb_build_array(jsonb_build_object('userId',person));

 select array(select i.id from public.friend_invitations i
  where person in (i.sender_user_id,i.recipient_user_id)) into friend_invites;
 select array(select i.id from public.room_invitations i
  where person in (i.sender_user_id,i.recipient_user_id) or i.room_id=any(rooms)) into invites;
 select array(select e.id from public.events e
  where e.invitation_id=any(invites) or e.friend_invitation_id=any(friend_invites)
   or (person=any(e.recipient_user_ids) and cardinality(e.recipient_user_ids)=1)) into removed_events;
 delete from public.deliveries d where d.recipient_user_id=person or d.event_id=any(removed_events)
  or exists(select 1 from public.devices t where t.id=d.device_id and t.user_id=person);
 delete from public.inbox i where i.owner_user_id=person or i.event_id=any(removed_events);
 delete from public.room_invitations i where i.id=any(invites);
 delete from public.events e where e.id=any(removed_events);
 update public.events e set recipient_user_ids=array_remove(e.recipient_user_ids,person),version=version+1
  where person=any(e.recipient_user_ids);
 delete from public.friend_invitations i where i.id=any(friend_invites);
 delete from public.friends f where person in(f.low_user_id,f.high_user_id);
 delete from public.devices t where t.user_id=person;

 -- Same dependency ordering as GM-17 retention, scoped to this account.
 delete from public.votes v using public.submissions s,public.members m
  where v.submission_id=s.id and s.member_id=m.id and (m.user_id=person or s.room_id=any(rooms));
 delete from public.submissions s using public.members m
  where s.member_id=m.id and (m.user_id=person or s.room_id=any(rooms));
 delete from public.results r where r.room_id=any(rooms);
 delete from public.round_dishes d where d.room_id=any(rooms);
 delete from public.preferences p where p.user_id=person or p.room_id=any(rooms);
 delete from dish_v3_private.ballots b where b.user_id=person;
 delete from dish_v4_private.ballots b where b.user_id=person;
 delete from public.members m where m.user_id=person or m.room_id=any(rooms);

 -- Other viewers' retained grants must survive deletion of the operational room.
 update public.consents c set room_id=null,retention_detached=true,version=version+1
 where c.room_id=any(rooms) and c.user_id<>person and (
  exists(select 1 from gm06_canonical.history_audience a where a.consent_id=c.id)
  or exists(select 1 from public.histories h where c.id=any(h.consent_ids)));
 delete from public.consents c where c.user_id=person or c.room_id=any(rooms);
 delete from gm21_private.settings s where s.user_id=person;
 delete from public.idempotency a where a.user_id=person or a.response->>'roomId' in
  (select id::text from unnest(rooms) id);
 delete from dish_v3_private.acks a where a.user_id=person or a.response->>'roomId' in
  (select id::text from unnest(rooms) id);
 delete from dish_v4_private.request_acks a where a.user_id=person or a.response#>>'{data,roomId}' in
  (select id::text from unnest(rooms) id);
 delete from gm20_canonical_private.request_acks a where a.user_id=person or a.response#>>'{data,roomId}' in
  (select id::text from unnest(rooms) id);
 delete from public.rooms r where r.id=any(rooms);
 delete from public.profiles p where p.user_id=person;

 update gm49_private.requests q set completed=true,person=null,session_key=null where q.person=old.id;
 perform set_config('dish_v3.writer',coalesce(v3_guard,'off'),true);
 perform set_config('dish_v4.writer',coalesce(v4_guard,'off'),true);
 return old;
end $$;

-- FUNCTION: gm49_private.redact_histories(uuid)
CREATE FUNCTION gm49_private.redact_histories(person uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare entry record; names jsonb; redacted_count integer; deleted_label constant text:='Thành viên đã xóa';
begin
 delete from gm06_canonical.histories h where h.owner_user_id=person;
 for entry in
  select h.history_id,n.participants,room.roster_user_ids,r.member_count
  from gm06_canonical.history_audience a join gm06_canonical.histories h using(history_id)
  join gm06_canonical.results r on r.result_id=a.result_id
  left join public.rooms room on room.id=r.room_ref_id
  left join gm42_private.history_names n on n.history_id=h.history_id
  where a.user_id=person and h.scope='group'
 loop
  if not gm06_canonical.history_visible(entry.history_id,person,clock_timestamp()) then
   delete from gm06_canonical.histories h where h.history_id=entry.history_id;
   continue;
  end if;
  insert into gm49_private.history_redactions as x(history_id,deleted_count) values(entry.history_id,1)
  on conflict(history_id) do update set deleted_count=x.deleted_count+1 returning deleted_count into redacted_count;
  delete from gm06_canonical.history_audience a where a.history_id=entry.history_id and a.user_id=person;
  if not exists(select 1 from gm06_canonical.history_audience a where a.history_id=entry.history_id) then
   delete from gm06_canonical.histories h where h.history_id=entry.history_id;
   continue;
  end if;

  -- GM-42 captured names in locked-roster order. A detached roster cannot be
  -- reconstructed by matching display names, which need not be unique.
  if entry.participants is not null and cardinality(entry.roster_user_ids)=jsonb_array_length(entry.participants)
     and person=any(entry.roster_user_ids) then
   select jsonb_agg(case when entry.roster_user_ids[ord::int]=person then
     jsonb_build_object('displayName',deleted_label,'role',value->>'role') else value end order by ord)
   into names from jsonb_array_elements(entry.participants) with ordinality p(value,ord);
  else
   select jsonb_agg(jsonb_build_object('displayName',
      case when i<=redacted_count then deleted_label else 'Thành viên' end,'role','MEMBER') order by i)
   into names from generate_series(1,entry.member_count) i;
  end if;
  insert into gm42_private.history_names(history_id,participants) values(entry.history_id,names)
  on conflict(history_id) do update set participants=excluded.participants;
 end loop;
end $$;

-- FUNCTION: public.gm49_account_delete_completed(uuid, text)
CREATE FUNCTION public.gm49_account_delete_completed(request_key uuid, token_hash text) RETURNS boolean
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
 select exists(select 1 from gm49_private.requests q
  where q.request_key=$1 and q.token_hash=$2 and q.completed and q.expires_at>clock_timestamp());
$_$;

-- FUNCTION: public.gm49_admin_prepare_delete(uuid)
CREATE FUNCTION public.gm49_admin_prepare_delete(person uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform 1 from gm06_private.reference_epoch where singleton for update;
 if person is null or not exists(select 1 from auth.users u where u.id=person) then return 'NOT_FOUND'; end if;
 if gm49_private.active_room(person) then return 'ACTIVE_ROOM'; end if;
 delete from gm49_private.requests q where q.expires_at<=clock_timestamp();
 insert into gm49_private.requests(request_key,token_hash,person,session_key,expires_at,admin)
 values(gen_random_uuid(),encode(sha256(convert_to('admin-delete:'||person::text,'UTF8')),'hex'),person,null,
  clock_timestamp()+interval '15 minutes',true)
 on conflict on constraint requests_person_key do update set request_key=excluded.request_key,token_hash=excluded.token_hash,
  session_key=null,expires_at=excluded.expires_at,admin=true;
 return 'READY';
end $$;

-- FUNCTION: public.gm49_prepare_account_delete(uuid, uuid, uuid, text, bigint)
CREATE FUNCTION public.gm49_prepare_account_delete(person uuid, session_key uuid, request_key uuid, token_hash text, token_exp bigint) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare expiry timestamptz:=to_timestamp(token_exp); previous gm49_private.requests%rowtype;
begin
 perform 1 from gm06_private.reference_epoch where singleton for update;
 if expiry is null or expiry<=clock_timestamp() or session_key is null or to_regclass('auth.sessions') is null
    or not exists(select 1 from auth.users u where u.id=person)
    or not gm23_private.session_valid(person,session_key) then
  return 'AUTH_REQUIRED';
 end if;
 if gm49_private.active_room(person) then return 'ACTIVE_ROOM'; end if;
 delete from gm49_private.requests q where q.expires_at<=clock_timestamp();
 select * into previous from gm49_private.requests q where q.person=$1 for update;
 if found then
  if previous.request_key=request_key and previous.token_hash=token_hash then return 'READY'; end if;
  return 'DELETION_IN_PROGRESS';
 end if;
 insert into gm49_private.requests(request_key,token_hash,person,session_key,expires_at)
 values($3,$4,$1,$2,expiry);
 return 'READY';
end $_$;


SET default_tablespace = '';

-- TABLE: gm49_private.history_redactions
CREATE TABLE gm49_private.history_redactions (
    history_id uuid NOT NULL,
    deleted_count integer NOT NULL,
    CONSTRAINT history_redactions_deleted_count_check CHECK (((deleted_count >= 1) AND (deleted_count <= 20)))
);

-- TABLE: gm49_private.requests
CREATE TABLE gm49_private.requests (
    request_key uuid NOT NULL,
    token_hash text NOT NULL,
    person uuid,
    session_key uuid,
    expires_at timestamp with time zone NOT NULL,
    completed boolean DEFAULT false NOT NULL,
    admin boolean DEFAULT false NOT NULL,
    CONSTRAINT requests_check CHECK ((completed = ((person IS NULL) AND (session_key IS NULL)))),
    CONSTRAINT requests_token_hash_check CHECK ((token_hash ~ '^[a-f0-9]{64}$'::text))
);

-- CONSTRAINT: gm49_private.history_redactions history_redactions_pkey
ALTER TABLE ONLY gm49_private.history_redactions
    ADD CONSTRAINT history_redactions_pkey PRIMARY KEY (history_id);

-- CONSTRAINT: gm49_private.requests requests_person_key
ALTER TABLE ONLY gm49_private.requests
    ADD CONSTRAINT requests_person_key UNIQUE (person);

-- CONSTRAINT: gm49_private.requests requests_pkey
ALTER TABLE ONLY gm49_private.requests
    ADD CONSTRAINT requests_pkey PRIMARY KEY (request_key, token_hash);

-- FK CONSTRAINT: gm49_private.history_redactions history_redactions_history_id_fkey
ALTER TABLE ONLY gm49_private.history_redactions
    ADD CONSTRAINT history_redactions_history_id_fkey FOREIGN KEY (history_id) REFERENCES gm06_canonical.histories(history_id) ON DELETE CASCADE;

-- ROW SECURITY: gm49_private.history_redactions
ALTER TABLE gm49_private.history_redactions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm49_private.requests
ALTER TABLE gm49_private.requests ENABLE ROW LEVEL SECURITY;

-- Trigger trên auth.users
CREATE TRIGGER gm49_remove_user_data BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION gm49_private.before_user_delete();

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm49_private.active_room(person uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm49_private.active_room(person uuid) to public;
revoke all on function gm49_private.before_user_delete() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm49_private.before_user_delete() to public;
revoke all on function gm49_private.redact_histories(person uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm49_private.redact_histories(person uuid) to public;
revoke all on function public.gm49_account_delete_completed(request_key uuid, token_hash text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm49_account_delete_completed(request_key uuid, token_hash text) to service_role;
revoke all on function public.gm49_admin_prepare_delete(person uuid) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm49_admin_prepare_delete(person uuid) to service_role;
revoke all on function public.gm49_prepare_account_delete(person uuid, session_key uuid, request_key uuid, token_hash text, token_exp bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm49_prepare_account_delete(person uuid, session_key uuid, request_key uuid, token_hash text, token_exp bigint) to service_role;
revoke all on table gm49_private.history_redactions from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm49_private.requests from anon, authenticated, gm06_publisher, public, service_role;

commit;
