# Chữ lớn, lần 3: nút cân với chữ, không còn kích thước cố định (09/12/2026)

Trí gửi ảnh hộp thoại ở 200%: tiêu đề rất to, còn hai nút "Hủy phòng" / "Đóng" thì nhỏ. Trí yêu cầu rà toàn bộ UI: chữ
to thì nút cũng to và có khoảng cách vừa đủ. Sau đó Trí yêu cầu kiểm toàn bộ code, không để phần nào cố định khi chuyển
cỡ chữ 200%, và báo lại phần nào giữ cố định để Trí xác nhận. Trang này ghi luật, phần đã đổi và **bảng phần giữ cố
định chờ Trí xác nhận**. Chưa ai duyệt nghiệm thu; Trí review.

Tiếp nối `../large-text-2/README.md` (luật căn giữa khi chia cột, danh sách một cột, nút xếp dọc).

## Nguyên nhân đo được

Ở 200% trên máy 360dp (ảnh gốc 1080px, 3px/dp): chữ trong nút to gấp đôi (khoảng 30dp) như chữ thường, nhưng nút vẫn
cao cố định 52dp, nên chữ gần chạm viền. Tiêu đề hộp thoại 20 → 32dp, in đậm, nên lấn át nút. Trang chủ còn chặn chữ
nút "Tạo phòng"/"Tham gia phòng" ở 1,4 lần.

## Luật mới

1. **Ô bấm có chữ cao theo chữ.** Nút, chip, tab, ô nhập, dòng danh sách: chiều cao tối thiểu và đệm trên/dưới nhân
   theo cỡ chữ, tối đa 1,5 lần ở 200% (nút 52 → 78dp). Đệm hai bên chỉ thêm tối đa 4dp. Hàm: `useTextScale().box`.
2. **Tiêu đề không lấn át.** Tiêu đề dừng tăng ở khoảng 30dp (tối thiểu 1,25 lần). Ở 200%, tiêu đề 20 to bằng chữ thường
   15 và nổi bật nhờ in đậm, như iOS ở các cỡ chữ trợ năng. Trước: dừng ở 32dp, tối thiểu 1,35 lần.
3. **Mọi bảng style của màn đi qua một hook chung** (`useScaledStyles` trong `mobile/src/shared/lib/scaledStyles.ts`), áp
   cho 102 file màn và component:
   - chiều cao tối thiểu, đệm trên/dưới, lề trên/dưới và khoảng cách dọc nhân theo chữ (tối đa 1,5 lần);
   - đệm hai bên và khoảng cách ngang thêm tối đa 4dp;
   - ô bo tròn kiểu viên thuốc vẫn tròn khi cao lên;
   - ô vuông nhỏ đi cạnh chữ (16–48dp: avatar chữ cái, ô tích, huy hiệu số, vòng icon trong dòng) to theo và giữ hình;
   - lề âm (căn icon) giữ nguyên;
   - ở cỡ chữ thường, hook trả lại đúng bảng style cũ, nên 100% không đổi (ảnh 04 so trước/sau).
4. **Icon cạnh chữ to theo chữ** (`iconSize`): icon trong nút, ô chọn, dòng cài đặt, Phòng chờ, Kết quả.
5. **Công tắc bật/tắt to theo chữ** (`ScaledSwitch`). Ở cỡ chữ rất lớn, công tắc nằm dưới chữ thay vì bóp chữ thành nhiều
   dòng (Cá nhân, Lịch sử), như iOS.
6. **Không thu nhỏ chữ khi chữ lớn.** Nút một dòng (`singleLine`), giờ hẹn ở Tạo phòng, tiêu đề "Quét mã QR" được xuống
   dòng ở cỡ chữ lớn thay vì thu nhỏ. Chữ cái trong avatar (Bạn bè, Kèo nhanh, Hộp thư, Phòng chờ) không còn bị chặn.
7. **Hộp thoại xếp nút dọc từ cỡ chữ lớn (130%)**, không đợi 160%: ở 150% nút cao hơn nên "Hủy phòng" gãy hai dòng trong nửa
   bề ngang. Nút chính ở trên và đứng đầu cho TalkBack.
8. Lề trong và khoảng cách của hộp thoại tăng theo chữ. Bỏ chữ lẻ ở "Không / giới hạn" (Phòng chờ, 200%) và nhãn dòng cài
   đặt ("Lưu lịch sử / bữa ăn").
9. **Nhãn dài không có dấu "/" hay "&" chỉ dán hai chữ cuối.** Trước đây cả nhãn bị dán liền nên Android cắt giữa chữ ở
   200%: "Các loại bánh m / ặn" (Khẩu vị). Nay thành "Các loại / bánh mặn" (ảnh 05).

