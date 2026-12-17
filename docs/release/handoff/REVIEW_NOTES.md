# Ghi chú cho người review

App giúp một nhóm chọn món. Dùng được ngay với tư cách khách; tài khoản chỉ cần cho bạn bè, rủ ăn và một số mục trong trang cá nhân.

## Tài khoản thử (backend production)

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Người chơi 1 | `<trong gói nộp>` | `<trong gói nộp>` |
| Người chơi 2 | `<trong gói nộp>` | `<trong gói nộp>` |

Ngoài email và mật khẩu, app có nút **Đăng nhập với Google**. Người review dùng tài khoản thử ở trên là đủ.

## Cần hai người cho một ván

Một ván chỉ bắt đầu khi phòng có **ít nhất 2 người**. Với một máy, người review vẫn xem được: chế độ khách, tạo phòng, chọn món, mã mời, bạn bè, hộp thư, lịch sử, cài đặt và xóa tài khoản. Phần bình chọn và kết quả có trong video demo `demo-hai-nguoi.mp4` của gói nộp (khoảng 2 phút, người chơi thứ hai là máy tự động).

## Thử một máy (chế độ khách)

1. Mở app → **Tham gia với tư cách khách** → nhập tên.
2. Màn xin quyền: chọn **Cho phép** hoặc **Để sau**; app vẫn chạy khi từ chối.
3. **Tạo phòng** → chọn số món → xem phòng chờ và mã mời.

## Thử hai người

1. Máy A đăng nhập người chơi 1, **Tạo phòng**, đọc mã phòng.
2. Máy B đăng nhập người chơi 2 (hoặc vào bằng khách), **Tham gia phòng**, nhập mã.
3. Máy B chọn khẩu vị; máy A bắt đầu khi mọi người sẵn sàng.
4. Cả hai chọn **Muốn ăn / Ăn được / Không ăn** cho từng món. Kết quả hiện trên cả hai máy.

Thông báo đẩy (từ 1.0.1): máy đăng nhập bằng tài khoản và đã cho phép Thông báo nhận lời rủ ăn và kết quả phòng cả khi app đã đóng. Khách không nhận. Tối ưu pin của máy có thể làm thông báo đến chậm.

## Giới hạn khi thử nhiều khách

Máy chủ cho tối đa 30 lượt vào bằng khách mỗi giờ từ một địa chỉ mạng. Nếu app báo không vào được sau nhiều lần thử liên tiếp, đợi ít phút hoặc đăng nhập bằng tài khoản thử ở trên.

## Xóa tài khoản

Trong app: **Cá nhân** → chạm thẻ tên (Sửa hồ sơ) → **Xóa tài khoản** ở cuối trang. Với khách: **Cá nhân → Xóa dữ liệu khách**. Trên web: `https://thanhtris.github.io/IE307/delete-account/`.
