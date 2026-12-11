-- 0020_profiles_friend_code_8: mã bạn bè còn 8 ký tự (Trí chốt 2026-12-09; trước là 10).
-- App hiện mã thành 2 nhóm "XXXX XXXX". Mã cũ và link kết bạn cũ hết dùng được: mọi hồ sơ được cấp mã mới.
-- App bản cũ chỉ nhận mã 10 ký tự, nên phải phát hành app mới cùng lúc với migration này.

begin;

alter table public.profiles drop constraint profiles_friend_code_shape;

create or replace function gm22_private.friend_code() returns text
    language plpgsql security definer
    set search_path to 'pg_catalog', 'extensions'
    as $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; value text := ''; i integer;
begin
  for i in 0..7 loop
    value := value || substr(alphabet, 1 + (get_byte(extensions.digest(gen_random_uuid()::text::bytea,'sha256'), i % 32) % length(alphabet)), 1);
  end loop;
  return value;
end $$;

-- Cấp lại mã cho hồ sơ đang có; trùng mã thì thử mã khác.
do $$
declare profile record; new_code text;
begin
  for profile in select p.id from public.profiles p where p.friend_code is not null loop
    loop
      new_code := gm22_private.friend_code();
      begin
        update public.profiles set friend_code = new_code, version = version + 1 where id = profile.id;
        exit;
      exception when unique_violation then
        null;
      end;
    end loop;
  end loop;
end $$;

alter table public.profiles add constraint profiles_friend_code_shape
  check (friend_code is null or friend_code ~ '^[A-HJ-NP-Z2-9]{8}$');

-- Tìm theo mã: nhận 8 ký tự, bỏ qua khoảng trắng và dấu gạch người dùng gõ khi chép mã 2 nhóm.
create or replace function public.find_partner_by_code(friend_code text) returns jsonb
    language plpgsql security definer
    set search_path to 'pg_catalog', 'public', 'gm19_private'
    as $_$
declare caller uuid := gm19_private.require_auth(); clean text := upper(regexp_replace(coalesce(friend_code, ''), '[[:space:]-]', '', 'g')); hit record;
begin
  if clean !~ '^[A-HJ-NP-Z2-9]{8}$' then return gm19_private.error('INVALID_INPUT', 400); end if;
  if not gm19_private.allow_call('find_partner_by_code', 30) then return gm19_private.error('RATE_LIMITED', 429); end if;
  select p.display_name, p.friend_code, p.user_id into hit from public.profiles p where p.friend_code = clean;
  if not found then return jsonb_build_object('ok', true, 'data', null); end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'displayName', hit.display_name, 'friendCode', hit.friend_code,
    'self', hit.user_id = caller,
    'alreadyFriends', exists (select 1 from public.friends f where f.low_user_id = least(caller, hit.user_id) and f.high_user_id = greatest(caller, hit.user_id))));
exception when sqlstate 'PT401' then return gm19_private.error('AUTH_REQUIRED', 401);
end $_$;

-- "create or replace" giữ nguyên quyền cũ; ghi lại cho rõ (giống 0004).
revoke all on function gm22_private.friend_code() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm22_private.friend_code() to public;
revoke all on function public.find_partner_by_code(friend_code text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.find_partner_by_code(friend_code text) to authenticated;

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.39.0', 'release-v1/2026-12-09/friend-code-8', '1.1.0', '1.1.0', 'GM-22; ADR-016');

commit;
