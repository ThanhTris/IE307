# GM-64 — Kiểm tra và bằng chứng (`CHECKS.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Ngày cập nhật:** 2026-11-30

## Kiểm tự động (local)

| Hạng mục | Lệnh | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| Expo dependency compatibility | `cd mobile && npm run check:expo` | Pass | `expo-image` tương thích Expo SDK 58 |
| Unit & Component Jest (`GM-64`) | `cd mobile && npx jest --runInBand tests/component/dishListVirtualization.test.tsx tests/component/profileScreen.test.tsx` | Pass | Ảo hóa 253 món, memo hàng, `DishImage` cache/fallback, nút mở Nguồn ảnh ở Hồ sơ |
| TypeScript / Lint / Architecture / Full Jest | `cd mobile && npm run typecheck && npm run lint && npm run check:architecture && npx jest --maxWorkers=2` | Pass | 0 lỗi TS/ESLint, Architecture OK, 120/120 suite Jest active (1.670/1.670 test; `liveDishResultScreen.test.tsx` chạy lại riêng đạt 28/28) |

## Kiểm thiết bị / Runtime chưa chạy (chặn chuyển `Done`)

| Hạng mục | Trạng thái | Điều kiện để chạy |
| --- | --- | --- |
| Android AVD nối backend QA thật (kiểm 253 món, Dark mode, chữ 200%, TalkBack) | `Not run` | Chờ ảnh thật của `GM-51` / chạy trên AVD có ảnh đầy đủ |
| React Native DevTools Profiler trên APK release + máy Android thật | `Not run` | Chờ build EAS preview/release & điện thoại Android thật qua USB |
