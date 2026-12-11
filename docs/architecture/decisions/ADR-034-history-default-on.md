# ADR-034 — Lịch sử cá nhân bật sẵn cho mọi tài khoản

- Trạng thái: Accepted — chủ dự án Trí (ThanhTris) chốt ngày 2026-12-09.
- Thay thế: mục 6 "History is opt-in" của [ADR-026](ADR-026-in-app-notifications.md). Phần còn lại của ADR-026 giữ nguyên.

## Bối cảnh

Khi test trên điện thoại ngày 09/12, Trí chơi một phòng bằng tài khoản khách rồi liên kết email. Thông báo kết quả vẫn còn,
nhưng màn Lịch sử trống. Lý do: lịch sử cá nhân là opt-in, khách không có công tắc để bật, nên bữa ăn không được lưu.

## Quyết định

1. Lịch sử **cá nhân** bật sẵn cho mọi tài khoản, gồm cả khách. Liên kết email giữ nguyên tài khoản, nên bữa đã lưu lúc là
   khách vẫn còn sau khi liên kết.
2. Người dùng tắt được ở màn chào lần đầu (ô "Lưu lịch sử bữa ăn của tôi" đã tích sẵn), ở Cá nhân và ở Lịch sử. Tắt sẽ
   xóa lịch sử cá nhân đã lưu, như trước.
3. Lịch sử **nhóm** giữ nguyên: chỉ lưu khi mọi thành viên cùng bật.
4. Thời hạn lưu giữ không đổi: tối đa 30 ngày.

## Cách làm

Migration `0019_history_personal_default_on.sql` ghi sẵn dòng cài đặt `personal = bật` cho mỗi tài khoản: trigger trên
`auth.users` cho tài khoản mới, và một lần cho tài khoản đã có mà chưa chọn. Dòng đã tắt không bị đụng tới. Các hàm
đồng ý lưu hiện có không đổi, vì chúng chỉ đọc dòng cài đặt có thật.

Server chụp lựa chọn lúc phòng bắt đầu, nên không tạo lại bữa đã chơi trước khi migration được áp.

## Hệ quả

- Chính sách quyền riêng tư và câu trả lời Data safety ghi lịch sử cá nhân bật sẵn, tắt được trong app.
- Khách thấy công tắc "Lưu lịch sử bữa ăn" ở Cá nhân. Màn Lịch sử của khách chỉ nhắc liên kết email để xem lại.
- Các bài kiểm SQL/HTTP từng coi "chưa chọn = tắt" được sửa: tài khoản thử tự tắt trước khi kiểm các ca không đồng ý.
