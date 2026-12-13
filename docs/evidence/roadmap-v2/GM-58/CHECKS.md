# GM-58 — Kiểm toàn bộ test case trên release candidate

Ngày 13/12/2026. Kết quả máy đọc: `docs/testing/results/rc-*-20261213*.json` và `release-candidate.json`; bảng tổng hợp ở [TEST_REPORT](../../../testing/TEST_REPORT.md), lỗi ở [DEFECTS](../../../testing/DEFECTS.md). File Excel xuất bằng `python scripts/test_cases.py --xlsx <file>` (nằm trong gói nộp, không commit).

## Tổng

- Toàn bộ 190 ca: Pass 146, Fail 0, Blocked 8, Partial 31, Not run 5.
- Riêng 143 ca P0: Pass 107, Fail 0, Blocked 8, Partial 27, Not run 1.

## AC

| AC | Kết quả |
| --- | --- |
| Mọi ca P0 `Pass` hoặc lỗi được Trí chấp nhận bằng văn bản | **Chưa đạt**: còn các ca ở bảng dưới, chờ Trí quyết định |
| AVD và Android thật; 320/360/412 dp, chữ 200%, TalkBack, camera QR thật, force-stop; ca iOS `Not applicable` | Một phần: điện thoại thật đã chạy ba độ rộng, chữ 200% và force-stop; iOS đã ghi N/A. Chưa nghe TalkBack, chưa quét QR bằng hai máy; ca chỉ định `avd` còn `Partial` |
| Chạy trên APK `preview` nối staging, có SHA-256 | Đạt có ghi chú: lượt cuối dùng build `10ad9163` (SHA-256 `6dc5997d…bcc11`). Sau đó `mobile/` đổi ở `58ba666c`, `ac779a69`, `9280bc71`, `c5693c34` trước bản nộp `3646f40b`: Jest đầy đủ trên CI đạt, preview `c5693c34` kiểm trên máy thật hai lỗi chữ lớn, link chia sẻ và nút "Mở trong app"; Maestro 4/4 đạt lại trên `c5693c34` (cùng `mobile/` với bản nộp); các ca thủ công chưa chạy lại |
| Hiệu năng trên bản release, máy thật | Mở lạnh APK bản nộp `1.0.0 (4)`: trung vị 534 ms (7 lần: 561, 534, 543, 539, 519, 524, 501). Khung hình và bộ nhớ trong một ván Vòng 1: [PERFORMANCE](../GM-64/PERFORMANCE.md) (preview `c5693c34`). Cuộn danh sách 253 món: không đo, màn đó đã bỏ theo C10 |
| Quyền, liên kết mời, phiên đăng nhập, trợ năng, đưa app xuống nền | Theo từng ca trong TEST_REPORT; phần cần tài khoản email hoặc người thao tác còn ở bảng dưới |
| Tham chiếu Maestro và Sentry | Đạt: [GM-63](../GM-63/CHECKS.md), [GM-62](../GM-62/CHECKS.md) |
| Bảng kết quả, thống kê theo module, danh sách lỗi, Excel | Đạt |

## Ca P0 chưa `Pass`

