# GM-74 — kiểm tra đã chạy

## Lượt máy ảo ngày 14/12/2026

APK release 1.0.1 x86_64 build trên máy (main + PR #239 + PR #240, nhánh cục bộ `tmp/gm-101-integration` `16d3a8e2`, chữ ký debug), AVD `Medium_Phone_API_37.0`, stack QA local `gcd-test`. Kết quả từng ca: `docs/testing/results/rc-101-avd-20261214.json`.

Môi trường máy bị quá tải: worker QA dừng hai lần và `adb` hết giờ một lần; tui khởi động lại rồi chạy lại ca đang dở. Ở TC-VOTE1-014 server QA chốt muộn 15 giây vì lý do này.

## Sửa mô tả test case (cần Trí duyệt)

| Ca | Sửa | Lý do |
|---|---|---|
| TC-VOTE1-004 | Bước "Mở chi tiết bằng nút" thành "Mở rồi đóng Hướng dẫn" | Thẻ món đã hiện sẵn mô tả, app không còn nút chi tiết |
| TC-AUTH-013 | Mong đợi "xóa cả ba ô" thành "sai mật khẩu hiện tại thì chỉ xóa ô đó; lỗi khác xóa cả ba" | Commit `7940918f` (18/11) đổi hành vi, có test `provider credential errors target the current password`. Tài liệu GM-35 (mục G05) vẫn ghi cả ba ô trống |
| TC-UI-002 | Mong đợi "bộ lọc Lịch sử và Thông báo nằm một hàng; email một dòng có dấu …" thành "Lịch sử từ 130% xếp mỗi mục một dòng; email hiện đủ" | Commit `f8dca114` (09/12) đổi bố cục khi chữ lớn |

## Lỗi tìm thấy

**TC-PREF-001 Fail (REQ-PREF-01, P0).** App chỉ đọc khẩu vị mặc định của tài khoản, không bao giờ ghi: không nơi nào trong `mobile/src` gọi `updateDefaultPreferences`, dù server có lệnh này. Vì vậy phòng sau không được điền sẵn khẩu vị. Kết quả Pass cũ của ca này chỉ dựa trên hai test không kiểm việc ghi. Chưa sửa trong lượt này.

## Script đổi

`scripts/test_cases.py` nay lấy kết quả theo ngày chạy rồi mới theo tên file. Trước đó file `rc-101-*` ngày 14/12 bị các file `rc-auto-*` ngày 13/12 đè; chưa ca nào hiện sai trạng thái vì vậy.
