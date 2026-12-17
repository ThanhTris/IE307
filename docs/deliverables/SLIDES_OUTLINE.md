# Dàn ý slide thuyết trình bảo vệ cuối kỳ — Gì Cũng Được

- **Phụ trách:** [GM-78](../../tasks/backlog/GM-78.md) — Trang (`@rosy179`), phần 1–3; [GM-79](../../tasks/backlog/GM-79.md) — Minh Tuấn (`@mtuan2491`), phần 4–5. Trí duyệt ở [GM-80](../../tasks/backlog/GM-80.md).
- **Thời lượng:** 12–15 phút trình bày và 5–10 phút demo, hỏi đáp.
- **Tệp trình chiếu:** [Bảng kê slide và bản PDF](SLIDES_MANIFEST.md).
- **Thiết kế:** Sử dụng logo và bảng màu xanh/kem của app, phông Arial hỗ trợ tiếng Việt, công thức và ảnh chụp Android có nguồn.

## Cấu trúc 18 slide

| Slide | Phần | Tiêu đề | Nội dung |
| --- | --- | --- | --- |
| 1 | Mở đầu | Trang bìa | Tên đề tài **Gì Cũng Được**, môn IE307 và sáu thành viên. Chốt tên giảng viên theo bìa báo cáo GM-71. |
| 2 | Chương 1 | Vấn đề chọn món nhóm | Ý kiến phân tán, khó nói lời từ chối và phương án nếu Vòng 1 chưa có món thắng. |
| 3 | Chương 1 | Mục tiêu và phạm vi v1 | Đồng thuận nhóm, tương tác Android, catalogue 253 món và hồ sơ bàn giao kỹ thuật. |
| 4 | Chương 2 | Khảo sát ứng dụng chọn món | Tonight's Bite, QuickBite, PlateMatch, BiteMood, Vote to Eat, Tenderloin, Hangrily và Chowy. Bổ sung bảng so sánh khi GM-66 bàn giao. |
| 5 | Chương 2 | Công nghệ phục vụ luồng chọn món | Expo Router, cử chỉ, SQLite, SecureStore, Supabase RPC/RLS/Realtime/`pg_cron`, Sentry và Maestro. |
| 6 | Chương 3 | Kiến trúc hệ thống | Android, Supabase hosted, lưu trữ ảnh và báo lỗi. Màn kết quả mở liên kết ngoài theo ADR-033. |
| 7 | Chương 3 | Từ tạo phòng đến kết quả | Tạo phòng, mời thành viên, chốt khẩu vị, Vòng 1, Vòng 2 nếu cần và kết quả. |
| 8 | Chương 3 | Đồng thuận qua hai vòng | Vòng 1 kiểm món thắng trước rồi loại món nhận `NO`. Nếu còn N ứng viên thì mở Vòng 2 với trần loại `max(1, ceil(0.30 × N))`, sau đó xếp theo `2 × WANT + OK`. |
| 9 | Chương 3 | Ngữ cảnh định hình danh sách món | Bữa, nhóm, miền, vị, nhiệt độ, ngân sách và tùy chọn tránh món gần đây khi đủ điều kiện lịch sử. |
| 10 | Chương 3 | Tương tác phù hợp điện thoại | Vuốt, chạm đúp và nút hỗ trợ. Quét QR hoặc mở liên kết phòng. Mở Google Maps, TikTok hoặc YouTube sau khi chốt. |
| 11 | Chương 3 | Mất mạng, khôi phục và đồng bộ | Lưu nháp và phiếu chờ gửi theo ngữ cảnh phiên, gửi lại an toàn sau mất kết nối, đối chiếu ACK và đồng bộ trạng thái qua Realtime. |
| 12 | Chương 3 | Dữ liệu và quyền truy cập | 18 migration hosted, quyền theo danh tính và vai trò, catalogue 1.5.1 gồm 253 món và 506 tệp ảnh. |
| 13 | Chương 4 | Bình chọn trên Android | Ảnh thật từ AVD của GM-53, có ngày và nguồn. Bổ sung ảnh revision cuối do GM-69 bàn giao. |
| 14 | Chương 4 | Bằng chứng kiểm thử theo từng lớp | Phân biệt smoke staging, Jest và luồng Maestro. Chờ số đo trên APK và kết quả QA cuối từ GM-64 và GM-69. |
| 15 | Demo | Trình diễn một phiên nhóm | Hai thiết bị tạo/tham gia một phòng, gửi phiếu và cùng xem kết quả. Chuẩn bị video dự phòng. |
| 16 | Chương 5 | Kết luận và giới hạn của v1 | Tổng kết luồng đã triển khai. Ghi rõ kiểm thử APK và số liệu hiệu năng còn chờ nghiệm thu. |
| 17 | Chương 5 | Hướng phát triển | iOS và push nền, thời tiết, OCR menu và sở thích nhóm. |
| 18 | Phụ lục | Phân công của nhóm | Sáu thành viên và phạm vi chính. Đối chiếu danh sách chính thức khi chốt. |

## Câu hỏi phản biện

1. **Vì sao chia hai vòng?** Khi Vòng 1 chưa tìm được món thắng, nhóm có thêm lượt loại có giới hạn trên những món còn hợp lệ. Nếu hết ứng viên, server trả lý do chưa đồng thuận.
2. **Điểm khác biệt của bản Android?** Quét QR, mở phòng qua liên kết, bình chọn bằng cử chỉ hoặc nút và giữ nháp khi kết nối gián đoạn.
3. **Gửi lại qua mạng chập chờn có tạo hai phiếu không?** Outbox giữ nguyên mã yêu cầu khi thử lại. Server phân biệt yêu cầu theo danh tính, phòng, vòng và phiên bản danh sách món.
4. **Phòng xử lý thế nào khi một người rời app?** Sau khi người đầu tiên vào hàng chờ hợp lệ, server đếm 60 giây. Chủ phòng có thể chốt sớm khi quá nửa danh sách thành viên đã nộp phiếu hợp lệ.
