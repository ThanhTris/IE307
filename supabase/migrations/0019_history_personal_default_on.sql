-- 0019_history_personal_default_on: lịch sử cá nhân bật sẵn cho mọi tài khoản, gồm cả khách (ADR-034).
-- Các hàm đồng ý lưu hiện có chỉ làm việc với dòng cài đặt có thật, nên mỗi tài khoản được ghi sẵn một dòng
-- 'personal' = bật, thay vì đổi cách đọc "chưa có dòng". Dòng đã tắt (enabled=false) không bị đụng tới.
-- Lịch sử nhóm giữ nguyên: vẫn phải tự bật. Không tạo lại bữa ăn đã chơi trước migration này.

begin;

create function gm21_private.default_personal_history() returns trigger
    language plpgsql security definer
    set search_path to 'pg_catalog'
    as $$
begin
 insert into gm21_private.settings(user_id,scope,enabled,changed_at,version)
  values(new.id,'personal',true,statement_timestamp(),1)
  on conflict on constraint settings_pkey do nothing;
 return new;
end $$;
revoke all on function gm21_private.default_personal_history() from anon, authenticated, gm06_publisher, public, service_role;

create trigger gm21_default_personal_history after insert on auth.users
    for each row execute function gm21_private.default_personal_history();

insert into gm21_private.settings(user_id,scope,enabled,changed_at,version)
 select u.id,'personal',true,statement_timestamp(),1 from auth.users u
 where not exists(select 1 from gm21_private.settings s where s.user_id=u.id and s.scope='personal');

comment on function public.get_history_consent() is
 'Returns only the caller account personal/group history consent. Accounts start with personal history on (0019); group history is off until chosen.';

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.38.0', 'release-v1/2026-12-09/history-default-on', '1.1.0', '1.1.0', 'GM-21; ADR-034');

commit;
