# Phát hiện từ đợt kiểm trước store (30/11/2026)

Mức: **C** = Cao (chặn hoặc dễ bị từ chối khi lên store), **V** = Vừa, **T** = Thấp.
Trạng thái: `mở` · `đã sửa <commit>` · `chờ Trí`.

## Mức Cao

| ID | Vùng | Phát hiện | Ảnh | Trạng thái |
| --- | --- | --- | --- | --- |
| C01 | FE | Mở app lúc mất mạng (hoặc phiên cần khôi phục): "Tạo phòng" và "Tham gia phòng" bị khóa. Thông báo chỉ là toast 6 giây, sau đó không còn gì. Mạng có lại vẫn khóa. | E01-15..17, E01-01/02 | đã sửa `f8cb0f7e` (G03, G04) |
| C02 | FE | Tạo khách lỗi mạng/timeout/dữ liệu lỗi rồi chuyển sang Đăng nhập: mọi thao tác tài khoản báo "Chưa thể hoàn tất", kể cả mật khẩu đúng, tới khi tắt app. Sau khi mở lại app thì bình thường (E01-08). | E01-07 | đã sửa `f8cb0f7e` (G08, G09) |
| C03 | FE | Từ chối quyền camera: màn quét QR là ô đen, không giải thích, không có "Mở Cài đặt". | E12-02 | đã sửa `f8cb0f7e` (G07) |
| C04 | FE | Kết quả báo "Cần cấp quyền vị trí" nhưng không có nút cấp quyền (`onRequestLocation` không được gọi). | E12-06 | đã sửa `63ef8d6f` và `918b589f` (H15–H18); lệch Figma 622:8962 |
| C05 | FE | Giá ở kết quả lộ UUID: "670.000 VND / đơn vị chưa rõ · d222a4a2-…". | Phase D | đã sửa `054ccf07` (G06) |
| C06 | FE | 320dp + chữ 200% + tối: tiêu đề "Vòng 1" vỡ thành "Vò/ng/1" đè lên thanh trạng thái. | a11y | đã sửa `2f6bb988` (G12) |
| C07 | FE | Cùng chế độ: dòng lời mời trong hộp thư mất tên người mời, nút "Vào phòng" tràn ra ngoài. | a11y | đã sửa `2f6bb988` (G11) |
| C08 | FE | Bộ lọc lịch sử "Đã chốt" bị cắt còn "Đã" ngay ở cỡ chữ thường. | Phase D | đã sửa `054ccf07` (G05) |
| C09 | FE | Thẻ bình chọn không có nút thay thao tác quẹt (AGENTS và VOTE1-001 yêu cầu). | Phase D | không làm (Trí quyết 30/11) |
| C10 | Data/FE | Thẻ bình chọn không ghi nguồn ảnh và app không có màn ghi công. | Phase D | không làm (Trí quyết 30/11); màn "Nguồn ảnh" AI khác thêm ở `5f7f48bd` đã xóa 03/12 theo Trí |
| C11 | FE | Màn kết quả tạo adapter vị trí không truyền `expo-location`, nên trên máy thật không bao giờ lấy được tọa độ và "Quán ăn gần đây" không chạy. Từ chối quyền thì nút xin quyền, Google Maps, TikTok, YouTube bị khóa. Có từ trước; lộ ra khi chụp nút xin quyền. | H17 | đã sửa `918b589f` |

## Mức Vừa

