-- 0021_support_error_report_status: người gửi báo lỗi xem được trạng thái và phản hồi (Trí yêu cầu 2026-12-12).
-- Chỉ thêm, tương thích ngược: app bản cũ vẫn gửi báo lỗi như trước (report_app_error không đổi).
-- Báo lỗi gửi không kèm đăng nhập, nên người gửi nhận lại kết quả bằng clientReportId: UUID ngẫu nhiên chỉ có trên máy
-- người gửi và trên server. Không ai khác biết UUID này, nên chỉ người gửi hỏi được trạng thái báo lỗi của mình.

begin;
set local check_function_bodies = off;

alter table gm65_private.error_reports
  add column reply text,
  add column status_updated_at timestamp with time zone;

alter table gm65_private.error_reports
  add constraint error_reports_reply_length check (reply is null or char_length(reply) <= 500);

-- Trạng thái và phản hồi cho đúng những báo lỗi mà máy hỏi (tối đa 50). Không trả ghi chú, thiết bị hay người gửi.
create or replace function public.error_report_status(client_report_ids uuid[]) returns jsonb
    language plpgsql stable security definer
    set search_path to 'pg_catalog'
    as $$
begin
  if client_report_ids is null or coalesce(cardinality(client_report_ids), 0) > 50 then
    return '{"ok": false, "messageKey": "INVALID_INPUT"}'::jsonb;
  end if;
  return jsonb_build_object('ok', true, 'reports', coalesce((
    select jsonb_agg(jsonb_build_object(
        'clientReportId', r.client_report_id, 'reportCode', r.report_code, 'status', r.status, 'reply', r.reply,
        'createdAt', r.created_at, 'statusUpdatedAt', r.status_updated_at) order by r.created_at desc)
    from gm65_private.error_reports r
    where r.client_report_id = any(client_report_ids)), '[]'::jsonb));
end $$;

-- Trí cập nhật trạng thái và viết phản hồi (chỉ service_role, chạy bằng `supabase db query --linked`).
create or replace function public.gm65_admin_update_error_report(report_code text, new_status text, reply_text text default null) returns jsonb
    language plpgsql security definer
    set search_path to 'pg_catalog'
    as $$
declare
  cleaned text := nullif(btrim(coalesce(reply_text, '')), '');
  changed integer;
begin
  if new_status is null or new_status not in ('new', 'seen', 'fixed', 'ignored') or char_length(cleaned) > 500 then
    return '{"ok": false, "messageKey": "INVALID_INPUT"}'::jsonb;
  end if;
  update gm65_private.error_reports r
     set status = new_status,
         reply = coalesce(cleaned, r.reply),
         status_updated_at = clock_timestamp()
   where r.report_code = gm65_admin_update_error_report.report_code;
  get diagnostics changed = row_count;
  if changed = 0 then return '{"ok": false, "messageKey": "NOT_FOUND"}'::jsonb; end if;
  return '{"ok": true}'::jsonb;
end $$;

-- Danh sách cho Trí: thêm phản hồi và lúc đổi trạng thái.
create or replace function public.gm65_admin_list_error_reports(only_new boolean default true) returns jsonb
    language sql stable security definer
    set search_path to 'pg_catalog'
    as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'reportCode', r.report_code, 'errorCode', r.error_code, 'httpStatus', r.http_status, 'screen', r.screen,
      'action', r.action, 'requestId', r.request_id, 'appVersion', r.app_version, 'platform', r.platform,
      'osVersion', r.os_version, 'occurredAt', r.occurred_at, 'urgent', r.urgent, 'status', r.status,
      'note', r.note, 'reply', r.reply, 'statusUpdatedAt', r.status_updated_at) order by r.created_at desc), '[]'::jsonb)
  from gm65_private.error_reports r
  where not only_new or r.status = 'new';
$$;

-- Quyền ghi tường minh (giống 0013).
revoke all on function public.error_report_status(client_report_ids uuid[]) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.error_report_status(client_report_ids uuid[]) to anon;
grant execute on function public.error_report_status(client_report_ids uuid[]) to authenticated;
revoke all on function public.gm65_admin_update_error_report(report_code text, new_status text, reply_text text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm65_admin_update_error_report(report_code text, new_status text, reply_text text) to service_role;
revoke all on function public.gm65_admin_list_error_reports(only_new boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.gm65_admin_list_error_reports(only_new boolean) to service_role;

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.40.0', 'release-v1/2026-12-12/error-report-status', '1.1.0', '1.1.0', 'GM-65; ADR-026');

commit;
