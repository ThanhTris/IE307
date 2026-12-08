# Sửa 14 lỗi giao diện sau buổi test Expo Go (09/12/2026)

Trí test trên 2 điện thoại qua Expo Go (staging) và báo 14 lỗi. Kế hoạch đã duyệt ở `plans/active/UI_POLISH_2026-12-09.md`.
Trang này ghi những gì đã đổi, chữ trước/sau, và kết quả kiểm. Chưa ai duyệt nghiệm thu; Trí review.

## Các commit (trên `main`, chưa push)

| Commit | Mục | Nội dung |
| --- | --- | --- |
| `91cb1926` | 5, 6, 11 | Lỗi form hiện ngay dưới ô; đăng nhập/đăng ký gọn 1 màn, nút quay lại nổi, thẻ giữa màn trên máy tính bảng; đổi mật khẩu theo thứ tự mới; Xóa tài khoản chuyển vào Sửa hồ sơ |
| `3ac25134` | 7, 8, 9, 12 | Màn Báo lỗi mới (Báo lỗi / Báo cáo người dùng); ô có viền không để chữ sát; màn Cá nhân dạng nhóm có icon, bỏ chữ hướng dẫn; bỏ dòng quấy rối ở Bạn bè |
| `051e0f14` | 14 | Hộp thư: mỗi dòng một câu, avatar có huy hiệu loại, nút tự xuống dưới khi chật |
| `01226107` | 1, 2, 3, 4 | Tải trước ảnh món (tối đa 3 giây) trước vòng 1 và kết quả; nguồn ảnh chuyển vào nút "Nguồn ảnh"; giải thích khi đồng điểm; TikTok thử mở app trước |
| `9e37cd26` | 10 | Hướng dẫn 1 mạch 5 bước, có tập vuốt vòng 1 và loại món vòng 2 |
| `48d69ab7` | 13 | Lịch sử cá nhân bật sẵn cho mọi tài khoản kể cả khách (ADR-034, migration `0019`) |

## Chữ trước → sau

| Màn | Trước | Sau |
| --- | --- | --- |
| Cá nhân (khách) | "Giữ bạn bè và lịch sử khi đổi máy." / "Bạn vẫn có thể tạo hoặc tham gia phòng…" | "Liên kết email để giữ dữ liệu" |
| Cá nhân | "Hiện thông báo trong ứng dụng." | (bỏ) |
| Cá nhân | "Tắt mục này sẽ xóa lịch sử bữa ăn cá nhân." | "Tắt sẽ xóa lịch sử đã lưu" |
| Cá nhân | "Xem lại hướng dẫn" | "Hướng dẫn sử dụng" |
| Trang chủ (khách) | "Bắt đầu phiên…" + đoạn giải thích | "Đặt tên để vào phòng" / "Đặt tên để tạo phòng" |
| Trang chủ (khách) | "Tạo phiên rồi …" | "Tiếp tục vào phòng" / "Tiếp tục tạo phòng" |
| Cần phiên đăng nhập | (đoạn dài) | "Về trang chủ để bắt đầu." |
| Thiết lập phòng | (đoạn dài về phiên bản) | "Cần cập nhật ứng dụng để dùng tiếp." |
| Lịch sử (bữa cũ) | (đoạn dài) | "Bữa cũ này không lưu bảng xếp hạng." |
| Tiếp tục phiên | (đoạn dài) | "Về trang chủ để tiếp tục." |
| Phòng chờ | (đoạn dài) | "Bạn không còn trong danh sách của phòng." / "Đang khôi phục phiên…" |
| Bạn bè | "Gặp người dùng quấy rối?…" | (bỏ; báo cáo qua Cá nhân → Trợ giúp & báo lỗi) |
| Hướng dẫn | "Hướng dẫn mẫu · không tạo phòng thật", "Thiết lập mẫu · 12 món · không tạo phòng thật", mục Ngân sách | (bỏ) |
| Hướng dẫn | Số đếm 1/2 rồi 1/3 | "Bước x/5" và thanh tiến độ |
| Kết quả | "Ảnh: …" dưới ảnh món thắng và trên bục | Nút "Nguồn ảnh" mở danh sách đầy đủ |
| Màn xin quyền | Ô lưu lịch sử chưa tích, "Có thể tắt trong màn Lịch sử." | Ô đã tích sẵn, "Chỉ bạn xem được, giữ 30 ngày." |
| Lịch sử (khách) | "Đăng nhập để lưu lại những bữa đã chốt…" + nút Đăng nhập | "Liên kết email để xem lại các bữa đã chốt." + nút Liên kết email |
| Lịch sử (trống) | "Bữa đã chốt sẽ hiện ở đây khi bật lưu lịch sử." | "Bữa đã chốt sẽ hiện ở đây." |

## Kết quả kiểm (máy Windows, 09/12)

| Kiểm | Kết quả |
| --- | --- |
| `npx tsc --noEmit`, `eslint --max-warnings 0`, `check:architecture` | Đạt |
| Jest | 121 bộ đạt (1 bỏ qua), 1608 test đạt (1 bỏ qua) |
| `validate_repository.py`, `task_readiness.py --check-docs`, `test_cases.py --check` | Đạt |
| `python -m unittest` | 763 test, 1 lỗi môi trường: tạo symlink cần quyền admin trên Windows (`test_gm40_manifest`), không liên quan; CI Linux không bị |
| `gm21_canonical_check.py` (kèm bộ API v4) | Đạt, 92 ca |
| `gm20_canonical_check.py` | Đạt, 255 ca |
| `gm23_canonical_check.py` | Đạt |
| `gm21_history_check.py` | Đạt, 47 ca |
| `gm21_http_check.mjs`, `gm21_lifecycle_check.mjs`, `gm21_upstream_regression.mjs gm20` | Đạt (21, 10, 22 ca) |
| `gm17_access_check.py`, `gm06_canonical_check.py`, `gm06_isolated_http_check.py`, `dish_policy_sql_check.py` | Đạt |
| `npm run backend:test` (pgTAP) | Đạt, 162 test |
| Migration `0019` trên staging | Đã áp 09/12; 5/5 tài khoản có dòng lịch sử cá nhân bật, sổ migration tới `0019`. Production chưa áp |

Các bài kiểm SQL/HTTP cũ coi "chưa chọn = tắt" đã được sửa: tài khoản thử tự tắt lịch sử cá nhân trước khi kiểm ca
không đồng ý; thêm ca "tài khoản mới có lịch sử cá nhân mà không cần chọn" và "lịch sử nhóm vẫn tắt".

## Chưa kiểm

- Thiết bị thật: chưa chạy. Trí test lại qua Expo Go trên 2 máy.
- TikTok mở thẳng app: chưa thử trên máy thật (không có máy cắm USB lúc sửa). Nếu chỉ mở trình duyệt, cần gói
  `expo-intent-launcher` và phải hỏi Trí trước khi thêm.
- Khách chơi một phòng mới trên staging, liên kết email rồi thấy bữa đó trong Lịch sử: cần một phòng mở sau khi `0019`
  lên staging. Bữa chơi trước đó không được tạo lại.
