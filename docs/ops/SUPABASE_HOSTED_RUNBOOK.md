# Runbook Supabase hosted: staging và production

Task [GM-52](../../tasks/backlog/GM-52.md), contract `release-v1/2026-11-20/GM-52.1`. Trí vận hành, Trí review. Tài liệu này chỉ mô tả quy trình; kết quả chạy thật nằm ở [CHECKS](../evidence/roadmap-v2/GM-52/CHECKS.md). Số liệu về gói miễn phí, tên mục trên dashboard và lệnh Supabase CLI có thể đổi, nên đối chiếu với trang Supabase hiện hành khi làm.

## Nguyên tắc

- Hai project riêng: `gcd-staging` và `gcd-production`. Mọi thay đổi đi qua staging trước; production chỉ nhận **đúng commit** đã qua staging và đã có báo cáo parity.
- Không sửa migration đã áp, không chèn migration có số nhỏ hơn bản đã áp. Theo [ADR-032](../architecture/decisions/ADR-032-consolidated-migrations.md), migration nền là các file theo chức năng trong `supabase/migrations/`; file mới nối tiếp số cuối.
- **Reset chỉ dùng trước khi phát hành** (Trí cho phép ngày 03/12/2026 khi dữ liệu còn là thử nghiệm): `npm run catalogue:push -- … --reset --apply` xóa toàn bộ database rồi dựng lại từ repo ([CATALOGUE_RELEASE](../data/CATALOGUE_RELEASE.md)). Khi app đã lên store thì không reset.
- `supabase/config.toml` chỉ áp dụng cho QA local. Mọi cấu hình trong mục "Dashboard" bên dưới phải đặt tay trên từng project hosted.
- Không có `service_role`, secret key, mật khẩu DB hay chuỗi kết nối trong repo, app, log hay file `.env` đã commit. App chỉ nhận URL và publishable key.
- Health của GoTrue hoặc REST không chứng minh code đang chạy khớp `main`. Dùng `scripts/gm52_hosted_parity.py`.

## Bảng ánh xạ môi trường

| Profile EAS | Project Supabase | `EXPO_PUBLIC_APP_ENV` | Dùng cho |
| --- | --- | --- | --- |
| `preview` | staging | `staging` | APK để Vinh và Trí chạy bộ test case (GM-58, GM-63) |
| `production` | production | `production` | AAB nộp cho thầy (GM-59) |

Mỗi profile đặt ba biến qua EAS (không viết vào `eas.json` hay commit): `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. App đọc hai biến Supabase ở `mobile/src/bootstrap/RoomRepositoryProvider.tsx` và `mobile/src/data/api/client.ts`. Không dùng `NODE_ENV` để phân biệt môi trường. File `eas.json` thuộc [GM-54](../../tasks/backlog/GM-54.md); GM-52 chỉ ghi bảng này.

## Bí mật nằm ở đâu

| Bí mật | Nơi giữ | Ai dùng |
| --- | --- | --- |
| Publishable key (công khai, nhúng trong app) | EAS env của từng profile; GitHub secret cho keepalive | App, keepalive, smoke |
| Secret/service key | Chỉ dashboard Supabase và phiên shell của Trí khi chạy `gm52_storage_bucket.mjs` hoặc `gm49_admin_delete.mjs` | Trí |
| Mật khẩu DB, chuỗi kết nối pooler | GitHub secret `STAGING_DB_URL`, `PROD_DB_URL` | Workflow backup, parity (phiên shell) |
| `BACKUP_PASSPHRASE` | GitHub secret, và bản giữ riêng của Trí ngoài GitHub (mất passphrase là mất khả năng giải mã backup) | Workflow backup |
| `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_PUBLISHABLE_KEY`, `PROD_…` | GitHub secrets | Keepalive |
| `SENTRY_ORG`, `SENTRY_PROJECT` (plain), `SENTRY_AUTH_TOKEN` (Sensitive) | EAS env, theo [GM-62](../../tasks/backlog/GM-62.md) | Bản build |
| SMTP | Dashboard Supabase của từng project | Auth |

Dùng chuỗi kết nối **session pooler** (IPv4) cho workflow và parity, vì kết nối trực tiếp `db.<ref>.supabase.co` chỉ có IPv6 và runner GitHub không tới được.

## Tạo project (Trí làm trên dashboard)

1. Tạo `gcd-staging` rồi `gcd-production` ở cùng một region gần người dùng, gói miễn phí. Ghi project ref, URL `https://<ref>.supabase.co` và publishable key.
2. Đặt GitHub secrets ở bảng trên. Tạo `BACKUP_PASSPHRASE` ngẫu nhiên dài và cất bản thứ hai ở nơi an toàn khác.
3. Điền ref vào [HANDOFF](../evidence/roadmap-v2/GM-52/HANDOFF.md) (ref là thông tin công khai, key thì không).

