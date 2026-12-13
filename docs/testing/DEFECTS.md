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

## Còn mở (không chặn luồng chính)

| Lỗi | Mức | Ghi chú |
| --- | --- | --- |
| 320 dp và chữ 200%: hàng "Ăn gì cũng được" bẻ giữa từ | Thấp, hiển thị | Do ghép hai từ cuối bằng khoảng trắng không ngắt |
| 320 dp và chữ 200%: biểu tượng sao chép mã ở Phòng chờ chạm lố mép thẻ | Thấp, hiển thị | |
| Người cùng phòng đang mở phòng đã đóng của một tài khoản vừa xóa thấy "Bản app này không còn khớp máy chủ" | Thấp, thông báo sai | Sửa cần migration mới ([GM-52](../evidence/roadmap-v2/GM-52/CHECKS.md)) |
| Báo lỗi `GCD-EA42D63787`: không chọn được món ở vòng 1 (thiết bị iOS) | Chưa điều tra | Bản v1 chỉ Android; trên Android các lượt kiểm chọn món đều chạy được |
| Đường dẫn route dev hiện trang không tìm thấy kèm nút về trang chủ, không tự chuyển | Thấp | Khác câu chữ kỳ vọng của TC-REL-008 |
