# Chữ lớn và mã bạn bè 8 ký tự (09/12/2026)

Trí gửi ảnh chụp ở cỡ chữ lớn và yêu cầu đề xuất lại; đề xuất được duyệt ("Làm theo đề xuất"). Trang này ghi luật
chung, từng màn đã đổi, mã bạn bè mới và kết quả kiểm. Chưa ai duyệt nghiệm thu; Trí review.

## Luật chung

- Một ngưỡng dùng chung (`mobile/src/shared/lib/textScale.ts`): **Lớn** từ 1,29 lần, **Rất lớn** từ 1,59 lần.
  Android báo mức "130%" là 1,2999999 nên ngưỡng đặt 1,29 (đây là lý do mã "WJ5WWJ.." bị cắt ở 130%).
- Mức thật = cỡ của máy × "Cỡ chữ" trong app, tối đa 2 lần. Chữ thân bài theo đủ cỡ máy (vẫn đạt 200%);
  tiêu đề to chỉ lớn thêm khoảng 1,35 lần, nên tiêu đề không bao giờ nhỏ hơn chữ thân bài.
- Giới hạn riêng của một chữ (ví dụ nhãn thanh dưới 1,3 lần) tính cả "Cỡ chữ" trong app, nên chọn "Lớn" không đẩy
  quá giới hạn đó.
- Khi chữ lớn: hàng ngang chuyển thành hàng dọc; không thu nhỏ chữ, không ngắt giữa từ, không cắt mã hay tên.
  Ở mức Rất lớn ẩn hình minh họa và chữ cạnh logo.

## Từng màn

| Màn | Đã đổi khi chữ lớn | Ảnh |
| --- | --- | --- |
| Trang chủ | Tiêu đề 28; 2 nút thành 2 hàng ngang toàn bề rộng, nhãn một dòng; "Kèo nhanh" liệt kê 3 bạn kèm "Rủ ăn", cuối thẻ "Xem tất cả (n)" / "Thêm bạn"; thẻ "Đang diễn ra" để nút "Quay lại" xuống dòng riêng | `01-trang-chu-200.jpg` |
| Bạn bè | Mã hiện `9VZQ X8NR`; nút "Rủ ăn" xuống dưới tên; "Từ chối" / "Đồng ý" nửa bề rộng; ô tìm gợi ý ngắn "Tên hoặc mã bạn" | `02-ban-be-200.jpg` |
| Tạo phòng | Ô cao thành hàng ngắn (icon, rồi chữ) | `03-tao-phong-200.jpg` |
| Khẩu vị | Ô thành hàng ngắn; nhãn ngắn ("Lẩu & Nướng", "Cháo / Súp") giữ một dòng; "Bỏ qua" ở dòng riêng; dấu chữ "Ẩ" không bị cắt | `04-khau-vi-200.jpg` |
| Phòng chờ | Ô 2×2 thành danh sách; ở mức Rất lớn tên mục và giá trị ở 2 dòng ("Buổi ăn" / "Ăn trưa"); "Mời thêm" dòng riêng; "Sẵn sàng" dưới tên | `05-phong-cho-200.jpg` |
| Vòng 1 | Thẻ cao theo chữ, nhãn tự xuống dòng không bị cắt, tên món không thu nhỏ; thẻ cuộn dọc được nếu dài hơn màn | `06-vong-1-200.jpg` |
| Vòng 2 → chờ | Gửi phiếu xong vào thẳng phòng chờ, không còn hiện "Thử lại vào phòng chờ" vài giây | `07-vong-2-cho-200.jpg` |
| Kết quả | Tên món rời khỏi bục, thành danh sách "1. Súp kem nấm · 1 điểm"; "1 điểm" luôn đi liền | `08-ket-qua-200.jpg` |
| Hộp thư | Nút xuống dòng riêng, nửa bề rộng mỗi nút | `09-hop-thu-200.jpg` |
| Lịch sử | Bộ lọc xuống 2 dòng, không còn cuộn ngang | `10-lich-su-200.jpg` |
| Máy 130% | Khẩu hiệu giữ 2 dòng (hình nhỏ lại) | `11-chu-130.jpg` |
| "Lớn" trong app + máy 130% | Nhãn thanh dưới một dòng; mã phòng không bị ngắt | `12-app-lon-cong-130.jpg` |
| Máy tính bảng (chữ thường) | Không đổi bố cục | `13-may-tinh-bang.jpg` |

