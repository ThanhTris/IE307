# GM-63 — Bàn giao (`HANDOFF.md`)

- **Task:** `GM-63` (`release-v1/2026-11-23/GM-63.1`)
- **Trạng thái hiện tại:** Đã hoàn tất phần mã nguồn `testID` (thuộc tính thuần, không đổi logic), 4 file kịch bản Maestro YAML và tài liệu `mobile/.maestro/README.md`. Chưa chạy `maestro test` thật trên APK `preview` (AVD và điện thoại Android thật), và upstream `GM-54` chưa `Done` trên Project #2.

## Đầu ra đã bàn giao

- `mobile/.maestro/README.md`
- `mobile/.maestro/guest_create_room.yaml`
- `mobile/.maestro/vote_and_result.yaml`
- `mobile/.maestro/permissions_denied.yaml`
- `mobile/.maestro/delete_account.yaml`
- `docs/evidence/roadmap-v2/GM-63/CHECKS.md`
- `docs/evidence/roadmap-v2/GM-63/HANDOFF.md`
- Thuộc tính `testID` ổn định trên các màn luồng chính trong `mobile/src/` (không thêm dependency npm mới).

## Việc còn lại trước khi merge / Done

1. Hoàn tất & đóng `GM-54` trên Project #2 và có APK `preview` nối staging kèm SHA-256.
2. Cài Maestro CLI và chạy đủ 4 luồng trên AVD và 1 điện thoại Android thật, lặp 3 lần liên tiếp (phối hợp `scripts/e2e/two_client_flow.mjs` cho `vote_and_result.yaml`).
3. Lưu log JUnit + video, cập nhật phiên bản Maestro, tên thiết bị, SHA-256 APK và kết quả thật vào `CHECKS.md`.
4. Trí (`ThanhTris`) review và duyệt.
