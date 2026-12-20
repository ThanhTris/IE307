# GM-77 — Kiểm tra phần báo cáo ngày 20/12/2026

Trên nền main 0beac4e9, bản xem trước riêng hai phần LaTeX biên dịch bằng Tectonic với Times New Roman, 28 trang, đủ 58 hình. Chưa biên dịch toàn bộ báo cáo nhóm bằng pdfLaTeX.

- Android 1.0.1, hai người. Máy ảo trở lại đúng thẻ ở 1/10 sau khi mở lại. Ngắt mạng ở 9/10, chọn đủ 10/10, nhận lỗi, nối mạng rồi thử lại thành công.
- TC-NOTI-002. Điện thoại thật chạy nền nhận thông báo FCM. Chạm mở đúng Lẩu bò sa tế, 4 điểm như máy ảo. Ghi riêng quan sát này, giữ thống kê TEST_REPORT (169 đạt, 1 lỗi, 8 bị chặn, 13 một phần, 10 chưa chạy).
- Đã chạy git diff --cached --check, python3 scripts/validate_repository.py và python3 scripts/task_readiness.py --check-docs.
