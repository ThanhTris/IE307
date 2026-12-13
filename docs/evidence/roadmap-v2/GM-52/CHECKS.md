# GM-52 · Kiểm thử và điều kiện review

Owner Trí, reviewer Trí. Contract `release-v1/2026-11-20/GM-52.1`. Ngày 2026-11-23 `python scripts/task_readiness.py --task GM-52` trả `BLOCKED`: GM-03, GM-48 và GM-49 đã Done, GM-51 đang In Progress trên Project #2. Phần độc lập (script, workflow, runbook, test) làm trước; phần chạy trên project hosted chờ GM-51 Done và hai project Supabase do Trí tạo. Hồ sơ này chưa có kết quả hosted nào. Ô `Not run` chặn Done cho tới khi có kết quả thật.

## Cập nhật 13/12/2026 (kiểm trước khi nộp)

| Mục | Kết quả |
| --- | --- |
| Gọi `gm65_admin_update_error_report` trên staging (SQL editor) cho báo lỗi `GCD-4EA70A33C5` gửi từ điện thoại | Pass: trả `{"ok":true}`; app hiện "Đã sửa, bước 3 trên 3" và phản hồi ([ảnh](report-history-staging.png)). Đóng mục `Not run` của ngày 12/12 |
| Smoke staging, script đã sửa (đóng phòng sau bước 4 bữa ăn; bước tài khoản đã xóa theo đúng chính sách; thêm `--from-meals`) | Pass qua hai lượt: lượt đầu đạt 6 bước đầu (kết nối, hai client, Realtime, chờ sau ACK, cron đóng vòng, replay) rồi dừng ở giới hạn đăng nhập khách; lượt `--from-meals` đạt 5/5 |
| Giới hạn đăng nhập ẩn danh | Gặp HTTP 429 sau nhiều lượt liên tiếp: 30 lượt mỗi giờ cho một địa chỉ IP. Người chấm thử nhiều khách từ một mạng có thể chạm giới hạn này |
| Workflow `Supabase backup` chạy tay trên GitHub (13/12) | Pass (run thành công). Tải và giải mã artifact: Not run |
| Keepalive theo lịch | Run gần nhất thành công |
| Smoke và parity production trong ngày 13/12 | Not run: kết quả ngày 12/12 ở mục dưới còn đúng vì không áp migration mới |

Xóa tài khoản xóa luôn các phòng đã đóng mà người đó tham gia, nên thành viên còn lại không đọc lại được phòng đó (đúng [chính sách riêng tư](../../../legal/PRIVACY_POLICY.md)). Lịch sử của họ về bữa ăn chung vẫn còn tối đa 30 ngày, tên người xóa đọc là "Thành viên đã xóa" (thử trên QA local với lịch sử nhóm bật). Trí chọn giữ cách này ngày 13/12, không giữ lại màn phòng, không thêm migration. Bấm thông báo kết quả của phòng đã đóng giờ báo "Phòng này đã đóng" (`c5693c34`); người đang mở sẵn màn phòng đúng lúc đó vẫn thấy "Bản app này không còn khớp máy chủ".

## Cập nhật 12/12/2026 (migration 0021)

Migration `0021_support_error_report_status.sql` (báo lỗi: cột `reply`, `status_updated_at`, RPC `error_report_status`, `gm65_admin_update_error_report`) được áp bằng `supabase db push` lên staging rồi production sau khi Trí đồng ý từng môi trường; trước mỗi lần, ledger khớp `0001`–`0020` và dry-run chỉ liệt kê `0021`. Chạy trên checkout có `0021` chưa commit (nền `df993cd0`).

| Mục | Kết quả |
| --- | --- |
| Parity `gm52_hosted_parity.py` với stack QA `gm52-ref` dựng từ checkout này | Pass staging và production: 21/21 migration, 244/244 hàm, không có chênh lệch |
| Smoke `gm52_hosted_smoke.mjs` (hai client, Realtime, cron đóng vòng, xóa tài khoản, token hết hiệu lực) | Pass 8/8 trên staging và trên production |
| `schemaVersion` sau khi áp | `0.40.0` ở cả hai; `anon` gọi được `error_report_status`, không gọi được `gm65_admin_update_error_report` |
| Chưa chạy | Gọi `gm65_admin_update_error_report` bằng `service_role` trên hosted và đọc lại từ app (mới thử trong giao dịch hoàn tác trên DB QA local) |

