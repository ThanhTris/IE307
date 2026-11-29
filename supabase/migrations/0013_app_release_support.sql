-- 0013_app_release_support: Cổng phiên bản tối thiểu và báo lỗi từ app.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0069_gm54_app_min_version, 0070_gm65_error_reports.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm65_private.prune()
CREATE FUNCTION gm65_private.prune() RETURNS bigint
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  with removed as (
    delete from gm65_private.error_reports where created_at < clock_timestamp() - interval '30 days' returning 1
  )
  select count(*) from removed;
$$;

-- FUNCTION: public.get_app_version_policy(text)
CREATE FUNCTION public.get_app_version_policy(p_platform text DEFAULT 'android'::text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare
  v_platform text := coalesce(nullif(pg_catalog.lower(pg_catalog.btrim(p_platform)), ''), 'android');
  v_row gm54_private.app_release_config%rowtype;
begin
  if v_platform not in ('android') then
    return pg_catalog.jsonb_build_object(
      'platform', v_platform,
      'minimumVersion', null,
      'updateUrl', null,
      'message', null,
      'updatedAt', null
    );
  end if;

  select *
  into v_row
  from gm54_private.app_release_config cfg
  where cfg.id = v_platform;

  if not found then
    return pg_catalog.jsonb_build_object(
      'platform', v_platform,
      'minimumVersion', null,
      'updateUrl', null,
      'message', null,
      'updatedAt', null
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'platform', v_row.id,
    'minimumVersion', v_row.minimum_version,
    'updateUrl', v_row.update_url,
    'message', v_row.message,
    'updatedAt', v_row.updated_at
  );
end;
$$;

-- FUNCTION: public.gm65_admin_list_error_reports(boolean)
CREATE FUNCTION public.gm65_admin_list_error_reports(only_new boolean DEFAULT true) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'reportCode', r.report_code, 'errorCode', r.error_code, 'httpStatus', r.http_status, 'screen', r.screen,
      'action', r.action, 'requestId', r.request_id, 'appVersion', r.app_version, 'platform', r.platform,
      'osVersion', r.os_version, 'occurredAt', r.occurred_at, 'urgent', r.urgent, 'status', r.status,
      'note', r.note) order by r.created_at desc), '[]'::jsonb)
  from gm65_private.error_reports r
  where not only_new or r.status = 'new';
$$;

