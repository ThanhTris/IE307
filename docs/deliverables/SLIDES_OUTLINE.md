# Dàn ý Slide thuyết trình bảo vệ cuối kỳ (`PPTX`) — Gì Cũng Được

- **Task phụ trách:** [GM-70](../../tasks/backlog/GM-70.md) — Minh Tuấn (`@mtuan2491`) thiết kế, Nguyễn Thanh Trí (`@ThanhTris`) duyệt ở [GM-71](../../tasks/backlog/GM-71.md).
- **Thời lượng trình bày mục tiêu:** 12–15 phút thuyết trình + 5–10 phút Demo & Hỏi đáp.
- **Nguyên tắc thiết kế slide:** Ít chữ (tối đa 4–5 ý ngắn/slide), ưu tiên sơ đồ trực quan, công thức rõ ràng và ảnh chụp màn hình thật từ thiết bị Android theo bộ nhận diện Figma của ứng dụng.

## Cấu trúc 18 Slide chuẩn theo bố cục báo cáo của giảng viên

| Slide | Phần | Tiêu đề Slide | Nội dung trọng tâm cần thể hiện |
| --- | --- | --- | --- |
| 1 | Mở đầu | Trang bìa | Tên đề tài **Gì Cũng Được**, môn IE307, GVHD, danh sách 6 thành viên kèm vai trò chính. |
| 2 | Chương 1 | Bài toán thực tế: "Hôm nay ăn gì?" | Nỗi đau khi đi ăn nhóm 2–20 người: ngại nói món không ăn được, trôi tin nhắn bình chọn, bế tắc khi không có món giao nhau tuyệt đối. |
| 3 | Chương 1 | Mục tiêu & Phạm vi đề tài | 4 trụ cột: Đồng thuận nhóm có thỏa hiệp · Trải nghiệm Mobile-first · Bộ dữ liệu 253 món Việt có bản quyền · Độ hoàn thiện kỹ thuật cấp phát hành. |
| 4 | Chương 2 | Khảo sát các ứng dụng hiện có | Bảng đối chiếu trực quan *Tonight's Bite, QuickBite, PlateMatch, BiteMood, Vote to Eat, Tenderloin, Hangrily, Chowy* $\rightarrow$ lý do chọn triết lý **"Chọn món trước — Chọn quán sau"**. |
| 5 | Chương 2 | Công nghệ áp dụng đúng trọng tâm | Sơ đồ ánh xạ nhanh công nghệ $\rightarrow$ bài toán giải quyết (Expo Router, Gesture, SQLite+SecureStore, Supabase RPC/RLS/Realtime/`pg_cron`, Google Places, Sentry, Maestro). |
| 6 | Chương 3 | Kiến trúc hệ thống tổng thể | Sơ đồ 3 tầng: Mobile Client (offline-capable) $\leftrightarrow$ Supabase Hosted (Auth, Postgres RPC v4, Realtime, `pg_cron`, Edge Function) $\leftrightarrow$ Sentry; liên kết ngoài Google Maps/TikTok/YouTube. |
| 7 | Chương 3 | Luồng dữ liệu phiên chọn món | Timeline 6 bước từ Tạo phòng theo ngữ cảnh $\rightarrow$ Mời QR/Deep link $\rightarrow$ Khóa khẩu vị $\rightarrow$ Vòng 1 $\rightarrow$ Vòng 2 $\rightarrow$ Top 3 & Bản đồ quán gần đây. |
| 8 | Chương 3 | Thuật toán đồng thuận 2 vòng | Vòng 1 lọc cứng `NO` + tính điểm $2\times\texttt{WANT} + \texttt{OK}$; Vòng 2 thỏa hiệp với trần loại $\max(1, \lceil 0.30 \times N \rceil)$; phá hòa bằng thời gian phản hồi thẻ & xếp hạng bục **Top 3**. |
| 9 | Chương 3 | Ngữ cảnh & Giải thích gợi ý | Lọc theo khung bữa ăn (Sáng/Trưa/Tối/Ăn vặt), nhóm món, vùng miền, vị, nhiệt độ, ngân sách, cờ "Tránh món gần đây" từ lịch sử cá nhân (bật sẵn, tắt được); giải thích rõ khi `NO_CONSENSUS`. |
| 10 | Chương 3 | Đặc trưng Mobile-First trên thiết bị | Cử chỉ một tay (Vuốt phải `Ăn được` / Vuốt trái `Không ăn` / Chạm đúp `Muốn ăn` + Hoàn tác) kèm TalkBack `accessibilityActions`; quét Camera QR; Deep link; gọi Google Places + mở chỉ đường theo GPS thực tế. |
| 11 | Chương 3 | Xử lý Mất mạng, Force-Stop & Realtime | Kiến trúc `DurableOutbox` (SQLite + SecureStore): khôi phục thẻ đang quẹt dở sau `force-stop` (`V09`), giữ phiếu `pending` kèm `intentId` chống gửi trùng, đồng bộ $k/M$ người qua Supabase Realtime. |
| 12 | Chương 3 | Cơ sở dữ liệu, RLS & Danh mục 253 món | Lược đồ 17 migration chuẩn hóa, bảo mật RLS không lộ lá phiếu cá nhân, kiểm định tự động 253 món Việt đủ bữa/miền/vị và 100% ảnh có giấy phép. |
| 13 | Chương 4 | Kết quả giao diện trên Android | Tổ hợp màn hình thực tế: Chào mừng/Khách, Khẩu vị, Phòng chờ QR, Thẻ quẹt Vòng 1, Đếm ngược 60s, Vòng 2, Bục Top 3 & liên kết Google Maps/TikTok/YouTube. |
| 14 | Chương 4 | Kiểm thử đa tầng & Hiệu năng | Ma trận kiểm thử: Bộ test case 15 mô-đun (`GM-55..58`), SQL/HTTP + 2-client E2E, Jest/RNTL, 4 luồng Maestro trên APK (`GM-63`), ảo hóa `FlatList` + `expo-image` (`GM-64`) & chữ 200%. |
| 15 | Demo | Chuyển sang Trình diễn trực tiếp / Video | Tóm tắt kịch bản demo 2 thiết bị chạy song song để hội đồng dễ theo dõi. |
| 16 | Chương 5 | Kết luận & Hạn chế hiện tại | Tổng kết mức độ đáp ứng 7 tiêu chí điểm cao + trung thực nêu rõ các phần hoãn có chủ đích (Remote Push FCM nền, phát hành iOS App Store). |
| 17 | Chương 5 | Hướng phát triển tiếp theo | Tích hợp FCM/APNs & App Store (`GM-60`), ngữ cảnh thời tiết tự động (`GM-38`), quét menu giấy tại quán bằng OCR (`GM-36`) và học sở thích nhóm (`GM-37`). |
| 18 | Phụ lục | Bảng phân công công việc & Cảm ơn | Bảng đóng góp rõ ràng của 6 thành viên trên GitHub Project #2 và lời cảm ơn giảng viên. |

