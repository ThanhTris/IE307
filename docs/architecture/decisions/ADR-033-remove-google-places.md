# ADR-033 — Bỏ Google Places, bản đồ nhúng và quyền vị trí

- Trạng thái: Accepted — chủ dự án Trí (ThanhTris) chỉ đạo ngày 2026-12-08.
- Thay thế: phần Places + Google Map trong màn kết quả của ADR-019 và quyền Vị trí của ADR-026. Phần còn lại của hai ADR giữ nguyên.

## Bối cảnh

Màn kết quả từng dùng Google Places API để liệt kê quán gần người dùng và Maps Embed để vẽ bản đồ. Muốn lấy key, Google Cloud yêu cầu tài khoản thanh toán; với tài khoản của nhóm (kiểm ngày 2026-12-08) Google đòi **trả trước 800.000₫** trước khi bật. Hạn mức miễn phí hằng tháng không bỏ được khoản này. Nhóm không trả khoản phí đó.

## Quyết định

1. Gỡ khỏi app: gọi Places API, danh sách quán gần đây, bản đồ nhúng, đọc vị trí, quyền vị trí, và hai thư viện `expo-location`, `react-native-webview`.
2. Giữ ở màn kết quả: nút **Mở Google Maps** (tìm "quán <tên món>"), TikTok và YouTube. Đây là liên kết thường, không cần key, không tốn phí.
3. App Android chặn hẳn `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`.
4. Màn xin quyền lần đầu chỉ còn Thông báo và Camera.

## Hệ quả

- App không còn tự thu thập hay gửi vị trí. Google Maps có thể tự dùng vị trí theo quyền người dùng đã cấp cho Google Maps.
- Người dùng xem quán trong Google Maps, không xem ngay trong app.
- Chính sách quyền riêng tư và nội dung Data safety bỏ mục vị trí.
- Phần UI Places/bản đồ của GM-30 và AC Places trong GM-54, GM-59 không còn áp dụng. Evidence cũ giữ nguyên làm lịch sử.
- Ca test Places bị bỏ khỏi bộ test case cùng kết quả CI cũ của chúng; ca mới TC-RES-016.
- Dữ liệu và backend không đổi, không cần migration.

## Thêm lại sau này

Cần quyết định mới của chủ dự án, key Google đã bật thanh toán, và khôi phục mã từ lịch sử git (bản cuối còn Places là commit trước thay đổi này).
