# GM-62 — Bàn giao kỹ thuật (Error Boundary & Sentry)

- **Task:** [GM-62](../../../../tasks/backlog/GM-62.md) (Issue #211)
- **Runbook:** [CRASH_REPORTING.md](../../../ops/CRASH_REPORTING.md)

## Đầu ra đã bàn giao
- `mobile/src/shared/observability/scrubReport.ts`: lọc JWT, Bearer, email, mã phòng, OTP, tọa độ và phiếu bầu trong cả event lẫn breadcrumb.
- `mobile/src/shared/observability/crashReporting.ts`: khởi tạo Sentry có điều kiện theo `EXPO_PUBLIC_SENTRY_DSN`, gắn `release = vn.gicungduoc.mobile@<version>+<versionCode>`, `logSafeWarning` thay thế raw `console.warn` trong `roomRepository.ts`, và `triggerPreviewTestCrash()` khóa chặt ngoài `staging` + `EXPO_PUBLIC_ALLOW_TEST_CRASH=1`.
- `mobile/src/shared/ui/feedback/ErrorFallback.tsx`: màn thử lại khi lỗi render, tái sử dụng `ErrorRecovery` và `HelpContext` của `GM-65`, đã xuất `ErrorBoundary` tại `mobile/src/app/_layout.tsx` và `mobile/src/app/room/_layout.tsx`.
- `mobile/app.config.ts`: gắn plugin `@sentry/react-native/expo` có điều kiện khi có `SENTRY_ORG` và `SENTRY_PROJECT`.
- Tests: `mobile/tests/unit/scrubReport.test.ts`, `mobile/tests/component/errorFallback.test.tsx`.

## Trạng thái bàn giao (13/12/2026)

EAS đã có DSN và token; lỗi JS và crash native đều tới Sentry (xem [CHECKS](CHECKS.md)). Hai nút kiểm thử ("Gửi lỗi thử", "Crash native") đã gỡ khỏi app ngày 15/12/2026 theo chỉ đạo của Trí; kết quả kiểm trong CHECKS là lịch sử.

Còn lại: Trí review và chuyển Done. Cảnh báo Sentry đã ghi lỗi thử của hai lần kiểm này; Trí có thể đánh dấu Resolved.