## Phần giữ cố định — chờ Trí xác nhận

Mọi phần khác đều giãn theo chữ. Các phần dưới đây **không** đi qua luật giãn. Chữ bên trong vẫn to theo cỡ chữ (trừ dòng 1
và 13), chỉ khung, khoảng cách hoặc hình giữ nguyên. Cột cuối ghi điều đã thấy trên máy ảo ở 200%, trừ chỗ ghi "chưa chụp".
Trí xác nhận giữ, hoặc chỉ ra mục nào cần giãn.

| # | Phần | Ở đâu | Vì sao giữ | Ở 200% trông thế nào |
| --- | --- | --- | --- | --- |
| 1 | Thanh điều hướng dưới | `shared/ui/layout/AppBottomNavigation.tsx` | 4 tab phải nằm trên 1 hàng như app hệ thống; nhãn chặn ở 1,3 lần, 1 dòng, thu nhỏ tới 80% | Nhãn nhỏ hơn chữ khác trên màn |
| 2 | Thẻ món Vòng 1 (vuốt) | `features/voting/components/SwipeDishCard.tsx`, `FlashcardRoundView.tsx` | Hoạt ảnh vuốt dùng kích thước thẻ; ảnh món giữ cỡ để thẻ vừa một màn. Tên món xuống dòng đủ chữ; **mô tả giới hạn 3 dòng rồi "…"** (cỡ thường 2 dòng) | Đệm như cỡ thường; mô tả bị cắt "Rau th…" (ảnh 03). Trí xác nhận giữ 3 dòng hay cho hiện đủ |
| 3 | Vòng đếm giờ | `features/voting/components/CountdownRing.tsx` | Hình vẽ tròn | Giữ cỡ (chưa chụp riêng ở 200%) |
| 4 | Bục, ảnh món ở Kết quả, modal món thắng | `ResultPodiumGraphic.tsx`, `ResultDishArtwork.tsx`, `WinnerCelebration.tsx` | Đồ họa; modal tự co theo chiều cao màn để "Chạm để bỏ qua" luôn nằm trong khung | Giữ cỡ |
| 5 | Mã QR, khung quét | `RoomQrModal.tsx`, `QrCameraScanner.tsx` | QR phải vuông và đủ lớn để quét | Mã QR giữ cỡ; hộp mã QR cao gần hết màn, nút "Sao chép liên kết" xuống 2 dòng, "Đóng" vẫn thấy (ảnh 05). Khung quét camera chưa chụp |
| 6 | Bánh xe chọn giờ | `ScheduleWheel.tsx` | Mỗi hàng do bánh xe tự tính để cuộn khớp nấc | 3 hàng giờ/phút đọc rõ, không cắt (ảnh 05) |
| 7 | Lịch tháng | `ScheduleCalendar.tsx` | 7 cột phải vừa bề ngang; ô ngày cao 44dp | Số ngày nằm gọn trong ô, không cắt; nút "Chọn 09/12" xuống 2 dòng cạnh "Quay lại" (ảnh 05) |
| 8 | Khung xương lúc tải | `*Skeleton.tsx`, `SearchSkeletonRow.tsx` | Chỉ hiện vài trăm mili giây khi đang tải | Giữ cỡ |
| 9 | Minh họa hướng dẫn | `TutorialGesture.tsx`, `TutorialSampleCard.tsx` | Hình động minh họa cử chỉ | Giữ cỡ |
| 10 | Hàng vuốt để xóa | `SwipeToDeleteRow.tsx` | Khoảng vuốt cố định | Giữ cỡ |
| 11 | Hình lớn từ 56dp | Icon trạng thái trống (56–112dp), huy hiệu thành công (84dp), ảnh món nhỏ ở Vòng 2/Lịch sử (68–72dp), icon QR ở Tham gia phòng (56dp), logo, hình minh họa nhóm bạn ở Trang chủ | Đã đủ lớn; to thêm sẽ đẩy nội dung xuống | Giữ cỡ |
| 11b | Ảnh món và ảnh minh họa lớn | Ảnh trong thẻ món (`DishCard`, cao 160dp), băng hình ở Trang chủ (`BrandBanner`, 116dp), ảnh màn chưa chốt được (220dp), khung ảnh món (`DishImage`), icon trong ô chọn (`ChoiceIcon`, cỡ do nơi dùng truyền vào) | Ảnh to hơn sẽ chiếm chỗ của chữ; icon ô chọn đã to theo chữ ở nơi dùng | Giữ cỡ |
| 12 | Icon trên thanh tiêu đề | Quay lại, đóng, hoàn tác, trợ giúp | Ô bấm có to theo; hình icon giữ cỡ như thanh tiêu đề của app hệ thống | Icon nhỏ hơn chữ |
| 13 | Chữ "G" trang trí | Màn Chào mừng (`WelcomeScreen.tsx`) | Hình trang trí, không phải nội dung | Giữ cỡ |
| 14 | Thanh tiến độ, chấm trạng thái, thanh trượt số món | Vòng 1/2, phòng chờ kết quả, Tạo phòng | Vạch mảnh, không chứa chữ | Giữ cỡ |
| 15 | Lề màn hình | `CONTAINER_GUTTER` = 24dp | Lề rộng hơn sẽ lấy chỗ của chữ trên máy hẹp | Giữ 24dp |
| 16 | Giới hạn chữ | Chữ tối đa 2 lần, tiêu đề tối đa khoảng 30dp | Quá mức này nội dung không còn vừa màn | — |
| 17 | Màn công cụ QA | `dev/*`, `bootstrap/RoomRepositoryProvider.tsx` | Không có trong bản phát hành | — |

