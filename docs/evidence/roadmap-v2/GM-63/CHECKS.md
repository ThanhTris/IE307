# GM-63 — Kiểm tra và bằng chứng (`CHECKS.md`)

- **Task:** `GM-63` (`release-v1/2026-11-23/GM-63.1`)
- **Ngày cập nhật:** 2026-11-30

## 1. Kiểm tĩnh và thuộc tính `testID` (local)

| Hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Gắn `testID` ổn định lên các màn luồng chính (không đổi logic) | Pass | Đã gắn trên `WelcomeScreen`, `GuestEntryScreen`, `PermissionsWelcomeScreen`, `HomeScreen`, `AppBottomNavigation`, `DishSetupScreen`, `DishPreferencesScreen`, `LobbyScreen`, `JoinRoomScreen`, `RoomCodeField`, `FlashcardRoundView`, `SwipeDishCard`, `RoundTwoNotice`, `RoundWaitingView`, `RoundTwoView`, `DishResultFrame`, `ProfileScreen`, `DeleteAccountScreen`, `AppButton` |
| 4 luồng YAML trong `mobile/.maestro/` chỉ dùng selector `id:` (không dùng chuỗi hiển thị/tọa độ, không chứa secret/tài khoản thật) | Pass | `guest_create_room.yaml`, `vote_and_result.yaml`, `permissions_denied.yaml`, `delete_account.yaml` |
| `mobile/.maestro/README.md` hướng dẫn cài Maestro, chạy từng luồng, chạy lặp 3 lần và đọc log/video | Pass | Đã bàn giao |
| TypeScript / Lint / Architecture / Expo / Full Jest | `cd mobile && npm run typecheck && npm run lint && npm run check:architecture && npm run check:expo && npx jest --maxWorkers=2` | Pass | 0 lỗi TS/ESLint, Architecture OK, Expo SDK 58 OK, 120/120 suite Jest active (1.670/1.670 test; 1 suite `liveDishResultScreen.test.tsx` chạy lại riêng đạt 28/28 sau race tải CPU) |

## 2. Chạy `maestro test` trên APK `preview` & thiết bị (chặn chuyển `Done`)

| Hạng mục | Maestro CLI | Thiết bị | Build / SHA-256 | Kết quả |
| --- | --- | --- | --- | --- |
| `guest_create_room.yaml` (3 lần liên tiếp) | Chưa cài trên máy local | Android AVD + Điện thoại thật | Chờ APK `preview` (`GM-54`) | `Not run` |
| `vote_and_result.yaml` + `two_client_flow.mjs` (3 lần liên tiếp) | Chưa cài trên máy local | Android AVD + Điện thoại thật | Chờ APK `preview` (`GM-54`) | `Not run` |
| `permissions_denied.yaml` (3 lần liên tiếp) | Chưa cài trên máy local | Android AVD + Điện thoại thật | Chờ APK `preview` (`GM-54`) | `Not run` |
| `delete_account.yaml` (3 lần liên tiếp) | Chưa cài trên máy local | Android AVD + Điện thoại thật | Chờ APK `preview` (`GM-54`) | `Not run` |
| Lưu log JUnit và video quay màn hình | — | — | — | `Not run` |