Ảnh "Trước" là ảnh chụp lúc 8:4x sáng cùng ngày, trước khi sửa. Tất cả chụp trên AVD `Medium_Phone_API_37.0`,
Expo Go nối backend QA local `gcd-test` (đã có `0020`); 200% chụp ở 360dp (density 480), máy tính bảng 1600×2560
density 320. Sau khi chụp, AVD đã trả về mặc định.

## Mã bạn bè 8 ký tự

- Migration `supabase/migrations/0020_profiles_friend_code_8.sql`: cấp lại mã 8 ký tự cho mọi tài khoản (không trùng),
  ràng buộc `{8}`, `find_partner_by_code` bỏ khoảng trắng và gạch nối rồi kiểm `{8}`. `invite_partner` không kiểm độ dài
  nên giữ nguyên. Mọi mã và link chia sẻ cũ đổi.
- App hiện mã thành 2 nhóm (`WJ5W WJPX`); sao chép và chia sẻ gửi mã liền không khoảng trắng; ô tìm nhận
  `wj5w wjpx`, `WJ5W-WJPX`, `WJ5WWJPX`. Gợi ý "nhập đủ mã 8 ký tự".
- Bộ test GM-22 (SQL, HTTP, Bruno) và `scripts/gm35_account_check.mjs` đổi sang `{8}`.

## Kết quả kiểm

| Kiểm | Kết quả |
| --- | --- |
| `npm run typecheck`, `lint`, `check:architecture` | Đạt |
| Jest toàn bộ (`--maxWorkers=4`) | 1647/1649 đạt, 1 bỏ qua có sẵn; 1 test "V01 … Báo lỗi chip" trượt khi chạy song song, chạy riêng file đạt 5/5 (lần chạy trước đó toàn bộ đạt 1646/1647) |
| Test mới `tests/component/largeText.test.tsx` | 26 test: luật cỡ chữ, giới hạn tính cả "Cỡ chữ" trong app, trang chủ, bục kết quả, thẻ vòng 1, thẻ quay lại phòng, nút thử lại phòng chờ, mã bạn bè |
| `python scripts/migration_baseline_check.py` | `identical` |
| `0020` trên `gcd-test` local + `supabase/tests/database/GM-22_social.test.sql` | 13/13 tài khoản mã 8 ký tự, không trùng; SQL 35/35 đạt |
| `0020` trên staging (`db push --linked`, đã chạy thử trước) | Sổ tới `0020`; 5/5 tài khoản mã 8 ký tự, không trùng; ràng buộc và hàm tìm mã là `{8}`; có dòng `schema_versions` `0.39.0`; mã `md5` thân 3 hàm `friend_code`, `find_partner_by_code`, `invite_partner` trùng với `gcd-test` |
| `validate_repository.py`, `test_cases.py --check` / `--check-docs`, `task_readiness.py --check-docs` | Đạt |
| `python -m unittest` | 763 test, 1 lỗi có sẵn trên Windows (`test_foreign_checkout_and_symlink_rejected`, quyền symlink) |

## Còn mở

- **Production chưa áp `0020` (và `0019`)**; chỉ chạy khi Trí đồng ý ngay trước lúc chạy.
- **APK mới và `0020` trên production phải đi cùng nhau.** App mới kiểm mã server trả về phải đủ 8 ký tự; nếu trỏ vào
  production còn mã 10 ký tự thì danh sách bạn bè và mã của mình bị coi là dữ liệu sai, màn Bạn bè hỏng. Ngược lại, khi
  `0020` lên production thì APK cũ `d9f4ea97` và link chia sẻ cũ hỏng. Không build hoặc bàn giao APK production trước
  khi `0020` lên production.
- Vuốt trên AVD bằng `adb input swipe`: ở 200% có khung cuộn nhận 8–10/12 lần, bỏ khung cuộn 10/12, ở 100% 9/10.
  Chênh lệch nằm trong mức dao động của máy ảo nên chưa kết luận khung cuộn làm hụt vuốt; cần Trí thử vuốt ở chữ
  rất lớn trên điện thoại thật.
- Chưa thử trên điện thoại thật; Metro 8082 nối staging đã bật lại để Trí test.
