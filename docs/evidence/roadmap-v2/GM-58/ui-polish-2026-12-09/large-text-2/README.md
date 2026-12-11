# Chữ lớn, lần 2: thoáng hơn và căn giữa khi chia cột (09/12/2026)

Trí thấy giao diện cỡ chữ lớn vẫn bí: chữ sát viền, các dòng dính nhau, và khi chia cột thì nội dung lại lệch trái.
Trí yêu cầu học theo các app hiện đại để sửa. Trang này ghi luật mới, từng màn đã đổi và kết quả kiểm. Chưa ai
duyệt nghiệm thu; Trí review.

Lần 3 cùng ngày (`../large-text-3/README.md`) thêm luật nút cao theo chữ, tiêu đề dừng ở khoảng 30dp, giãn mọi
khoảng cách qua một hook chung và hộp thoại xếp nút dọc từ 130%; phần nào trái nhau thì theo lần 3.

Luật ở đây thay một phần luật cũ trong `../large-text/README.md` (ở đó ghi "ô cao thành hàng ngắn"). Ảnh cũ giữ
nguyên ở thư mục đó để so sánh.

## Luật mới (theo iOS Dynamic Type và danh sách Material của Android)

1. **Nhiều cột thì căn giữa.** Ô nằm chung hàng với ô khác: icon ở trên, chữ ở dưới, cả hai căn giữa. Chữ lớn
   không thu nhỏ nhãn; ô cao lên, các ô trong hàng cao bằng nhau.
2. **Một cột thì là dòng danh sách.** Icon bên trái, chữ đọc từ trái, mũi tên hoặc ô tích bên phải (kiểu Cài đặt
   của iOS và danh sách Material). Căn trái chỉ dùng ở đây.
3. **Khoảng cách lớn theo chữ.** Đệm trên/dưới, khoảng giữa các dòng và chiều cao tối thiểu nhân tối đa 1,5 lần
   (ở 200%); đệm hai bên chỉ thêm tối đa 4dp, vì trên máy hẹp mỗi dp ngang đổi lấy một chữ bị xuống dòng. Lề màn
   hình giữ nguyên. Hàm chung: `spacing()` / `useTextScale().v` và `.h` trong `mobile/src/shared/lib/textScale.ts`.
4. **Không ô có viền trong thẻ có viền khi chữ lớn.** Ô bên trong bỏ viền, dùng nền nhạt (2 cột) hoặc vạch kẻ
   (1 cột), trả lại bề rộng cho chữ.
5. **Tiêu đề gần nội dung của nó, xa khối phía trên** (khối `SetupSection`).
6. **Nhãn ngắn không để một chữ lẻ ở dòng cuối** (`keepLastWordsTogether`: "Không / giới hạn", không
   "Không giới / hạn"). Dùng cho ô căn giữa, giá trị ở Phòng chờ và dòng tích chọn ("Ăn gì / cũng được").
7. **Nút hộp thoại** nằm cạnh nhau; chữ rất lớn thì xếp dọc toàn bề rộng, nút chính ở trên (`DialogActions`).
   Nút chính được đưa lên đầu trong cây giao diện (không đảo bằng `column-reverse`), nên TalkBack cũng đọc nó trước.
   Lời mời trong Hộp thư theo cùng cách.
8. **Nhãn thanh điều hướng dưới luôn 1 dòng**, như app hệ thống.

Số cột của lưới ô chọn (`gridColumns`):

| Cỡ chữ | 4 ô | 5 ô trở lên |
| --- | --- | --- |
| Thường (dưới 1,29 lần) | 2 × 2 | 3 cột nếu màn ≥ 360dp, không thì 2 |
| Lớn (1,29–1,59) | 2 cột, ô cao hơn, căn giữa | 2 cột; màn dưới 320dp thì 1 |
| Rất lớn (từ 1,59) | 1 cột dòng danh sách | 1 cột dòng danh sách |

## Từng màn

| Màn | Đã đổi |
| --- | --- |
| Tạo phòng | Buổi ăn, Ngân sách dùng chung lưới trên; ở 130–150% là ô 2 cột căn giữa, ở 200% là danh sách. Tiêu đề mục có khoảng cách trên lớn hơn dưới. "Ăn ngay / Hẹn giờ" cao theo chữ; ở 200% icon nằm trên chữ |
| Khẩu vị | Loại món, Ẩm thực, Hương vị theo cùng luật; "Ăn gì cũng được" là dòng có đệm lớn theo chữ, ở 200% xuống dòng thành "Ăn gì / cũng được" thay vì để "được" đứng một mình |
| Phòng chờ | Ô 2×2 "Bữa ăn hôm nay" căn giữa ở mọi cỡ (kể cả cỡ thường); chữ lớn bỏ viền ô bên trong, giá trị được xuống dòng thay vì bị thu nhỏ; chữ rất lớn thành danh sách có vạch kẻ. Thẻ mã phòng, dòng thành viên, thẻ khẩu vị có đệm lớn theo chữ. "Mời thêm", "Sửa" chỉ xuống dòng khi không đủ chỗ |
| Tham gia phòng | Có khoảng cách giữa thẻ "Quay lại" và ô "Mã phòng" (trước đây dính nhau) |
| Cá nhân | Dòng cài đặt cao và thoáng hơn theo chữ |
| Bạn bè, Hộp thư | Dòng lời mời và thông báo có đệm, khoảng cách giữa tên/chữ phụ/nút lớn theo chữ. Hộp thư ở chữ rất lớn: "Vào phòng"/"Đồng ý" và "Từ chối" xếp dọc toàn bề rộng, nút chính ở trên (trước: "Vào phòng" gãy 2 dòng trong nửa ô) |
| Lịch sử | Bộ lọc là 3 cột bằng nhau, nhãn xuống dòng trong cột của nó (trước: nút thứ 3 rớt xuống hàng riêng) |
| Kết quả | "TikTok" và "YouTube" cạnh nhau đến khi chữ rất lớn; nút cao theo chữ |
| Vòng 2 | Dòng món có đệm lớn theo chữ |
| Hộp thoại xác nhận | Rời/hủy phòng, xóa bạn, rời vòng bình chọn: nút xếp dọc khi chữ rất lớn |
| Thanh dưới | Nhãn 1 dòng ("Trang chủ" không còn gãy 2 dòng ở "Lớn" + 130%) |

