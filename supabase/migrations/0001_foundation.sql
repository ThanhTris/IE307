-- 0001_foundation: Nền chung: schema, role, extension và sổ phiên bản schema.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema.

begin;
set local check_function_bodies = off;

-- Role phát hành dữ liệu quán (gm06_publisher), không đăng nhập được.
do $$ begin if not exists(select 1 from pg_roles where rolname='gm06_publisher') then create role gm06_publisher nologin noinherit nobypassrls; elsif exists(select 1 from pg_roles where rolname='gm06_publisher' and (rolcanlogin or rolinherit or rolbypassrls or rolsuper)) then raise exception 'Unsafe pre-existing gm06_publisher role'; end if; end $$;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- SCHEMA: dish_v3_private
CREATE SCHEMA dish_v3_private;

-- SCHEMA: dish_v4_private
CREATE SCHEMA dish_v4_private;

-- SCHEMA: gm06_canonical
CREATE SCHEMA gm06_canonical;

-- COMMENT: SCHEMA gm06_canonical
COMMENT ON SCHEMA gm06_canonical IS 'GM06.3 canonical storage only; no v4 runtime/ACL/API enabled. Review producer integration separately.';

-- SCHEMA: gm06_private
CREATE SCHEMA gm06_private;

-- SCHEMA: gm08_private
CREATE SCHEMA gm08_private;

-- SCHEMA: gm17_private
CREATE SCHEMA gm17_private;

-- SCHEMA: gm18_api_private
CREATE SCHEMA gm18_api_private;

-- COMMENT: SCHEMA gm18_api_private
COMMENT ON SCHEMA gm18_api_private IS 'GM-18.1 auth/limits/read-window/explicit projection boundary; no draft or fixture publication';

-- SCHEMA: gm18_private
CREATE SCHEMA gm18_private;

-- COMMENT: SCHEMA gm18_private
COMMENT ON SCHEMA gm18_private IS 'GM-18.1 independent trusted read kernel; no app access before GM-17 integration';

-- SCHEMA: gm19_private
CREATE SCHEMA gm19_private;

-- SCHEMA: gm20_canonical_private
CREATE SCHEMA gm20_canonical_private;

-- SCHEMA: gm20_private
CREATE SCHEMA gm20_private;

-- SCHEMA: gm21_canonical_private
CREATE SCHEMA gm21_canonical_private;

-- SCHEMA: gm21_private
CREATE SCHEMA gm21_private;

-- COMMENT: SCHEMA gm21_private
COMMENT ON SCHEMA gm21_private IS 'GM21.2 history/consent; actual GM19 pool/start and GM20 atomic writer integration';

-- SCHEMA: gm22_private
CREATE SCHEMA gm22_private;

-- SCHEMA: gm23_private
CREATE SCHEMA gm23_private;

-- SCHEMA: gm42_private
CREATE SCHEMA gm42_private;

-- SCHEMA: gm45_private
CREATE SCHEMA gm45_private;

-- SCHEMA: gm49_private
CREATE SCHEMA gm49_private;

-- SCHEMA: gm54_private
CREATE SCHEMA gm54_private;

-- SCHEMA: gm65_private
CREATE SCHEMA gm65_private;

-- TABLE: public.schema_versions
CREATE TABLE public.schema_versions (
    schema_version text NOT NULL,
    contract_id text NOT NULL,
    food_contract_version text NOT NULL,
    core_contract_version text NOT NULL,
    upstream_revision text NOT NULL,
    installed_at timestamp with time zone DEFAULT transaction_timestamp() NOT NULL
);

ALTER TABLE ONLY public.schema_versions FORCE ROW LEVEL SECURITY;

-- CONSTRAINT: public.schema_versions schema_versions_pkey
ALTER TABLE ONLY public.schema_versions
    ADD CONSTRAINT schema_versions_pkey PRIMARY KEY (schema_version);

-- ROW SECURITY: public.schema_versions
ALTER TABLE public.schema_versions ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on schema dish_v3_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema dish_v4_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm06_canonical from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm06_private from anon, authenticated, gm06_publisher, public, service_role;
grant usage on schema gm06_private to gm06_publisher;
revoke all on schema gm08_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm17_private from anon, authenticated, gm06_publisher, public, service_role;
grant usage on schema gm17_private to authenticated;
revoke all on schema gm18_api_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm18_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm19_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm20_canonical_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm20_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm21_canonical_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm21_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm22_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm23_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm42_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm45_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm49_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm54_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema gm65_private from anon, authenticated, gm06_publisher, public, service_role;
revoke all on schema public from public, anon, authenticated, service_role;
grant usage on schema public to anon;
grant usage on schema public to authenticated;
grant usage on schema public to gm06_publisher;
grant usage on schema public to public;
grant usage on schema public to service_role;
revoke all on table public.schema_versions from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.schema_versions to service_role;

commit;
