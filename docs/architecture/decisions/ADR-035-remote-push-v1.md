# ADR-035 — Bật thông báo đẩy (FCM) trong bản 1.0.1

- Trạng thái: Accepted — chủ dự án Trí (ThanhTris) chốt ngày 2026-12-14.
- Thay thế: phần "Thông báo đẩy từ xa" trong mục Hoãn của [RELEASE_V1_SCOPE](../../project/RELEASE_V1_SCOPE.md);
  câu "Push while the app is closed is a separate step" của [ADR-026](ADR-026-in-app-notifications.md).

## Bối cảnh

Góp ý của thầy đề nghị báo khi được mời và khi có kết quả; tiêu chí điểm cao cũng kể notification. Bản 1.0.0 đã xin
quyền Thông báo lần mở đầu, nhưng không gửi gì khi app đóng: mã gửi (`push-sender`, GM-23) và mã đăng ký trên app
(GM-29) đã có, còn thiếu cấu hình Firebase, lịch gọi máy gửi và cờ bật ở bản phát hành.

## Quyết định

1. Bản `preview` và `production` đặt `EXPO_PUBLIC_REMOTE_PUSH=1`. Thông báo đi qua Expo Push Service rồi đến FCM của Google.
2. Chỉ hai loại: lời mời vào phòng (`ROOM_INVITED`) và kết quả phòng (`ROOM_RESULT_READY`). Nội dung là câu chung
   ("Bạn có lời mời vào phòng mới", "Phòng của bạn đã có kết quả"); dữ liệu kèm theo chỉ gồm mã để app đọc lại theo quyền,
   không có tên người, món ăn hay phiếu.
3. Hàm `push-sender` chỉ được gọi khi có việc: `pg_cron` kiểm mỗi vài giây, có thông báo chờ gửi hoặc biên nhận đến hạn
   mới gọi hàm bằng `pg_net` (migration `0022`). Bí mật chung nằm trong Vault của database và secret của hàm, không ở repo.
4. Khóa FCM v1 và `google-services.json` do chủ dự án tạo và tải lên EAS; không commit. Khóa trong `google-services.json`
   là khóa client của Firebase, được phép nằm trong app.
5. Áp dụng trên staging trước; production chỉ sau khi chủ dự án đồng ý. Migration không đổi dữ liệu hay hợp đồng gọi,
   bản 1.0.0 không đổi hành vi.
6. Cho quyền Thông báo là đồng ý nhận: app tự đăng ký máy của tài khoản đã đăng nhập (khách không có hộp thư nên không
   đăng ký). Công tắc "Thông báo" trong Cá nhân tắt cả banner trong app và thông báo đẩy, đồng thời hủy đăng ký máy.
7. Máy mới đăng ký chỉ nhận bù sự kiện tạo trong 15 phút gần nhất (trước đó là 7 ngày), vì mỗi lần đăng nhập lại là
   một mã máy mới.

## Dữ liệu và quyền riêng tư

- Server lưu mã nhận thông báo của máy (Expo push token) và mã thiết bị ngẫu nhiên, gắn với tài khoản và phiên đăng nhập.
  Đăng xuất, xóa tài khoản hoặc Expo báo `DeviceNotRegistered` thì mã bị gỡ hoặc ngừng dùng.
- Expo (650 Industries) và Google (FCM) nhận mã này cùng nội dung thông báo để chuyển tới máy. Chính sách quyền riêng tư và
  câu trả lời Data safety ghi thêm mục này; thầy cập nhật Data safety trên Google Play theo hồ sơ mới.
- Từ chối quyền Thông báo vẫn dùng được mọi tính năng; hộp thư và banner trong app giữ nguyên.

## Giới hạn

Thời điểm giao không được bảo đảm: tối ưu pin (ví dụ trên OPPO) có thể trì hoãn, và buộc dừng app trong Cài đặt thì
Android không giao cho tới khi mở lại. Thông báo chỉ là tín hiệu; nội dung thật luôn đọc lại từ server.
