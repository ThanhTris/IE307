# GM-64 — Kiểm tra và bằng chứng (`CHECKS.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Ngày cập nhật:** 2026-11-30

## Kiểm tự động (local)

| Hạng mục | Lệnh | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| Expo dependency compatibility | `cd mobile && npm run check:expo` | Pass | `expo-image` tương thích Expo SDK 58 |
| Unit & Component Jest (`GM-64`, trước C10) | `cd mobile && npx jest --runInBand tests/component/dishListVirtualization.test.tsx tests/component/profileScreen.test.tsx` | Pass lịch sử | Ảo hóa Vòng 2, `DishImage` cache/fallback. C10 đã xóa ca `dishListVirtualization.test.tsx` cùng màn Nguồn ảnh. |
| TypeScript / Lint / Architecture / Full Jest | `cd mobile && npm run typecheck && npm run lint && npm run check:architecture && npx jest --maxWorkers=2` | Pass | 0 lỗi TS/ESLint, Architecture OK, 120/120 suite Jest active (1.670/1.670 test; `liveDishResultScreen.test.tsx` chạy lại riêng đạt 28/28) |

## Kiểm thiết bị / Runtime chưa chạy (chặn chuyển `Done`)

| Hạng mục | Trạng thái | Điều kiện để chạy |
| --- | --- | --- |
| Android AVD nối backend QA thật (ảnh món, Dark mode, chữ 200%, TalkBack) | `Not run` | Staging đã có catalogue theo hồ sơ GM-51. Cần cấu hình phiên kiểm, xác nhận ảnh thật và chốt màn đo 253 món sau C10. |
| React Native DevTools Profiler trên APK release + máy Android thật | `Not run` | Chờ build EAS preview/release & điện thoại Android thật qua USB |

## Kiểm lại ngày 08/12/2026

- Base `45676eff`, code được kiểm đến `d79c18a2`, Node 24 và Expo SDK 58. `npm ci`, Expo compatibility, TypeScript và kiểm kiến trúc đạt.
- Jest đạt 47/47 trong 6 suite gồm Vòng 2, Hồ sơ, Kết quả, ảnh Kết quả, Lịch sử và `DishImage`. Ca Vòng 2 dựng 10 hàng đầu trên 20 món và xác nhận hàng không đổi giữ tham chiếu style sau khi chọn món khác. Ca ảnh kiểm thumbnail, fallback ảnh gốc và giữ kích thước khi tải lỗi.
- QA riêng `gm64-dec08` đạt `qa:verify` với 18 migration và heartbeat worker. Tạo phiên khách rồi gọi `get_dish_catalogue` trả HTTP 200, 39 món test, 0 ảnh. Đã dọn stack QA sau khi kiểm.
- Bucket staging trả bốn object công khai khớp SHA-256 với repo. [Kích thước hai cặp ảnh](PERFORMANCE.md#đối-chiếu-ảnh-thu-nhỏ-ngày-08122026).
- AVD Android 16 nhận kết nối ADB nhưng lần khởi động chưa báo hoàn tất trước khi dừng emulator. Chưa có lượt thao tác app, TalkBack hoặc ảnh đối chiếu. Chưa có phép đo trên APK và điện thoại thật.
- Hồi quy Python 3.12 toàn repo chạy 763 ca. Lượt đầu có 1 failure, 2 error và 8 skipped. Hai ca Git của field contracts và task readiness đều đạt khi chạy riêng. Ca tạo symlink GM-40 gặp `WinError 1314` trên Windows.

## Trí chấp nhận phần thiếu và yêu cầu chuyển Done (13/12/2026)

Trí viết trong phiên làm việc ngày 13/12: "kệ đi, gỡ rối hết để làm cho tui đi, task suy ra cũng do mình đặt mà". Claude đổi trạng thái trên Project #2 theo yêu cầu đó. Các mục dưới đây được chấp nhận, không đổi thành đạt.

- Tiêu chí đo danh sách 253 món (số lần render, thời gian mở màn) không còn màn để đo (C10): thay bằng số khung hình và bộ nhớ của ván Vòng 1 trong `PERFORMANCE.md`. Không có số "trước", nên không chứng minh được là nhanh hơn.
- Chưa chạy React DevTools Profiler, AVD và TalkBack. Phần này thay cho dòng "chặn chuyển `Done`" ở trên.
