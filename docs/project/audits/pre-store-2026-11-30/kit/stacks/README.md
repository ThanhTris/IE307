# Hai stack Supabase trên máy

| Stack | Dùng để | API / DB / Mailpit | Proxy giả lỗi |
| --- | --- | --- | --- |
| `gcd-main` | Chạy dự án thật, không có dữ liệu thử | 54401 / 54402 / 54404 | không |
| `gcd-test` | Kiểm thử, bảo trì; có sẵn tài khoản, bạn bè, lịch sử, lời mời | 54501 / 54502 / 54504 | 54505 → 54506 |

Stack QA không chạy edge runtime. Với `gcd-test`, cổng 54506 chạy đúng mã `supabase/functions/delete-account` bằng
Node rồi chuyển phần còn lại sang API; proxy 54505 đứng trước nó, nên app thử được cả xóa tài khoản.

Cả hai chạy schema ADR-032 và catalogue 253 món (11 món chưa có file ảnh trên máy này). Ảnh món lấy từ
`.work/dish-images/` qua máy chủ ảnh `127.0.0.1:54630`.

Chạy từ thư mục gốc repo, Docker Desktop đang mở.

Máy chủ ảnh (giữ cửa sổ này mở):

```powershell
node .work/stacks/stack.mjs images
```

Sau khi khởi động lại máy, bật worker (stack test bật thêm proxy):

```powershell
node .work/stacks/stack.mjs start test
```

Trỏ app vào một stack (không in khóa), rồi `adb reverse` các cổng script in ra:

```powershell
node .work/stacks/stack.mjs env main
```

Dựng lại từ đầu (schema mới, 253 món; `test` tạo lại dữ liệu thử):

```powershell
node .work/stacks/stack.mjs rebuild test
```

Kiểm một phòng thật tự chuyển vòng sau 60 giây:

```powershell
node .work/stacks/timeout-check.mjs gcd-test
```

## Dữ liệu thử trên gcd-test

- Tài khoản: `chu.phong@qa.test` (Minh Chủ Phòng), `ban.mot@qa.test` (Lan Bạn Thân), `ban.hai@qa.test`
  (Huy Đồng Nghiệp). Mật khẩu ngẫu nhiên, lưu ở `accounts.private.json` (không commit).
- Chủ phòng: 1 bạn, 1 lời mời kết bạn đang chờ, 1 lời rủ ăn, 2 phòng đã chốt trong lịch sử.
- 1 báo lỗi mẫu trong `gm65_private.error_reports`.
- Mã đăng ký, quên mật khẩu đọc ở Mailpit `http://127.0.0.1:54504`.

## Giả lỗi qua proxy

Ghi luật vào `.work/stacks/fault-rule.json` (xóa file để tắt):

```json
{ "match": "/rpc/dish_session", "bodyContains": "\"command\":\"start\"", "mode": "status", "status": 503, "times": 3 }
```

`mode`: `status`, `drop`, `hang`, `delay`, `malformed`, `code`.
