# Nội dung trang cửa hàng Google Play

Trường nào trong ngoặc kép hoặc khối mã thì dán nguyên văn. Play Console đổi nhãn theo thời gian, nên đối chiếu giao diện hiện hành.

## Thông tin chung

| Trường | Giá trị |
| --- | --- |
| Tên ứng dụng | Gì Cũng Được |
| Package | `vn.gicungduoc.mobile` |
| Ngôn ngữ mặc định | Tiếng Việt (vi-VN) |
| Loại | App (không phải game), miễn phí |
| Danh mục | Food & Drink (Ẩm thực & đồ uống) |
| Email liên hệ | uit.gicungduoc@gmail.com |
| Website hỗ trợ | https://thanhtris.github.io/IE307/support/ |
| Chính sách quyền riêng tư | https://thanhtris.github.io/IE307/privacy/ |
| Yêu cầu xóa tài khoản | https://thanhtris.github.io/IE307/delete-account/ |

## Mô tả ngắn (tối đa 80 ký tự)

```text
Cả nhóm ăn gì? Tạo phòng, cùng bình chọn và chốt món trong vài phút.
```

## Mô tả đầy đủ (tối đa 4000 ký tự)

```text
Hết cảnh "ăn gì cũng được" rồi không ai chọn. Gì Cũng Được giúp cả nhóm chốt món, ai cũng có tiếng nói.

CÁCH DÙNG
1. Tạo phòng, mời bạn bè bằng mã phòng hoặc mã QR (từ 2 đến 20 người).
2. Mỗi người chọn khẩu vị của mình.
3. Vòng 1: với từng món, chọn Muốn ăn, Ăn được hoặc Không ăn.
4. Vòng 2 (khi cần): loại thêm món bạn không muốn.
5. App chốt món và xếp Top 3. Mở Google Maps, TikTok hoặc YouTube để tìm chỗ ăn và xem review.

ĐIỂM NỔI BẬT
• Món có người chọn "Không ăn" không thể thắng.
• Phiếu của mỗi người được giữ kín.
• Hơn 250 món, có ảnh và mô tả.
• Dùng ngay với tư cách khách, hoặc tạo tài khoản để thêm bạn bè, rủ ăn và xem lịch sử.
• Giao diện sáng và tối.
• Không quảng cáo, không mua hàng trong app, không xin quyền vị trí.

Cần có mạng để tạo phòng và bình chọn.
```

## Hình ảnh

| Mục | File | Yêu cầu của Play |
| --- | --- | --- |
| Icon | `assets/play-icon-512.png` | PNG 512×512 |
| Feature graphic | `assets/play-feature-1024x500.png` | 1024×500, không trong suốt |
| Ảnh điện thoại | `assets/phone-*.png` (6 ảnh, 1080×2160) | 2–8 ảnh, cạnh dài không quá 2 lần cạnh ngắn |

Ảnh chụp trên OPPO CPH2797 từ bản `preview` của 1.0.0 (backend staging), đã cắt thanh trạng thái. Giao diện các màn trong ảnh không đổi đáng kể ở 1.0.1. Tên người chơi trong ảnh là tên thử.

## Data safety

Căn cứ: [STORE_PRIVACY_ANSWERS](../../legal/STORE_PRIVACY_ANSWERS.md), mã nguồn và một sự kiện Sentry thật ngày 13/12/2026.

- Dữ liệu được mã hóa khi truyền: **Có**.
- Người dùng yêu cầu xóa được: **Có** (trong app và URL xóa tài khoản).
- Chia sẻ cho bên thứ ba: **Không**. Supabase, Sentry, Expo và Google (Firebase Cloud Messaging) xử lý dữ liệu thay nhóm. Google còn xác thực người chọn Đăng nhập với Google.
- Bán dữ liệu, quảng cáo: **Không**.

| Loại dữ liệu trên form | Thu thập | Bắt buộc | Mục đích |
| --- | --- | --- | --- |
| Personal info → Name | Có | Bắt buộc (tên hiển thị; hoặc tên từ tài khoản Google) | Chức năng app, quản lý tài khoản |
| Personal info → Email address | Có | Tùy chọn (khách không cần) | Quản lý tài khoản |
| Personal info → User IDs | Có | Bắt buộc | Chức năng app, quản lý tài khoản |
| Location → Approximate location | Có | Bắt buộc | Chẩn đoán: Sentry suy ra thành phố từ địa chỉ IP của báo cáo lỗi. App không xin quyền vị trí |
| App activity → Other user-generated content | Có | Bắt buộc | Khẩu vị, phiếu, lịch sử: chức năng app và cá nhân hóa |
| App info and performance → Crash logs, Diagnostics | Có | Bắt buộc | Chẩn đoán lỗi (Sentry và Báo lỗi trong app) |
| Device or other IDs | Có | Bắt buộc | Mã cài đặt ngẫu nhiên để chẩn đoán lỗi và chống spam báo lỗi (bắt buộc). Expo push token và mã thiết bị để gửi thông báo, mục đích chức năng app (chỉ khi đăng nhập và cho phép Thông báo) |

Các loại còn lại (tài chính, sức khỏe, tin nhắn, ảnh/video, âm thanh, tệp, lịch, danh bạ, lịch sử duyệt web): **Không**. Camera chỉ đọc mã QR ngay trên máy, không tải ảnh lên.

## Phân loại nội dung và đối tượng

| Câu hỏi | Trả lời |
| --- | --- |
| Danh mục questionnaire IARC | App tiện ích / khác (không phải game, không phải mạng xã hội) |
| Bạo lực, tình dục, ngôn từ thô tục, chất cấm, cờ bạc | Không |
| Người dùng tương tác với nhau | Có: phòng nhóm, bạn bè, lời mời. Không có chat tự do |
| Người dùng chia sẻ vị trí | Không |
| Mua hàng số | Không |
| Có quảng cáo | Không |
| Đối tượng mục tiêu | 18 tuổi trở lên; app không thiết kế cho trẻ em |
| App tin tức, sức khỏe, tài chính, chính phủ | Không |

Mức xếp hạng tuổi do Play tạo ra sau khi trả lời questionnaire, không tự điền.
