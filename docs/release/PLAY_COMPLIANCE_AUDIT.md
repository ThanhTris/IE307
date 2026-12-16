# Rà tuân thủ Google Play (28/11/2026)

Đối chiếu app với các luật dành cho Google trong [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) (`data/rejection-patterns.json`, `references/rules/android.md`, `docs/GOOGLE-PLAY.md`, `docs/PRE-SUBMISSION-CHECKLIST.md`). Đó là repo của bên thứ ba: mức độ critical/high là cách repo tự phân loại, hạn và chính sách phải kiểm lại ở trang của Google trước khi nộp. Không chạy script nào của repo đó. Phạm vi release v1 chỉ có Google Play, do thầy đăng.

**Cập nhật 08/12/2026 (ADR-033):** app đã gỡ Google Places, expo-location và mọi quyền vị trí. Các dòng bên dưới về vị trí là kết quả của bản 28/11; GM-59 phải kiểm lại manifest của file nộp.

**Cập nhật 14/12/2026 (ADR-035):** bản 1.0.1 bật thông báo đẩy. Các dòng bên dưới nói push tắt hoặc ngoài v1 là của bản 1.0.0. App hỏi `POST_NOTIFICATIONS`, gửi Expo push token lên server khi người dùng cho phép, và Data safety phải khai "Device or other IDs" theo [STORE_PRIVACY_ANSWERS](../legal/STORE_PRIVACY_ANSWERS.md).

**Cập nhật 16/12/2026 (ADR-036):** thêm đăng nhập Google (phạm vi `openid email profile`). Data safety và chính sách quyền riêng tư phải ghi thu thập email và tên từ Google khi người dùng chọn đăng nhập Google. Xóa tài khoản cho người chỉ có Google dùng đăng nhập lại Google thay cho mật khẩu; còn phải kiểm trên máy thật trước khi nộp.

Tài liệu này không phải nghiệm thu của task nào và không thay form Data safety hay IARC.

## Đã đạt

- targetSdk 36 (mặc định của React Native 0.88).
- Không khóa hướng màn hình.
- Camera và vị trí có câu giải thích; màn xin quyền lần đầu có "Để sau" và app vẫn chạy khi bị từ chối.
- Màn dev bị khóa bằng `__DEV__`; quét QR giả lập chỉ chạy ở bản dev.
- Phiên đăng nhập lưu trong SecureStore.
- Không quảng cáo, không mua trong app, không AI tạo nội dung, không xin vị trí nền, SMS hay danh bạ.
- Trang chính sách, điều khoản, hỗ trợ và yêu cầu xóa tài khoản mở được công khai (`/privacy/`, `/terms/`, `/support/`, `/delete-account/` trên `https://thanhtris.github.io/IE307`, HTTP 200 ngày 28/11).

## Sửa trong nhánh này

| Vấn đề | Cách sửa |
| --- | --- |
| Bản có EAS project ID lấy được push token và gửi lên server, trái với Data safety (push ngoài v1) | Push từ xa tắt mặc định, chỉ bật khi `EXPO_PUBLIC_REMOTE_PUSH=1`. Thông báo trong app qua Realtime không đổi |
| Quyền `SYSTEM_ALERT_WINDOW`, `READ/WRITE_EXTERNAL_STORAGE` không dùng | Thêm vào `blockedPermissions` |
| `allowBackup=true`, DB outbox cục bộ có nháp phiếu | `allowBackup: false` |
| Foreground service vị trí | Tắt rõ trong plugin expo-location |
| Câu "Tọa độ không gửi lên máy chủ" chưa đủ, vì tọa độ gửi tới Google Places | Ghi rõ tọa độ chỉ gửi tới Google, không lưu trên máy chủ của nhóm |
| Chưa có cách báo cáo người dùng khác | Màn Bạn bè thêm liên kết tới trang Hỗ trợ. Từ 09/12/2026 thay bằng **Cá nhân → Trợ giúp & báo lỗi → Báo lỗi → Báo cáo người dùng** (gửi trong app hoặc email), trang Hỗ trợ ghi cùng đường này |

