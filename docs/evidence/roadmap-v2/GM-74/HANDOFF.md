# GM-74 — bàn giao (cập nhật 14/12/2026)

Đây là bàn giao giữa chừng. AC "0 Fail, 0 Blocked, 0 Not run" **chưa đạt** và PR #239, #240 chưa gộp.

## Dùng được ngay

| Đầu ra | Ở đâu |
| --- | --- |
| Báo cáo kiểm thử, 198 ca | [TEST_REPORT](../../../testing/TEST_REPORT.md): 169 Pass, 1 Fail, 8 Blocked, 13 Partial, 7 Not run |
| Bảng nối góp ý của thầy và 7 tiêu chí | [ACCEPTANCE](../../../testing/ACCEPTANCE.md) |
| Số liệu cho báo cáo, slide, demo | [REPORT_INPUTS_2026-12](../../../deliverables/REPORT_INPUTS_2026-12.md) |
| Độ phủ mã | [COVERAGE](COVERAGE.md) |
| Kiểm thử tải, độ trễ realtime | [LOAD_TEST](LOAD_TEST.md), [REALTIME](REALTIME.md) |
| Mô phỏng đồng thuận | `simulation/`, chạy lại bằng `mobile/scripts/simulate-consensus.mjs` |

## Còn mở

| Ca | Vì sao | Ai |
| --- | --- | --- |
| PREF-001 (Fail) | App không bao giờ lưu khẩu vị mặc định của tài khoản | Trí chọn: sửa hay ghi là giới hạn |
| NOTI-001..006 (Not run) | Cần dự án Firebase, khóa FCM và bản preview | Trí cấp khóa, agent chạy |
| REL-012 (Not run) | Thay bằng một ván 2 người trên production | Trí cho phép |
| IOS-001, 002, 004..010 (Partial) | Chưa kiểm trên iPad | Trí cầm iPad |
| AUTH-014, ROOM-009, VOTE1-004, VOTE1-005, RES-003, UI-002, UI-003, UI-006 (Blocked) | Thiếu lượt trên điện thoại thật hoặc cần người cầm máy | Trí và agent |
| AUTH-009, SEC-012 (Partial) | Thiếu lượt trên điện thoại Android | Trí cắm máy, agent chạy |
| DATA-003 (Partial) | Nạp và đọc lại trên staging đã đạt ngày 03/12 (GM-51), chưa thử rollback. Nạp lại rồi rollback sẽ đổi bản món đang dùng trên staging; lệnh chạy thử (dry-run) không kết nối tới đâu | Trí cho phép |
| UI-013 (Partial) | Cần đối chiếu Figma | agent, Trí xác nhận |

## Chưa làm

- Chạy 7 luồng Maestro × 3 lần trên điện thoại. Ba luồng mới đã viết và đạt trên máy ảo, riêng phần mất mạng thật của `offline_vote_resync` chưa kiểm được ở đó ([CHECKS](CHECKS.md)).
- Đo hiệu năng và dung lượng của bản 1.0.1; đo đồng bộ lại sau khi mất mạng trên điện thoại.

## Giới hạn cần nhớ khi đọc kết quả

- Các lượt `avd` ngày 14/12 chạy trên bản gộp cục bộ, chữ ký debug, nối stack QA local; mỗi ca ghi commit đã chạy.
- Test luật quyết định bằng `node --test` không tính trong độ phủ Jest.
