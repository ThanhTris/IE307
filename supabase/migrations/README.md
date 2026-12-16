# Migration theo chức năng (ADR-032)

Mỗi file gom một nhóm chức năng. Chúng được sinh từ DB đã áp bộ migration cũ (0001–0070),
và `scripts/migration_baseline_check.py` chứng minh hai bộ dựng ra database giống hệt nhau.
Bộ cũ giữ ở [supabase/archive/migrations-2026-11](../archive/migrations-2026-11/) để đọc lại
lịch sử; Supabase CLI không áp thư mục đó.

| File | Chức năng |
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

Các file thêm sau bản gộp (không thuộc phép so baseline):

| File | Chức năng |
| --- | --- |
| `0015_history_hide_per_member.sql` | Xóa một bữa trong Lịch sử chỉ ẩn ở người xóa (xóa mềm); thành viên khác vẫn giữ |
| `0016_results_enable_new_sessions.sql` | Bật tạo phòng theo hợp đồng hiện hành, để database dựng mới tạo được phòng |
| `0017_catalogue_allow_production_dataset.sql` | Bỏ ràng buộc `CHECK (test_only)` trên `dish_v3_private.catalogues` để nhận catalogue production (D08) |
| `0018_dish_catalogue_hosted.sql` | Nhận bản phát hành catalogue có số phiên bản trên hosted (GM-51) |
| `0019_history_personal_default_on.sql` | Lịch sử cá nhân bật sẵn cho mọi tài khoản, gồm khách (ADR-034) |
| `0020_profiles_friend_code_8.sql` | Mã bạn bè còn 8 ký tự; cấp lại mã cho mọi hồ sơ |
| `0021_support_error_report_status.sql` | Người gửi xem trạng thái và phản hồi báo lỗi của mình; Trí cập nhật bằng `gm65_admin_update_error_report` |
| `0022_notifications_push_dispatch.sql` | Gọi hàm `push-sender` khi có thông báo đẩy chờ gửi; máy mới đăng ký chỉ nhận bù sự kiện 15 phút gần nhất (ADR-035) |
| `0023_inbox_list_stable_pages.sql` | Hộp thư phân trang theo thời gian (không theo uuid ngẫu nhiên) và lọc lời mời đã trả lời trong truy vấn gốc, nên trang đầu đủ 50 dòng; hình dạng JSON và con trỏ giữ nguyên |

## Sau khi pull bản gộp (một lần)

Database local dựng từ bộ cũ vẫn giữ sổ migration 0001–0070, nên Supabase CLI không áp được bộ mới lên đó.
Dựng lại một lần (xóa dữ liệu local, không ảnh hưởng hosted):

```powershell
npm run backend:start
```

```powershell
npm run backend:reset:local -- --confirm-local
```

Stack QA cũ: chạy `npm run qa:stop -- --run-id <id>` rồi `npm run qa:start` lại.
Không chạy `db push` lên `gcd-staging`/`gcd-production` cho tới khi hai project được reset theo ADR-032.

## Thay đổi sau này

- Thêm file mới nối tiếp số cuối, tên theo chức năng, ví dụ `0017_voting_<việc>.sql`. Không chèn số ở giữa.
- Khi đã áp lên Supabase hosted đang phục vụ app trên store, không sửa file đã áp. Migration mới phải
  tương thích với app bản cũ hoặc đi kèm cổng phiên bản tối thiểu (GM-54).
- Hàm có nhiều lớp bọc (ví dụ `dish_session_before_gm44`) vẫn giữ tên, vì phiên cũ đã ghim vào chúng.
- `public.schema_versions` giữ nguyên từng dòng, kể cả tên migration cũ trong cột `upstream_revision`.

## Kiểm tra

Cần Docker và `npm ci`:

```powershell
python scripts/migration_baseline_check.py
```

Kết quả đúng là `RESULT: identical`. Script chỉ so 0001–0014 với bộ lưu trữ, nên vẫn đúng khi đã có
migration mới hơn; workflow `migration-baseline.yml` chạy nó trên CI.
