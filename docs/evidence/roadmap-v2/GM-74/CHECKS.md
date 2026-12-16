# GM-74 — kiểm tra đã chạy

## Lượt máy ảo ngày 14/12/2026

APK release 1.0.1 x86_64 build trên máy (main + PR #239 + PR #240, nhánh cục bộ `tmp/gm-101-integration` `16d3a8e2`, chữ ký debug), AVD `Medium_Phone_API_37.0`, stack QA local `gcd-test`. Kết quả từng ca: `docs/testing/results/rc-101-avd-20261214.json`.

Môi trường máy bị quá tải: worker QA dừng hai lần và `adb` hết giờ một lần; tui khởi động lại rồi chạy lại ca đang dở. Ở TC-VOTE1-014 server QA chốt muộn 15 giây vì lý do này.

## Lượt máy ảo thứ hai ngày 14/12/2026 (bàn phím, màn lớn, xoay ngang)

Kết quả: `docs/testing/results/rc-101b-avd-20261214.json` (UI-001, UI-006, UI-014, UI-015). Bản APK đổi nhiều lần trong lượt này vì vừa kiểm vừa sửa; mỗi ca ghi commit đã chạy.

UI-014 lượt đầu **không đạt**. Năm lỗi bố cục khi xoay ngang đã sửa trong PR #239: thẻ Vòng 1 đè nút, hộp hướng dẫn mất nút đóng, khuất tên món ở chế độ nút bấm, ảnh thẻ co hẹp sau khi xoay, hộp chúc mừng bị cắt. Sau bản sửa cuối: Jest 1.811 đạt, 1 bỏ qua.

Quan sát khi làm chậm mạng (không phải lỗi của UI-006): lưu tên quá hạn thì app báo "Mất kết nối" nhưng server vẫn lưu khi yêu cầu tới muộn; app hiện tên cũ cho tới khi mở lại.

## Ba luồng Maestro mới (14/12/2026)

Maestro 2.13.0, cùng AVD và stack `gcd-test`, APK 1.0.1 x86_64 build trên máy (commit gộp cục bộ `e795f2e8`). Chủ phòng là `scripts/e2e/maestro_host.mjs`. Mỗi luồng chạy đạt trên bản script cuối.

| Luồng | Kết quả | Ghi chú |
|---|---|---|
| `join_by_code.yaml` | Đạt | |
| `round2_result.yaml` | Đạt | Vòng 2, chốt ở vòng 2, thấy `match-tier-note` và nút Google Maps. Lượt đầu không đạt vì script chủ phòng chờ sai trường |
| `offline_vote_resync.yaml` | Đạt một phần | Proxy bỏ hai yêu cầu `submit`, lần thứ ba server nhận. Chế độ máy bay không cắt được đường `adb reverse`, nên chưa kiểm được phần mất mạng thật |

Chưa chạy trên điện thoại (kế hoạch: 7 luồng × 3 lần, thêm lượt giao diện tối và chữ 200%).

## Quan sát cần xem lại

Khi hết 60 giây mà chỉ một trong hai người gửi phiếu và người đó chọn Muốn ăn hết, màn kết quả ghi "Hợp ý tuyệt đối — Mọi phiếu đều chọn Muốn ăn". Đúng theo số phiếu đã nhận (cách server xếp mức), nhưng người xem có thể hiểu là cả nhóm đã đồng ý.

## Sửa mô tả test case (cần Trí duyệt)

| Ca | Sửa | Lý do |
|---|---|---|
| TC-VOTE1-004 | Bước "Mở chi tiết bằng nút" thành "Mở rồi đóng Hướng dẫn" | Thẻ món đã hiện sẵn mô tả, app không còn nút chi tiết |
| TC-AUTH-013 | Mong đợi "xóa cả ba ô" thành "sai mật khẩu hiện tại thì chỉ xóa ô đó; lỗi khác xóa cả ba" | Commit `7940918f` (18/11) đổi hành vi, có test `provider credential errors target the current password`. Tài liệu GM-35 (mục G05) vẫn ghi cả ba ô trống |
| TC-UI-002 | Mong đợi "bộ lọc Lịch sử và Thông báo nằm một hàng; email một dòng có dấu …" thành "Lịch sử từ 130% xếp mỗi mục một dòng; email hiện đủ" | Commit `f8dca114` (09/12) đổi bố cục khi chữ lớn |

## Lỗi tìm thấy

**TC-PREF-001 Fail (REQ-PREF-01, P0).** App chỉ đọc khẩu vị mặc định của tài khoản, không bao giờ ghi: không nơi nào trong `mobile/src` gọi `updateDefaultPreferences`, dù server có lệnh này. Vì vậy phòng sau không được điền sẵn khẩu vị. Kết quả Pass cũ của ca này chỉ dựa trên hai test không kiểm việc ghi. Chưa sửa trong lượt này.

Cập nhật 16/12 (rà soát mã): app đã ghi khẩu vị mặc định sau khi lưu khẩu vị trong phòng. Chưa chạy lại TC-PREF-001 trên máy nên kết quả Fail ở trên giữ nguyên.


## Script đổi

`scripts/test_cases.py` nay lấy kết quả theo ngày chạy rồi mới theo tên file. Trước đó file `rc-101-*` ngày 14/12 bị các file `rc-auto-*` ngày 13/12 đè; chưa ca nào hiện sai trạng thái vì vậy.