## Cấu hình dashboard (mỗi project)

| Mục | Giá trị | Lý do |
| --- | --- | --- |
| Authentication > Providers > Anonymous sign-ins | Bật | Khách vào phòng không cần tài khoản (`config.toml` local bật `enable_anonymous_sign_ins`) |
| Email + SMTP | Bật email; dùng SMTP riêng vì SMTP mặc định giới hạn rất thấp | Đăng ký, khôi phục mật khẩu (GM-35) |
| Realtime | Bật | Hộp thư nhận dòng mới qua Realtime (migration `0011`, ADR-026) |
| Rate limits | `anonymous_users` 30, `token_refresh` 150 mỗi giờ theo IP, đối chiếu `[auth.rate_limit]` trong `config.toml` | Cùng mức đã kiểm ở QA |
| Site URL, redirect | URL trang hỗ trợ của GM-50 và scheme `gi-cung-duoc://` | Liên kết email |
| Database > Extensions > pg_cron | Bật **trước** khi chạy `0011_realtime_schedules.sql` | Lịch tick GM-48; thiếu extension thì migration chỉ báo NOTICE và không lên lịch |
| `allow_new_sessions` | Không phải làm gì: migration `0016` bật sẵn. Chỉ tắt tay khi cần chặn khẩn cấp (mục Rollback) | Cờ tạo phòng |

## Thứ tự triển khai (làm trên staging, rồi lặp lại cho production với đúng commit)

Chạy từ checkout sạch của `main` (hoặc commit đã chốt). Ghi commit SHA vào CHECKS.

1. **Bật Cron**, rồi `npx supabase link --project-ref <ref>` và `npx supabase db push` (áp migration theo ledger). Sau một lần reset, extension `pg_cron` bị gỡ theo; `npm run catalogue:push` tự bật lại và kiểm hai job.
2. **Parity với `main`:**
   ```powershell
   npm run qa:start -- --run-id gm52-ref --api-port 55581 --db-port 55582
   python scripts/gm52_hosted_parity.py --qa-manifest .work/qa/gm52-ref/manifest.json --project-ref <ref> --json .work/gm52/parity-<môi trường>.json
   npm run qa:stop -- --run-id gm52-ref
   ```
   Mặc định script đọc project hosted qua `supabase db query --linked` (cần đã `npx supabase login`, không cần mật khẩu DB hay `psql`). Nếu đặt `SUPABASE_DB_URL` (chuỗi session pooler) trong phiên shell thì nó dùng `psql` (hoặc image `postgres:17-alpine` khi thiếu `psql`). Hash định nghĩa hàm được lấy sau khi bỏ ký tự ``, vì checkout Windows để lại `` trong thân hàm và hai bên không nhất quán; đó không phải khác biệt hành vi. Kết quả phải là `Pass`: ledger, hàm, `schemaVersion` khớp, hai job `ie307-gm48-tick` và `ie307-gm48-prune` đang chạy. Có chênh lệch (kể cả hàm nháp ngoài ledger) thì dừng và lập kế hoạch reconcile hoặc backup được Trí duyệt; không reset DB.
3. **Deploy Edge Function xóa tài khoản:** `npx supabase functions deploy delete-account --project-ref <ref> --no-verify-jwt` (khớp `[functions.delete-account] verify_jwt = false`; hàm tự xác thực). Không deploy `push-sender` vì push từ xa đã hoãn. Áp migration trước khi deploy hàm.
4. **Bucket ảnh món:**
   ```powershell
   $env:SUPABASE_SERVICE_ROLE_KEY = '<chỉ trong phiên này>'
   node scripts/gm52_storage_bucket.mjs --base-url https://<ref>.supabase.co --project-ref <ref> --publishable-key <publishable>
   Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
   ```
   Bucket `dish-images` công khai: ai cũng đọc, chỉ người giữ secret key ghi. Tên tệp là UUID món, WebP, tối đa 1 MiB: ảnh chụp ở gốc bucket, ảnh nhỏ ở `thumbnails/`, ảnh AI ở `ai-images/` và `ai-images/thumbnails/`. `npm run catalogue:push` đã tạo bucket và tải đủ ảnh; script trên chỉ cần khi muốn đặt lại và kiểm giới hạn của bucket.
