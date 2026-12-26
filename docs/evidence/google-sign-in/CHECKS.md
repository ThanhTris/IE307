# Đăng nhập Google — kiểm tra (`CHECKS.md`)

Chưa có mã task GM; khi Trí gán mã, chuyển thư mục này thành `docs/evidence/roadmap-v2/GM-XX/`. Quyết định: [ADR-036](../../architecture/decisions/ADR-036-google-sign-in.md). Ngày ghi: 2026-12-16, nhánh `feature/google-sign-in`.

## Đã chạy

| Hạng mục | Kết quả | Cách chạy |
|---|---|---|
| Cấu hình staging và production (kiểm từ ngoài, chỉ đọc, 16/12) | Đạt: cả hai bật Google, Google chấp nhận callback, `gi-cung-duoc://auth-callback` được phép, địa chỉ lạ bị từ chối; `exp://localhost:8083/--/auth-callback` chỉ được phép ở staging | Gọi `authorize` và `verify` (mã sai) rồi đọc địa chỉ chuyển hướng |
| Kiểu TypeScript | Đạt | `npx tsc --noEmit -p .` trong `mobile/` |
| Lint, ranh giới kiến trúc | Đạt | `npm run -s lint`, `npm run -s check:architecture` |
| Jest toàn bộ | Đạt: 141 bộ, 1805 test, 1 bỏ qua theo thiết kế | `npx jest --silent --maxWorkers=3` |
| Tài liệu, test case | Đạt: 192 case, 70 yêu cầu | `py scripts/validate_repository.py`, `py scripts/test_cases.py --check` |
| Đăng nhập Google trên Expo Go + staging | Đạt (Trí tự thử, tui kiểm phiên mới ở staging) | Expo Go trên OPPO CPH2797, địa chỉ quay về `exp://localhost:8083/--/auth-callback` |
| Gộp tài khoản theo email, giữ tên đã đặt | Đạt trên máy thật (tài khoản email có sẵn gộp với Google, tên "Tri Test" giữ nguyên) | Như trên |
| Xóa tài khoản của người chỉ có Google trên Expo Go + staging | Đạt, đúng trường hợp chọn đúng tài khoản: tài khoản chỉ-Google biến mất (số người dùng staging 123 → 122, tài khoản chỉ-Google 1 → 0), app về màn chào. Trong lúc chờ, trang Chọn tài khoản của Google quay vòng vài giây trước khi app quay về | Trí thao tác trên OPPO CPH2797; tui kiểm số liệu staging bằng truy vấn |
| Giao diện 3 cỡ chữ, 3 màn (Đăng nhập, Đăng ký, khách) | Đã chụp, Trí xem và chấp nhận | `font_scale` 0,9 / 1,0 / 1,3 trên máy |
| Đóng trình duyệt Google giữa chừng khi đăng nhập (24/12) | Đạt: hai lần đều về màn Đăng nhập, không báo lỗi; màn Đăng ký không có nút Google | Bản thử `vn.gicungduoc.mobile.qa` dựng từ mã nguồn 1.0.1, nối staging, OPPO CPH2797 |

## Các mục từng để mở (cập nhật 26/12)

| Hạng mục | Lý do |
|---|---|
| Đăng nhập Google trên **APK thật** (`gi-cung-duoc://auth-callback`) | Đã chạy lúc bàn giao 17/12 trên bản 1.0.1 nối production, xem `docs/release/handoff/BUILD_MANIFEST.json` |
| Xóa tài khoản chỉ-Google trên **APK thật** | Đạt: Trí tự chạy trên bản 1.0.1 và xác nhận ngày 26/12 (`rc-101d-tri-20261226.json`); Claude không quan sát |
| Đóng trình duyệt giữa chừng, chọn nhầm tài khoản Google **lúc xác nhận xóa** (và có tạo người dùng trống ở máy chủ không) | Chưa thử trên máy; chỉ có test Jest |
| Đăng xuất rồi đăng nhập lại bằng Google; email cũ vẫn đăng nhập được trên bản APK | Chưa chạy |
| Đăng nhập Google thật trên **production** (kiểm Client secret) | Đã chạy lúc bàn giao 17/12 trên bản 1.0.1 |
| TalkBack với nút Google | Chưa chạy |

## Cấu hình ngoài mã nguồn

- Google Cloud: màn hình đồng ý OAuth ở chế độ In production, client loại Web, phạm vi `openid email profile`.
- Supabase staging (`cijknqhnmzdsturkzyiz`): provider Google bật; Redirect URLs có `gi-cung-duoc://auth-callback` và `exp://localhost:8083/--/auth-callback`. Địa chỉ `exp://` chỉ để thử Expo Go; nên gỡ khi không thử nữa (rủi ro thấp vì PKCE).
- Client ID và Client secret chỉ nằm trong Supabase Dashboard, không có trong repo hay app.
- Supabase production (`ijkuoizconywuddokdhh`): Trí bật Google; Redirect URLs có `gi-cung-duoc://auth-callback`, không có địa chỉ `exp://`.
