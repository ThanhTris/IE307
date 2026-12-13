# GM-62 — Kết quả kiểm tra (Error Boundary & Sentry)

- **Task ID:** `GM-62` ([Issue #211](https://github.com/ThanhTris/IE307/issues/211))
- **Contract / Version:** `release-v1/2026-11-23/GM-62.1`
- **Owner:** Trung · **Reviewer:** Trí (`ThanhTris`, ADR-013)
- **Trạng thái:** Đã kiểm trên APK `preview` và điện thoại thật; chờ Trí review.

## 1. Kiểm tra tự động đã chạy

| Mục | Lệnh / phạm vi | Kết quả |
| --- | --- | --- |
| Cài đặt & SDK 58 parity | `npx expo install @sentry/react-native` & `npm run check:expo` | Pass (`@sentry/react-native@8.28.1`, lockfile & SDK 58 khớp) |
| Unit test lọc dữ liệu nhạy cảm | `mobile/tests/unit/scrubReport.test.ts` (JWT, Bearer, email, mã phòng, OTP, phiếu bầu, tọa độ, breadcrumb, tắt khi thiếu DSN, khóa crash thử ngoài staging) | Pass |
| Component test Error Boundary | `mobile/tests/component/errorFallback.test.tsx` (bắt lỗi render, ẩn stack/email nhạy cảm, mở phiếu báo lỗi GM-65, bấm Thử lại phục hồi màn con) | Pass |
| TypeScript / ESLint / Kiến trúc | `npm run typecheck`, `npm run lint`, `npm run check:architecture` | Pass |

## 2. Kiểm trên APK `preview` và Sentry (13/12/2026)

Điện thoại OPPO Find X9 (CPH2797), Android 17, thay cho AVD theo quyết định của Trí ngày 13/12.

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Lỗi render hiện màn thử lại, có đường vào Báo lỗi | Pass | [error-boundary-preview.png](error-boundary-preview.png), APK `preview` commit `ec93c4f2` |
| Lỗi JS tới Sentry, stack giải mã bằng source map | Pass trên AVD (`sdk_gphone64`, Android 17) | Issue `GI-CUNG-DUOC-1`, khung `PreviewCrashTest.tsx:14:29` kèm mã nguồn ([ảnh](sentry-decoded-stack.png)); release `1.0.0 (1)`, môi trường `staging` ([ảnh](sentry-release-tags.png)) |
| Crash native tới Sentry sau khi mở lại app | Pass trên OPPO CPH2797 | Issue `GI-CUNG-DUOC-2`, sự kiện `b65b985d`, `RNSentryModule.crash`, `Unhandled`, release `1.0.0 (1)`, dist 1, APK commit `5031b87f` (SHA-256 `67a258b7…145921`) |
| Nội dung sự kiện | Không thấy token, email, mã phòng hay phiếu; breadcrumb chỉ có URL RPC và mã HTTP | Đọc trang sự kiện |
| Vị trí và mã thiết bị | Sentry ghi thành phố suy từ IP và mã cài đặt ngẫu nhiên | Đã khai trong [STORE_PRIVACY_ANSWERS](../../../legal/STORE_PRIVACY_ANSWERS.md) |
| Không có DSN thì app vẫn chạy | Pass (unit) | `tests/unit/scrubReport.test.ts` |
| Bản nộp `1.0.0 (4)` có DSN và source map | Pass | Địa chỉ nhận sự kiện có trong bundle của AAB và APK; log build AAB (EAS `production`) tải source map lên cho release `vn.gicungduoc.mobile@1.0.0+4`, dist 4, debug id `073eb815-3c7b-4f1f-9c12-938b288fa42c`; log build APK cùng debug id báo máy chủ đã đủ file |
| Sự kiện thật từ bản production | `Not run` | Bản production không có nút thử lỗi |
| Nút thử crash không có ở bản production | Pass: chỉ hiện khi môi trường là `staging` (mã và unit test); trên APK bản nộp `1.0.0 (4)` màn Cá nhân của khách không có nút thử (13/12) | [GM-59](../GM-59/CHECKS.md) |

Jest toàn bộ tại commit này: 1770 đạt, 1 bỏ qua. Lượt chạy song song với bộ Python có 2 test quá 5 giây; chạy riêng và chạy lại khi máy rảnh đều đạt.

FIGMA_PARITY không đổi so với bản đã ghi.

## Trí chấp nhận phần thiếu và yêu cầu chuyển Done (13/12/2026)

Trí viết trong phiên làm việc ngày 13/12: "kệ đi, gỡ rối hết để làm cho tui đi, task suy ra cũng do mình đặt mà". Claude đổi trạng thái trên Project #2 theo yêu cầu đó. Các mục dưới đây được chấp nhận, không đổi thành đạt.

- Kiểm thiết bị chia giữa AVD (lỗi JS) và điện thoại thật (màn thử lại, crash native), backend là staging thay cho backend QA local.
