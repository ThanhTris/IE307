# Trạng thái release v1

Task [GM-61](../../tasks/backlog/GM-61.md). Phạm vi ở [RELEASE_V1_SCOPE](../project/RELEASE_V1_SCOPE.md). Cập nhật ngày 17/12/2026. Gói bàn giao là bản 1.0.1.

## Bản nộp

| Mục | Giá trị |
| --- | --- |
| Trạng thái | **Chưa nộp** |
| Package | `vn.gicungduoc.mobile` |
| versionName / versionCode | `1.0.1` / `5` |
| Commit | `e0e41427ba3e9bcdcfef6626193989d941a62a9f` |
| Mã băm từng file | [BUILD_MANIFEST.json](handoff/BUILD_MANIFEST.json) |
| Ngày gửi thầy | `<Trí điền>` |
| Ngày thầy nhận | `<Trí điền>` |
| Link Google Play | `<khi thầy đăng>` |
| Trạng thái xét duyệt | `<khi thầy đăng>` |

## Còn phải làm trước khi gửi

- Gói 1.0.1 đã build và đóng lại ngày 17/12; 2 tài khoản review có trong `REVIEW_NOTES.md` của gói. Còn gửi thầy.
- Trên bản 1.0.1 production mới kiểm đăng nhập Google, tạo phòng và phòng chờ. Chưa chơi trọn ván, chưa thử thông báo đẩy, chưa đăng nhập lại hai tài khoản review.

## Trạng thái task release (13/12)

Ngày 13/12 Trí yêu cầu chuyển các task đã bàn giao sang Done và chấp nhận phần còn thiếu. GM-52, GM-54, GM-58, GM-59, GM-62, GM-63 và GM-64 đã ở Done trên Project #2; cổng kiểm phụ thuộc đạt trước mỗi lần chuyển. Phần chấp nhận thiếu ghi cuối `CHECKS.md` của từng task, kết quả test giữ nguyên.

Còn mở: GM-61. Cần gửi gói cho thầy rồi ghi ngày gửi, ngày thầy nhận, link store nếu có, và cập nhật `AGENTS.md`, `RELEASE_V1_SCOPE.md` sang "đã bàn giao".

## Đã biết khi nộp

| Vấn đề | Ảnh hưởng |
| --- | --- |
| Khi một người xóa tài khoản, phòng đã kết thúc đóng luôn với người chơi cùng; bữa ăn vẫn còn trong Lịch sử của họ tối đa 30 ngày. Ai đang mở sẵn màn phòng đúng lúc đó thấy "Bản app này không còn khớp máy chủ" | Trí chọn giữ cách này; thông báo sai chỉ ở trường hợp đang mở sẵn |
| Tối đa 30 lượt vào bằng khách mỗi giờ cho một địa chỉ IP | Người thử đông từ một mạng có thể bị chặn tạm |
| Chưa nghe kiểm TalkBack | Ca trợ năng còn `Blocked` |
| Nút "Mở trong app" trên trang mời chưa thử trong trình duyệt của Zalo và Messenger | Nếu không mở được thì người nhận nhập mã bằng tay (trang có hướng dẫn) |
| (Ghi ở bản 1.0.0) Các ca thủ công chạy trước bốn sửa nhỏ cuối (hai lỗi chữ lớn, link mời, dán link, thông báo phòng đã đóng) | Phần sửa được kiểm bằng Jest (CI) và trên máy thật, Maestro 4/4 đạt lại trên preview cùng mã; chưa chạy lại các ca thủ công. Riêng thông báo phòng đã đóng mới kiểm bằng test tự động |
| Các ca chỉ định máy ảo (`avd`) và các ca cần tài khoản email chưa chạy trên thiết bị | Đang `Partial`, có test tự động |

`test-report.xlsx` trong gói nộp là bản ngày 13/12 (1.0.0); kiểm thử 1.0.1 chưa được ghi vào đó.

Số ca theo trạng thái: [TEST_REPORT](../testing/TEST_REPORT.md).

## Hoãn sau khi lên store

GM-36, GM-37, GM-38 (đóng tạm), GM-60 (bản iOS và App Store). Thông báo đẩy và đăng nhập Google đã có trong 1.0.1.

## Sau khi phát hành (đề xuất, Trí xác nhận)

- **Theo dõi:** Trí xem lỗi JS và crash native trên Sentry, xem ANR ở Android vitals do thầy chia sẻ, mỗi ngày trong tuần đầu rồi hằng tuần.
- **Bản vá:** sửa trên `main`, chạy đủ test, build `production` từ commit đã qua staging; `versionCode` tự tăng; gửi thầy AAB mới ký bằng cùng khóa trên EAS.
- **Database:** chỉ thêm migration mới, tương thích ngược với bản app cũ. Nếu không thể thì nâng phiên bản tối thiểu (cổng "Cần cập nhật") sau khi bản mới đã lên store.
- **Sao lưu:** workflow `Supabase backup`; cần thử giải mã một bản trước khi dựa vào nó.