Báo cáo JSON ở `.work/gm52/` (không commit).

**Dữ liệu thử còn trên production (ghi 13/12):** ba khách `E2E host`, `E2E member`, `E2E outsider` và một phòng từ lượt `scripts/e2e/two_client_flow.mjs` ngày 11/12 19:38, chạy không có `--delete-guests` (lượt 12/12 đã xóa đủ). Thêm một khách `abc` ngày 13/12, không rõ nguồn. Chưa xóa: chờ Trí quyết.

## Cập nhật 11/12/2026 (hiện trạng)

Chạy với `main` `6ae94d35` (migration `0001`–`0020`). Production được áp `0019` và `0020` ngày 11/12 bằng `supabase db push` sau khi Trí đồng ý; trước đó dry-run chỉ liệt kê đúng hai file này.

| Kiểm | Kết quả |
| --- | --- |
| Parity (phép so của `gm52_hosted_parity.py`) giữa stack local `gcd-test` (20 migration) và hosted, đọc bằng `supabase db query --remote=<ref> --read-only` qua driver tạm | Pass staging và production: 20/20 migration, 242/242 hàm, `schemaVersion` 0.39.0, `allowNewSessions=true`, hai job GM-48 active |
| `gm52_hosted_smoke.mjs` (hai người, Realtime, cron tự chốt vòng, replay, xóa tài khoản) | Pass 8/8 ở staging và 8/8 ở production; khách tạo ra đã được xóa |
| Catalogue đang bật | `dish-catalogue-v1:1.5.1:gm18.2`, SHA khớp manifest của từng đích; bản trong repo có 253 món |
| Cổng phiên bản | `minimum_version=1.0.0` ở cả hai project |
| Edge Function `delete-account` | ACTIVE v3 ở cả hai project |
| Biến EAS `preview`/`production` | `preview` trỏ staging, `production` trỏ production; có publishable key và bốn biến Sentry (chỉ đọc tên và URL) |
| `python -m unittest tests.test_gm52_backup tests.test_gm52_hosted_parity` (11 ca), `node --test tests/gm52-hosted.test.mjs` (7 ca) | Pass |
| SMTP, rate limit trên dashboard, quét APK/AAB, workflow backup trên GitHub, khôi phục vào hosted | Not run |

## Cập nhật 07/12/2026 (lịch sử)

Các mục ngày 23–24/11 bên dưới mô tả bộ migration cũ (51 file, tới `0065`) và giữ làm lịch sử. Hai project đã reset ngày 03/12 và áp bộ ADR-032.

| Kiểm | Kết quả |
| --- | --- |
| `gm52_hosted_parity.py` với stack QA dựng từ nhánh này (đã gộp `main`) | Pass staging và production: 18/18 migration, 241/241 hàm, `schemaVersion` 0.37.0, `allowNewSessions=true`, hai job GM-48 active |
| Catalogue hosted | 253 món `testOnly=false`, 506 ảnh ([CHECKS GM-51](../GM-51/CHECKS.md)) |
| Đăng nhập khách | Bật ở cả hai project; smoke 8 ca tạo/vào phòng đạt ([CHECKS GM-51](../GM-51/CHECKS.md)) |
| Keepalive trên `main` (`670da87b`), chạy tay | Pass: staging 200, production 200 |
| `gm52_backup.sh` rồi `gm52_restore.sh` từ stack `gcd-test` sang stack trống cùng migration `0001–0016` | Pass: 92/92 bảng khớp số dòng và hash (48 bảng có dữ liệu, 267 dòng), gồm `auth.users`, `auth.identities`, `gm06_canonical`. Khôi phục lần hai bị từ chối vì đã có người dùng. Đo khi worker đích đã tắt; để worker chạy thì job dọn xóa các phòng quá hạn ngay |
| Đăng nhập email bằng tài khoản đã khôi phục | Not run: stack QA đích tắt đăng nhập email (`email_provider_disabled`) |
| `python -m unittest tests.test_gm52_backup tests.test_gm52_hosted_parity`, `node --test tests/gm52-hosted.test.mjs` | Pass |
| Workflow backup chạy trên GitHub, tải và giải mã artifact | Not run: chưa đặt `STAGING_DB_URL`, `PROD_DB_URL`, `BACKUP_PASSPHRASE` |
| Khôi phục vào project hosted | Not run |
| `gm52_hosted_smoke.mjs` (hai vòng, kết quả, xóa tài khoản), SMTP, rate limit, quét APK/AAB | Not run |

