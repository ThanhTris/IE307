# ADR-036 — Đăng nhập bằng Google qua trình duyệt hệ thống

- Trạng thái: Accepted — chủ dự án Trí (ThanhTris) chỉ đạo ngày 2026-12-15 (thêm đăng nhập Google, bỏ Facebook).
- Thay thế: dòng "Google Sign-In" trong phần hoãn của [RELEASE_V1_SCOPE](../../project/RELEASE_V1_SCOPE.md). Phần còn lại giữ nguyên.

## Bối cảnh

App chỉ có đăng nhập email và khách. Người dùng muốn vào nhanh bằng tài khoản Google, không phải nhận mã email.

## Quyết định

1. Thêm nút "Đăng nhập với Google" ở màn **Đăng nhập** (không có ở Đăng ký). Facebook không làm.
2. Dùng **Supabase OAuth qua trình duyệt hệ thống với PKCE**, không dùng SDK Google gốc. SDK gốc cần khai SHA-1 cho từng bản
   build (debug, EAS, Play App Signing) và lỗi sai SHA-1 khó đoán; luồng trình duyệt chỉ cần một client Web và một địa chỉ quay về.
3. Luồng: app tạo `code_verifier` (32 byte ngẫu nhiên, `expo-crypto`) và `code_challenge` S256, mở
   `/auth/v1/authorize?provider=google&redirect_to=…` bằng `expo-web-browser`; Google đăng nhập, Supabase quay về app kèm `code`,
   app đổi mã bằng `POST /auth/v1/token?grant_type=pkce`. Phiên đi qua `SessionManager` như đăng nhập email.
4. **Địa chỉ quay về** theo nơi chạy: bản cài đặt dùng `gi-cung-duoc://auth-callback`; Expo Go (chỉ khi `__DEV__`) dùng
   `exp://localhost:<cổng>/--/auth-callback`. Cả hai nằm trong danh sách Redirect URLs của Supabase; địa chỉ `exp://` chỉ để thử
   và phải gỡ khỏi danh sách production.
5. Người dùng Google không có `display_name` trong metadata: app lấy `full_name`, rồi `name`, rồi phần đầu email (cắt 24 ký tự,
   bỏ ký tự điều khiển), lưu bằng `PUT /user`. **Tài khoản đã có tên giữ nguyên tên.**
6. Email Google trùng tài khoản email đã xác nhận: Supabase tự gộp danh tính, người dùng vào đúng tài khoản cũ.
7. Phiên khách hiện tại bị thay bằng phiên Google, giống đăng nhập email. Đóng trình duyệt hoặc từ chối quyền là "đã hủy", không báo lỗi.
8. Quyền xin: chỉ `openid email profile`. Màn hình đồng ý OAuth ở chế độ In production, không cần Google xét duyệt.

## Cách làm

- `mobile/src/data/auth/googleCallback.ts` (đọc địa chỉ quay về, tên hiển thị), `googleBrowser.ts` (mở trình duyệt, PKCE),
  `transport.ts` (`googleAuthorizeUrl`, `signInWithGoogleCode`), `account.ts` (`signInWithGoogle`), route `auth-callback`.
- Gói mới: `expo-crypto`, `expo-web-browser` (cần bản build native mới).
- Không có migration. Không đưa secret vào repo hay app: Client ID và Client secret chỉ nằm trong Supabase Dashboard.
- Staging đã bật provider; **production chỉ bật khi Trí đồng ý**.

## Hệ quả

- Khai báo Data safety và chính sách quyền riêng tư: thu thập email và tên từ Google khi người dùng chọn đăng nhập Google.
- **Còn hở:** màn Xóa tài khoản hiện đòi mật khẩu với mọi tài khoản không phải khách, mà người chỉ đăng nhập bằng Google không có mật khẩu. Google Play yêu cầu xóa được trong app, nên phải xử lý (ví dụ xác nhận bằng cách đăng nhập lại Google) trước khi nộp bản có nút Google. Chưa làm trong ADR này.
- Bản APK thật với `gi-cung-duoc://` cần kiểm trên máy trước khi nộp.
