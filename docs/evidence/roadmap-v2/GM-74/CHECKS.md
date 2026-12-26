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

Cập nhật 24/12: đã chạy lại, TC-PREF-001 đạt (xem mục dưới).


## Script đổi

`scripts/test_cases.py` nay lấy kết quả theo ngày chạy rồi mới theo tên file. Trước đó file `rc-101-*` ngày 14/12 bị các file `rc-auto-*` ngày 13/12 đè; chưa ca nào hiện sai trạng thái vì vậy.

## Lượt chạy bù ngày 24/12/2026

Expo Go SDK 58 chạy mã nguồn `main` ở `a83d5102` (`mobile/src` và `supabase/` giống hệt bản bàn giao `e0e41427`), điện thoại OPPO CPH2797 Android 17 qua cáp USB, stack QA local `gcd-test` với migration `0001`–`0023`. Người thứ hai trong phòng là script trên máy tính. Kết quả từng ca: `rc-101-android-20261224.json`, `rc-101-jest-20261224.json`, `rc-101-qa-local-20261224.json`.

| Ca | Kết quả | Cách kiểm |
|---|---|---|
| TC-AUTH-009, TC-AUTH-014, TC-AUTH-015 | Đạt trên điện thoại | Mã xác nhận lấy từ hộp thư thử Mailpit; token cũ sau khi xóa tài khoản bị từ chối 403 và 401 |
| TC-RES-003 | Đạt | So danh sách chữ trên màn kết quả trước và sau khi tắt hẳn app |
| TC-UI-003, TC-VOTE1-005 | Đạt | TalkBack 17.2 điều khiển bằng bàn phím ảo; đi từ tên khách tới kết quả, bỏ phiếu bằng ba thao tác "Không ăn", "Ăn được", "Muốn ăn" |
| TC-UI-006, TC-VOTE1-004 | Đạt | Giữ phản hồi đăng nhập 9 giây bằng proxy; vuốt dọc và chạm đơn ở cả hai chế độ chọn |
| TC-PREF-001 | Đạt | 3 bộ Jest, 29 test; trên điện thoại, khẩu vị chọn ở phòng trước được điền sẵn ở phòng sau |
| TC-NOTI-006 | Đạt | Truy vấn trong một giao dịch rồi hoàn tác |
| TC-UI-002 | Không đạt ở lượt này, đạt sau khi sửa | Ở 320 dp và chữ 200%, nhãn "Mở Google Maps" trên màn kết quả lấn ra mép nút vì nhãn của `LinkButton` trong `ResultLinksSection.tsx` thiếu `flexShrink: 1`. Xem lượt chạy tiếp bên dưới |

Hai ca dùng bằng chứng của buổi 16–17/12 trên APK 1.0.1 nối staging, trước đó chưa được ghi: TC-NOTI-002 và TC-ROOM-009 (`rc-101-android-20261217.json`). Ở TC-ROOM-009, bước xác nhận trước khi vào phòng không có ảnh chụp riêng.

Quan sát, không tính là lỗi: thẻ món được TalkBack đọc là "Thanh trượt" vì vai trò này mang các thao tác bỏ phiếu.

### Lượt chạy tiếp cùng ngày: thông báo đẩy, Google và hướng dẫn cho người review

Hai bản thử dựng từ mã nguồn 1.0.1 (`a83d5102`) cộng các sửa đổi chưa commit, cài cạnh app đã giao với mã gói riêng `vn.gicungduoc.mobile.qa`. App 1.0.1 và tài khoản trên máy không bị đụng tới. Cả hai bản thử đã gỡ sau khi chạy.

- **Bản A** (`rc-101b-android-20261224.json`): nối stack QA local, thông báo thật qua Expo và FCM. Hàm `push-sender` của repo được gọi bằng tay, không qua pg_cron. Bản này chỉ có sửa đổi nhãn nút.
- **Bản B** (`rc-101c-android-20261224.json`): nối `gcd-staging`, có thêm sửa đổi ở phần thông báo đẩy. **Chưa chạy lại thông báo đẩy thật trên bản B.**

| Ca | Kết quả | Cách kiểm |
|---|---|---|
| TC-NOTI-001 | Đạt (bản A) | Vuốt tắt app khỏi Recents, không còn tiến trình; lời mời đến sau khoảng 6 giây, chạm vào mở đúng lời mời rồi vào đúng phòng |
| TC-NOTI-003 | Đạt (bản A và Jest) | Đọc bảng đăng ký thiết bị và bảng gửi sau từng bước cho quyền, tắt, bật, đăng nhập lại, vào bằng khách |
| TC-NOTI-004 | Đạt (bản A) | Từ chối thông báo và camera, chơi hết một ván, mở lại app hai lần |
| TC-NOTI-005 | Đạt (bản A) | Đăng xuất rồi gửi lời mời; không có dòng gửi, máy không hiện gì sau 20 giây |
| TC-UI-002 | Đạt trên mã đã sửa (bản A) | 320 dp với chữ 100%, 129%, 200%; chỉ chụp lại màn kết quả. **APK và AAB 1.0.1 đã giao vẫn còn lỗi này** |
| TC-REL-012 | Đạt trên staging (bản B) | Làm theo mục "Thử hai người" hai lần, điện thoại lần lượt là người vào phòng và chủ phòng. Người còn lại là script. Chưa dùng tài khoản thử của production |
| TC-AUTH-016 | Đạt trên điện thoại, còn thiếu máy ảo | Đóng trình duyệt Google hai lần, app ở lại màn Đăng nhập và không báo lỗi. Bước chọn tài khoản lấy từ lần Trí thử ngày 16/12 |
| TC-SEC-012 | **Không đạt** (bản B) | Đọc `/proc/net/tcp` theo mã người dùng của app |

