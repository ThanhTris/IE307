# GM-64 — Kiểm tra và bằng chứng (`CHECKS.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Ngày cập nhật:** 2026-11-30

## Kiểm tự động (local)

| Hạng mục | Lệnh | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| Expo dependency compatibility | `cd mobile && npm run check:expo` | Pass | `expo-image` tương thích Expo SDK 58 |
| Unit & Component Jest (`GM-64`, trước C10) | `cd mobile && npx jest --runInBand tests/component/dishListVirtualization.test.tsx tests/component/profileScreen.test.tsx` | Pass lịch sử | Ảo hóa Vòng 2, `DishImage` cache/fallback. C10 đã xóa ca `dishListVirtualization.test.tsx` cùng màn Nguồn ảnh. |
| TypeScript / Lint / Architecture / Full Jest | `cd mobile && npm run typecheck && npm run lint && npm run check:architecture && npx jest --maxWorkers=2` | Pass | 0 lỗi TS/ESLint, Architecture OK, 120/120 suite Jest active (1.670/1.670 test; `liveDishResultScreen.test.tsx` chạy lại riêng đạt 28/28) |

## Kiểm thiết bị / Runtime chưa chạy (chặn chuyển `Done`)

| Hạng mục | Trạng thái | Điều kiện để chạy |
| --- | --- | --- |
| Android AVD nối backend QA thật (ảnh món, Dark mode, chữ 200%, TalkBack) | `Not run` | Staging đã có catalogue theo hồ sơ GM-51. Cần cấu hình phiên kiểm, xác nhận ảnh thật và chốt màn đo 253 món sau C10. |
| React Native DevTools Profiler trên APK release + máy Android thật | `Not run` | Chờ build EAS preview/release & điện thoại Android thật qua USB |