## Kiểm cục bộ (không cần project hosted)

| Ca | Lệnh | Kết quả |
| --- | --- | --- |
| Quét gói build: bắt service_role JWT, secret key, chuỗi kết nối DB, PEM, token Sentry; đúng một project theo môi trường; từ chối file không phải zip | `node --test tests/gm52-hosted.test.mjs` | Pass (7 ca, 2026-11-23) |
| Smoke chỉ nhận project https khớp ref, bắt buộc `--allow-remote`, từ chối service_role và secret key | `node --test tests/gm52-hosted.test.mjs` | Pass |
| Parity: phát hiện migration thiếu hoặc thừa, hàm đổi hash, hàm nháp ngoài ledger, schema version, job cron; URL DB phải thuộc ref | `python -m unittest tests.test_gm52_hosted_parity` | Pass (7 ca) |
| Cú pháp script và workflow | `node --check scripts/gm52_*.mjs`, `python -m py_compile scripts/gm52_hosted_parity.py` | Pass |
| Parity chạy thật QA với QA (kỳ vọng khớp) rồi sửa tay một hàm (kỳ vọng Fail) | Xem HANDOFF | Not run |
| Smoke chạy trên QA local `--base-url http://127.0.0.1` | Không áp dụng: script từ chối non-https, chỉ chạy hosted | Not applicable |

## Kết quả đã có trên hosted (2026-11-24, commit `2ef58d3e`)

Áp migration bằng `supabase db push`, deploy `delete-account --no-verify-jwt` và đặt bốn GitHub secret của keepalive (URL và publishable key, đều công khai). Staging `cijknqhnmzdsturkzyiz` do Trí chạy, production `ijkuoizconywuddokdhh` chạy cùng commit sau khi staging đạt.

| Kiểm | Staging | Production |
| --- | --- | --- |
| Ledger so với `main` (`gm52_hosted_parity.py`, stack QA dựng từ cùng commit) | Pass: 51 và 51, không thiếu, không thừa | Pass: 51 và 51 |
| 236 hàm (định danh, owner, security definer, search_path, ACL, hash định nghĩa) | Pass, không hàm nháp | Pass |
| `schema_versions` mới nhất | 0.31.8 | 0.31.8 |
| Job `ie307-gm48-tick` (2 giây) và `ie307-gm48-prune` (`17 * * * *`), quyền `postgres`, active | Pass; 200 lần chạy tick, lần cuối `succeeded` | Pass (job đã tạo, chưa đo lần chạy) |
| Edge Function `delete-account` ACTIVE, `verify_jwt=false` | Pass | Pass |
| Catalogue, `allow_new_sessions` | 0 món, cờ tắt (chờ GM-51) | 0 món, cờ tắt |

Kiểm trực tiếp trên **staging** ngày 2026-11-24 (chỉ staging; production chưa kiểm phần này):

| Kiểm | Kết quả |
| --- | --- |
| Bucket `dish-images`: công khai, giới hạn 1 MiB, chỉ WebP/JPEG/PNG, tạo bằng SQL `storage.buckets` (không cần secret key) | Pass. Không có policy ghi trên `storage.objects`; upload bằng publishable key bị từ chối (HTTP 400) |
| Đăng nhập ẩn danh (`POST /auth/v1/signup`) | Pass (HTTP 200) |
| `delete-account` trên khách vừa tạo: xóa, replay cùng `requestId`, token cũ | Pass: 200 `deleted:true`, replay 200 cùng ACK, token cũ 403 |
| Smoke hai client, Realtime, cron đóng vòng | Not run: staging còn 0 món và `allow_new_sessions` tắt, chờ GM-51 |

