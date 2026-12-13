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

- Điền email và mật khẩu 2 tài khoản review (Trí đã tạo) vào bản `REVIEW_NOTES.md` trong gói nộp, không commit.
- Đăng nhập thử từng tài khoản review trên APK production một lần (ván hai người đã chạy bằng khách ngày 13/12, máy không có nút thử lỗi).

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
