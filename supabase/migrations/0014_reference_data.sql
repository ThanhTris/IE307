-- 0014_reference_data: Dữ liệu nền: sổ schema_versions và cấu hình mặc định.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.

begin;
set local check_function_bodies = off;

insert into gm06_private.reference_epoch (singleton, epoch) values
  ('true', '1');

insert into public.schema_versions (schema_version, contract_id, food_contract_version, core_contract_version, upstream_revision) values
  ('0.1.0', 'food-v1/roadmap-v2/GM-06.1', '1.1.0', '1.1.0', 'd9e83d9c091b4487f7188bdfb7906e8f950db378'),
  ('0.2.0', 'food-v1/roadmap-v2/GM-17.1', '1.1.0', '1.1.0', 'GM-06 schema0.1.0 + GM-16.1; ADR-015'),
  ('0.3.0', 'food-v1/roadmap-v2/GM-19.1', '1.1.0', '1.1.0', 'GM-17 4a38588f + GM-18 a33d5e8'),
  ('0.4.0', 'food-v1/roadmap-v2/GM-22.1', '1.1.0', '1.1.0', 'GM-19 5b148de'),
  ('0.5.0', 'food-v1/roadmap-v2/GM-20.3', '1.1.0', '1.1.0', 'c20f7c2: GM-06/07/15/19/22'),
  ('0.6.0', 'food-v1/roadmap-v2/GM-21.2', '1.1.0', '1.1.0', 'ad8478d: GM19 + GM20.3 + GM22'),
  ('0.7.0', 'food-v1/roadmap-v2/GM-23.1', '1.1.0', '1.1.0', 'ce7b87a: GM-21 merged on main'),
  ('0.8.0', 'dish-session-v3/ADR-019', '1.1.0', '1.1.0', 'd8245a02c85d5b3bc4888a826589e99c1dc58a6d'),
  ('0.9.0', 'dish-session-v4/roadmap-v2/GM-07.B', '1.1.0', '1.1.0', 'dish-session-v3/ADR-019 + GM-40 catalogue profile'),
  ('0.9.1', 'dish-session-v4/roadmap-v2/GM-07.B', '1.1.0', '1.1.0', 'dish-session-v4/roadmap-v2/GM-07.B history consent scope pin'),
  ('0.9.2', 'dish-session-v4/roadmap-v2/GM-07.B', '1.1.0', '1.1.0', '0031 consent policy isolation; legacy room flags preserved'),
  ('0.10.0', 'GM06.3-canonical-storage', '1.1.0', '1.1.0', '79eb0b94c7ba39d2699d5d59d3898753674cc0be'),
  ('0.11.0', 'dish-catalogue/roadmap-v2/GM-18.2', '1.1.0', '1.1.0', '40feb9bf66f4bad67074601d8d49ffe587bfef93'),
  ('0.11.1', 'dish-session-v4/roadmap-v2/GM-19.2', '1.1.0', '1.1.0', 'a6e89fcc00fad2ad2c3cef9c0599cdabf7c035f7; GM19 host-only settings and stable lobby pool'),
  ('0.12.0', 'dish-session-v4/roadmap-v2/GM-20.4', '1.1.0', '1.1.0', 'GM06.3/0032; GM07.B-supplement/PR138; GM15.3/237e5f7; GM19.2/68e2e07'),
  ('0.13.0', 'dish-session-v4/roadmap-v2/GM-21.3', '1.1.0', '1.1.0', 'GM20.4/0035/PR143/e3f7058; GM07.B-supplement/PR138'),
  ('0.14.0', 'food-v1/roadmap-v2/GM-22.2', '1.1.0', '1.1.0', 'GM19.2/0034; GM20.4/0035; invitation-admission-v4'),
  ('0.15.0', 'food-v1/roadmap-v2/GM-23.2', '1.1.0', '1.1.0', 'GM20.4/0035; GM21.3/0036; GM22.2/0037'),
  ('0.16.0', 'food-v1/roadmap-v2/GM-21.4', '1.1.0', '1.1.0', 'GM21.4/0039_history_consent_read'),
  ('0.16.1', 'dish-session-v4/roadmap-v2/GM-07.B', '1.1.0', '1.1.0', 'GM07.B/0040_v4_preference_validation'),
  ('0.17.0', 'food-v1/roadmap-v2/GM-28.1', '1.1.0', '1.1.0', 'GM28.1/0041_gm28_inbox_read_all'),
  ('0.18.0', 'dish-session-v4/roadmap-v2/remove-room-member', '1.1.0', '1.1.0', '0042_remove_room_member'),
  ('0.19.0', 'food-v1/roadmap-v2/inbox-sender-names', '1.1.0', '1.1.0', '0043_inbox_sender_names'),
  ('0.20.0', 'food-v1/roadmap-v2/inbox-mark-item-read', '1.1.0', '1.1.0', '0044_inbox_mark_item_read'),
  ('0.21.0', 'food-v1/roadmap-v2/inbox-hide-answered', '1.1.0', '1.1.0', '0045_inbox_hide_answered_invites'),
  ('0.22.0', 'food-v1/roadmap-v2/find-partner-by-code', '1.1.0', '1.1.0', '0046_find_partner_by_code'),
  ('0.23.0', 'dish-session-v4/roadmap-v2/podium-tiebreak', '1.1.0', '1.1.0', '0047_dish_v4_podium_tiebreak'),
  ('0.24.0', 'dish-session-v4/roadmap-v2/podium-tiebreak-canonical', '1.1.0', '1.1.0', '0048_canonical_podium_tiebreak'),
  ('0.25.0', 'dish-session-v4/roadmap-v2/round-two-cap-ceil', '1.1.0', '1.1.0', '0049_round_two_cap_ceil'),
  ('0.26.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-024/0050_preference_ranking'),
  ('0.27.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-025/0051_multi_label_filters'),
  ('0.28.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-026/0052_inbox_friend_accepted'),
  ('0.29.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-026/0053_inbox_realtime'),
  ('0.30.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-027/0054_room_rejoin_round_one'),
  ('0.31.0', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-028/0055_lobby_ready'),
  ('0.31.1', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-028/0056_ready_hardening'),
  ('0.31.2', 'dish-session-v4/roadmap-v2/GM-07.B-supplement', '1.1.0', '1.1.0', 'ADR-028/0057_ready_v4_only'),
  ('0.31.3', 'dish-session-v4/roadmap-v2/GM-42.1', '1.1.0', '1.1.0', 'GM20.4/0035; GM21.3/0036; start/0050; ADR-028/0057'),
  ('0.31.4', 'dish-session-v4/roadmap-v2/GM-43.1', '1.1.0', '1.1.0', 'GM23.2/0038; baseline v4/0047; ADR-026/0052'),
  ('0.31.5', 'dish-session-v4/roadmap-v2/GM-44.1', '1.1.0', '1.1.0', 'ADR-027/0054; GM-42/0058'),
  ('0.31.6', 'dish-session-v4/roadmap-v2/GM-45.1', '1.1.0', '1.1.0', 'GM-44/0060; ADR-026/0053'),
  ('0.31.7', 'dish-session-v4/roadmap-v2/GM-46.1', '1.1.0', '1.1.0', 'ADR-028/0057; GM-44/0060'),
  ('0.31.8', 'release-v1/2026-11-20/GM-49.1', '1.1.0', '1.1.0', 'GM-16/#183; GM-42/0058; GM-45/0061'),
  ('0.31.9', 'roadmap-v2/GM-35/profile-display-name', '1.1.0', '1.1.0', 'GM-22/0022; base 0064'),
  ('0.32.0', 'release-v1/2026-11-23/GM-54.2', '1.1.0', '1.1.0', 'GM-35/0066; GM-54 minimum version gate'),
  ('0.33.0', 'release-v1/2026-11-25/GM-65.1', '1.1.0', '1.1.0', 'GM-54/0069');

insert into gm18_api_private.policy (singleton, max_radius_m, max_future_seconds, reads_per_minute, policy_version) values
  ('true', '10000', '604800', '60', 'gm18-api-1.0.0');

insert into gm20_canonical_private.configuration (singleton, allow_new_sessions) values
  ('true', 'false');

insert into gm54_private.app_release_config (id, minimum_version, update_url, message, version) values
  ('android', '1.0.0', 'https://play.google.com/store/apps/details?id=vn.gicungduoc.mobile', 'Đã có phiên bản mới. Vui lòng cập nhật Gì Cũng Được trên Google Play để tiếp tục sử dụng.', '1');

commit;
