# GM-73 — Bàn giao

## Đã làm

- App: `PushLifecycle` đăng ký máy theo quyền Thông báo và công tắc "Thông báo" (`registerIfAllowed`, `stopIfRegistered`
  trong `nativePush.ts`); chạm thông báo mở `/inbox?openEventId=…`.
- Server: migration `0022_notifications_push_dispatch.sql`, `[functions.push-sender] verify_jwt = false`, payload thêm
  `channelId`.
- Build: `eas.json` bật `EXPO_PUBLIC_REMOTE_PUSH=1` cho preview và production; `app.config.ts` nhận `GOOGLE_SERVICES_JSON`;
  icon thông báo.
- Hồ sơ: chính sách quyền riêng tư, Data safety, ghi chú review, ADR-035.

## Trạng thái staging (14/12)

- Ledger `0001`–`0022`; function `push-sender` đã deploy; secret `PUSH_SENDER_SECRET` ở function, `push_sender_url` và
  `push_sender_secret` trong Vault. Giá trị secret không ghi ở đâu khác; cần đổi thì đặt lại cả hai nơi.
- Kiểm nhanh: `select gm73_private.dispatch_push();` và `net._http_response`.

## Áp lên production (khi Trí đồng ý)

1. `supabase link --project-ref <production>`; kiểm ledger đang ở `0021`; `supabase db push`.
2. `supabase functions deploy push-sender --no-verify-jwt`.
3. Sinh secret mới, đặt vào function và Vault (không dùng lại secret của staging).
4. Trả liên kết CLI về staging.

## Còn mở

- Firebase project, khóa FCM v1: **xong ngày 15/12/2026** (dự án `gi-cung-duoc-f1651`, gói Spark; khóa đã tải lên Expo cho `vn.gicungduoc.mobile`). `google-services.json` nằm ngoài git (`.gitignore`).
- Còn lại cho bản EAS: thêm `google-services.json` làm biến tệp `GOOGLE_SERVICES_JSON` trong môi trường EAS trước khi build; không có thì `app.config.ts` báo lỗi khi build.
- Kiểm trên OPPO (APK build cục bộ, có Firebase, nối staging): máy đăng ký 1 thiết bị; thông báo thử qua Expo Push và thông báo rủ ăn thật (khách thử → `invite_to_room`) đều hiện ngoài màn hình khi app tắt bằng cách vuốt khỏi danh sách; bấm vào mở đúng lời mời. Không dùng "Buộc dừng" khi thử vì Android chặn thông báo ở trạng thái đó.
- Build cục bộ trên Windows: đường dẫn CMake vượt 260 ký tự ở `react-native-reanimated` và `react-native-gesture-handler`; cần thư mục build ngắn (`buildStagingDirectory`) và đặt dự án/`node_modules` ở đường dẫn ngắn.
- Màn `push-settings` của GM-29 không còn lối vào và không dùng ở bản phát hành; giữ nguyên, chưa xóa.
