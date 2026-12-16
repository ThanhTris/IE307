# Đăng nhập Google — kiểm tra (`CHECKS.md`)

Chưa có mã task GM; khi Trí gán mã, chuyển thư mục này thành `docs/evidence/roadmap-v2/GM-XX/`. Quyết định: [ADR-036](../../architecture/decisions/ADR-036-google-sign-in.md). Ngày ghi: 2026-12-16, nhánh `feature/google-sign-in`.

## Đã chạy

| Hạng mục | Kết quả | Cách chạy |
|---|---|---|
| Kiểu TypeScript | Đạt | `npx tsc --noEmit -p .` trong `mobile/` |
| Lint, ranh giới kiến trúc | Đạt | `npm run -s lint`, `npm run -s check:architecture` |
| Jest toàn bộ | Đạt: 141 bộ, 1805 test, 1 bỏ qua theo thiết kế | `npx jest --silent --maxWorkers=3` |
| Tài liệu, test case | Đạt: 192 case, 70 yêu cầu | `py scripts/validate_repository.py`, `py scripts/test_cases.py --check` |
| Đăng nhập Google trên Expo Go + staging | Đạt (Trí tự thử, tui kiểm phiên mới ở staging) | Expo Go trên OPPO CPH2797, địa chỉ quay về `exp://localhost:8083/--/auth-callback` |
| Gộp tài khoản theo email, giữ tên đã đặt | Đạt trên máy thật (tài khoản email có sẵn gộp với Google, tên "Tri Test" giữ nguyên) | Như trên |
| Giao diện 3 cỡ chữ, 3 màn (Đăng nhập, Đăng ký, khách) | Đã chụp, Trí xem và chấp nhận | `font_scale` 0,9 / 1,0 / 1,3 trên máy |

## Chưa chạy (Not run)

| Hạng mục | Lý do |
|---|---|
| Đăng nhập Google trên **APK thật** (`gi-cung-duoc://auth-callback`) | Cần bản build native; đang build cục bộ, chưa cài thử |
| Xóa tài khoản của người **chỉ có Google** trên máy thật | Cần một tài khoản Google chưa từng có email/mật khẩu; chỉ có test tự động |
| Chọn nhầm tài khoản Google lúc xác nhận xóa | Như trên; kiểm xem có tạo người dùng trống ở máy chủ |
| Đăng xuất rồi đăng nhập lại bằng Google; email cũ vẫn đăng nhập được trên bản APK | Chưa chạy |
| Google trên **production** | Chưa bật; chỉ làm khi Trí đồng ý |
| TalkBack với nút Google | Chưa chạy |

## Cấu hình ngoài mã nguồn

- Google Cloud: màn hình đồng ý OAuth ở chế độ In production, client loại Web, phạm vi `openid email profile`.
- Supabase staging (`cijknqhnmzdsturkzyiz`): provider Google bật; Redirect URLs có `gi-cung-duoc://auth-callback` và `exp://localhost:8083/--/auth-callback`. **Gỡ địa chỉ `exp://` trước khi phát hành.**
- Client ID và Client secret chỉ nằm trong Supabase Dashboard, không có trong repo hay app.
