# Danh sách lỗi của đợt kiểm release v1

Ghi lỗi tìm thấy khi chuẩn bị bản nộp (12–13/12/2026). Kết quả từng ca ở [TEST_REPORT](TEST_REPORT.md).

## Đã sửa và kiểm lại

| Lỗi | Ca | Sửa | Kiểm lại |
| --- | --- | --- | --- |
| Cổng phiên bản tối thiểu bị tắt trong bản release | TC-REL-003 | `da698f51` | AVD: chặn ở `1.0.1`, mở lại ở `1.0.0` |
| Sự kiện Sentry thiếu tên bản phát hành; màn lỗi đè thanh trạng thái | GM-62 | `ec93c4f2` | Sự kiện có release `1.0.0 (1)` |
| Nút YouTube báo "Chưa thực hiện được thao tác" dù đã cài YouTube | TC-RES-016 | `dfb4357e` | Điện thoại: mở được cả ba liên kết |
| Đồng hồ chờ đứng yên khi mất mạng | TC-VOTE1-014 | `dfb4357e` | Điện thoại: 48 → 41 → 30 → 25 giây theo giờ thật |
| Chữ 200% làm mất dòng tiêu đề màn chào, nút quay lại đè tiêu đề | TC-UI-002 | `dfb4357e` | Điện thoại 320/412 dp: cuộn được, không đè |
| Link mời phòng và kết bạn (`gi-cung-duoc://`) chỉ hiện thành chữ trong SMS/Zalo/Messenger, không bấm được (chủ dự án báo) | TC-ROOM-008 | `ac779a69`, `9280bc71` | Trang https mở đúng; trên điện thoại bấm "Mở trong app" vào màn Tham gia phòng với đúng mã. Chưa thử trong trình duyệt của Zalo/Messenger |
| Bấm thông báo kết quả của phòng đã đóng (sau 24 giờ) thấy "Bản app này không còn khớp máy chủ" | GM-58 | `c5693c34` | Test tự động; chưa kiểm trên điện thoại |

## Còn mở (không chặn luồng chính)

| Lỗi | Mức | Ghi chú |
| --- | --- | --- |
| Người đang mở sẵn màn phòng đúng lúc một thành viên xóa tài khoản vẫn thấy "Bản app này không còn khớp máy chủ" | Thấp, thông báo sai | Đường bấm từ thông báo đã sửa; bữa ăn vẫn còn trong Lịch sử ([GM-52](../evidence/roadmap-v2/GM-52/CHECKS.md)) |
| Nhấn giữ rồi dán cả tin nhắn mời vào một ô mã phòng thì ô nhận chữ rác; nút "Dán" lấy đúng mã | Thấp | Chỉ sửa đường nút "Dán"; sửa nốt ở bản sau |
| Trên bản release, đường dẫn `/dev/*` hiện trang "Không tìm thấy trang" có nút về thay vì tự chuyển về Home như TC-REL-008 mô tả | Thấp | Không màn dev nào mở được nên đang ghi Pass; Trí quyết giữ hay đổi thành Fail |
| Tài khoản tạo thẳng trên Supabase Dashboard (không có `display_name`) không đăng nhập được: máy chủ trả `200`, app từ chối với `MALFORMED_RESPONSE`. Gặp với 2 tài khoản review ngày 13/12 | Trung bình | Đã gán tên hiển thị cho 2 tài khoản bằng SQL; app chưa sửa. Tạo tài khoản bằng đường này thì phải gán tên |
| Báo lỗi `GCD-EA42D63787`: không chọn được món ở vòng 1 (thiết bị iOS) | Chưa điều tra | Bản v1 chỉ Android; trên Android các lượt kiểm chọn món đều chạy được |
| Đường dẫn route dev hiện trang không tìm thấy kèm nút về trang chủ, không tự chuyển | Thấp | Khác câu chữ kỳ vọng của TC-REL-008 |
