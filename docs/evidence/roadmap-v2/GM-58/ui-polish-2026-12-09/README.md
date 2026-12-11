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
| `27706c84` | 15 | Test case khớp UI mới, thêm TC-REL-013 |
| `74ea17bc` | 14, 8 | Sửa 2 lỗi tìm thấy khi chụp AVD (xem dưới) và thêm ảnh |
| (đợt chụp theo luồng) | 13, 10 | Khách lưu khẩu vị không còn tắt lịch sử; hướng dẫn tự mở sau màn xin quyền; ảnh theo luồng |
| (đợt chữ lớn) | chữ lớn, mã bạn | Luật cỡ chữ chung, bố cục chữ lớn từng màn, mã bạn bè 8 ký tự (migration `0020`), bỏ nút thử lại phòng chờ khi đang tự vào; xem [`large-text/README.md`](large-text/README.md) |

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
| Migration `0020` trên staging | Đã áp 09/12; 5/5 tài khoản mã 8 ký tự, sổ migration tới `0020`. Production chưa áp |

Các bài kiểm SQL/HTTP cũ coi "chưa chọn = tắt" đã được sửa: tài khoản thử tự tắt lịch sử cá nhân trước khi kiểm ca
không đồng ý; thêm ca "tài khoản mới có lịch sử cá nhân mà không cần chọn" và "lịch sử nhóm vẫn tắt".

## Ảnh AVD (09/12, Expo Go nối backend QA local `gcd-test` đã có `0019`)

Máy ảo `Medium_Phone_API_37.0` đặt 360dp (1080×2400, mật độ 480) và máy tính bảng (1600×2560, mật độ 320, 800dp). Tài khoản thử
`chu.phong@qa.test`; một thành viên giả chơi cùng qua REST. Ảnh ở `shots/` (JPEG thu nhỏ). Nút bánh răng xám góc trên
phải là nút của Expo Go, APK không có.

| Mục | Ảnh |
| --- | --- |
| 6. Đăng nhập, đăng ký vừa 1 màn, nút quay lại nổi | `p02-dang-nhap-360`, `p04-dang-ky-360` |
| 5. Sai mật khẩu báo ngay dưới ô, không toast | `p03-dang-nhap-sai-mat-khau-360` |
| 13. Màn xin quyền: ô lưu lịch sử đã tích | `p05-xin-quyen-lich-su-tich-san-360` |
| 13. Bữa vừa chơi tự vào Lịch sử, không cần bật (tài khoản email đã có trước `0019`) | `p19-lich-su-360`, `d01-lich-su-toi` |
| 8. Thẻ Kèo nhanh có đệm | `p06-trang-chu-360` |
| 14. Hộp thư: 4 loại (rủ ăn, mời kết bạn, đã kết bạn, đã chốt) | `p07-hop-thu-360-a`, `p08-hop-thu-360-b`, `t01-hop-thu-tablet`, `d02-hop-thu-toi`, `l01-hop-thu-chu-200` |
| 9, 11. Cá nhân: thẻ hồ sơ trên cùng, nhóm có icon, Đăng xuất cuối | `p10-ca-nhan-360`, `p11-ca-nhan-360-cuoi`, `t03-ca-nhan-tablet`, `d03-ca-nhan-toi`, `l02-ca-nhan-chu-200` |
| 7. Trợ giúp và form Báo lỗi / Báo cáo người dùng | `p12-tro-giup-360`, `p13-bao-loi-360` |
| 12. Bạn bè không còn dòng quấy rối | `p09-ban-be-360` |
| 10. Hướng dẫn 5 bước | `sheet-huong-dan` |
| 1. Ảnh món hiện cùng thẻ vòng 1 | `p20-vong-1-360` |
| 2. Modal món thắng vừa khung, có "Chạm để bỏ qua", không chữ "Ảnh: …" | `p21-mon-thang-360` |
| 3. Bục, nút Nguồn ảnh, ô giải thích đồng điểm | `p22-ket-qua-360`, `p23-ket-qua-360-duoi`, `p24-nguon-anh-360` |
| 4. TikTok khi máy chưa cài app: mở trang tìm kiếm web | `p25-tiktok-web-avd` |

### Lỗi tìm thấy khi chụp và đã sửa

- **Hộp thư 360dp:** nút Từ chối / Đồng ý không xuống dưới mà ép chữ thành cột 1–2 từ (Yoga co chữ thay vì xuống dòng
  dù có `flexWrap`). Sửa `InboxRow`: đo bề rộng thật, chỉ đặt nút bên phải khi chữ còn ít nhất 220dp. Đã chụp lại
  360dp (nút xuống dưới) và máy tính bảng (nút bên phải).
- **Nút "Đồng ý" chỉ hiện "Đồng":** chữ đo hụt nên "ý" rơi xuống dòng bị ẩn. Thêm `numberOfLines={1}` như nút ở
  màn Bạn bè.
- **Mục Cùng ăn ở màn kết quả:** thẻ tên thứ hai bị cắt sát viền vì cuộn ngang. Đổi sang xuống dòng, đệm 16/14.
  Nhãn TalkBack "Thành viên được phép hiển thị" giữ bằng `accessibilityRole="list"`; chưa kiểm lại trên máy.

Ảnh theo từng luồng (9 luồng, kèm thông báo "Chưa chốt được món" và đăng nhập trên máy tính bảng) và báo cáo UI ở
[`flows/README.md`](flows/README.md).

## Chưa kiểm

- Thiết bị thật: chưa chạy. Trí test lại qua Expo Go trên 2 máy. Ảnh AVD ở trên không thay kiểm trên máy thật.
- TikTok mở thẳng app: chưa thử trên máy thật (không có máy cắm USB lúc sửa). Nếu chỉ mở trình duyệt, cần gói
  `expo-intent-launcher` và phải hỏi Trí trước khi thêm.
- Khách chơi một phòng mới trên staging, liên kết email rồi thấy bữa đó trong Lịch sử: cần một phòng mở sau khi `0019`
  lên staging. Bữa chơi trước đó không được tạo lại. Khi chụp theo luồng đã thấy lỗi app: khách lưu khẩu vị trong
  phòng thì app ghi tắt lịch sử. Đã sửa và kiểm đầu-cuối trên AVD với backend local (khách chơi, liên kết email,
  Lịch sử có bữa đó); xem `flows/README.md`. Trên staging vẫn cần Trí thử bằng điện thoại.
