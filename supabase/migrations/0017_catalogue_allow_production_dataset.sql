-- 0017_catalogue_allow_production_dataset: bỏ ràng buộc CHECK (test_only) trên dish_v3_private.catalogues (D08).
-- Theo quyết định chủ dự án 2026-11-30 và RELEASE_V1_CATALOGUE_SPEC §8, bảng catalogue cần nhận được cả
-- dataset production (test_only = false) bên cạnh dataset QA (test_only = true).
-- Tương thích ngược hoàn toàn với các bản ghi test_only = true hiện có và app bản cũ.

begin;

alter table dish_v3_private.catalogues
  drop constraint if exists catalogues_test_only_check;

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.36.0', 'release-v1/2026-11-30/catalogue-allow-production', '1.1.0', '1.1.0', 'D08; owner decision 2026-11-30');

commit;
