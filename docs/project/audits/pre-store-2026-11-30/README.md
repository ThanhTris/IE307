# Hồ sơ đợt kiểm trước store, 30/11/2026

Bắt đầu từ [tài liệu bàn giao](../PRE_STORE_HANDOFF_2026-11-30.md), mục 0. Thư mục này chứa phần trước đây chỉ nằm
trên máy của Trí.

| Đường dẫn | Nội dung |
| --- | --- |
| [FINDINGS.md](FINDINGS.md) | Mọi phát hiện (C, V, T, U, B, D) kèm trạng thái. Cột "Ảnh" trỏ tới ảnh không có trong repo |
| `plans/` | Bản chụp ba kế hoạch ngày 30/11 (thư mục `plans/` gốc bị loại khỏi git trên máy này). Đường dẫn bên trong là đường dẫn cũ |
| `kit/` | Công cụ kiểm: hai stack QA, điều khiển máy ảo, người chơi thứ hai, job database, bộ dựng báo cáo |

## Dùng lại công cụ

Script tính đường dẫn từ `.work/`, nên phải chép về đó trước khi chạy (thư mục gốc repo, PowerShell):

```powershell
New-Item -ItemType Directory -Force .work | Out-Null; Copy-Item -Recurse -Force docs/project/audits/pre-store-2026-11-30/kit/* .work/
```

Sau đó làm theo `.work/stacks/README.md`. Đã chạy trên Windows 11, Docker Desktop, Node, Python 3, AVD
`Medium_Phone_API_37.0` với Expo Go. Bản trong repo **chưa** được chạy thử trên máy sạch.

## Không có trong repo (repo này công khai)

- File bí mật `*.private.json` (khóa, mật khẩu, token của QA). `qa:start` và `seed-test.mjs` tự tạo lại.
- Ảnh chụp màn hình (khoảng 76 MB, trong `.work/full-test/shots/` trên máy của Trí). Ảnh đã nén nằm trong
  [trang báo cáo](https://claude.ai/artifact/YKcvZFGJUbma1fgzccJVG1), trang này riêng tư.
- Ảnh món: hai file zip (`gm47-storage-with-illustrations.zip` và zip lô 3). Spec catalogue không cho commit ảnh, trừ
  ảnh minh họa và ảnh AI đã có trong repo. Thiếu zip thì `build_data.py` để trống ảnh của các món đó.

## Cẩn thận

- `run_db_jobs.sh`, `run_db_jobs2.sh` xóa volume Docker `supabase_db_gi-cung-duoc-local` sau mỗi nhóm. Chỉ chạy khi
  volume đó không giữ dữ liệu cần dùng.
- `stack.mjs rebuild main|test` dựng lại database từ đầu, mất dữ liệu đang có trong stack.
- `build_report.py` cần thư mục ảnh. Không đăng lại trang báo cáo từ máy không có ảnh.
- `run_db_jobs*.sh` dùng mã chạy QA cố định (`gm48-ci`, `gm40-h30`). Nếu báo `QA_RUN_ID_ALREADY_EXISTS` thì đổi mã.