| ID | Vùng | Phát hiện | Ảnh | Trạng thái |
| --- | --- | --- | --- | --- |
| V01 | FE | Tạo phòng lỗi: chỉ có toast thoáng qua. Theo mã nguồn, `useDishSetupFlow` không tính `reportable` nên lỗi lặp lại cũng không có "Báo lỗi" (khác phòng chờ và vào phòng). | E05-02..04 + mã nguồn | đã sửa (chờ commit & kiểm AVD) |
| V02 | FE | Vuốt trái trong Lịch sử là xóa ngay, không hỏi lại, không hoàn tác. | Phase D | đã sửa `63ef8d6f`: hỏi lại trước khi xóa |
| V03 | FE | Sheet Báo lỗi không né bàn phím: ô ghi chú và nút Gửi bị che. | E11-04 | đã sửa (chờ commit & kiểm AVD) |
| V04 | FE/Pháp lý | Lời khai dữ liệu báo lỗi thiếu platform, os_version, install_id. | E11-02 | đã cập nhật PRIVACY_POLICY & STORE_PRIVACY_ANSWERS (chờ Trí duyệt GM-50) |
| V05 | FE | Một lỗi hiện hai lần (toast và khối giống hệt) ở kết quả, bạn bè, hộp thư, sheet mời, gửi phiếu; NO_ELIGIBLE_FOOD ra hai toast. Trang chủ cũng theo mẫu này từ `f8cb0f7e`: trạng thái lỗi có nút sẽ hiện toast kèm khối trên trang (quy tắc của `StatusNotice`). | E06–E09 | đã sửa (chờ commit & kiểm AVD) |
| V06 | FE | Mất kết nối hiện "Có lỗi xảy ra" thay vì báo lỗi mạng (vào phòng, lịch sử). | E09 | đã sửa (chờ commit & kiểm AVD) |
| V07 | FE | Ngày kiểu Mỹ "11/30/2026, 2:48:59 AM" ở chi tiết lịch sử và toast ngoại tuyến. | E09-03 | đã sửa `054ccf07` |
| V08 | FE | Người bị mời ra còn ở phòng chờ 13–25 giây. | Phase D | đã sửa (`MEMBERSHIP_LEASE_MS` 30s→5s; chờ commit & kiểm AVD) |
| V09 | FE | Force-stop giữa vòng 1 mất các thẻ đã quẹt chưa gửi (0/15). | Phase D | đã sửa (lưu nháp bền vững Vòng 1 qua `DurableOutbox` theo `(identityId, roomId, poolVersion)` và nhảy tới thẻ chưa chọn kế tiếp; chờ kiểm lại trên AVD) |
| V10 | FE | Chữ 200%: tab "Bạn bè" còn "Bạn", mã bạn bè và tên bạn bị cắt. | a11y | đã sửa `2f6bb988` (G10) |
| V11 | FE | Phiên hết hạn rồi đăng nhập lại (có chuyển qua Đăng ký): các màn đăng nhập còn nằm dưới Trang chủ. Nút Back quay lại màn đăng nhập, chữ thanh trạng thái trắng trên nền kem. Có từ trước. | H31–H34 | đã sửa `f4be23cb` |
| V12 | FE | Chữ để bấm mới (U07) ở chế độ tối chỉ đạt tương phản 3,9:1; đổi sang token `link` (7,9:1). | H27 | đã sửa `1a23759d` |
| V13 | Data/FE | Thẻ bình chọn cắt ảnh về 16:10, mất chữ "Minh hoạ do AI làm" in sẵn, nên thẻ không cho biết ảnh do AI tạo (màn kết quả có ghi). Đề xuất: nhãn nhỏ "Ảnh AI" trên thẻ của món dùng ảnh AI. | H12 | chờ Trí |

## Mức Thấp

