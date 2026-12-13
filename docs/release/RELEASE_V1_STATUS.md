# Trạng thái release v1

Task [GM-61](../../tasks/backlog/GM-61.md). Phạm vi ở [RELEASE_V1_SCOPE](../project/RELEASE_V1_SCOPE.md). Cập nhật ngày 13/12/2026.

## Bản nộp

| Mục | Giá trị |
| --- | --- |
| Trạng thái | **Chưa nộp** |
| Package | `vn.gicungduoc.mobile` |
| versionName / versionCode | `1.0.0` / `3` |
| Commit | `90e5363e4b320811410f652e0c0b3a78eede3a8e` |
| Mã băm từng file | [BUILD_MANIFEST.json](handoff/BUILD_MANIFEST.json) |
| Ngày gửi thầy | `<Trí điền>` |
| Ngày thầy nhận | `<Trí điền>` |
| Link Google Play | `<khi thầy đăng>` |
| Trạng thái xét duyệt | `<khi thầy đăng>` |

## Còn phải làm trước khi gửi

- Tạo 2 tài khoản review trên `gcd-production`, điền vào bản `REVIEW_NOTES.md` trong gói nộp (không commit mật khẩu).
- Chạy một ván trên APK production bằng 2 tài khoản đó và xác nhận không có nút thử lỗi.

## Đã biết khi nộp

| Vấn đề | Ảnh hưởng |
| --- | --- |
| Ở 320 dp và chữ 200%: hàng "Ăn gì cũng được" (màn Khẩu vị) bẻ giữa từ; biểu tượng sao chép mã ở Phòng chờ chạm lố mép thẻ | Chỉ về hiển thị |
| Khi một người xóa tài khoản, người chơi cùng đang mở đúng phòng đã đóng đó thấy "Bản app này không còn khớp máy chủ" | Thông báo sai nội dung; sửa cần migration mới |
| Tối đa 30 lượt vào bằng khách mỗi giờ cho một địa chỉ IP | Người thử đông từ một mạng có thể bị chặn tạm |
| Chưa nghe kiểm TalkBack; chưa quét QR bằng hai máy | Ca trợ năng và quét QR còn `Blocked` |
| Các ca chỉ định máy ảo (`avd`) và các ca cần tài khoản email chưa chạy trên thiết bị | Đang `Partial`, có test tự động |

Số ca theo trạng thái: [TEST_REPORT](../testing/TEST_REPORT.md).

## Hoãn sau khi lên store

GM-36, GM-37, GM-38 (đóng tạm), GM-60 (bản iOS và App Store), push từ xa FCM, đăng nhập Google.

## Sau khi phát hành (đề xuất, Trí xác nhận)

- **Theo dõi:** Trí xem lỗi JS và crash native trên Sentry, xem ANR ở Android vitals do thầy chia sẻ, mỗi ngày trong tuần đầu rồi hằng tuần.
- **Bản vá:** sửa trên `main`, chạy đủ test, build `production` từ commit đã qua staging; `versionCode` tự tăng; gửi thầy AAB mới ký bằng cùng khóa trên EAS.
- **Database:** chỉ thêm migration mới, tương thích ngược với bản app cũ. Nếu không thể thì nâng phiên bản tối thiểu (cổng "Cần cập nhật") sau khi bản mới đã lên store.
- **Sao lưu:** workflow `Supabase backup`; cần thử giải mã một bản trước khi dựa vào nó.
