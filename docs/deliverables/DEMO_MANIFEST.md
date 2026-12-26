# Bảng kê bàn giao Video Demo cuối kỳ (`DEMO`) — GM-69

- **Task sở hữu:** [GM-69](../../tasks/backlog/GM-69.md), nay thuộc [GM-77](../../tasks/backlog/GM-77.md)
- **Người thực hiện:** Phạm Hoàng Vinh (`@Vinh5905`)
- **Người duyệt:** Nguyễn Thanh Trí (`@ThanhTris`)
- **Trạng thái hiện tại:** Đã có video nộp, quay ngày 24/12/2026.

## Thông tin tệp Video Demo bàn giao

| Thuộc tính | Giá trị ghi nhận |
| --- | --- |
| Tên tệp khi nộp | `IE307_Video_demo.mp4` |
| Độ phân giải & Định dạng | `1920x1080`, H.264 30 fps, AAC |
| Thời lượng | 1 phút 59 giây, đã tăng tốc 1,5 lần so với lúc quay |
| Dung lượng | 5.468.440 byte |
| Phiên bản ứng dụng | Bản thử dựng từ mã nguồn 1.0.1 |
| Thiết bị quay | Điện thoại Android. Người chơi thứ hai do script điều khiển |
| Nơi lưu | Trong gói nộp và trên Google Drive của nhóm |
| Mã băm SHA-256 | `4b4ede37377479dc6d04fe47e09326666f75ad3bae953daaadd9e89763932d5f` |

Video có 13 cảnh: vào ứng dụng bằng tư cách khách, hướng dẫn lần đầu, tạo phòng, khẩu vị, phòng chờ với mã QR, vòng 1, đóng ứng dụng giữa chừng, mất mạng khi gửi phiếu, chờ cả nhóm, vòng 2, kết quả, phòng không chốt được món và màn đăng nhập. Quét QR bằng camera và thông báo đẩy khi đóng ứng dụng không có trong video, xem ảnh chụp ở Chương 4 của báo cáo.

## Checklist tự kiểm

- [x] Không lộ API key, JWT, email cá nhân trong khung hình.
- [x] Đọc được bằng `ffprobe`: đủ luồng hình và luồng tiếng, đúng thời lượng.
- [ ] Trí xem lại lần cuối trước khi nộp.