| ID | Phát hiện |
| --- | --- |
| T01 | Không vào được màn hướng dẫn (bảng "Cá nhân" ở Home không bao giờ mở). Đã thêm dòng "Xem lại hướng dẫn" trong Cài đặt Hồ sơ (chờ commit & kiểm AVD). |
| T02 | Logo "G" ở màn đăng nhập mất nền xanh. Đã bọc nền vòng/viền nổi cho `BrandLogo` (chờ commit & kiểm AVD). |
| T03 | Nhãn trợ năng "Sửa hồ sơ, ›". Đã sửa `0bf2ddb5`. |
| T04 | Dòng phụ hộp thư và lời mời kết bạn cắt mất thời gian. Đã sửa `2f6bb988`. |
| T05 | Nền đỏ vuốt-xóa lòi quanh dòng bạn bè. Đã sửa màu nền `colors.background` và bo/thụt lớp đỏ 1px (chờ commit & kiểm AVD). |
| T06 | Chữ ghi công trên bục Top 3 rối và lệch; ảnh 4:3 để dải trống trong vòng tròn. |
| T07 | Nút "Lưu thay đổi" khi đang tạo phòng mới. |
| T08 | Bắt đầu một mình: toast đỏ (nên là vàng). Đã sửa màu `054ccf07`; đã tắt nút Bắt đầu khi `< 2` thành viên kèm gợi ý (chờ commit & kiểm AVD). |
| T09 | Toast hết hạn ghi "Về trang chủ…" khi đã ở Trang chủ. |
| T10 | Bước xác nhận ghi "đủ người", bản xem trước ghi "đủ 20 người". |
| T11 | Trang chủ không tự cập nhật khi đang mở: bạn mới chưa hiện, thẻ "Đang diễn ra" còn sau khi phòng đã chốt (chuyển tab mới đổi). Đã nối `roomRevision` vào `useRead(loadFriends)` khi focus Trang chủ (chờ commit & kiểm AVD). |
| T12 | Lời mời hết hạn: toast đúng nhưng dòng vẫn còn nút "Vào phòng". Đã đánh dấu xử lý & gỡ dòng khi lời mời hết hạn/không tồn tại (chờ commit & kiểm AVD). |
| T13 | Hộp thoại rời màn bình chọn: "Về trang chủ" tô đỏ như thao tác phá hủy. Đã bỏ `variant="danger"` (chờ commit & kiểm AVD). |
| T14 | Ghi công AI "(chưa khai công cụ)" đọc như ghi chú nội bộ. Đã sửa `8a932d83`; chuyện chữ AI bị cắt trên thẻ chuyển sang V13. |
| T15 | Nhãn nhóm món viết thường; "Các loại bánh mặn" ngắt giữa chữ. Đã sửa `63ef8d6f` (viết hoa khi hiển thị); phần ngắt chữ còn mở. |
| T17 | Từ khi sửa C03, camera không dùng được (không phải bị từ chối) cũng hiện màn "Camera bị từ chối". Đã tách trạng thái `unavailable` vs `denied` (chờ commit & kiểm AVD). |
| T16 | Báo lỗi gửi lên không kèm `http_status`; một số chuỗi kỹ thuật (WANT/OK/NO, ALL_REMOVED) còn trong chuỗi hiển thị của nhánh fixture. Đã giữ `details.httpStatus` và gắn vào `ErrorReport` (chờ commit & kiểm AVD). |
| T18 | Chữ 200%: nút "YouTube" ở kết quả bị cắt còn "YouTu…". Đã xếp dọc nút TikTok/YouTube khi `fontScale >= 1.3` (chờ commit & kiểm AVD). |
| T19 | Chế độ tối: vài chục chỗ khác dùng màu `primary` làm màu chữ (3,9:1 trên nền tối). Có từ trước; phần Dark đang hoãn. |

## Data (trang xem catalogue)

| ID | Phát hiện |
| --- | --- |
| D01 | 11 ảnh còn thiếu trên máy này (release_catalogue_check chỉ fail vì 11 file đó). |
| D02 | 253/253 nhãn nhóm viết thường. Đã sửa `63ef8d6f` (chỉ phần hiển thị, data giữ nguyên). |
| D03 | Ghi công còn sót "Phương Huy ( thảo luận )". |
| D04 | Ảnh AI là 16:9 độn dải mờ, có thêm nhãn AI nhỏ ở dải dưới. |
| D05 | Ảnh "Bún riêu chay" trông không đúng món. |
| D06 | Giá ngoại lệ 670K (Thăn bò nướng); 19 món trùng thời điểm giá nên ẩn giá. |