TC-SEC-012, chi tiết:

- App vừa cài, chưa đăng nhập, chưa cho quyền nào, đã nối tới Supabase và một địa chỉ của Google. Nhiều khả năng đây là Firebase, do thư viện thông báo đẩy tự khởi động. Tên máy chủ chưa được xác nhận.
- `PRIVACY_POLICY.md` ghi mã nhận thông báo chỉ dùng cho tài khoản đã cho phép Thông báo. Kết nối này xảy ra với mọi người dùng, nên cần Trí quyết định: tắt tự khởi động Firebase, hoặc ghi thêm vào chính sách.
- Mã nguồn 1.0.1 còn xin mã thông báo của Expo (`exp.host`) cho khách đã cho phép Thông báo. Máy chủ không lưu mã này. Đã sửa trong `expoPushDriver.ts` và `RoomRepositoryProvider.tsx`, có test Jest thất bại trên mã cũ; ở bản B không còn thấy kết nối tới Expo khi khách chơi trọn một ván. APK và AAB 1.0.1 đã giao vẫn như cũ.

Toàn bộ Jest chạy lại sau các sửa đổi, chia bốn phần (`npx jest --silent --maxWorkers=2 --shard=N/4`): 151 bộ và 1.877 test đạt, 1 bộ và 1 test bỏ qua theo thiết kế.

Quan sát, không tính là lỗi: tắt rồi bật lại công tắc Thông báo trong vòng 15 phút thì các thông báo của 15 phút gần nhất được gửi lại.

(Các ca chưa chạy ở lượt này được hoàn tất ngày 26/12, xem bên dưới.)

### Lượt chạy ngày 26/12: các ca còn lại

Kết quả từng ca: `rc-101d-tri-20261226.json`, `rc-101e-staging-20261226.json`, `rc-101f-device-20261226.json`, `rc-101g-tri-20261226.json`. Tổng: 201 ca, 192 đạt, 9 ngoài phạm vi (ca iOS), 0 không đạt.

**Trí xác nhận ngày 26/12:** TC-NOTI-001 tính là đạt theo lượt chạy thật ngày 24/12; TC-UI-013 đạt theo lần Trí duyệt giao diện so với Figma, không kèm bộ ảnh so từng khung. Đây là quyết định của Trí, không phải lượt chạy mới. Lượt gửi lại ngày 26/12 ở bảng dưới vẫn giữ nguyên như đã quan sát.

| Ca | Kết quả | Cách kiểm |
|---|---|---|
| TC-DATA-003 | Đạt trên staging | Nạp, gỡ và nạp lại danh mục, đối chiếu số món và mã băm |
| TC-AUTH-015 | Đạt trên máy ảo | Email đã xác nhận: ở lại biểu mẫu và báo "Email đã tồn tại."; email chưa xác nhận: sang bước nhập mã |
| TC-SEC-012 | Đạt trên bản thử đã sửa | Đọc `/proc/net/tcp` theo mã người dùng của app; xem bảng dưới |
| TC-NOTI-001 | Lượt gửi lại bị chặn; tính đạt theo lượt 24/12 | Expo trả `InvalidCredentials`: không tìm thấy khóa FCM của app |

TC-SEC-012. `mobile/app.config.ts` tắt Firebase tự khởi động và gỡ dịch vụ `TransportBackendDiscovery` mà ML Kit dùng để gửi số liệu sử dụng. Bản thử nối stack QA local, nên "máy chủ thử" ở đây đứng thay cho Supabase.

| Bước | Bản chưa sửa | Chỉ tắt Firebase | Bản đã sửa đủ |
|---|---|---|---|
| Mở lần đầu, 40 giây | Có Google | Không | Không |
| Mở màn quét mã QR, 90 giây | Chưa đo | Có Google | Không |
| Đăng nhập bằng email, 30 giây | Chưa đo | Chưa đo | Không |
| Khách vào phòng, chơi tới bảng xếp hạng, 7 phút | Chưa đo | Không | Không |
| Sau khi cho phép Thông báo | Chưa đo | Chưa đo | Có Google, đúng thiết kế |

Chưa kiểm: đọc một mã QR thật và nhận thông báo đẩy trên bản đã sửa đủ. **APK và AAB 1.0.1 đã giao vẫn còn lỗi này.**

TC-NOTI-001. Đạt ngày 24/12. Ngày 26/12 chính bản thử của ngày 24/12, đăng ký dưới tên `vn.gicungduoc.mobile`, cũng bị từ chối, nên nguyên nhân nhiều khả năng nằm ở khóa trên Expo chứ không ở mã nguồn. Thông báo của bản 1.0.1 trên production **có thể** bị ảnh hưởng; chưa kiểm. Việc cần làm: người quản lý dự án Expo xem khóa FCM V1 của `vn.gicungduoc.mobile`, tải lại nếu thiếu, rồi chạy lại ca. Lần chạy 26/12 tiến trình app vẫn còn sống nên cũng chưa kiểm được phần "app đã đóng".

Toàn bộ Jest chạy lại, chia bốn phần: 151 bộ và 1.878 test đạt, 1 bộ và 1 test bỏ qua theo thiết kế. TypeScript, ESLint, `check:architecture` và `check:expo` đạt.

TC-AUTH-017: bước đóng trình duyệt giữa chừng và chọn nhầm tài khoản Google lúc xóa chỉ được kiểm bằng Jest.