5. **Nạp ảnh và catalogue** từ dữ liệu gốc trong repo (bỏ `--apply` để xem trước), lệnh tự đọc lại ảnh, hash và số món:
   ```powershell
   npm run catalogue:push -- --target staging --confirm-project <ref> --apply
   ```
6. **Kiểm cờ tạo phòng:** báo cáo parity phải ghi `allowNewSessions: true`.
7. **Smoke:**
   ```powershell
   node scripts/gm52_hosted_smoke.mjs --base-url https://<ref>.supabase.co --project-ref <ref> --publishable-key <publishable> --allow-remote --target-env staging
   ```
   Smoke chạy luồng hai client, kiểm Realtime, để cron tự đóng một vòng đang chờ sau 60 giây (không có worker), xóa mọi khách đã tạo qua `delete-account` và kiểm token hết hiệu lực. Mất khoảng 3 phút. Request thủ công tương đương nằm ở [GM-52.http](../../supabase/tests/http/GM-52.http).
8. **Workflow định kỳ:** chạy tay `Supabase keepalive` và `Supabase backup` một lần (`workflow_dispatch`), tải artifact backup, giải mã thử (xem dưới) và ghi vào CHECKS.

## Promote lên production

1. Staging đã qua đủ bước trên với commit `X`, CHECKS ghi parity và smoke `Pass`.
2. Checkout đúng commit `X`, lặp lại bước 1 đến 8 cho project production (bước 5 dùng cùng bundle đã qua staging).
3. Smoke production chạy một lần với `--target-env production`; nó chỉ tạo vài khách tạm và xóa lại.
4. Ghi commit `X`, ngày và hai file parity vào HANDOFF. Production không nhận migration chưa qua staging.

## Kiểm gói build (APK/AAB)

Sau khi GM-54 có bản `preview` (và khi GM-59 build `production`):

```powershell
node scripts/gm52_bundle_scan.mjs <file.apk|file.aab> --expect-env staging --staging-ref <ref-staging> --production-ref <ref-production>
```

Kết quả `Pass` nghĩa là không có service_role, secret key, chuỗi kết nối DB, khóa PEM hay token Sentry, chỉ có đúng một URL Supabase và đó là project của profile. Gói vẫn có thể bị dịch ngược, nên chỉ URL và publishable key được phép nằm trong đó.

## Keepalive và backup

- **Keepalive** (`.github/workflows/supabase-keepalive.yml`, đã có trên `main`): mỗi 2 ngày gửi một truy vấn `dishes` tới từng project để chạm Postgres. RLS có thể trả 0 dòng; chỉ cần HTTP 200.
- GitHub tắt workflow theo lịch sau khoảng 60 ngày repo không có hoạt động. Mỗi tháng mở tab Actions kiểm hai workflow vẫn chạy; nếu bị tắt thì bật lại (Enable workflow) hoặc chạy tay.
- **Backup** (`.github/workflows/supabase-backup.yml`, chạy `scripts/gm52_backup.sh`): mỗi tuần sao lưu **dữ liệu** của `auth.users`, `auth.identities` và mọi schema ứng dụng (`public`, `gm*`, `dish*`), mã hóa AES-256 bằng `BACKUP_PASSPHRASE`, giữ artifact 14 ngày. Repo công khai nên **không bao giờ** upload file chưa mã hóa, và passphrase phải dài, ngẫu nhiên.
- **Đặt `STAGING_DB_URL`, `PROD_DB_URL`, `BACKUP_PASSPHRASE` trước khi gộp workflow.** Thiếu secret thì lượt chạy báo đỏ, cố ý để không ai tưởng đã có bản sao lưu.
- Không nằm trong bản sao lưu: schema, trigger, lịch cron, Realtime (lấy từ `supabase/migrations`), ảnh món (lấy từ repo), cấu hình Auth và SMTP (đặt lại trên dashboard).

### Khôi phục

Chỉ khôi phục vào project **trống** (chưa có người dùng) đã áp đúng bộ migration của bản sao lưu (dòng đầu file ghi danh sách). Cần `psql` và Bash.

