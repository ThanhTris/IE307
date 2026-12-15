# Toast, thông báo và trạng thái trong trang

Chốt với chủ dự án ngày 2026-11-12. Áp dụng cho mọi màn của app mobile.

## Ba loại phản hồi

| Loại | Khi nào dùng | Hiển thị | Ví dụ |
|---|---|---|---|
| **Toast** | Kết quả của chính thao tác người dùng vừa làm: lỗi API/BE, hoặc tạo/thêm/sửa/xóa thành công; cảnh báo ngoại tuyến hay dữ liệu cũ | Nổi dưới thanh tiêu đề (không đẩy nội dung), tự tắt; chạm, vuốt lên hoặc bấm × để tắt | "Đã gửi lời mời kết bạn", "Chưa gửi được phiếu", "Đang ngoại tuyến" |
| **Thông báo** | Sự kiện do **người khác** gây ra | Hộp thư + push; nếu app đang mở thì hiện thêm banner thông báo (nền trắng, icon chuông, 5 giây), chạm để mở nơi liên quan | Lời mời kết bạn, được chấp nhận kết bạn, mời vào phòng, phòng bắt đầu, có kết quả, phòng bị hủy |
| **Trạng thái trong trang** | Tình trạng của màn hình, không phải kết quả một thao tác | Chữ căn giữa trên trang (không khung, không toast), skeleton khi đang tải, nút hành động nếu cần | "Phòng đã kết thúc", "Chưa có bữa ăn đã lưu", "Cần cấp quyền vị trí" |

**Trang chủ khi không gọi được máy chủ (Trí chốt lại ngày 2026-12-15):** mất kết nối, phiên chưa được máy chủ xác nhận, hoặc không kiểm tra được phòng đã lưu thì chỉ hiện toast đỏ kèm nút thử lại, không đặt khối chữ trên trang. Tạo phòng và Tham gia phòng vẫn bấm được; bấm thì app gọi lại và báo toast nếu vẫn lỗi. Các trạng thái cần người dùng đặt lại phiên (hết hạn, không đọc được phiên đã lưu) vẫn nằm trên trang.

## Màu toast

| Tone | Màu | Dùng cho |
|---|---|---|
| `error` | Đỏ `#DC2626` | Máy chủ từ chối, lỗi mạng, không lưu/gửi được |
| `success` | Xanh lá `#16A34A` | Tạo, thêm, sửa, xóa thành công |
| `warning` | Vàng `#D97706` | Ngoại tuyến, dữ liệu có thể đã cũ, thao tác bị chặn cần bước khác (form chưa hợp lệ, phòng vừa thay đổi) |
| `info` | Xanh dương `#2563EB` | Báo vì sao bị chuyển màn (phòng bị hủy, hết hạn) và thông tin không chặn thao tác; không dùng cho kết quả thao tác thành công |

Nền toast tô theo tone ở cả chế độ sáng và tối. Chữ trên trang của `StatusNotice` tone `info` vẫn dùng màu xanh lá của app.

## Bố cục toast (Trí duyệt ngày 2026-11-26, GM-65)

- Hàng đầu: icon, tiêu đề, nút × cùng canh trên.
- Mô tả nằm dưới tiêu đề, thẳng lề trái với tiêu đề; chữ xám trung tính.
- Nút hành động (ví dụ "Báo lỗi") nằm riêng một hàng dưới mô tả, dạng viền.
- Toast chỉ có tiêu đề giữ một hàng.
- Hiện đủ tiêu đề và mô tả, **không giới hạn số dòng, không cắt "…"**; vì vậy viết nội dung ngắn gọn.
- Vị trí: `insets.top + TOAST_HEADER_CLEARANCE` (64dp), chừa thanh tiêu đề và nút Quay lại.
- Thời lượng: có nút hành động 6 giây; lỗi, cảnh báo, thông tin có mô tả 4,5 giây; còn lại 3 giây; lý do ở màn đích (`FailureNotice`) 8 giây.

Mọi chỗ gọi toast phải truyền `tone` tường minh. `toneFromText` chỉ còn là đường dự phòng. Toast không còn tone `notification`: sự kiện do người khác gây ra dùng banner riêng (mục dưới).

## Banner thông báo (ADR-026)

`NotificationBanner` (`shared/ui/feedback/NotificationBanner.tsx`) là thẻ trắng có icon chuông, trượt từ trên xuống khi app đang mở. Chạm để mở nơi liên quan, vuốt lên hoặc 5 giây để ẩn; nhiều thông báo xếp hàng, cùng `key` không hiện hai lần. Không hiện khi người dùng đang ở màn Hộp thư (danh sách tự cập nhật) hoặc đang ở đúng phòng của kết quả.

