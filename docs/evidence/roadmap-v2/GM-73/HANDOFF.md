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

- Firebase project, `google-services.json` (EAS file variable), khóa FCM v1 (EAS credentials): Trí.
- Kiểm trên điện thoại sau khi có bản preview.
- Màn `push-settings` của GM-29 không còn lối vào và không dùng ở bản phát hành; giữ nguyên, chưa xóa.