## Kiểm

- `npx tsc --noEmit`, `npx eslint src tests --max-warnings=0`, `npm run check:architecture`: đạt.
- Jest: 127 bộ, 1665 test đạt (1 test bỏ qua sẵn; 3 bộ quá giờ 5 giây khi máy tải nặng, chạy lại riêng đều đạt). Test mới trong `mobile/tests/component/largeText.test.tsx`
  (khoảng cách theo chữ, ô nhiều cột căn giữa, chữ lớn không thu nhỏ nhãn, 1 cột căn trái, nút hộp thoại xếp dọc),
  `inboxRowLayout.test.tsx` (nút Hộp thư xếp dọc ở chữ rất lớn) và `roundThreeUi.test.tsx` (số cột mới).
- `python scripts/validate_repository.py`, `python scripts/task_readiness.py --check-docs`: đạt.
- Ảnh AVD: xem mục dưới.

## Ảnh

Máy ảo `Medium_Phone_API_37.0` (1080×2400) nối backend QA local `gcd-test`, đăng nhập tài khoản thử local. 100%,
130% và 150% chụp ở bề rộng 411dp; 200% chụp ở 360dp (`wm density 480`) để thử máy hẹp nhất. Chụp sau commit
`bba15de9`. Ảnh 01–03 và 07 chụp trước hai sửa nhỏ sau đó (Hộp thư xếp dọc, dòng tích chọn giữ hai chữ cuối);
hai sửa này không đổi gì thấy được ở 100–150%. Ảnh 200% của Khẩu vị, hộp thoại và Hộp thư chụp lại sau khi sửa; với
hộp thoại và Hộp thư đã đọc cây giao diện (`uiautomator`) thấy nút chính đứng trước.

| Ảnh | Nội dung |
| --- | --- |
| `01-150-tao-phong-khau-vi.jpg` | 150%: Tạo phòng và Khẩu vị là ô 2 cột căn giữa, "Không / giới hạn", "Chua / Chua cay" không lẻ chữ |
| `02-150-phong-cho-vong-ket-qua.jpg` | 150%: Phòng chờ (ô 2×2 nền nhạt, không viền lồng viền), Vòng 2, Kết quả (TikTok/YouTube cạnh nhau) |
| `03-130-toi.jpg` | 130% giao diện tối: Tạo phòng, Phòng chờ |
| `04-200-tao-phong-phong-cho.jpg` | 200% trên 360dp: danh sách 1 cột, Phòng chờ có vạch kẻ, hộp thoại nút xếp dọc |
| `05-200-danh-sach.jpg` | 200%: Trang chủ, Cá nhân, Bạn bè, Lịch sử (bộ lọc 3 cột), Hộp thư (nút xếp dọc) |
| `06-truoc-sau-200.jpg` | Trước/sau ở 200%: hộp thoại hủy phòng, bộ lọc Lịch sử (ảnh "trước" lấy từ lần chụp trước khi sửa) |
| `07-100-phong-cho.jpg` | Cỡ chữ thường: ô "Bữa ăn hôm nay" căn giữa |

## Chưa kiểm

- Chưa thử trên điện thoại thật.
- Lần này chưa chụp máy tính bảng; cỡ chữ thường chỉ chụp Phòng chờ.
- Chưa bật TalkBack thật để nghe thứ tự đọc; mới kiểm thứ tự trong cây giao diện và bằng test.
- Ở 200%, lời mời kết bạn trong màn Bạn bè vẫn để "Từ chối | Đồng ý" cạnh nhau vì mỗi nút vừa một dòng; trong Hộp
  thư mọi lời mời xếp dọc vì "Vào phòng" không vừa nửa dòng. Trí thấy nên thống nhất thì báo.
- Chưa đối chiếu lại Figma. Ô 2×2 ở Phòng chờ cỡ chữ thường đổi từ căn trái sang căn giữa theo luật của Trí, nên
  khác frame Figma cũ.
