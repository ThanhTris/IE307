-- 0016_results_enable_new_sessions: DB dựng mới tạo được phòng.
-- App chỉ tạo phòng theo hợp đồng hiện hành, mà lệnh create trả UNSUPPORTED_CONTRACT_VERSION khi cờ này tắt.
-- 0014 để cờ tắt; trước đây chỉ script QA bật nó, nên một database mới (kể cả hosted sau khi reset) không tạo được phòng.

begin;

update gm20_canonical_private.configuration set allow_new_sessions = true where singleton;

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.35.0', 'release-v1/2026-11-30/new-sessions-enabled', '1.1.0', '1.1.0', '0015');

commit;
