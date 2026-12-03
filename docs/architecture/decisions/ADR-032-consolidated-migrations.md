# ADR-032 — Gộp migration nền theo chức năng

**Trạng thái:** Accepted. Trí (`ThanhTris`) yêu cầu và duyệt kế hoạch trong chat ngày 2026-11-30.

## Bối cảnh

Trước ngày 2026-11-30 có 55 migration, đánh số theo task (0001–0070, nhảy số). Một hàm như `public.dish_session`
được định nghĩa lại hoặc bọc thêm qua nhiều file, nên muốn biết định nghĩa đang chạy phải đọc cả chuỗi.
App chưa lên store và chưa có người dùng thật.

## Quyết định

1. Thay bộ cũ bằng 14 file nhóm theo chức năng, mỗi đối tượng chỉ định nghĩa một lần ở trạng thái cuối.
2. Chuyển bộ cũ vào `supabase/archive/migrations-2026-11/`. Supabase CLI không áp thư mục này.
3. Schema phải giống hệt bộ cũ. `scripts/migration_baseline_check.py` so schema, cột, ràng buộc, index, mã hàm,
   chủ sở hữu, quyền, trigger (cả trên `auth`), RLS, publication, extension, role, comment và dữ liệu nền.
   Kết quả ngày 2026-11-30 là `identical`. Workflow `migration-baseline.yml` chạy lại trên CI.
4. `public.schema_versions` giữ nguyên từng dòng, kể cả tên migration cũ trong `upstream_revision`. Không thêm
   dòng mốc baseline, vì worker, runner QA và các kiểm HTTP đối chiếu đúng các dòng này.
5. Không bỏ phần legacy (food-v1, dish v2/v3) trong đợt này.

| File mới | Chức năng |
| --- | --- |
| `0001_foundation.sql` | Nền chung: schema, role, extension và sổ phiên bản schema |
| `0002_food_catalogue_legacy.sql` | Dữ liệu quán, món theo quán, lịch bán, coverage và import (luồng food-v1 cũ) |
| `0003_access_policies_legacy.sql` | Tham chiếu quyền truy cập, retention và RLS của GM-17 |
| `0004_profiles_social.sql` | Hồ sơ, bạn bè, mã bạn bè và lời mời kết bạn |
| `0005_rooms.sql` | Phòng: tạo, vào, thiết lập, thành viên, sẵn sàng, vào lại và phòng đang mở |
| `0006_dish_catalogue.sql` | Catalogue món độc lập, lọc đa nhãn và ưu tiên khẩu vị |
| `0007_voting.sql` | Phiên chọn món dish_session v2/v3/v4: vòng, cap, tiebreak, phiếu kín |
| `0008_results.sql` | Chốt kết quả, canonical result/writer và Top 3 |
| `0009_history.sql` | Lịch sử bữa ăn, đồng ý lưu và người tham gia |
| `0010_inbox_notifications.sql` | Hộp thư, thông báo, thiết bị và sự kiện |
| `0011_realtime_schedules.sql` | Realtime publication và lịch pg_cron |
| `0012_account_deletion.sql` | Xóa tài khoản và dữ liệu cá nhân |
| `0013_app_release_support.sql` | Cổng phiên bản tối thiểu và báo lỗi từ app |
| `0014_reference_data.sql` | Dữ liệu nền: sổ schema_versions và cấu hình mặc định |

## Cách sinh

SQL lấy từ `pg_dump` của DB đã áp bộ cũ, tách theo `pg_restore -L` và đồ thị `pg_depend`, nên đối tượng phụ
thuộc luôn nằm ở file sau. Quyền được ghi tường minh cho từng đối tượng, để quyền mặc định của Supabase không
cấp thừa cho `anon`/`authenticated`. Role `gm06_publisher`, publication Realtime, các khối `pg_cron` giữ nguyên
văn. Hai biểu thức mà `pg_dump` viết lại ngoặc (`profiles_avatar_seed_shape`, trigger
`gm42_change_locked_grant`) giữ nguyên văn từ bộ cũ.

## Hệ quả

- **Script và test:** kiểm đường nâng cấp hoặc đọc một file cũ cụ thể trỏ sang thư mục lưu trữ; vì DB dựng từ
  bộ mới giống hệt, kết quả của chúng không đổi. Script áp toàn bộ migration dùng bộ mới. Worker
  (`dish_policy_worker.py`) nhận biết DB dựng từ bộ nào qua sổ migration; với bộ mới nó lấy mã hàm cuối cùng
  trong `supabase/migrations`, kể cả khi migration sau đổi tên hàm.
- **Tài liệu cũ:** link tới file migration được đổi sang thư mục lưu trữ; nội dung evidence không đổi.
- **Supabase hosted:** `gcd-staging` và `gcd-production` đã áp 0001–0065 theo số cũ, nên sổ migration không còn
  khớp. Trí chọn **xóa rồi áp bộ mới** vì chưa có người dùng. Việc này chưa làm; chỉ chạy sau khi Trí xác nhận
  lại ngay trước đó. Các bước: sao lưu, `supabase db reset --linked`, `db push`, cấu hình lại Auth, Realtime,
  cron, Storage và SMTP, nạp catalogue, chạy smoke. Cho tới lúc đó **không chạy `db push`** lên hai project.