## Góp ý giao diện (30/11)

| ID | Mức | Phát hiện | Trạng thái |
| --- | --- | --- | --- |
| U01 | Vừa | "Quên mật khẩu?" là nút lớn ở đăng nhập; chuyển thành chữ dưới ô mật khẩu. | đã sửa `40e6394a` |
| U02 | Vừa | "Gửi lại mã", "Gửi lại mã xác minh", chuyển đăng nhập/đăng ký là nút. | đã sửa `40e6394a` |
| U03 | Vừa | Màn đổi mật khẩu có nút "Quên mật khẩu hiện tại?"; đổi thành chữ "Quên mật khẩu?" dưới ô mật khẩu hiện tại. | đã sửa `40e6394a` |
| U04 | Vừa | "Xóa tài khoản" nằm giữa nhóm Tài khoản; đưa xuống cuối màn, sau "Đăng xuất". | đã sửa `0bf2ddb5` |
| U05 | Vừa | Thẻ lịch sử chỉ có biểu tượng; dùng ảnh món thắng từ data. | đã sửa `0bf2ddb5` |
| U06 | Vừa | Giá chưa ở góc ảnh như đã chốt. | đã sửa `a83a8126` |
| U07 | Vừa | Quá nhiều nút trên toàn app: mỗi màn một nút chính, hành động phụ là chữ. | đã sửa `3a14ec39` |

## Backend

| ID | Mức | Phát hiện | Trạng thái |
| --- | --- | --- | --- |
| B01 | Cao | DB dựng mới không tạo được phòng: 0014 tắt `allow_new_sessions`; trước đây script QA tự bật nên lúc kiểm không thấy. | đã sửa `dfa2ab9b` (migration 0016) |
| B02 | Vừa | RPC xóa lịch sử xóa cả dòng lưu, nên với mục **nhóm** thì mọi thành viên mất bữa đó. App hiện tại chỉ tạo mục cá nhân (không màn nào bật đồng ý loại nhóm), nên người dùng app chưa gặp; lúc lập kế hoạch mình đã báo mức Cao là quá mức. | đã sửa `dfa2ab9b` (migration 0015, xóa mềm) |
| B03 | Cao | Chuyển vòng và dọn dữ liệu trên hosted phụ thuộc pg_cron; thiếu extension thì migration chỉ báo NOTICE. Cục bộ job pg_cron chạy đạt; cần kiểm job `ie307-gm48-tick` khi reset hosted. | mở |
| B04 | Vừa | `report_app_error` cho anon gửi; giới hạn theo `installId` do máy tự đặt nên lách được và làm cạn trần chung 500/giờ. | mở |
| B05 | Vừa | Edge Function xóa tài khoản không tự kiểm mật khẩu ở server (token còn hạn tối đa 1 giờ là đủ) và không giới hạn số lần gọi. | mở |
| B06 | Vừa | Xóa mềm: bữa đã xóa (kể cả mục cá nhân, trước đây bị xóa thật) còn trong DB tới hết hạn lưu 30 ngày. Tắt "Lưu lịch sử" vẫn xóa thật. App chỉ tạo mục cá nhân nên đây là tác dụng duy nhất với người dùng thật. Chọn: thêm `0017` xóa thật mục cá nhân, hoặc khai ở GM-50. | đã chốt 30/11: giữ xóa mềm `0015`, đã khai trong `PRIVACY_POLICY.md` & `STORE_PRIVACY_ANSWERS.md` |
| B07 | Thấp | `list_friends` cấp cho anon (bên trong vẫn chặn); còn lối vào cũ `get_history` và hợp đồng v3/B (app không dùng; hợp đồng cũ vẫn xóa cả nhóm). | mở |
| B08 | Thấp | Mọi lệnh `dish_session` khóa chung một dòng: ổn ở quy mô v1, không mở rộng được. | mở |
| B09 | Thấp | Token push bị người đăng ký sau chiếm; phòng 2 người suy được phiếu người kia qua điểm Top 3. | mở |