1. Giải mã: `gpg --decrypt --output backup.sql staging-<thời điểm>.sql.gpg`
2. Dựng project: `npx supabase db push`, deploy `delete-account` (bước 3 ở trên).
3. **Luôn chạy** `npm run catalogue:push -- --target <môi trường> --confirm-project <ref> --apply` (không kèm `--reset`), kể cả khi bucket còn ảnh: lệnh này bật `pg_cron` và hai job GM-48. Thiếu nó, reset để lại project không tự chuyển vòng. Catalogue nó nạp sẽ được thay bằng bản trong file sao lưu.
4. Chạy `DB_URL=<session pooler url> bash scripts/gm52_restore.sh backup.sql`. Script chạy trong một giao dịch, từ chối project đã có người dùng hoặc khác migration.
5. Chạy `gm52_hosted_parity.py` (bước 2 ở trên): phải `Pass`, có đủ hai job cron đang chạy.
6. Xóa file `backup.sql` đã giải mã.

Phòng đã quá hạn lưu có thể bị job dọn xóa ngay sau khi khôi phục; đó là chính sách lưu giữ, không phải mất dữ liệu do khôi phục.

## Rollback

- Migration: bộ nền ADR-032 không có file `down`; các file trong `supabase/rollback/` thuộc đánh số cũ, **không chạy trên bộ mới**. Sửa bằng migration nối tiếp sau review.
- Edge Function: gỡ route (`npx supabase functions delete delete-account --project-ref <ref>`) **trước**, rồi mới áp migration nối tiếp sau review. Dữ liệu đã xóa bằng `delete-account` không khôi phục bằng rollback code; chỉ khôi phục được từ backup.
- Sự cố sau khi app đã lên store: không sửa migration đã áp; thêm migration mới tương thích ngược, hoặc dùng cổng phiên bản tối thiểu của GM-54.
- Tắt tạo phòng khẩn cấp: `update gm20_canonical_private.configuration set allow_new_sessions = false where singleton;`. Phòng đang chơi vẫn chạy tiếp theo phiên đã ghim.

## Đổi khóa khi bị lộ

| Khóa | Cách xử lý |
| --- | --- |
| Secret/service key | Xoay trên dashboard ngay, cập nhật nơi đang dùng (phiên shell của Trí), kiểm log truy cập |
| Publishable key | Tạo khóa mới, cập nhật EAS env và GitHub secrets, build lại app; app cũ dùng khóa cũ nên chỉ thu hồi khóa cũ sau khi người dùng đã cập nhật (xem cổng phiên bản GM-54) |
| Mật khẩu DB | Đặt lại trên dashboard, cập nhật `STAGING_DB_URL` / `PROD_DB_URL` |
| `BACKUP_PASSPHRASE` | Đặt passphrase mới; backup cũ vẫn cần passphrase cũ để giải mã nên cất cả hai |
| `SENTRY_AUTH_TOKEN` | Thu hồi trên Sentry, tạo token mới, cập nhật EAS env (Sensitive) |
| SMTP | Đổi trên nhà cung cấp rồi cập nhật dashboard |

Nếu một khóa bí mật lọt vào lịch sử git, coi như đã lộ: xoay khóa trước, rồi mới xử lý lịch sử.

## Báo lỗi từ app: xem và trả lời (migration 0021)

Báo lỗi người dùng gửi nằm ở `gm65_private.error_reports` (giữ 30 ngày). Người gửi xem trạng thái và phản hồi trong app ở **Cài đặt, Trợ giúp & báo lỗi, Lịch sử báo lỗi**. Trí cập nhật bằng `supabase db query --linked` (cần đã `npx supabase login` và link đúng project):

```powershell
npx supabase db query --linked "select public.gm65_admin_list_error_reports(true)"
npx supabase db query --linked "select public.gm65_admin_update_error_report('GCD-XXXXXXXXXX', 'fixed', 'Đã sửa ở bản 1.0.1')"
```

Trạng thái: `new` (đã gửi), `seen` (đang xem xét), `fixed` (đã sửa), `ignored` (đã đóng, nên ghi lý do ở phản hồi, tối đa 500 ký tự). Phản hồi để trống thì giữ phản hồi cũ. Chỉ `service_role` gọi được hàm cập nhật; app chỉ hỏi được các báo lỗi có `clientReportId` nằm trên máy người gửi.
