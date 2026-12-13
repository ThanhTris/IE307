# Trạng thái release v1

Task [GM-61](../../tasks/backlog/GM-61.md). Phạm vi ở [RELEASE_V1_SCOPE](../project/RELEASE_V1_SCOPE.md). Cập nhật ngày 13/12/2026.

## Bản nộp

| Mục | Giá trị |
| --- | --- |
| Trạng thái | **Chưa nộp** |
| Package | `vn.gicungduoc.mobile` |
| versionName / versionCode | `1.0.0` / `4` |
| Commit | `3646f40b02f224999db3d4647d165d348f2776c3` |
| Mã băm từng file | [BUILD_MANIFEST.json](handoff/BUILD_MANIFEST.json) |
| Ngày gửi thầy | `<Trí điền>` |
| Ngày thầy nhận | `<Trí điền>` |
| Link Google Play | `<khi thầy đăng>` |
| Trạng thái xét duyệt | `<khi thầy đăng>` |

## Còn phải làm trước khi gửi

- Gói nộp đã đủ: Trí đã điền 2 tài khoản review vào `REVIEW_NOTES.md` trong gói (13/12). Còn gửi thầy.

## Rà trước khi chuyển Done (13/12)

Đối chiếu tiêu chí trong `tasks/` với hồ sơ từng task. Thứ tự theo phụ thuộc trên Project #2: GM-52 và GM-54 trước, rồi GM-62, GM-63, GM-58, sau đó GM-59, cuối cùng GM-61.

| Task | Kết luận | Còn thiếu |
| --- | --- | --- |
| GM-52 | Done được khi Trí xử lý hoặc chấp nhận phần thiếu | Tải và giải mã thử bản backup (cần `BACKUP_PASSPHRASE`); staging chưa bật SMTP riêng; khách thử còn trên production |
| GM-54 | Done được nếu bạn chấp nhận phần gói chưa nâng | Trí đã chấp nhận thiếu frame Figma và giữ icon (13/12). `expo install --check` báo 12 gói có bản vá mới, theo lockfile vẫn đạt |
| GM-62 | Đủ tiêu chí (lỗi JS kiểm trên AVD, crash native trên điện thoại) | Chờ GM-54 Done |
| GM-63 | Thiếu một phần | Chưa chạy AVD trên bản cuối; bản cuối chạy 1 lượt 4/4, tiêu chí yêu cầu 3 lượt. Chờ GM-54 |
| GM-58 | Chưa | Trí chấp nhận bằng văn bản các ca P0 chưa Pass ([danh sách](../evidence/roadmap-v2/GM-58/CHECKS.md)); TalkBack, quét QR bằng hai máy. Chờ GM-52, GM-54 |
| GM-59 | Chưa | Chờ GM-52, GM-54, GM-58; Trí đọc lại README và đối chiếu Play Console |
| GM-61 | Chưa | Sau khi gửi thầy: ngày nộp, ngày nhận, link store; chờ GM-59 |
| GM-64 | Chưa | Tiêu chí đòi đo danh sách 253 món, màn đó đã bỏ theo C10: Trí chốt lại tiêu chí hoặc chấp nhận số khung hình của ván Vòng 1. Chưa kiểm AVD, TalkBack |

## Đã biết khi nộp

| Vấn đề | Ảnh hưởng |
| --- | --- |
| Khi một người xóa tài khoản, phòng đã kết thúc đóng luôn với người chơi cùng; bữa ăn vẫn còn trong Lịch sử của họ tối đa 30 ngày. Ai đang mở sẵn màn phòng đúng lúc đó thấy "Bản app này không còn khớp máy chủ" | Trí chọn giữ cách này; thông báo sai chỉ ở trường hợp đang mở sẵn |
| Tối đa 30 lượt vào bằng khách mỗi giờ cho một địa chỉ IP | Người thử đông từ một mạng có thể bị chặn tạm |
| Chưa nghe kiểm TalkBack; chưa quét QR bằng hai máy | Ca trợ năng và quét QR còn `Blocked` |
| Nút "Mở trong app" trên trang mời chưa thử trong trình duyệt của Zalo và Messenger | Nếu không mở được thì người nhận nhập mã bằng tay (trang có hướng dẫn) |
| Các ca thủ công chạy trước bốn sửa nhỏ cuối (hai lỗi chữ lớn, link mời, dán link, thông báo phòng đã đóng) | Phần sửa được kiểm bằng Jest (CI) và trên máy thật, Maestro 4/4 đạt lại trên preview cùng mã; chưa chạy lại các ca thủ công. Riêng thông báo phòng đã đóng mới kiểm bằng test tự động |
| Các ca chỉ định máy ảo (`avd`) và các ca cần tài khoản email chưa chạy trên thiết bị | Đang `Partial`, có test tự động |

Số ca theo trạng thái: [TEST_REPORT](../testing/TEST_REPORT.md).

## Hoãn sau khi lên store

GM-36, GM-37, GM-38 (đóng tạm), GM-60 (bản iOS và App Store), push từ xa FCM, đăng nhập Google.

## Sau khi phát hành (đề xuất, Trí xác nhận)

- **Theo dõi:** Trí xem lỗi JS và crash native trên Sentry, xem ANR ở Android vitals do thầy chia sẻ, mỗi ngày trong tuần đầu rồi hằng tuần.
- **Bản vá:** sửa trên `main`, chạy đủ test, build `production` từ commit đã qua staging; `versionCode` tự tăng; gửi thầy AAB mới ký bằng cùng khóa trên EAS.
- **Database:** chỉ thêm migration mới, tương thích ngược với bản app cũ. Nếu không thể thì nâng phiên bản tối thiểu (cổng "Cần cập nhật") sau khi bản mới đã lên store.
- **Sao lưu:** workflow `Supabase backup`; cần thử giải mã một bản trước khi dựa vào nó.