Lần đầu so hash, bốn schema lệch. Tách riêng thì ACL và metadata khớp, chỉ chữ định nghĩa lệch vài ký tự mỗi hàm, đúng bằng số ký tự `
` (QA giữ `
` của checkout Windows). Bỏ `
` trước khi băm thì cả 17 schema khớp; script đã chuẩn hóa như vậy. Báo cáo JSON ở `.work/gm52/parity-staging.json` và `parity-production.json` (không commit).

## Acceptance criteria trên hosted## Acceptance criteria trên hosted

| AC | Bằng chứng cần có | Kết quả |
| --- | --- | --- |
| `db push` lên staging; ledger và định nghĩa hàm khớp `main` | JSON của `gm52_hosted_parity.py` | Pass (staging và production, xem trên) |
| Cấu hình dashboard: anonymous, email + SMTP, Realtime, rate limit, `allow_new_sessions` | Ảnh chụp dashboard hoặc người xác nhận, kèm bước Realtime của smoke | Một phần: anonymous, Realtime, `allow_new_sessions` đạt (smoke, parity). Xem dashboard 13/12: production bật SMTP riêng; giới hạn 30 email/giờ, 30 khách/giờ/IP, 30 lượt đăng nhập hoặc xác minh mỗi 5 phút/IP. Staging **chưa** bật SMTP riêng |
| Lịch tick GM-48 chạy; catalogue GM-51 đã nạp; Edge xóa tài khoản deploy | Parity (job cron), readback GM-51, bước xóa của smoke | Pass (tick, Edge; catalogue 253 món, [GM-51](../GM-51/CHECKS.md)) |
| Smoke HTTP: khách, tạo phòng, vào, hai vòng, kết quả, xóa tài khoản | `.work/gm52/smoke-staging-*.json` | Pass 8/8 ở staging và production (12/12) |
| Không có `service_role` hay secret trong repo hoặc app; publishable key qua EAS | `gm52_bundle_scan.mjs` trên APK `preview`; quét repo | Pass trên AAB và APK bản nộp ([GM-59](../GM-59/CHECKS.md)) |
| Production chỉ nhận bản đã qua staging | Cùng commit SHA ở staging và production trong HANDOFF | Pass: `0021` áp staging rồi production sau khi Trí đồng ý (12/12) |
| Mỗi profile EAS nối đúng một project | Bảng ánh xạ trong [runbook](../../../ops/SUPABASE_HOSTED_RUNBOOK.md) và biến EAS thật | Pass (biến EAS kiểm 11/12) |
| Giải nén APK/AAB: chỉ URL và publishable key | `gm52_bundle_scan.mjs` | Pass (13/12) |
| Runbook ghi biến EAS của Sentry và cách xoay khóa | [Runbook](../../../ops/SUPABASE_HOSTED_RUNBOOK.md), mục bí mật và đổi khóa | Pass (tài liệu) |
| Bucket ảnh công khai ở staging và production, quy tắc đặt tên | Bucket + thử upload | Pass: staging (xem trên); production 506/506 ảnh khớp SHA qua URL công khai ([GM-51](../GM-51/CHECKS.md), 03/12) |
| Keepalive và backup chạy, backup giải mã được | `workflow_dispatch` một lần, tải artifact, giải mã thử | Một phần: keepalive và backup chạy đạt (13/12); tải và giải mã artifact `Not run` |

Hồ sơ này không ghi khóa, token, chuỗi kết nối hay phiếu thật.

## Trí chấp nhận phần thiếu và yêu cầu chuyển Done (13/12/2026)

Trí viết trong phiên làm việc ngày 13/12: "kệ đi, gỡ rối hết để làm cho tui đi, task suy ra cũng do mình đặt mà". Claude đổi trạng thái trên Project #2 theo yêu cầu đó. Các mục dưới đây được chấp nhận, không đổi thành đạt.

- Tải và giải mã thử bản backup: chưa làm (workflow backup đã chạy đạt). Nếu mật khẩu backup sai thì tới lúc khôi phục mới biết.
- Khôi phục vào hosted: chưa chạy. Staging chưa bật SMTP riêng (production đã bật).
- Ba khách thử "E2E", khách "abc" và một phòng thử vẫn còn trên production, chưa xóa.
