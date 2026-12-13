# Vận hành Báo lỗi Crash (Sentry) — GM-62

Tài liệu cấu hình và vận hành cho [GM-62](../../tasks/backlog/GM-62.md) theo slide IE307 chương 09 & 06.

## 1. Biến môi trường (không đưa bí mật vào repo)

| Biến | Mức độ bảo mật | Nơi đặt | Mục đích |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_SENTRY_DSN` | Công khai (nhúng vào bundle) | EAS Env (`preview`, `production`) | Bật gửi crash về project Sentry; để trống thì Sentry tự tắt hoàn toàn |
| `SENTRY_ORG` | Plain | EAS Env | Tổ chức Sentry dùng khi upload source map lúc build |
| `SENTRY_PROJECT` | Plain | EAS Env | Project Sentry dùng khi upload source map lúc build |
| `SENTRY_AUTH_TOKEN` | **Sensitive / Secret** | **Chỉ trong EAS Secrets** | Quyền upload source map & release trong quá trình EAS Build |
| `EXPO_PUBLIC_ALLOW_TEST_CRASH` | Plain (`1` chỉ khi kiểm thử `preview`) | EAS Env tạm cho `preview` | Mở hàm `triggerPreviewTestCrash()` để kiểm tra source map trên APK `preview` |

## 2. Bộ lọc dữ liệu nhạy cảm trước khi gửi

Mọi sự kiện (`beforeSend`) và `beforeBreadcrumb` đều đi qua `mobile/src/shared/observability/scrubReport.ts`:
- Xóa hẳn trường `user` (không gửi email, IP, username).
- Che toàn bộ header/khóa nhạy cảm (`Authorization`, `apikey`, `token`, `password`, `email`, `otp`, `votes`, `ballot`, `roomCode`, `latitude`, `longitude`).
- Che chuỗi khớp mẫu JWT, Bearer token, địa chỉ email, mã phòng 6 ký tự (`/join/XXXXXX`), mã OTP 6 chữ số và tham số truy vấn nhạy cảm.

## 3. Error Boundary & Tái sử dụng GM-65

- `mobile/src/app/_layout.tsx` và `mobile/src/app/room/_layout.tsx` xuất `export function ErrorBoundary`.
- Khi có lỗi render, màn hình hiển thị `ErrorFallback` (tái sử dụng `ErrorRecovery` và `HelpContext` của GM-65), không lộ stack trace và cho phép bấm **Thử lại** hoặc mở **Báo lỗi**.
- Định danh bản phát hành gửi lên Sentry có dạng `vn.gicungduoc.mobile@<version>+<versionCode>`, tách môi trường qua `EXPO_PUBLIC_APP_ENV`. App không tự đặt `release`: SDK đọc từ bản đã cài, vì với `appVersionSource: remote` cấu hình JS không có `versionCode`.

## 4. Kiểm tra upload source map & xoay khóa

```powershell
# Kiểm tra token và cấu hình Sentry CLI trước khi build EAS
npx sentry-cli info
```

Khi nghi ngờ lộ `SENTRY_AUTH_TOKEN`: thu hồi token ngay trong Sentry Settings → Auth Tokens, tạo token mới chỉ có quyền `project:releases` và `org:read`, rồi cập nhật lại EAS Secret (`eas env:update`).
