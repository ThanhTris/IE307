# Báo cáo UI theo luồng sau đợt sửa 09/12

Ảnh chụp ngày 09/12 trên máy ảo `Medium_Phone_API_37.0` qua Expo Go. App nối backend QA local `gcd-test`, đã có
migration `0019`. Màn điện thoại đặt 360dp (1080×2400, mật độ 480); luồng 9b dùng máy tính bảng 800dp (1600×2560,
mật độ 320). Thành viên thứ hai là tài khoản thử `ban.mot@qa.test`, chơi qua REST. Mỗi luồng là một ảnh ghép, đánh
số theo thứ tự bấm. Nút bánh răng xám ở góc trên phải là của Expo Go; bản APK không có.

Ảnh máy ảo không thay cho lần Trí test trên 2 điện thoại thật.

## Lỗi tìm thấy khi chụp và đã sửa

**Khách lưu khẩu vị trong phòng thì lịch sử bị tắt.** Đây là nguyên nhân mục 13 ("lịch sử trống sau khi liên kết
email").

- Màn chọn khẩu vị gán cứng `personal: false` cho khách thay vì đọc từ máy chủ
  (`mobile/src/features/context/services/liveDishSetupGateway.ts`). Khi khách lưu khẩu vị, app ghi `false` lên máy
  chủ và tắt lịch sử.
- Bằng chứng trên DB local: khách "Mai Khach" bị ghi `personal=false, version 2` lúc 20:53:07 UTC, 2 giây sau khi bấm
  "Lưu thay đổi" ở màn khẩu vị.
- Đã sửa: khách cũng đọc lựa chọn từ máy chủ. Thêm test `a guest saving preferences keeps the history setting the
  server has (ADR-034)`; bỏ bản sửa thì test này hỏng.
- Kiểm lại trên AVD cả 2 đường, mỗi đường một khách mới; lưu khẩu vị xong vẫn là `personal=true, version 1`:
  - "Vy Khach" vào phòng người khác. Vy chơi đến khi chốt, liên kết email, Lịch sử có bữa vừa chơi. Xem luồng 7,
    ảnh 1 (trước khi sửa) và ảnh 8 (sau khi sửa).
  - "Tam Khach" tự tạo phòng. Đây là đường làm "Mai Khach" bị tắt.
- Ca API của commit trước chỉ chứng minh máy chủ bật sẵn; nó không đi qua bước khách lưu khẩu vị trong app.

**Hướng dẫn không tự mở cho người mới.** Màn xin quyền xong thì vào thẳng Trang chủ. Đã sửa: hướng dẫn mở một lần
ngay sau màn xin quyền (luồng 1, ảnh 6–11). Cả 4 luồng Maestro đi qua màn xin quyền đều được thêm bước bấm "Bỏ qua"
hướng dẫn. Chưa có test Jest cho bước "xin quyền xong thì mở hướng dẫn": test route hiện thay màn xin quyền bằng
chữ giả. Bước này mới được chứng minh qua ảnh AVD và luồng Maestro (chưa chạy lại Maestro).

## Luồng 1 · Vào app lần đầu (khách)

![Luồng 1](f1-vao-app.jpg)

Kiểm: màn chào, nhập tên, xin quyền (ô lưu lịch sử tích sẵn), hướng dẫn 5 bước có thanh tiến độ, thẻ mẫu để vuốt
ở bước 3 và loại món ở bước 4. Expo Go không hỗ trợ thông báo nên màn xin quyền chỉ có Camera.

## Luồng 2 · Tài khoản

![Luồng 2](f2-tai-khoan.jpg)

Kiểm: đăng xuất bằng sheet; đăng nhập và đăng ký vừa 1 màn với nút quay lại tròn. Lỗi báo ngay dưới ô (ảnh 4, 9,
16). Toast "Đã lưu hồ sơ" không có tiêu đề (ảnh 14, chụp lúc đang mờ dần). Cá nhân có lịch sử bật sẵn cho tài khoản
mới (ảnh 12). Xóa tài khoản nằm cuối Sửa hồ sơ (ảnh 13, 17).

Chưa làm hết: bước xóa thật cần gõ "XÓA" có dấu mà adb không gõ được, nên dừng ở ảnh 17. Bước xóa có trong luồng
Maestro `delete_account.yaml`.

## Luồng 3 · Tạo phòng (khách làm chủ phòng)

![Luồng 3](f3-tao-phong.jpg)

Kiểm: thiết lập phòng, chọn khẩu vị có icon, phòng chờ, mã QR, nút Bắt đầu chỉ bật khi đủ 2 người.

## Luồng 4 · Vòng 1, vòng 2 và kết quả

![Luồng 4](f4-vong-va-ket-qua.jpg)

Kiểm:

- Ảnh món hiện cùng lúc với thẻ (ảnh 1–2). Ảnh tải từ máy local nên chưa thử mạng chậm.
- Vòng 2 có giới hạn "Đã loại 2/5".
- Vòng chờ có đồng hồ đếm ngược.
- Modal món thắng vừa khung, có "Chạm để bỏ qua", không còn chữ "Ảnh: …".
- Bục top 3 có nút "Nguồn ảnh" mở sheet ghi nguồn đầy đủ (ảnh 10). Ô ⓘ giải thích khi đồng điểm.
- Có mục Cùng ăn và các nút Maps, TikTok, YouTube.

## Luồng 5 · Không chốt được món

![Luồng 5](f5-khong-chot.jpg)

Kiểm: thành viên kia chọn "Không ăn" mọi món thì phòng kết thúc ở vòng 1 với màn "Không thể chốt được món ăn".

- Ảnh 1–3: khách chơi.
- Ảnh 4–5: chạy lại bằng tài khoản `chu.phong@qa.test`, vì khách không có hộp thư (`/inbox` chuyển khách sang Cá
  nhân). Hộp thư có dòng "Phòng kết thúc, chưa chốt được món"; chạm vào thì mở lại kết quả.

## Luồng 6 · Thông báo, hộp thư, bạn bè

![Luồng 6](f6-hop-thu-ban-be.jpg)

Kiểm:

- Banner trong app cho 3 sự kiện do người khác gây ra: lời mời kết bạn, đã kết bạn, rủ đi ăn.
- Hộp thư có đủ 5 loại, dòng chưa đọc có nền xanh và chấm xanh.
- Bấm Đồng ý thì dòng mời kết bạn đổi trạng thái.
- Màn Bạn bè không còn dòng "quấy rối".

Tên "Khách" là tài khoản do script thử tạo, không có tên hiển thị.

## Luồng 7 · Khách chơi, liên kết email, xem Lịch sử

![Luồng 7](f7-lich-su-khach.jpg)

- Ảnh 1 (đỏ): bản trước khi sửa. Lịch sử báo "Đang tắt" và không có bữa nào.
- Ảnh 2–9: bản đã sửa, với khách mới.
  - Lịch sử của khách chỉ có 1 dòng và nút Liên kết email.
  - Liên kết bằng mã gửi qua email, rồi đặt mật khẩu.
  - Sau đó Lịch sử có "Cơm lươn xào sả ớt" và mở được chi tiết.

## Luồng 8 · Cá nhân, Trợ giúp, Báo lỗi

![Luồng 8](f8-ca-nhan.jpg)

Kiểm:

- Thẻ hồ sơ ở đầu. Các nhóm Tài khoản / Cài đặt / Hỗ trợ / Thông tin đều có icon. Đăng xuất màu đỏ ở cuối.
- Trợ giúp dạng câu hỏi mở/đóng.
- Form Báo lỗi có 2 loại: Báo lỗi / Báo cáo người dùng.
- Gửi xong có dấu tích, mã báo lỗi bấm để chép, và nút Xong.
- Giao diện chọn bằng sheet.

## Luồng 9 · Chế độ tối, máy tính bảng, chữ 200%

![Luồng 9a](f9a-che-do-toi.jpg)

![Luồng 9b](f9b-may-tinh-bang.jpg)

![Luồng 9c](f9c-chu-lon.jpg)

Kiểm:

- Màn tối đọc rõ trên mọi màn đã chụp.
- Trên máy tính bảng, nội dung nằm trong cột giữa; form đăng nhập là thẻ căn giữa; hộp thư đặt nút bên phải câu.
- Chữ 200%:
  - Nút ở hộp thư xuống dòng.
  - Thanh lọc ở Lịch sử xếp thành cột.
  - Email ở thẻ hồ sơ bị ngắt giữa chữ (xem mục còn thiếu).

## Đối chiếu 14 mục đã đề ra

| Mục | Kết quả trên AVD | Ảnh |
| --- | --- | --- |
| 1. Ảnh thẻ món hiện cùng thẻ | Đạt (mạng local) | L4 ảnh 1–2 |
| 2. Bỏ chữ "Ảnh: …", modal vừa khung | Đạt | L4 ảnh 8–9 |
| 3. Ô giải thích đồng điểm | Đạt | L4 ảnh 9 |
| 4. TikTok mở app | Chưa kiểm: AVD không có TikTok, chỉ thấy mở web | (ảnh cũ `p25`) |
| 5. Thông báo lỗi 3 mức | Đạt | L2 ảnh 4, 9, 14, 16 |
| 6. Đăng nhập/đăng ký gọn, đẹp trên tablet | Đạt | L2 ảnh 3, 8; L9b ảnh 2 |
| 7. Màn Báo lỗi mới | Đạt | L8 ảnh 5–8 |
| 8. Ô có viền không sát chữ | Đạt ở các màn đã chụp | L1 ảnh 12, L8 |
| 9. Cá nhân mới | Đạt | L8 ảnh 1–2, L2 ảnh 12 |
| 10. Hướng dẫn 1 mạch 5 bước | Đạt; nay tự mở cho người mới | L1 ảnh 6–11 |
| 11. Đăng xuất cuối, Xóa tài khoản trong Sửa hồ sơ, Đổi mật khẩu | Đạt | L8 ảnh 2, L2 ảnh 13, 15 |
| 12. Bỏ dòng quấy rối ở Bạn bè | Đạt | L6 ảnh 6, L8 ảnh 6 |
| 13. Lịch sử bật mặc định, cả khách | Lỗi với khách, đã sửa trong đợt này | L7 ảnh 1 và 8 |
| 14. Hộp thư mới | Đạt trên 360dp, tablet, chữ 200% | L6 ảnh 4, L9b ảnh 5, L9c ảnh 4 |

## UI hiện đại: đã áp dụng

- **Điều hướng:** thanh tab dưới 4 mục có icon. Nút quay lại tròn nổi. Sheet có tay kéo cho đăng xuất, giao diện và
  nguồn ảnh.
- **Form:** báo lỗi ngay dưới ô (viền đỏ + icon), không toast. Ô mật khẩu có nút hiện/ẩn. "Ít nhất 8 ký tự" đặt dưới ô.
- **Danh sách cài đặt:** chia nhóm, có icon, mũi tên, icon mở trang ngoài. Dòng nguy hiểm màu đỏ ở cuối.
- **Thông báo:**
  - Toast 1 dòng cho kết quả ngắn.
  - Banner cho sự kiện của người khác.
  - Hộp thư có avatar với huy hiệu loại, chấm chưa đọc, giờ tương đối.
  - Nút trong hộp thư tự xuống dòng theo bề rộng màn.
- **Trạng thái:** màn trống có hình và nút làm tiếp. Màn chờ có đồng hồ vòng. Gửi xong có dấu tích và mã bấm để chép.
  Ô ⓘ giải thích.
- **Tương tác chọn món:** thẻ vuốt có nút thay thế cho người không vuốt được. Hướng dẫn có thanh tiến độ và cho thử
  trên thẻ mẫu.
- **Thích ứng:** chế độ tối, chữ 200%, máy tính bảng (cột giữa, form dạng thẻ).

## Còn thiếu (chưa sửa, chờ Trí chọn)

| # | Vấn đề | Ở đâu | Gợi ý |
| --- | --- | --- | --- |
| 1 | Bấm Back sau khi đăng xuất thì ra màn "Chưa có phiên" kiểu cũ (logo + 3 icon) | L2 ảnh 7 | Đăng xuất thì xóa lịch sử điều hướng, chỉ còn màn chào |
| 2 | Màn "Không thể chốt được món" không có nút đi tiếp, chỉ có dấu × | L5 ảnh 3 | Thêm nút "Tạo phòng mới" và "Về trang chủ" |
| 3 | Nút gạt có núm màu xanh dương, lệch màu thương hiệu (cả sáng lẫn tối) | L8 ảnh 1, L7 ảnh 8 | Đặt `thumbColor` ở 3 chỗ dùng `Switch` |
| 4 | Lời mời kết bạn ở màn Bạn bè 360dp cắt tên ("Vy Hàng X…") vì nút chiếm chỗ | L6 ảnh 6–7 | Dùng cách xếp nút như hộp thư |
| 5 | Chữ 200%: thanh lọc Lịch sử thành cột; "Chưa đọc · 9" xuống 2 dòng trong ô; email ngắt giữa chữ | L9c ảnh 3–5 | Cho thanh lọc cuộn ngang; email 1 dòng có dấu "…" |
| 6 | Ảnh món có dải tối trên/dưới, trong khung tròn trông như bị cắt lệch. Nguồn ảnh ghi "đã thêm viền 4:3", nên dải này có sẵn trong file | L4 ảnh 8–9 | Xuất lại ảnh không viền, hoặc phóng ảnh cho kín khung tròn |
| 7 | Sheet đăng xuất của tài khoản email vẫn ghi "tiếp tục với tài khoản khách" | L2 ảnh 1 | Câu riêng cho tài khoản email |
| 8 | Màn thiết lập phòng ghi "Cần bật Lưu lịch sử…" dù lịch sử đã bật sẵn | L3 ảnh 2 | Đổi thành "Cần ít nhất một bữa đã chốt" |
| 9 | Quên mật khẩu không điền sẵn email vừa gõ ở Đăng nhập | L2 ảnh 4–5 | Chuyển email sang màn quên mật khẩu |
| 10 | Thẻ "Kèo nhanh" của khách chỉ có câu chữ, không bấm được | L1 ảnh 12 | Thêm nút "Đăng nhập" |
| 11 | Ô gõ "XÓA" bắt buộc có dấu | L2 ảnh 17 | Nhận cả "XOA" |

Chỉ thấy trên Expo Go: bánh răng che nút góc trên phải ("Bỏ qua", chuông, "Đánh dấu tất cả đã đọc"). Bản APK không có
nút này.

## Chưa kiểm

- TikTok mở app, thông báo đẩy, camera QR thật: cần điện thoại thật.
- Bản sửa lịch sử của khách mới chạy trên backend local, chưa chạy trên staging. Metro 8082 cho điện thoại đọc thẳng
  thư mục code nên đã có bản sửa; trên máy chỉ cần tải lại app.
  - Khách trên staging đã lưu khẩu vị bằng bản cũ có thể đang bị ghi tắt lịch sử; bản sửa và `0019` không bật lại.
  - Để thử: xóa dữ liệu Expo Go rồi vào khách mới, hoặc bật lại "Lưu lịch sử bữa ăn" trong Cá nhân trước khi chơi.
- APK `d9f4ea97` build trước bản sửa này nên vẫn còn lỗi. Nếu `0019` lên production mà người dùng vẫn cài APK đó,
  khách lưu khẩu vị vẫn bị tắt lịch sử. Cần build APK mới trước khi đưa `0019` lên production.
