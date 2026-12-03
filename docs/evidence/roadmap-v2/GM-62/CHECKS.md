# GM-62 — Kết quả kiểm tra (Error Boundary & Sentry)

- **Task ID:** `GM-62` ([Issue #211](https://github.com/ThanhTris/IE307/issues/211))
- **Contract / Version:** `release-v1/2026-11-23/GM-62.1`
- **Owner:** Trung · **Reviewer:** Trí (`ThanhTris`, ADR-013)
- **Trạng thái:** Đang triển khai tự động; chưa có approval/Done.

## 1. Kiểm tra tự động đã chạy

| Mục | Lệnh / phạm vi | Kết quả |
| --- | --- | --- |
| Cài đặt & SDK 58 parity | `npx expo install @sentry/react-native` & `npm run check:expo` | Pass (`@sentry/react-native@8.28.1`, lockfile & SDK 58 khớp) |
| Unit test lọc dữ liệu nhạy cảm | `mobile/tests/unit/scrubReport.test.ts` (JWT, Bearer, email, mã phòng, OTP, phiếu bầu, tọa độ, breadcrumb, tắt khi thiếu DSN, khóa crash thử ngoài staging) | Pass |
| Component test Error Boundary | `mobile/tests/component/errorFallback.test.tsx` (bắt lỗi render, ẩn stack/email nhạy cảm, mở phiếu báo lỗi GM-65, bấm Thử lại phục hồi màn con) | Pass |
| TypeScript / ESLint / Kiến trúc | `npm run typecheck`, `npm run lint`, `npm run check:architecture` | Pass |

## 2. Chưa chạy / Chặn bởi hạ tầng ngoài

| Hạng mục | Trạng thái | Điều kiện để hoàn tất |
| --- | --- | --- |
| Gửi sự kiện crash thử từ APK `preview` lên Sentry Dashboard và đối chiếu source map | **Not run** | Chờ Trí tạo project Sentry, cấp `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` trong EAS Secrets và chạy build APK `preview` (`GM-54`/`GM-59`) |
| Kiểm tra trên AVD với APK `preview` | **Not run** | Thực hiện sau khi có APK `preview` mang DSN staging |