## Data (rà thêm)

| ID | Mức | Phát hiện | Trạng thái |
| --- | --- | --- | --- |
| D07 | Cao | Chưa có bundle vừa đạt spec vừa triển khai được: 1.4.5 có URL Storage nhưng thiếu 38 ảnh lô 3 và 79 ảnh AI (117 món dùng ảnh minh họa nhóm). Cần tải 234 file lên Storage rồi dựng lại (GM-47/GM-51). | đã chốt 03/12: 506 ảnh commit trong repo, `npm run catalogue:push` tải, kiểm SHA và nạp |
| D08 | Cao | Catalogue không bỏ được `test_demo`: bảng có `CHECK (test_only)`, spec §8 yêu cầu bỏ trước khi phát hành. Cần chọn sửa schema hay sửa spec. | đã sửa (Trí chọn sửa schema 03/12): `0017` bỏ `CHECK (test_only)`, `0018` (PR #209) chỉ nhận release hosted có version; importer GM-51 ghi `test_only=false`, `usageScope=production` |
| D09 | Vừa | 79 ảnh AI chưa khai công cụ và điều khoản (spec §5.3, §5.4); chỉ qua được nhờ ngoại lệ ADR-031. | mở |
| D10 | Vừa | 88% dòng giá không rõ đơn vị; 19 món trùng thời điểm nên bị ẩn giá; app thực có giá cho 118/253 món, checker báo 137. | mở |
| D11 | Thấp | Artwork gửi về app không có thumbnail; server và app không bắt buộc URL ảnh là https; vị Thanh đạm vừa đúng ngưỡng 15. | mở |

## Ghi chú, không phải lỗi

- Mở vòng 2 không sinh thông báo khi người dùng đã rời màn (đúng danh sách sự kiện ADR-026).
- Lời nhắc bật thông báo bị ẩn trong Expo Go; cần dev build hoặc APK để kiểm.
- Places thật cần key tính phí: chưa kiểm.
- Edge Function `delete-account` không chạy trong stack cục bộ; kiểm qua gateway chạy đúng mã nguồn.

## Đã kiểm đạt

Banner: lời mời kết bạn, được chấp nhận, hàng đợi "+2", "9 thông báo chưa đọc", rủ đi ăn, đã chốt, chưa chốt, dự phòng đọc 30 giây khi tắt Realtime (hiện sau khoảng 20 giây).
Lỗi vào bằng khách: 503, 429, 401, dữ liệu lỗi, mất kết nối, treo; "Báo lỗi" hiện đúng.
Đăng nhập khi phiên bình thường: sai mật khẩu, chưa xác minh, mã sai, 429, mất mạng. Phiên bị thu hồi khi mở tab: về đăng nhập kèm toast đúng.

## Đã push lên main

| Commit | Nội dung |
| --- | --- |
| `054ccf07` | Giá ở kết quả, ngày vi-VN, bộ lọc lịch sử, màu cảnh báo, mã lỗi MEMBERS_NOT_READY/REMOVE_LIMIT |
| `f8cb0f7e` | Mở app mất mạng, đăng nhập sau khi tạo khách lỗi, từ chối camera |
| `2f6bb988` | Bố cục 320dp + chữ 200% |
| `f3598df1`, `820fff7c` | Tuân thủ Google Play: tắt push từ xa mặc định, chặn quyền thừa, `allowBackup=false`, link báo cáo người dùng |
| `15ff7b2f` | Test chờ kết quả không còn dùng thời gian ngủ cố định |

## Giới hạn của bản sửa bố cục

C06, C07, V10 được chụp lại với cỡ chữ hệ thống 200%, rộng 320dp, cỡ chữ trong app "Vừa". Chưa kiểm tổ hợp với cỡ chữ
trong app "Lớn" (1,15); ngưỡng bố cục chữ lớn chỉ đọc cỡ chữ hệ thống.