-- FUNCTION: public.report_app_error(jsonb)
CREATE FUNCTION public.report_app_error(payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare
  allowed constant text[] := array['clientReportId', 'installId', 'errorCode', 'httpStatus', 'screen', 'action',
    'requestId', 'appVersion', 'platform', 'osVersion', 'occurredAt', 'note', 'urgent'];
  texts constant text[] := array['clientReportId', 'installId', 'errorCode', 'screen', 'action', 'requestId',
    'appVersion', 'platform', 'osVersion', 'occurredAt', 'note'];
  invalid constant jsonb := '{"ok": false, "messageKey": "INVALID_INPUT"}';
  limited constant jsonb := '{"ok": false, "messageKey": "RATE_LIMITED"}';
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  key_name text;
  person uuid := auth.uid();
  report_id uuid;
  install uuid;
  occurred timestamptz;
  status_code integer;
  note_text text;
  existing text;
  code text;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then return invalid; end if;
  for key_name in select jsonb_object_keys(payload) loop
    if not key_name = any(allowed) then return invalid; end if;
    if key_name = any(texts) and jsonb_typeof(payload->key_name) <> 'string' then return invalid; end if;
  end loop;
  if payload ? 'urgent' and jsonb_typeof(payload->'urgent') <> 'boolean' then return invalid; end if;
  if payload ? 'httpStatus' then
    if jsonb_typeof(payload->'httpStatus') <> 'number' or (payload->>'httpStatus') !~ '^[1-5][0-9]{2}$' then
      return invalid;
    end if;
    status_code := (payload->>'httpStatus')::integer;
  end if;
  if coalesce(payload->>'clientReportId', '') !~ uuid_pattern or coalesce(payload->>'installId', '') !~ uuid_pattern
    or coalesce(payload->>'errorCode', '') !~ '^[A-Z][A-Z0-9_]{1,39}$'
    or coalesce(payload->>'screen', '') !~ '^[a-z0-9][a-z0-9_/-]{0,59}$'
    or (payload ? 'action' and (payload->>'action') !~ '^[a-z0-9][a-z0-9_/-]{0,59}$')
    or (payload ? 'requestId' and (payload->>'requestId') !~ '^[A-Za-z0-9._:-]{1,100}$')
    or coalesce(payload->>'appVersion', '') !~ '^[A-Za-z0-9._+-]{1,32}$'
    or coalesce(payload->>'platform', '') not in ('android', 'ios', 'web')
    or (payload ? 'osVersion' and (payload->>'osVersion') !~ '^[A-Za-z0-9._ ()-]{1,40}$')
    or coalesce(payload->>'occurredAt', '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' then
    return invalid;
  end if;
  note_text := nullif(btrim(coalesce(payload->>'note', '')), '');
  if char_length(note_text) > 500 then return invalid; end if;
  begin
    occurred := (payload->>'occurredAt')::timestamptz;
  exception when others then
    return invalid;
  end;
  report_id := (payload->>'clientReportId')::uuid;
  install := (payload->>'installId')::uuid;

  -- Serialise counting and inserting so parallel calls cannot slip past the limits.
  perform pg_advisory_xact_lock(hashtext('gm65.report_app_error'));
  select r.report_code into existing from gm65_private.error_reports r where r.client_report_id = report_id;
  if existing is not null then return jsonb_build_object('ok', true, 'reportCode', existing); end if;

  perform gm65_private.prune();
  if (select count(*) from gm65_private.error_reports r
      where r.created_at > clock_timestamp() - interval '1 hour'
        and (r.install_id = install or (person is not null and r.reporter_id = person))) >= 10
    or (select count(*) from gm65_private.error_reports r
      where r.created_at > clock_timestamp() - interval '1 hour') >= 500 then
    return limited;
  end if;

  code := 'GCD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into gm65_private.error_reports (report_code, client_report_id, install_id, reporter_id, error_code,
    http_status, screen, action, request_id, app_version, platform, os_version, occurred_at, note, urgent)
  values (code, report_id, install,
    (select u.id from auth.users u where u.id = person),
    payload->>'errorCode', status_code, payload->>'screen', payload->>'action', payload->>'requestId',
    payload->>'appVersion', payload->>'platform', payload->>'osVersion', occurred, note_text,
    coalesce((payload->>'urgent')::boolean, false));
  return jsonb_build_object('ok', true, 'reportCode', code);
end $_$;


SET default_tablespace = '';

-- TABLE: gm54_private.app_release_config
CREATE TABLE gm54_private.app_release_config (
    id text NOT NULL,
    minimum_version text NOT NULL,
    update_url text,
    message text,
    updated_at timestamp with time zone DEFAULT transaction_timestamp() NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT app_release_config_id_check CHECK ((id = 'android'::text)),
    CONSTRAINT app_release_config_minimum_version_check CHECK ((minimum_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'::text)),
    CONSTRAINT app_release_config_update_url_check CHECK (((update_url IS NULL) OR (update_url ~ '^https://'::text))),
    CONSTRAINT app_release_config_version_check CHECK ((version >= 1))
);

ALTER TABLE ONLY gm54_private.app_release_config FORCE ROW LEVEL SECURITY;

-- TABLE: gm65_private.error_reports
CREATE TABLE gm65_private.error_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_code text NOT NULL,
    client_report_id uuid NOT NULL,
    install_id uuid NOT NULL,
    reporter_id uuid,
    error_code text NOT NULL,
    http_status integer,
    screen text NOT NULL,
    action text,
    request_id text,
    app_version text NOT NULL,
    platform text NOT NULL,
    os_version text,
    occurred_at timestamp with time zone NOT NULL,
    note text,
    urgent boolean DEFAULT false NOT NULL,
    status text DEFAULT 'new'::text NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT error_reports_status_check CHECK ((status = ANY (ARRAY['new'::text, 'seen'::text, 'fixed'::text, 'ignored'::text])))
);

-- CONSTRAINT: gm54_private.app_release_config app_release_config_pkey
ALTER TABLE ONLY gm54_private.app_release_config
    ADD CONSTRAINT app_release_config_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm65_private.error_reports error_reports_client_report_id_key
ALTER TABLE ONLY gm65_private.error_reports
    ADD CONSTRAINT error_reports_client_report_id_key UNIQUE (client_report_id);

-- CONSTRAINT: gm65_private.error_reports error_reports_pkey
ALTER TABLE ONLY gm65_private.error_reports
    ADD CONSTRAINT error_reports_pkey PRIMARY KEY (id);

-- CONSTRAINT: gm65_private.error_reports error_reports_report_code_key
ALTER TABLE ONLY gm65_private.error_reports
    ADD CONSTRAINT error_reports_report_code_key UNIQUE (report_code);

-- INDEX: gm65_private.error_reports_created_at
CREATE INDEX error_reports_created_at ON gm65_private.error_reports USING btree (created_at);

-- INDEX: gm65_private.error_reports_install
CREATE INDEX error_reports_install ON gm65_private.error_reports USING btree (install_id, created_at);

-- INDEX: gm65_private.error_reports_reporter
CREATE INDEX error_reports_reporter ON gm65_private.error_reports USING btree (reporter_id, created_at);

-- FK CONSTRAINT: gm65_private.error_reports error_reports_reporter_id_fkey
ALTER TABLE ONLY gm65_private.error_reports
    ADD CONSTRAINT error_reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- ROW SECURITY: gm54_private.app_release_config
ALTER TABLE gm54_private.app_release_config ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm65_private.error_reports
ALTER TABLE gm65_private.error_reports ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm65_private.prune() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.get_app_version_policy(p_platform text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_app_version_policy(p_platform text) to anon;
grant execute on function public.get_app_version_policy(p_platform text) to authenticated;
grant execute on function public.get_app_version_policy(p_platform text) to service_role;
revoke all on function public.gm65_admin_list_error_reports(only_new boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm65_admin_list_error_reports(only_new boolean) to service_role;
revoke all on function public.report_app_error(payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.report_app_error(payload jsonb) to anon;
grant execute on function public.report_app_error(payload jsonb) to authenticated;
revoke all on table gm54_private.app_release_config from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm65_private.error_reports from anon, authenticated, gm06_publisher, public, service_role;

-- Xóa báo lỗi quá hạn bằng pg_cron khi có (GM-65).
do $gm65$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') and current_user = 'postgres' then
    perform cron.schedule('ie307-gm65-report-retention', '41 3 * * *', 'select gm65_private.prune();');
  end if;
end $gm65$;

commit;