## Chuẩn bị trả lời phản biện theo 9 góp ý của giảng viên

1. **Vì sao không chỉ lấy giao các lựa chọn mà chia 2 vòng?** $\rightarrow$ Nhóm đông rất dễ không có món nào tất cả cùng chọn `WANT`; Vòng 1 loại món bất khả thi (`NO`) và chấm điểm $2\times\texttt{WANT}+\texttt{OK}$, Vòng 2 cho loại tối đa 30% để tìm phương án thỏa hiệp tốt nhất và hiển thị bục **Top 3**.
2. **Điểm khác biệt so với làm Website là gì?** $\rightarrow$ Quét QR bằng camera gốc, mở thẳng phòng bằng Deep link, quẹt thẻ một tay khi đang đi bộ, lưu bền vững vào SQLite + SecureStore chống mất mạng/`force-stop`, và định vị GPS mở bản đồ quán ăn ngay sau khi chốt.
3. **Làm sao tránh gửi trùng phiếu khi mạng chập chờn?** $\rightarrow$ Mỗi lần bấm gửi sinh `requestId` + `intentId` cố định lưu trước khi gọi mạng; server kiểm tra idempotency theo `(identity_id, room_id, round, pool_version, request_id)`.
4. **Nếu một người tắt máy giữa chừng thì cả phòng có bị treo không?** $\rightarrow$ Đồng hồ 60 giây tính từ người đầu tiên vào hàng chờ; chủ phòng có thể chốt sớm khi quá nửa thành viên đã nộp ($A_r > M/2$), hoặc `pg_cron` trên máy chủ tự động chuyển vòng khi hết 60 giây.