- **Máy của thành viên:** database local và stack QA dựng từ bộ cũ phải dựng lại một lần, theo mục "Sau khi pull" trong `supabase/migrations/README.md`.
- **Nhánh đang mở:** PR #209 và #216 sửa file trong `scripts/`, cần cập nhật theo đường dẫn mới.

## Luật cho thay đổi sau này

Thêm migration mới nối tiếp số cuối (`0015_<nhóm>_<việc>.sql`), không chèn giữa. Khi đã áp lên project đang
phục vụ app trên store, không sửa file đã áp; migration mới phải tương thích với app bản cũ hoặc đi kèm cổng
phiên bản tối thiểu (GM-54).

## Ánh xạ file cũ sang file mới

Cột phải là file mới chứa định nghĩa cuối cùng mà file cũ đóng góp.

| File cũ | File mới |
| --- | --- |
| `0001_core_schema` | `0001_foundation`, `0002_food_catalogue_legacy`, `0004_profiles_social`, `0005_rooms`, `0007_voting`, `0008_results`, `0009_history`, `0010_inbox_notifications` |
| `0002_food_import_receipts` | `0002_food_catalogue_legacy` |
| `0003_food_provenance_description` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0004_access_policies` | `0002_food_catalogue_legacy`, `0003_access_policies_legacy`, `0004_profiles_social`, `0005_rooms`, `0007_voting`, `0008_results`, `0009_history`, `0010_inbox_notifications` |
| `0005_gm18_discovery_rpc` | `0002_food_catalogue_legacy` |
| `0018_food_eligibility` | `0002_food_catalogue_legacy` |
| `0019_room_lifecycle` | `0005_rooms`, `0007_voting` |
| `0021_history` | `0009_history` |
| `0022_social` | `0004_profiles_social`, `0005_rooms` |
| `0023_finalize` | `0005_rooms`, `0007_voting`, `0008_results` |
| `0024_history_integration` | `0005_rooms`, `0008_results`, `0009_history` |
| `0025_notifications` | `0010_inbox_notifications` |
| `0026_dish_session_policy` | `0003_access_policies_legacy`, `0006_dish_catalogue`, `0007_voting` |
| `0027_dish_session_v4` | `0005_rooms`, `0006_dish_catalogue`, `0007_voting`, `0009_history` |
| `0028_dish_v4_top_three_cutoff` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0029_dish_v4_history_consent` | `0007_voting` |
| `0030_history_consent_search_path` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0031_history_consent_policy_isolation` | `0009_history` |
| `0032_canonical_result_storage` | `0003_access_policies_legacy`, `0008_results`, `0009_history` |
| `0033_gm18_dish_catalogue` | `0002_food_catalogue_legacy`, `0006_dish_catalogue` |
| `0034_gm19_settings_stability` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0035_gm20_canonical_writer` | `0007_voting`, `0008_results` |
| `0036_gm21_canonical_history` | `0009_history` |
| `0037_gm22_invitation_admission` | `0004_profiles_social`, `0005_rooms` |
| `0038_gm23_canonical_notifications` | `0010_inbox_notifications` |
| `0039_history_consent_read` | `0009_history` |
| `0040_v4_preference_validation` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0041_gm28_inbox_read_all` | `0010_inbox_notifications` |
| `0042_remove_room_member` | `0005_rooms` |
| `0043_inbox_sender_names` | `0010_inbox_notifications` |
| `0044_inbox_mark_item_read` | `0010_inbox_notifications` |
| `0045_inbox_hide_answered_invites` | `0010_inbox_notifications` |
| `0046_find_partner_by_code` | `0004_profiles_social` |
| `0047_dish_v4_podium_tiebreak` | `0007_voting` |
| `0048_canonical_podium_tiebreak` | `0008_results` |
| `0049_round_two_cap_ceil` | `0007_voting` |
| `0050_preference_ranking` | `0006_dish_catalogue`, `0008_results` |
| `0051_multi_label_filters` | `0006_dish_catalogue`, `0007_voting`, `0008_results` |
| `0052_inbox_friend_accepted` | `0004_profiles_social`, `0010_inbox_notifications` |
| `0053_inbox_realtime` | `0010_inbox_notifications` |
| `0054_room_rejoin_round_one` | `0007_voting` |
| `0055_lobby_ready` | `0006_dish_catalogue`, `0007_voting`, `0008_results` |
| `0056_ready_hardening` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0057_ready_v4_only` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0058_gm42_history_participants` | `0007_voting`, `0008_results`, `0009_history` |
| `0059_gm43_result_notification_metadata` | `0010_inbox_notifications` |
| `0060_gm44_active_room` | `0007_voting` |
| `0061_gm45_room_realtime` | `0011_realtime_schedules` |
| `0062_gm46_has_recent_history` | `0007_voting` |
| `0064_gm49_delete_account` | `0003_access_policies_legacy`, `0008_results`, `0012_account_deletion` |
| `0065_gm48_hosted_tick_schedule` | Đã bị bản sau thay thế, hoặc chỉ còn dòng `schema_versions` và dữ liệu nền |
| `0066_gm35_profile_display_name` | `0004_profiles_social` |
| `0069_gm54_app_min_version` | `0013_app_release_support` |
| `0070_gm65_error_reports` | `0013_app_release_support` |
