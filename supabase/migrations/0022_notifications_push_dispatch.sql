-- 0022_notifications_push_dispatch: hosted gọi hàm push-sender khi có thông báo đẩy chờ gửi (GM-73, ADR-035).
--
-- Chỉ thêm mới, app 1.0.0 không bị ảnh hưởng. Địa chỉ hàm và secret không nằm trong repo: tạo trong Vault với
-- tên push_sender_url và push_sender_secret. Stack không có pg_cron (QA local) chỉ nhận hai hàm, không có lịch.

begin;

create schema if not exists gm73_private;
revoke all on schema gm73_private from public;

-- Có việc cho sender không. Điều kiện gửi trùng với claim_push_deliveries và điều kiện biên nhận trùng với
-- claim_push_receipts (0010), nhưng chỉ đọc, để không gọi Edge Function khi chẳng có gì để gửi.
create or replace function gm73_private.push_work_due() returns boolean
language sql volatile security definer
set search_path to 'pg_catalog', 'public', 'gm23_private'
as $$
  select exists(
    select 1
    from public.deliveries delivery_src
    join public.events event_src on event_src.id = delivery_src.event_id
    join public.devices device_src on device_src.id = delivery_src.device_id
    join gm23_private.delivery_meta meta_src on meta_src.delivery_id = delivery_src.id
    where (event_src.kind = 'ROOM_RESULT_READY' or (event_src.kind = 'ROOM_INVITED' and exists(
        select 1 from public.room_invitations live_inv
        join public.rooms live_room on live_room.id = live_inv.room_id
        where live_inv.id = event_src.invitation_id and live_inv.state = 'pending' and live_inv.expires_at > clock_timestamp()
          and live_room.state = 'LOBBY' and live_room.expires_at > clock_timestamp())))
      and event_src.expires_at > clock_timestamp()
      and delivery_src.state = 'pending' and delivery_src.ticket_id is null and delivery_src.expires_at > clock_timestamp()
      and meta_src.next_attempt_at <= clock_timestamp()
      and (meta_src.lease_until is null or meta_src.lease_until <= clock_timestamp())
      and device_src.active and device_src.permission = 'granted' and device_src.push_token is not null
      and gm23_private.session_valid(device_src.user_id, device_src.session_id)
  ) or exists(
    select 1
    from public.deliveries delivery_src
    join gm23_private.delivery_meta meta_src on meta_src.delivery_id = delivery_src.id
    where delivery_src.ticket_id is not null and delivery_src.receipt_id is null
      and delivery_src.expires_at > clock_timestamp()
      and meta_src.provider_ticket_at <= clock_timestamp() - interval '15 minutes'
      and (meta_src.lease_until is null or meta_src.lease_until <= clock_timestamp())
  )
$$;

-- Gọi push-sender qua pg_net khi có việc. Trả lời ngắn để đọc trong cron.job_run_details; không trả secret.
create or replace function gm73_private.dispatch_push() returns text
language plpgsql volatile security definer
set search_path to 'pg_catalog'
as $$
declare sender_url text; sender_secret text;
begin
  if not gm73_private.push_work_due() then return 'idle'; end if;
  if to_regclass('vault.decrypted_secrets') is null
      or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    return 'unavailable';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into sender_url using 'push_sender_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into sender_secret using 'push_sender_secret';
  if sender_url is null or sender_secret is null then return 'unconfigured'; end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := $2, timeout_milliseconds := 30000)'
    using sender_url, jsonb_build_object('content-type', 'application/json', 'x-push-sender-secret', sender_secret);
  return 'dispatched';
end $$;

revoke all on function gm73_private.push_work_due() from public;
revoke all on function gm73_private.dispatch_push() from public;

-- Máy mới đăng ký chỉ nhận bù sự kiện vừa tạo. App đăng ký tự động và mỗi lần đăng nhập là một mã máy mới, nên bù
-- cả 7 ngày như 0010 sẽ đổ lại một loạt kết quả cũ. Thân hàm giữ nguyên, thêm điều kiện created_at.
create or replace function gm23_private.device_deliveries() returns trigger
language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'gm23_private'
as $$
declare event_row record;
begin
  if new.active and new.permission='granted' and new.push_token is not null then
    for event_row in select e.id,e.expires_at from public.events e
      where e.kind in ('ROOM_INVITED','ROOM_RESULT_READY') and new.user_id=any(e.recipient_user_ids) and e.expires_at>clock_timestamp()
        and e.created_at>clock_timestamp()-interval '15 minutes' loop
      perform gm23_private.ensure_delivery(event_row.id,new.user_id,new.id,new.registration_generation,event_row.expires_at);
    end loop;
  end if;
  return new;
end $$;

-- Lịch chỉ tạo khi có pg_cron (cùng cách với 0011).
do $gm73$
begin
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    raise notice 'GM-73: pg_cron is not installed; no push job was scheduled';
    return;
  end if;
  if current_user <> 'postgres' then
    raise exception 'GM-73 jobs must be registered by postgres';
  end if;
  if exists (
    select 1 from cron.job
    where jobname in ('ie307-gm73-push', 'ie307-gm73-prune') and username <> current_user
  ) then
    raise exception 'GM-73 job name is already owned by a different role';
  end if;

  create extension if not exists pg_net with schema extensions;

  perform cron.schedule('ie307-gm73-push', '10 seconds', $push$
    select gm73_private.dispatch_push();
  $push$);

  perform cron.schedule('ie307-gm73-prune', '23 * * * *', $prune$
    set local search_path = pg_catalog;
    delete from cron.job_run_details as result
    using cron.job as job
    where result.jobid = job.jobid
      and job.username = current_user
      and job.jobname in ('ie307-gm73-push', 'ie307-gm73-prune')
      and result.end_time < statement_timestamp() - interval '1 day';
  $prune$);
end
$gm73$;

commit;
