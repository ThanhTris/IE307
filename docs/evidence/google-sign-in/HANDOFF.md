# Đăng nhập Google — bàn giao (`HANDOFF.md`)

Chưa có mã task GM (xem [CHECKS](CHECKS.md)). Quyết định: [ADR-036](../../architecture/decisions/ADR-036-google-sign-in.md). Chưa duyệt, chưa Done; Trí là người review.

## Đã giao

- Nút "Đăng nhập với Google" ở màn Đăng nhập (Supabase OAuth + PKCE qua trình duyệt hệ thống), route `auth-callback`, gói mới `expo-crypto`, `expo-web-browser`.
- Tài khoản có sẵn giữ tên; tài khoản mới lấy tên Google (cắt 24 ký tự).
- Màn Đăng nhập/Đăng ký mới: thẻ nổi trên nền xanh, chỗ báo lỗi cố định.
- Xóa tài khoản cho người chỉ có Google: không đòi mật khẩu, xác nhận bằng chọn lại đúng tài khoản Google (`accountDeletion.proofKind`).
- REQ-AUTH-09, REQ-AUTH-10, TC-AUTH-015, TC-AUTH-016.

## Việc còn lại trước khi nộp bản có nút Google

1. Cài APK build cục bộ lên máy, thử đăng nhập và xóa tài khoản chỉ-Google (xem các dòng Not run trong CHECKS).
2. Production: provider Google và Redirect URL đã có (Trí bật, kiểm từ ngoài ngày 16/12); còn đăng nhập thử một lần để chắc Client secret đúng. Staging giữ địa chỉ `exp://` khi còn thử Expo Go.
3. Khai báo Data safety và chính sách quyền riêng tư: thu thập email và tên từ Google (xem `docs/release/PLAY_COMPLIANCE_AUDIT.md`).
4. Gán mã task GM, chạy `python scripts/task_readiness.py --task GM-XX --gate merge --base-ref origin/main --verify-outputs`.

## Điều cần biết

- Chọn nhầm tài khoản Google lúc xác nhận xóa có thể tạo một người dùng Google trống ở máy chủ (không có dữ liệu).
- Nhánh này cắt từ `main`; khi #242 vào `main` trước, `AccountFormFrame.tsx` và vài file tài liệu test sẽ xung đột nhẹ (đã giải thử, xem nhánh cục bộ `tmp/google-on-242`).
- Không có migration, không đổi `service_role` hay secret trong app.
