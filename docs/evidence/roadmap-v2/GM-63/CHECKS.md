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

## 3. Kết quả ngày 13/12/2026 (thay cho các dòng `Not run` ở mục 2)

Maestro 2.13.0. Người chơi thứ hai là script khách trên `gcd-staging`. Thiết bị không phải AVD là OPPO CPH2797, Android 17, qua USB. `clearState` được thay bằng gỡ rồi cài lại APK trước mỗi luồng (bản luồng chạy tay ở `.work/`, không commit).

| Thiết bị | APK `preview` (SHA-256) | Luồng | Kết quả |
| --- | --- | --- | --- |
| AVD | `f7632d38` (`de1b16fd…2bcd`) | 4 luồng × 3 lần | `Pass` 12/12 |
| AVD | `da698f51` (`2c542411…4c3f`) | 2 luồng đầu | `Fail`: máy ảo quá tải (load 16), khởi động lại thì lỗi; chuyển sang điện thoại |
| OPPO | `da698f51` | 4 luồng × 3 lần | `Pass` 12/12 |
| OPPO | `5031b87f` (`67a258b7…5921`) | 4 luồng × 3 lần | `Pass` 12/12 |
| OPPO | `5031b87f` | Luồng bình chọn, giao diện tối | `Pass` |
| OPPO | `5031b87f` | Luồng bình chọn, chữ 200% | `Fail`: nút "Để sau" nằm dưới màn đầu, luồng không cuộn tới (lỗi của luồng test) |
| OPPO | bản sửa, từ `dfb4357e` (`6dc5997d…cc11`) | 4 luồng × 1 lần, luồng đã thêm `scrollUntilVisible` | `Pass` 4/4 |
| OPPO | bản sửa | Luồng bình chọn, chữ 200% | `Pass` |
| OPPO | `c5693c34` (`cd825831…1a26`), `mobile/` giống hệt bản nộp `3646f40b` | 4 luồng × 1 lần | `Pass` 4/4 |

- Log JUnit, debug và video ván bình chọn nằm ở `.work/release/maestro/` (không commit).
- Bộ 4 luồng đã sửa mới chạy một vòng trên bản sửa, chưa chạy 3 lần liên tiếp.
- APK bản nộp (production) không chạy Maestro: luồng tạo khách và phòng sẽ ghi dữ liệu vào production.

### Ca kiểm tay trên cùng máy

Kết quả từng ca ở [rc-android-phone-20261213.json](../../../testing/results/rc-android-phone-20261213.json) (bản `5031b87f`) và [rc-android-phone-20261213b.json](../../../testing/results/rc-android-phone-20261213b.json) (bản sửa, ghi đè). Ba lỗi của `5031b87f` đã sửa và kiểm lại:

| Lỗi | Sau khi sửa |
| --- | --- |
| Nút YouTube chỉ báo lỗi dù máy có YouTube | YouTube, TikTok, Google Maps đều mở ứng dụng |
| Đồng hồ chờ đứng yên khi mất mạng | Đếm 48 → 41 → 30 → 25 giây, khớp giờ thật |
| Màn chào và nhập tên mất chữ, đè chữ ở cỡ 200% | Cuộn được, không đè |

Hai lỗi hiển thị nhỏ ở 320 dp và chữ 200% (hàng "Ăn gì cũng được" bẻ giữa từ, biểu tượng sao chép mã lố mép thẻ) đã sửa ở `c5693c34` và kiểm lại trên máy thật.

## Trí chấp nhận phần thiếu và yêu cầu chuyển Done (13/12/2026)

Trí viết trong phiên làm việc ngày 13/12: "kệ đi, gỡ rối hết để làm cho tui đi, task suy ra cũng do mình đặt mà". Claude đổi trạng thái trên Project #2 theo yêu cầu đó. Các mục dưới đây được chấp nhận, không đổi thành đạt.

- Bản cuối chạy 1 lượt 4/4, tiêu chí đòi 3 lượt liên tiếp (các bản trước đã đạt 12/12).
- Bản cuối chưa chạy trên AVD (lượt AVD đạt là trên `f7632d38`).
- Maestro chạy trên APK `preview` có `mobile/` giống bản nộp, không chạy trên APK production.