| Ca | Trạng thái | Nội dung | Môi trường còn thiếu |
| --- | --- | --- | --- |
| TC-AUTH-003 | Partial | Đóng và mở lại app khôi phục đúng khách | avd: chưa chạy |
| TC-AUTH-007 | Partial | Đăng ký tài khoản email và xác minh mã | avd: chưa chạy |
| TC-AUTH-008 | Partial | Đăng nhập bằng email, sai mật khẩu và đúng mật khẩu | avd: chưa chạy |
| TC-AUTH-009 | Partial | Khôi phục mật khẩu bằng mã gửi qua email | avd: chưa chạy; android: chưa chạy |
| TC-AUTH-010 | Partial | Liên kết khách thành tài khoản giữ nguyên UUID | avd: chưa chạy |
| TC-AUTH-011 | Partial | Khách bị giới hạn Bạn bè, Lịch sử, Hộp thư | avd: chưa chạy |
| TC-AUTH-012 | Partial | Sửa tên hồ sơ: pending, lỗi và thử lại | avd: chưa chạy |
| TC-AUTH-013 | Partial | Đổi mật khẩu: chặn gửi lặp và xóa ba ô khi lỗi | avd: chưa chạy |
| TC-AUTH-014 | Blocked | Xóa tài khoản trong app | avd: chưa chạy; android: Blocked |
| TC-DATA-003 | Partial | Hosted import có cờ xác nhận, dry-run, rollback | staging: chưa chạy |
| TC-ENTRY-001 | Partial | Mở lần đầu: chào, nhập tên, xin quyền rồi hướng dẫn | avd: chưa chạy |
| TC-IOS-001 | Partial | Quét QR vào phòng trên iPhone | chỉ có N/A |
| TC-IOS-002 | Partial | Từ chối camera trên iOS vẫn nhập mã tay | chỉ có N/A |
| TC-IOS-004 | Partial | Phiên khôi phục sau khi mở lại bằng Keychain | chỉ có N/A |
| TC-IOS-005 | Partial | Liên kết vào phòng khi lạnh và khi nóng | chỉ có N/A |
| TC-IOS-006 | Partial | Tai thỏ, bàn phím và cử chỉ Back | chỉ có N/A |
| TC-IOS-007 | Partial | Bình chọn hai vòng trên iPhone | chỉ có N/A |
| TC-IOS-008 | Partial | Xóa tài khoản trên iPhone | chỉ có N/A |
| TC-REL-001 | Partial | Cài mới chạy được | avd: chưa chạy |
| TC-REL-012 | Not run | Closed testing và hướng dẫn cho người review | staging: chưa chạy |
| TC-REL-013 | Partial | Báo lỗi và báo cáo người dùng từ Trợ giúp | avd: chưa chạy |
| TC-RES-003 | Blocked | Kết quả ổn định khi tải lại và thử lại | avd: chưa chạy; android: Blocked |
| TC-ROOM-009 | Blocked | Quét QR vào phòng và từ chối camera | android: Blocked |
| TC-ROOM-019 | Partial | Lobby tự chuyển thành viên vào vòng 1 khi host bắt đầu | avd: chưa chạy |
| TC-UI-001 | Partial | Bố cục dùng được ở 320dp, 360dp và 412dp | avd: chưa chạy |
| TC-UI-002 | Blocked | Chữ phóng 200% không cắt nội dung | avd: chưa chạy; android: Blocked |
| TC-UI-003 | Blocked | Nhãn và vai trò cho TalkBack/VoiceOver | android: Blocked |
| TC-UI-006 | Blocked | Bàn phím và nút Back | avd: chưa chạy; android: Blocked |
| TC-UI-012 | Partial | Màn tài khoản ở 320dp và chữ 200% | avd: chưa chạy |
| TC-UI-013 | Partial | Đối chiếu Figma cùng state ở 412dp | avd: chưa chạy; android: chưa chạy |
| TC-VOTE1-004 | Blocked | Cuộn, vuốt dọc và chạm đơn không tính phiếu | avd: chưa chạy; android: Blocked |
| TC-VOTE1-005 | Blocked | Thay thế cử chỉ bằng thao tác trợ năng TalkBack (quyết định 30/11) | android: Blocked |
| TC-VOTE1-009 | Partial | Phiếu đã ACK chặn ghi đè sau khi mở lại app | avd: chưa chạy |
| TC-VOTE1-014 | Partial | Mất mạng sau ACK không gia hạn hay đặt lại đồng hồ | avd: chưa chạy |
| TC-VOTE1-018 | Partial | Thành viên chưa gửi tự sang vòng 2 khi server hết giờ | avd: chưa chạy |
| TC-VOTE2-011 | Partial | Vòng 2 chốt trước khi người chưa gửi nộp | avd: chưa chạy |

## Trí chấp nhận phần thiếu và yêu cầu chuyển Done (13/12/2026)

Trí viết trong phiên làm việc ngày 13/12: "kệ đi, gỡ rối hết để làm cho tui đi, task suy ra cũng do mình đặt mà". Claude đổi trạng thái trên Project #2 theo yêu cầu đó. Các mục dưới đây được chấp nhận, không đổi thành đạt.

- Các ca P0 chưa Pass trong bảng "Ca P0 chưa" ở trên. Đây là văn bản chấp nhận theo tiêu chí của task; kết quả từng ca giữ nguyên.
- Ca thủ công chạy trên các bản trước bản nộp (trước bốn lỗi sửa cuối), không đúng mã băm trong manifest.
- Chưa nghe TalkBack, chưa quét QR bằng hai máy, không đo cuộn danh sách 253 món (màn đó đã bỏ theo C10).
