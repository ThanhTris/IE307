# Bảng nghiệm thu theo góp ý và tiêu chí (GM-74)

Lập ngày 14/12/2026 cho bản **1.0.1**. Mã của 1.0.1 nằm ở `main` cộng hai PR chưa gộp:
[GM-72](https://github.com/ThanhTris/IE307/pull/239) (nhãn đồng thuận, màn không chốt, số phiên bản) và
[GM-73](https://github.com/ThanhTris/IE307/pull/240) (thông báo đẩy). Trạng thái từng ca kiểm thử không ghi ở đây mà đọc
ở [TEST_REPORT](TEST_REPORT.md) và [TRACEABILITY](TRACEABILITY.md), là hai tệp sinh tự động từ kết quả chạy.

Mức ghi ở cột "Hiện có": **Đủ** (có trong app), **Một phần** (thiếu ý nào ghi rõ), **Chưa kiểm** (có mã nhưng chưa chạy
trên máy thật).

## 1. Chín góp ý của thầy

| # | Góp ý | App làm gì | Hiện có | Ca kiểm và bằng chứng |
| --- | --- | --- | --- | --- |
| 1 | Đồng thuận nhóm, tìm lựa chọn thỏa hiệp tốt nhất | Vòng 1 loại mọi món có người Không ăn, điểm `2 × Muốn ăn + 1 × Ăn được`. Chưa chốt thì Vòng 2 mỗi người loại tối đa `max(1, ⌈0,3N⌉)` món (N là số món còn lại), rồi chốt theo điểm Vòng 1. Trả Top 3 | Đủ | VOTE1-010..012, VOTE2-001..010, RES-001, RES-002; [mô phỏng](../evidence/roadmap-v2/GM-74/simulation/consensus-simulation.md) |
| 2a | Mời bằng QR, deep link, mã phòng | Cả ba, cộng lời mời trong app cho bạn bè | Đủ | ROOM-005..009, ROOM-020 |
| 2b | Push notification khi được mời và khi nhóm tìm được món | Thông báo đẩy qua FCM cho lời mời và kết quả (GM-73). Máy chủ gửi đã chạy trên staging | Chưa kiểm: cần `google-services.json` để build | NOTI-001..006 |
| 2c | Vote đồng thời, kết quả realtime | Supabase Realtime báo phòng đổi | Đủ | RT-001, ROOM-019, VOTE1-018, VOTE2-011; [độ trễ](../evidence/roadmap-v2/GM-74/REALTIME.md) |
| 2d | Dùng vị trí để ưu tiên quán trong bán kính | Không làm: app không xin vị trí ([ADR-033](../architecture/decisions/ADR-033-remove-google-places.md)) | Không có | RES-016, SEC-012 |
| 2e | Chốt món xong chuyển sang bản đồ xem quán gần đó | Nút "Mở Google Maps" tìm món đó; Google Maps tự dùng vị trí của nó | Đủ (liên kết ngoài, không có bản đồ trong app) | RES-011 |
| 2f | Lưu cục bộ, xem được khi mạng yếu | Nháp phiếu, hàng đợi gửi, lịch sử ngoại tuyến | Đủ | RT-006, RT-007, HIS-006, HIS-009 |
| 2g | Có mạng lại thì gửi bù phiếu | Hàng đợi gửi, giữ nguyên `requestId` | Đủ | RT-006, RT-008, VOTE1-007 |
| 3 | Thẻ món có ảnh, tên, loại, giá, tag; thao tác bằng cử chỉ; vẫn có nút | Thẻ có ảnh, tên, mô tả, nhóm, miền, vị, giá tham khảo. Vuốt phải Ăn được, vuốt trái Không ăn, chạm 2 lần Muốn ăn; có ba nút và hành động TalkBack | Đủ, hướng vuốt khác góp ý | VOTE1-001..005, RES-010 |
| 4 | Thấy "3/4 đã xong", người cuối gửi thì mọi máy tự chuyển | "k/M thành viên đã gửi phiếu"; đủ người thì máy chủ tự chốt, app tự chuyển màn | Đủ | ROOM-019, VOTE1-018, VOTE2-011 |
| 5 | Phân mức kết quả; không chốt được thì gợi ý | Khi đủ phiếu cả nhóm: "Hợp ý tuyệt đối", "Đa số đồng thuận", "Thỏa hiệp", kèm một câu lý do; từ một nửa số người trở xuống gửi phiếu thì ghi "Chưa đủ phiếu cả nhóm"; hơn một nửa nhưng chưa đủ thì không ghi gì. Màn không chốt gợi ý ba cách thử lại (GM-72) | Đủ (chờ gộp PR) | RES-001, RES-005, VOTE2-006; `mobile/tests/component/resultMatchTier.test.tsx` trên nhánh GM-72 |
| 6 | Dùng ngữ cảnh và giải thích được vì sao gợi ý | Gợi ý bữa theo giờ, khẩu vị, ngân sách, tránh món gần đây; câu lý do ở màn kết quả | Một phần: không dùng vị trí, khoảng cách, thời tiết | ROOM-004, PREF-003..006 |
| 7 | Chọn món trước, quán sau | Phòng chọn món; quán chỉ mở bằng liên kết sau khi chốt | Đủ | ROOM-018, RES-011 |
| 8 | Lưu vote, thử lại, trạng thái chờ, đồng bộ, không gửi trùng | Lưu trước khi gọi mạng, ACK, gửi lại cùng `requestId`, máy chủ từ chối phiếu thứ hai khác nội dung | Đủ | VOTE1-006..009, RT-006..008, RT-013; [kiểm thử tải](../evidence/roadmap-v2/GM-74/LOAD_TEST.md) |
| 9 | Lưu lịch sử và sở thích nhóm để tránh lặp | Lịch sử cá nhân và nhóm, khẩu vị theo từng phòng, "Tránh món gần đây" | Một phần: app chưa lưu khẩu vị mặc định theo tài khoản; chưa học sở thích nhóm qua nhiều bữa (GM-37 hoãn) | HIS-001..010, PREF-005, PREF-006; PREF-001 không đạt |

## 2. Bảy tiêu chí điểm cao

| Tiêu chí | Trong đồ án | Còn thiếu |
| --- | --- | --- |
| 1. Tính thực tế | Nhóm chọn món khi đi ăn chung: tạo phòng, bỏ phiếu kín, ra một món | — |
| 2. Mobile-first | Camera quét QR, deep link, cử chỉ, chia sẻ hệ thống, lưu máy, thông báo đẩy | Thông báo đẩy chưa kiểm trên máy; không dùng vị trí |
| 3. Đa nền tảng | Một mã nguồn Expo; bố cục thích ứng 320–412dp, chữ 200%, xoay ngang, máy tính bảng (UI-001, UI-002, UI-012, UI-014, UI-015) | Chỉ build và kiểm Android; xoay ngang và màn lớn mới kiểm trên máy ảo. iOS chưa chạy (ca IOS-* ghi N/A) |
| 4. Kỹ thuật | API RPC, Postgres và RLS, Auth, Realtime, `pg_cron`, Edge Function, thông báo trong app và đẩy, quy trình dữ liệu 253 món | — |
| 5. Sáng tạo | Hai vòng có trần loại, phiếu kín, Top 3, mức đồng thuận, "rủ ăn" nhanh | — |
| 6. Trải nghiệm | Skeleton, banner lỗi, hàng đợi ngoại tuyến, giao diện tối, cỡ chữ (UI-001..015) | Chưa thử nghiệm với người dùng ngoài nhóm |
| 7. Hoàn thiện | Jest, React Native Testing Library, Maestro, SQL, HTTP, E2E hai người, kiểm thử tải | Các ca cần máy ảo hoặc người cầm máy còn dở, xem TEST_REPORT |

## 3. Số đo

| Nội dung | Kết quả | Đo trên | Nguồn |
| --- | --- | --- | --- |
| Test case | 198 ca, 70 yêu cầu | — | [TEST_REPORT](TEST_REPORT.md) |
| Jest | 144 bộ, 1.811 test đạt; 1 bộ và 1 test bỏ qua | Bản gộp 1.0.1, máy Windows | [COVERAGE](../evidence/roadmap-v2/GM-74/COVERAGE.md) |
| Độ phủ mã | Câu lệnh 75,9%, nhánh 70,7% (mọi tệp trong `mobile/src`) | Bản gộp 1.0.1 | [COVERAGE](../evidence/roadmap-v2/GM-74/COVERAGE.md) |
| Maestro | 4 luồng × 3 lần đạt 12/12 trên AVD và trên OPPO | APK `preview` 1.0.0 | [GM-63 CHECKS](../evidence/roadmap-v2/GM-63/CHECKS.md) |
| Maestro, 3 luồng mới | Mỗi luồng đạt 1 lần; mất mạng giả bằng proxy | APK 1.0.1 build trên máy, AVD | [GM-74 CHECKS](../evidence/roadmap-v2/GM-74/CHECKS.md) |
| Tải | 10 phòng × 20 người: mỗi phòng một kết quả, 0 phiếu trùng; 24 lần HTTP 504 gửi lại thì đạt | Supabase local | [LOAD_TEST](../evidence/roadmap-v2/GM-74/LOAD_TEST.md) |
| Độ trễ gửi phiếu | p50 329 ms, p95 564 ms (1 phòng 8 người) | `gcd-staging` | [LOAD_TEST](../evidence/roadmap-v2/GM-74/LOAD_TEST.md) |
| Realtime | 30/30 tín hiệu; p50 438 ms, p95 867 ms | `gcd-staging` | [REALTIME](../evidence/roadmap-v2/GM-74/REALTIME.md) |
| Mở lạnh | Trung vị 534 ms (7 lần) | OPPO CPH2797, bản 1.0.0 | [PERFORMANCE](../evidence/roadmap-v2/GM-64/PERFORMANCE.md) |
| Dung lượng | APK 149,2 MB, AAB 99,4 MB | Bản 1.0.0 | [PERFORMANCE](../evidence/roadmap-v2/GM-64/PERFORMANCE.md) |

Số đo hiệu năng và dung lượng của bản 1.0.1 **chưa có**; phải đo lại sau khi build.

### Đọc số mô phỏng thế nào

- Phiếu trong mô phỏng là **giả lập**, không phải hành vi người dùng thật.
- "Vòng 2 loại hết lượt" là tình huống xấu nhất: tỉ lệ chốt được 10% ở nhóm 20 người. Khi mỗi người loại từ 0 tới mức
  trần, tỉ lệ đó là 48,9%. Không được trình bày số 10% như hành vi bình thường của app.
- Mô phỏng chạy bằng hàm quyết định TypeScript. Hàm trên máy chủ (SQL) được đối chiếu riêng bằng 102 ca vector của
  GM-15 ([GM-20](../evidence/roadmap-v2/GM-20/canonical-writer/HANDOFF.md)); các phiên mô phỏng không chạy qua máy chủ.

## 4. Chỗ làm khác góp ý và lý do

| Góp ý | App làm khác | Lý do |
| --- | --- | --- |
| Vuốt lên là "Ăn được", vuốt phải là "Muốn ăn" | Vuốt phải Ăn được, chạm 2 lần Muốn ăn, không dùng vuốt dọc | Danh sách thẻ cuộn dọc, vuốt dọc sẽ lẫn với cuộn (FR-19, [ADR-004](../architecture/decisions/ADR-004-mobile-consensus-improvement.md)) |
| Dùng vị trí, khoảng cách, bản đồ quán gần đó | Không xin vị trí; mở Google Maps bằng liên kết | [ADR-033](../architecture/decisions/ADR-033-remove-google-places.md): bỏ Google Places, không xin quyền vị trí |
| Thời tiết | Không dùng | Ngoài phạm vi bản đầu |
| Sở thích nhóm qua nhiều bữa | Chỉ có lịch sử và tránh món gần đây | GM-37 hoãn |

## 5. Giới hạn cần nêu trong báo cáo

- App không lưu khẩu vị mặc định theo tài khoản (REQ-PREF-01): mỗi phòng chọn lại từ đầu. Máy chủ đã có lệnh ghi, app chưa gọi (TC-PREF-001, phát hiện khi kiểm ngày 14/12).
- Ở nhóm đông, Vòng 2 dễ loại hết món (xem mục 3). Đổi luật cần phiên bản luật mới và migration; bản 1.0.1 giữ nguyên.
- Chưa có bản iOS; chưa thử nghiệm với người dùng ngoài nhóm.
- Kiểm thử tải chạy trên máy tính của nhóm, không phải năng lực của máy chủ thật.