## Kiểm

- `npx tsc --noEmit`, `npm run lint`, `npm run check:architecture`: đạt.
- Jest: 128 bộ, 1668 test đạt (1 test bỏ qua sẵn). Hai lần chạy toàn bộ cuối, trong lúc máy ảo
  cũng chạy, mỗi lần có 3 bộ lỗi: quá giờ 5 giây (`deleteAccountScreen`, `dishSetupFlow`, `logoutStack`, `dishSetupForm`,
  `homeScreen`) và `liveDishResultScreen` (test đợi kết quả vốn hay chập chờn); chạy riêng đều đạt. Test mới: `scaledStyles.test.ts` (cỡ thường
  trả lại đúng bảng cũ, giãn dọc/ngang, giữ khóa `padding`, viên thuốc, ô vuông nhỏ, hình lớn giữ cỡ); `largeText.test.tsx`
  (giới hạn tiêu đề mới, `box`, `iconSize`, hộp thoại xếp dọc từ 130%); `dishPreferences.test.tsx` (nhãn dài
  không có dấu tách chỉ dán hai chữ cuối).
- Máy ảo `Medium_Phone_API_37.0` nối backend QA local `gcd-test`, tài khoản thử local. 200% chụp ở 360dp
  (`wm density 480`); 100% và 150% ở 411dp. Đã chơi một ván đủ Vòng 1 → Vòng 2 → Kết quả ở 200%.

## Ảnh

| Ảnh | Nội dung |
| --- | --- |
| `01-200-truoc-sau.jpg` | Trước/sau ở 200%: hộp thoại (tiêu đề bằng chữ thường, nút 78dp), Trang chủ (nút to, chữ không còn chặn), Cá nhân (công tắc dưới chữ) |
| `02-200-man-chinh.jpg` | 200%: Phòng chờ, "Bữa ăn hôm nay" ("Không / giới hạn"), Cài đặt, Bạn bè, Lịch sử (bộ lọc xuống dòng giữa hai chữ, "Đã / chốt", không gãy giữa từ), Hộp thư |
| `03-200-van-choi.jpg` | 200%: Vòng 1, Vòng 2, modal món thắng, Kết quả, liên kết |
| `04-150-100.jpg` | 150%: Trang chủ, Phòng chờ, hộp thoại xếp dọc. 100%: Phòng chờ trước và sau khi quét giống nhau, Cá nhân |
| `05-200-tao-phong-khau-vi-qr.jpg` | 200%: Tạo phòng, Số món, Hẹn giờ (bánh xe), Lịch tháng, Khẩu vị trước/sau sửa "bánh mặn", Mã QR |

Ảnh 01–02 chụp trước hai sửa cuối (gắn chữ ở nhãn dòng cài đặt, hộp thoại xếp dọc từ 130%); ở 200% hai sửa này chỉ đổi
"Lưu lịch sử bữa / ăn" thành "Lưu lịch sử / bữa ăn" trên Cá nhân.

## Chưa kiểm

- Chưa thử trên điện thoại thật; chưa chụp máy tính bảng; chưa bật TalkBack thật.
- Chưa chụp lại sau khi quét: các màn đăng nhập/đăng ký, Báo lỗi, Hướng dẫn, Tham gia phòng (cả khung quét camera), Sửa hồ
  sơ, Xóa tài khoản, vòng đếm giờ ở phòng chờ kết quả, các trạng thái lỗi. Các màn này đi qua cùng hook, đã có test, nhưng chưa nhìn trên máy ảo ở 200%.
- Chưa đối chiếu Figma; Figma vẽ cho cỡ chữ thường, và cỡ thường không đổi.
