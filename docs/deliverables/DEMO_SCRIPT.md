# Kịch bản quay Video Demo cuối kỳ (`DEMO`) — Gì Cũng Được

- **Task phụ trách:** [GM-77](../../tasks/backlog/GM-77.md) — Phạm Hoàng Vinh (`@Vinh5905`) quay dựng, Nguyễn Thanh Trí (`@ThanhTris`) nghiệm thu ở [GM-80](../../tasks/backlog/GM-80.md).
- **Bản quay:** 1.0.1; thêm cảnh đăng nhập Google và máy B đã đóng app vẫn nhận thông báo đẩy (xem [REPORT_INPUTS](REPORT_INPUTS_2026-12.md) mục 4).
- **Thời lượng khuyến nghị:** 4 phút 30 giây – 6 phút 00 giây (MP4 1080p, 60fps, có thuyết minh hoặc phụ đề tiếng Việt rõ ràng).
- **Thiết lập quay:** Khung hình đặt cạnh nhau (**2 thiết bị Android**: Máy A — Chủ phòng trên điện thoại thật hoặc AVD 1; Máy B — Thành viên trên AVD 2) nối cùng môi trường Backend thật.

## Phân cảnh chi tiết (bám sát 7 tiêu chí điểm cao & 9 góp ý của thầy)

| Phân cảnh | Thời lượng | Thao tác trên màn hình | Điểm kỹ thuật cần làm nổi bật |
| --- | --- | --- | --- |
| **Cảnh 1 — Vào nhanh & Tạo phòng theo ngữ cảnh** | `0:00 – 0:45` | Máy A đăng nhập tài khoản (hoặc vào nhanh bằng Khách), chọn Tạo phòng $\rightarrow$ hệ thống gợi ý khung bữa ăn theo giờ hiện tại, chọn số lượng 10 món, kiểm tra khẩu vị cá nhân (bật *Tránh món ăn gần đây*). | Tính thực tế, nhận thức ngữ cảnh bữa ăn + lịch sử cá nhân. |
| **Cảnh 2 — Mời thành viên bằng QR Code & Realtime Lobby** | `0:45 – 1:30` | Máy A mở mã QR phòng chờ (và gửi lời mời bạn bè). Máy B nhận banner thông báo thời gian thực hoặc mở Camera quét mã QR $\rightarrow$ xem trước thông tin phòng $\rightarrow$ xác nhận vào phòng và lưu khẩu vị $\rightarrow$ Máy A thấy trạng thái sẵn sàng của Máy B đổi tức thì và bấm *Bắt đầu*. | Tính mobile-first (Camera QR, Deep link, Realtime banner, trạng thái sẵn sàng `ADR-028`). |
| **Cảnh 3 — Quẹt thẻ 1 tay, Hoàn tác & Khôi phục Force-Stop (`V09`)** | `1:30 – 2:35` | Ở Vòng 1, Máy A mở bảng *Hướng dẫn cách chọn món*, thao tác vuốt phải (`Ăn được — OK`), vuốt trái (`Không ăn — NO`), chạm 2 lần (`Muốn ăn — WANT`) và bấm nút *Hoàn tác* thẻ trước. Trên Máy B, quẹt 3/10 thẻ rồi **đóng cưỡng bức ứng dụng (`force-stop`)**, mở lại app vào phòng $\rightarrow$ vẫn giữ nguyên `3/10 món` đã chọn và đứng đúng ở thẻ thứ 4! | Cử chỉ một tay + hoàn tác + lưu nháp bền vững SQLite/SecureStore (`V09`). |
| **Cảnh 4 — Mất mạng tạm thời, Retry chống trùng & Tiến độ Realtime** | `2:35 – 3:30` | Máy B tắt mạng (Airplane mode) ngay trước khi bấm Gửi phiếu $\rightarrow$ hiện trạng thái lỗi mạng/pending giữ nguyên lựa chọn $\rightarrow$ bật mạng lại và bấm Thử lại $\rightarrow$ nhận ACK. Trong lúc đó Máy A thấy bộ đếm tiến độ nhảy `1/2` người kèm đồng hồ 60 giây; Máy A nộp nốt phiếu để chuyển thẳng sang Vòng 2. | Xử lý offline/retry bất biến (`intentId`) & tương tác thời gian thực giữa các thành viên. |
| **Cảnh 5 — Vòng 2 thỏa hiệp (trần 30%) & Kết quả Top 3** | `3:30 – 4:45` | Ở Vòng 2, hai máy xem tập món sống sót, thử chọn loại (`REMOVE`) tới giới hạn $\max(1, \lceil 0.30 \times N \rceil)$ và chốt phiếu. Cả hai máy tự động chuyển sang màn **Kết quả**: hiển thị món thắng + bục **Top 3**, rồi bấm *Mở Google Maps* để tìm quán theo tên món (kèm liên kết TikTok, YouTube). | Group consensus thỏa hiệp + *Chọn món trước, chọn quán sau* (`ADR-033`: không xin vị trí). |
| **Cảnh 6 — Trường hợp Không đạt đồng thuận & Lịch sử / Xóa tài khoản** | `4:45 – 5:30` | Trình chiếu nhanh 1 phiên đối chứng `NO_CONSENSUS` (giải thích lý do và nút tạo lại/đổi bộ lọc), mở tab **Lịch sử** xem lại bữa vừa chốt (có ảnh món & danh sách người cùng ăn), và điểm qua màn **Hồ sơ**. | Xử lý tình huống biên không đồng thuận, quyền riêng tư (lịch sử cá nhân bật sẵn và tắt được, `ADR-034`) & độ hoàn thiện sản phẩm. |

## Kiểm tra kỹ thuật trước khi xuất video cuối

- [ ] Không để lộ khóa bí mật, mật khẩu thật hay token trong thanh thông báo/log khi quay màn hình.
- [ ] Âm thanh rõ, không nhiễu; độ phân giải tối thiểu `1920x1080` định dạng `.mp4` (H.264/AAC).
- [ ] Cập nhật đường dẫn lưu trữ, thời lượng và mã băm SHA-256 của file `.mp4` vào [DEMO_MANIFEST.md](DEMO_MANIFEST.md).
