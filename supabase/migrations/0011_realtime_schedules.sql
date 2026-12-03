-- 0011_realtime_schedules: Realtime publication và lịch pg_cron.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0061_gm45_room_realtime.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm45_private.publish_room_version()
CREATE FUNCTION gm45_private.publish_room_version() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if new.policy_version='dish-decision-v4' then
  insert into public.room_version_signals(room_id,version) values(new.id,new.version)
   on conflict(room_id) do update set version=excluded.version
   where public.room_version_signals.version<excluded.version;
 end if;
 return null;
end $$;


SET default_tablespace = '';

-- TABLE: public.room_version_signals
CREATE TABLE public.room_version_signals (
    room_id uuid NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT room_version_signals_version_check CHECK (((version >= 1) AND (version <= '9007199254740991'::bigint)))
);

-- CONSTRAINT: public.room_version_signals room_version_signals_pkey
ALTER TABLE ONLY public.room_version_signals
    ADD CONSTRAINT room_version_signals_pkey PRIMARY KEY (room_id);

-- TRIGGER: public.rooms gm45_room_insert
CREATE TRIGGER gm45_room_insert AFTER INSERT ON public.rooms FOR EACH ROW EXECUTE FUNCTION gm45_private.publish_room_version();

-- TRIGGER: public.rooms gm45_room_version
CREATE TRIGGER gm45_room_version AFTER UPDATE OF version ON public.rooms FOR EACH ROW WHEN ((old.version IS DISTINCT FROM new.version)) EXECUTE FUNCTION gm45_private.publish_room_version();

-- FK CONSTRAINT: public.room_version_signals room_version_signals_room_id_fkey
ALTER TABLE ONLY public.room_version_signals
    ADD CONSTRAINT room_version_signals_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- POLICY: public.room_version_signals gm45_active_member
CREATE POLICY gm45_active_member ON public.room_version_signals FOR SELECT TO authenticated USING (gm17_private.is_member(room_id));

-- ROW SECURITY: public.room_version_signals
ALTER TABLE public.room_version_signals ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm45_private.publish_room_version() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.room_version_signals from anon, authenticated, gm06_publisher, public, service_role;
grant select on table public.room_version_signals to authenticated;

-- Realtime: hộp thư (ADR-026) và tín hiệu phiên bản phòng (GM-45).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inbox') then
    alter publication supabase_realtime add table public.inbox;
  end if;
end $$;
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  -- Postgres Changes does not apply RLS to DELETE events. Exclude them at
  -- publication so retention can cascade without publishing room IDs.
  -- The app's inbox subscriber only listens for INSERT.
  alter publication supabase_realtime set (publish='insert, update');
  alter publication supabase_realtime add table public.room_version_signals;
 end if;
end $$;

-- Lịch pg_cron trên Supabase hosted; bỏ qua khi không có pg_cron (GM-48).
do $gm48$
begin
  if not exists (
    select 1 from pg_catalog.pg_extension where extname = 'pg_cron'
  ) then
    raise notice 'GM-48: pg_cron is not installed; no jobs were scheduled';
    return;
  end if;

  if current_user <> 'postgres' then
    raise exception 'GM-48 jobs must be registered by postgres';
  end if;

  if to_regprocedure('dish_v3_private.tick()') is null
      or to_regprocedure('dish_v4_private.tick()') is null then
    raise exception 'GM-48 requires the v3 and v4 tick functions';
  end if;

  -- Named schedules are upserts for the current owner. Reject another owner's
  -- copy so it cannot coexist with a second active schedule for the same task.
  if exists (
    select 1 from cron.job
    where jobname in ('ie307-gm48-tick', 'ie307-gm48-prune')
      and username <> current_user
  ) then
    raise exception 'GM-48 job name is already owned by a different role';
  end if;

  perform cron.schedule('ie307-gm48-tick', '2 seconds', $tick$
    set local search_path = pg_catalog;
    select dish_v3_private.tick();
    select dish_v4_private.tick();
  $tick$);

  -- Both tick paths acquire the existing reference-epoch row lock. The job
  -- calls the same functions as the QA worker and makes no new RPC or grants.
  perform cron.schedule('ie307-gm48-prune', '17 * * * *', $prune$
    set local search_path = pg_catalog;
    delete from cron.job_run_details as result
    using cron.job as job
    where result.jobid = job.jobid
      and job.username = current_user
      and job.jobname in ('ie307-gm48-tick', 'ie307-gm48-prune')
      and result.end_time < statement_timestamp() - interval '1 day';
  $prune$);
end
$gm48$;

commit;
