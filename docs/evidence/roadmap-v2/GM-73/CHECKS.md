# Output checks — GM-73 / roadmap-v2

Status: đã kiểm trên stack local và staging; phần điện thoại, biên nhận và production còn Not run. Không là review Approved.

- Task / owner / reviewer: `GM-73` / Trí / Trí (`@ThanhTris`).
- Branch: `codex/gm-73-remote-push`. Contract: push của GM-23/GM-29, không đổi request hay response; migration `0022`.
- Mode: expo-native. Máy chạy kiểm: Windows 11; Supabase staging `gcd-staging`; stack local `gcd-test`.

## Kết quả

| AC/case | Lệnh hoặc cách kiểm | Kết quả thật | Pass/Fail/Not run |
| --- | --- | --- | --- |
| Đã cho quyền thì tự đăng ký, không hỏi quyền lần nữa; tắt công tắc thì hủy; khách không đăng ký; chạm mở đúng mục | `pushLifecycle.test.tsx`, `notificationsAllowed.test.ts` (driver giả lập) | Đạt | Pass |
| Toàn bộ Jest, typecheck, lint, ranh giới kiến trúc | `npx jest --maxWorkers=2`, `npm run typecheck`, `lint`, `check:architecture` | 141 bộ đạt, 1 bỏ qua; 1.787 test đạt; ba lệnh thoát mã 0 | Pass |
| Version `1.0.1` | `releaseConfigSafety.test.ts` ngày 14/12 | 5/5 đạt | Pass |
| Cổng merge `task_readiness --task GM-73 --gate merge` | Chạy ngày 14/12 | `BLOCKED_ON_BASE`: `nativePush.ts` (GM-29 bàn giao) khác `main`. Task này cố ý sửa file đó để tự đăng ký và hủy đăng ký; checker không có ngoại lệ cho trường hợp này | Fail — chờ Trí quyết |
| Cấu hình: build EAS thiếu `google-services.json` thì dừng; icon thông báo được gắn | `expo config` với `EAS_BUILD=true`, `--type introspect` | Báo lỗi đúng; có metadata icon | Pass |
| Migration tạo đúng hai job, có `pg_net` | Stack `gcd-test`: chạy trong transaction có `pg_cron` rồi rollback | `ie307-gm73-push` 10 giây, `ie307-gm73-prune` hằng giờ; không việc thì `idle` | Pass |
| Hàm "có việc" khớp hàm sender dùng | Stack `gcd-test`: đăng ký máy (token giả), mời vào phòng qua RPC, `claim_push_deliveries` trong transaction rollback | Trước: không; sau mời: có; claim lấy 1; đang giữ: không; hủy đăng ký: không | Pass |
| Máy mới không nhận bù thông báo cũ | Cùng kịch bản, tài khoản đã có kết quả cũ | Trước khi sửa: có việc ngay sau đăng ký (claim 3); sau khi sửa: không | Pass |
| Staging: migration, function, secret | `supabase db push` (ledger trước đó 0001–0021), `functions deploy push-sender`, secret ở function và Vault | Áp và deploy thành công | Pass |
| Staging: database gọi được sender bằng secret trong Vault | `net.http_post` rồi đọc `net._http_response`; `cron.job_run_details` | 200 `{"ok":true,"claimed":0,...}`; job chạy 16 lần đều `succeeded` | Pass |
| Staging: không secret hoặc sai secret | `curl` POST | 403 `SENDER_FORBIDDEN`; GET 405 | Pass |
| Điện thoại: nhận thông báo khi app đóng, chạm mở đúng mục, đăng xuất ngừng nhận, từ chối quyền | Bản preview có Firebase | Chưa có `google-services.json` và khóa FCM | Not run — Trí tạo Firebase, agent build và kiểm |
| Biên nhận của Expo/FCM | Chờ có lần gửi thật | Chưa có | Not run |
| Production | Chỉ áp sau khi Trí đồng ý | Chưa làm | Not run |