| Sự kiện | Người nhận | Banner |
|---|---|---|
| Có người gửi lời mời kết bạn | Người được mời | "Lời mời kết bạn · A muốn kết bạn với bạn" → Hộp thư |
| Lời mời kết bạn được chấp nhận | Người đã gửi lời mời | "Kết bạn thành công · B đã chấp nhận lời mời kết bạn của bạn" → Bạn bè |
| Được rủ ăn | Người được rủ | "Rủ đi ăn · A rủ bạn đi ăn" → Hộp thư |
| Phòng đã chốt món | Mọi thành viên | "Đã chốt món · Nhóm chọn: <món>" → kết quả |
| Phòng kết thúc mà chưa có món chung | Mọi thành viên | "Chưa chốt được món · Phòng kết thúc mà chưa có món chung" → kết quả |

Khi app mở, server đẩy thông báo mới qua Supabase Realtime (dưới 1 giây), app không hỏi theo chu kỳ; chỉ khi mất kết nối mới đọc mỗi 30 giây; mở app thì thông báo chưa đọc gộp thành một banner "Bạn có N thông báo chưa đọc". Khi app tắt hoặc chạy nền chỉ push thật mới báo (cần bản dev build và FCM, không chạy trên Expo Go).

## Cách code

- `ToastNotice` / `useToast().show(...)`: toast. Truyền `tone`.
- `StatusNotice`: `tone="error"` thành toast đỏ (nút thử lại vẫn ở trên trang); mọi tone khác là chữ trên trang.
- `RequestBanner`: `offline`/`stale` thành toast vàng, `error` thành toast đỏ, `info` là chữ trên trang.
- `InboxBadgeProvider`: nghe Realtime (`inboxRealtime.ts`), có dòng mới thì đọc hộp thư, thông báo mới hiện `NotificationBanner` (qua `useNotifications().notify`), chạm mở Hộp thư, Bạn bè hoặc kết quả.

## Rà soát ngày 2026-11-12

| Màn / thành phần | Trước | Sau |
|---|---|---|
| `StatusNotice` (toàn app) | Mọi trạng thái đều thành toast, kể cả "Phòng đã bị hủy", "Đang khôi phục phiên…" | Chỉ lỗi API là toast; còn lại là chữ trên trang |
| `InboxBadgeProvider` | Thông báo mới hiện toast xanh dương / xanh lá như kết quả thao tác | Banner thông báo riêng (chuông), chạm mở Hộp thư / Bạn bè |
| Thiết lập phòng, Khẩu vị | Tone đoán theo chữ; có toast "Đã tải lại trạng thái" và "Không đủ món" trùng với hộp thoại | Tone tường minh (`setupNoticeTone`); bỏ hai toast thừa |
| Phòng chờ | Tone đoán theo chữ; toast "Phòng chuyển sang vòng 1" | Tạo/sửa/xóa xanh lá, lỗi đỏ (`lobbyNoticeTone`); bỏ toast chuyển vòng; "Chưa thể bắt đầu" thành đỏ |
| Bạn bè | Một toast không tone cho cả thành công và lỗi | "Đã …" xanh lá, còn lại đỏ; lỗi tải lời mời thành đỏ |
| Hộp thư | Tone đoán theo chữ | Lỗi thao tác luôn đỏ |
| Cài đặt thông báo | Tiêu đề chung "Trạng thái thông báo" | Bật/tắt thành công xanh lá, bị từ chối quyền vàng, lỗi đỏ |
| Lịch sử | Tiêu đề chung "Kết quả máy chủ" | "Đã xóa" xanh lá / "Chưa xóa được" đỏ |
| Quán ăn gần đây | Mọi trạng thái là toast | Lỗi tải đỏ, ngoại tuyến vàng, còn lại (cần quyền, chưa tìm thấy) là chữ trên trang |
| Mã QR phòng | Toast "Đã sao chép" trùng với nút đổi chữ | Bỏ toast, nút đổi thành "Đã sao chép" |
| Trang chủ, Tiếp tục phiên | Lỗi kiểm tra phòng/phiên là toast vàng | Lỗi là toast đỏ; phòng không còn dùng được là chữ trên trang |

Còn lại cố ý giữ: cảnh báo vàng trong hộp sửa bữa ăn ở phòng chờ khi giờ hẹn không hợp lệ (form nằm trong sheet, không có chỗ hiện chữ). Các bố cục QA cũ của vòng 1/vòng 2 dùng `StatusNotice` nên tự theo quy tắc mới.