## Kiểm manifest đã gộp của bản release

Chạy ngày 28/11 trên nhánh này (xếp trên commit `8813fb20` của PR #224): `expo prebuild -p android`, rồi `gradlew :app:processReleaseMainManifest`. Dùng JDK của Android Studio; trỏ tạm NDK sang 27.2 vì thư mục 27.1 trên máy rỗng (không ảnh hưởng việc gộp manifest). Đây **chưa phải** manifest của file APK/AAB nộp; GM-59 phải kiểm lại đúng file đó.

| Mục | Kết quả |
| --- | --- |
| targetSdk / minSdk / versionName | 36 / 24 / 1.0.0 |
| `SYSTEM_ALERT_WINDOW`, `READ/WRITE_EXTERNAL_STORAGE`, `RECORD_AUDIO`, `ACCESS_BACKGROUND_LOCATION` | Không có |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` | Không có |
| `allowBackup` | `false` |
| `debuggable`, `usesCleartextTraffic` | Không khai báo (mặc định tắt) |
| Quyền app chủ động dùng | Camera, vị trí (gần đúng và chính xác), `POST_NOTIFICATIONS`, Internet, rung |
| Quyền thường do thư viện thêm | `RECEIVE_BOOT_COMPLETED`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, FCM `RECEIVE`, Install Referrer, các quyền huy hiệu của launcher |

**Cần Trí biết:**

- expo-location vẫn khai 2 service `foregroundServiceType="location"` trong manifest thư viện, dù không có quyền foreground service. Nếu Play Console hỏi khai báo foreground service khi tải AAB lên, cần thêm config plugin gỡ 2 service này.
- `POST_NOTIFICATIONS` vẫn còn vì #224 khai và expo-notifications tự thêm. Push tắt thì bản này không hỏi quyền đó.

**Not run:** cài APK release lên AVD (màn chào, không gọi `registerPushDevice`, QR, tìm quán, câu chữ mới). APK release chặn HTTP nên không nối được backend QA local; làm cùng APK `preview` nối staging ở GM-59. Hành vi cờ push mới chỉ được kiểm bằng unit test.

## Còn lại, thuộc task khác

| Việc | Thuộc |
| --- | --- |
| Xóa tài khoản trong app và liên kết chính sách trong app (chưa có trên main) | GM-53, PR #223 |
| version, `eas.json`, `permissions` | GM-54, PR #224 (nhánh này xếp trên #224) |
| `STORE_PRIVACY_ANSWERS.md`: URL xóa đã hoạt động; dòng push khớp code sau khi nhánh này merge (câu IARC "người dùng có tương tác" đã có sẵn). Chốt Diagnostics sau GM-62 | GM-50 |
| Trang Hỗ trợ ghi cách báo cáo người dùng qua email | GM-50 |
| versionCode; build `production` là AAB release, không phải dev client; kiểm manifest của đúng file nộp | GM-59 |
| R8: Trí hoãn ngày 28/11 (cần thêm `expo-build-properties`). Theo repo trên, từ 02/2027 thiếu R8 ảnh hưởng hiển thị | Đợt cập nhật sau |

## Điều kiện phía người đăng (ghi vào README bàn giao của GM-59)

- Tài khoản Play loại cá nhân tạo sau khi Google đổi luật phải chạy closed test ít nhất 12 người trong 14 ngày liên tục trước khi xin phát hành production.
- Đăng ký tên gói `vn.gicungduoc.mobile` theo yêu cầu xác minh nhà phát triển.
- Khai trader hoặc non-trader (repo ghi hạn 01/02/2027).
- Cung cấp tài khoản thử ngoài repo (App access) và giữ backend production chạy trong lúc Google duyệt.
- Điền Data safety và phân loại nội dung IARC theo hồ sơ GM-50; đối tượng không hướng tới trẻ em.
