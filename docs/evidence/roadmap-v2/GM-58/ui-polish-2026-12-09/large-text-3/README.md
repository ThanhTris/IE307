# Chữ lớn, lần 3: nút, icon, viền cân với chữ (09/12/2026)

Trí gửi ảnh hộp thoại ở 200%: tiêu đề rất to, còn hai nút "Hủy phòng" / "Đóng" thì nhỏ. Trí yêu cầu rà toàn bộ UI: chữ
to thì nút cũng to và có khoảng cách vừa đủ. Sau đó Trí yêu cầu kiểm toàn bộ code, không để phần nào cố định khi chuyển
cỡ chữ 200%, và báo lại phần nào giữ cố định để Trí xác nhận. Trang này ghi luật, phần đã đổi và **bảng phần giữ cố
định chờ Trí xác nhận**. Chưa ai duyệt nghiệm thu; Trí review.

Cùng ngày, Trí xem ảnh lần này và góp thêm: tab Lịch sử chia 3 cột ở chữ lớn quá chật, muốn xếp theo hàng; màn Cá nhân chữ
to mà mũi tên, công tắc vẫn nằm cạnh như cũ trông bị đè; icon phải to theo chữ; chữ to mà viền mỏng cũng không được, mọi
thứ phải hài hòa. Luật 4, 5 và 10–13 bên dưới là phần sửa theo góp ý này.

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
4. **Icon to đúng bằng chữ.** Mọi icon đến 32dp nằm cạnh chữ to cùng tỷ lệ với chữ thường (×2 ở 200%: icon 20 → 40dp
   cạnh chữ 15 → 30dp), nên icon và chữ giữ đúng tỷ lệ thiết kế. Icon cạnh tiêu đề (quay lại, đóng, chuông, hoàn tác, trợ
   giúp) to theo tiêu đề (×1,5). Icon thanh dưới to theo nhãn của nó (tối đa 1,3 lần). Icon trong nút to đúng bằng chữ của
   nút: nhãn 18dp "Tạo phòng" ở Trang chủ dừng ở 30dp nên icon dừng ở 40dp, không thành 48dp. Icon nằm trong một khung giữ
   cỡ (vòng tròn trạng thái trống 56–112dp, ảnh món) giữ cỡ cùng khung, để không lấp kín khung. Luật nằm trong chính
   `AppIcon` và `ChoiceIconView`, nên áp cho toàn app; trước đây icon chỉ tăng 1,5 lần và chỉ ở vài nơi.
5. **Công tắc bật/tắt to theo chữ** (`ScaledSwitch`). Ở cỡ chữ rất lớn, công tắc nằm ở hàng trên cùng icon (Cá nhân) hoặc
   dưới chữ, sát lề trái (Lịch sử), không thụt vào giữa chừng.
6. **Không thu nhỏ chữ khi chữ lớn.** Nút một dòng (`singleLine`), giờ hẹn ở Tạo phòng, tiêu đề "Quét mã QR" được xuống
   dòng ở cỡ chữ lớn thay vì thu nhỏ. Chữ cái trong avatar (Bạn bè, Kèo nhanh, Hộp thư, Phòng chờ) không còn bị chặn.
7. **Hộp thoại xếp nút dọc từ cỡ chữ lớn (130%)**, không đợi 160%: ở 150% nút cao hơn nên "Hủy phòng" gãy hai dòng trong nửa
   bề ngang. Nút chính ở trên và đứng đầu cho TalkBack.
8. Lề trong và khoảng cách của hộp thoại tăng theo chữ. Bỏ chữ lẻ ở "Không / giới hạn" (Phòng chờ, 200%) và nhãn dòng cài
   đặt ("Lưu lịch sử / bữa ăn").
9. **Nhãn dài không có dấu "/" hay "&" chỉ dán hai chữ cuối.** Trước đây cả nhãn bị dán liền nên Android cắt giữa chữ ở
   200%: "Các loại bánh m / ặn" (Khẩu vị). Nay thành "Các loại / bánh mặn" (ảnh 05).
10. **Viền dày theo chữ.** Viền thẻ, nút, ô nhập dày lên cùng khoảng cách (1dp → khoảng 1,7dp ở 200%), làm tròn theo điểm
    ảnh của máy. Đường kẻ mảnh giữa các dòng giữ nguyên, cả trên máy mật độ điểm ảnh thấp. Dòng bạn bè ở "Mời bạn" có viền
    dày hơn khi được chọn; phần đệm bù đúng phần viền thêm nên dòng không xê dịch khi tích.
11. **Tab Lịch sử xếp mỗi tab một hàng từ cỡ chữ lớn (130%).** Ở 150% ba cột đã làm "Chưa / chốt" gãy hai dòng. Mỗi tab là
    một hàng, chữ từ trái, tab đang chọn có nền trắng và dấu tích. Hai tab của Hộp thư ("Tất cả", "Chưa đọc · 6") vẫn nằm
    cạnh nhau vì ở 200% vẫn vừa một dòng (ảnh 02).
12. **Dòng cài đặt ở cỡ chữ rất lớn xếp theo hàng** (Cá nhân), như iOS ở các cỡ chữ trợ năng: hàng trên là icon và mũi
    tên hoặc công tắc, hàng dưới là chữ chiếm hết bề ngang. Không còn gì thụt vào, không còn mũi tên nhỏ kẹp cạnh chữ to.
13. **Thẻ hồ sơ** (Cá nhân): vòng chữ cái to theo chữ (56 → 84dp); ở cỡ chữ rất lớn, vòng chữ cái và mũi tên ở hàng trên,
    tên và email đủ chữ ở hàng dưới (trước: "chu.phong@.."). Ô tìm bạn ở cỡ chữ rất lớn ghi gọn "Tên hoặc mã" để không bị
    cắt sau icon to. Nút "Chia sẻ lời mời" ở Phòng chờ xuống dòng "Chia sẻ / lời mời", không để một chữ lẻ.

## Phần giữ cố định — chờ Trí xác nhận

Mọi phần khác đều giãn theo chữ. Các phần dưới đây **không** đi qua luật giãn. Chữ bên trong vẫn to theo cỡ chữ (trừ dòng 1
và 13), chỉ khung, khoảng cách hoặc hình giữ nguyên. Cột cuối ghi điều đã thấy trên máy ảo ở 200%, trừ chỗ ghi "chưa chụp".
Trí xác nhận giữ, hoặc chỉ ra mục nào cần giãn.

| # | Phần | Ở đâu | Vì sao giữ | Ở 200% trông thế nào |
| --- | --- | --- | --- | --- |
| 1 | Thanh điều hướng dưới | `shared/ui/layout/AppBottomNavigation.tsx` | 4 tab phải nằm trên 1 hàng như app hệ thống; nhãn và icon chặn ở 1,3 lần, nhãn 1 dòng, thu nhỏ tới 80% | Nhãn và icon nhỏ hơn chữ khác trên màn |
| 2 | Thẻ món Vòng 1 (vuốt) | `features/voting/components/SwipeDishCard.tsx`, `FlashcardRoundView.tsx` | Hoạt ảnh vuốt dùng kích thước thẻ; ảnh món giữ cỡ để thẻ vừa một màn. Tên món xuống dòng đủ chữ; **mô tả giới hạn 3 dòng rồi "…"** (cỡ thường 2 dòng) | Đệm như cỡ thường; mô tả bị cắt "Rau th…" (ảnh 03). Trí xác nhận giữ 3 dòng hay cho hiện đủ |
| 3 | Vòng đếm giờ | `features/voting/components/CountdownRing.tsx` | Hình vẽ tròn | Giữ cỡ (chưa chụp riêng ở 200%) |
| 4 | Bục, ảnh món ở Kết quả, modal món thắng | `ResultPodiumGraphic.tsx`, `ResultDishArtwork.tsx`, `WinnerCelebration.tsx` | Đồ họa; modal tự co theo chiều cao màn để "Chạm để bỏ qua" luôn nằm trong khung | Giữ cỡ |
| 5 | Mã QR, khung quét | `RoomQrModal.tsx`, `QrCameraScanner.tsx` | QR phải vuông và đủ lớn để quét | Mã QR giữ cỡ; hộp mã QR cao gần hết màn, nút "Sao chép liên kết" xuống 2 dòng, "Đóng" vẫn thấy (ảnh 05). Khung quét camera chưa chụp |
| 6 | Bánh xe chọn giờ | `ScheduleWheel.tsx` | Mỗi hàng do bánh xe tự tính để cuộn khớp nấc | 3 hàng giờ/phút đọc rõ, không cắt (ảnh 05) |
| 7 | Lịch tháng | `ScheduleCalendar.tsx` | 7 cột phải vừa bề ngang; ô ngày cao 44dp | Số ngày nằm gọn trong ô, không cắt; nút "Chọn 09/12" xuống 2 dòng cạnh "Quay lại" (ảnh 05) |
| 8 | Khung xương lúc tải | `*Skeleton.tsx`, `SearchSkeletonRow.tsx` | Chỉ hiện vài trăm mili giây khi đang tải | Giữ cỡ |
| 9 | Minh họa hướng dẫn | `TutorialGesture.tsx`, `TutorialSampleCard.tsx` | Hình động minh họa cử chỉ | Giữ cỡ |
| 10 | Hàng vuốt để xóa | `SwipeToDeleteRow.tsx` | Khoảng vuốt cố định | Giữ cỡ |
| 11 | Hình lớn từ 96dp và ảnh món nhỏ | Vòng tròn trạng thái lớn từ `96dp` trở lên (vòng `112dp` ở Lịch sử trống, minh họa hướng dẫn), ảnh món nhỏ ở Vòng 2/Lịch sử (`68–72dp`), logo, hình minh họa nhóm bạn ở Trang chủ. Các vòng trạng thái `< 96dp` (`56–92dp`) nay dùng `IconBadge` giãn đồng bộ cùng icon bên trong tối đa `×1,5` tới trần `96dp` | Đã đủ lớn; to thêm sẽ đẩy nội dung xuống | Giữ cỡ từ `96dp`; `< 96dp` giãn cân đối tới `96dp` |
| 11b | Ảnh món và ảnh minh họa lớn | Ảnh trong thẻ món (`DishCard`, cao 160dp), băng hình ở Trang chủ (`BrandBanner`, 116dp), ảnh màn chưa chốt được (220dp), khung ảnh món (`DishImage`), icon trong ô chọn (`ChoiceIcon`, cỡ do nơi dùng truyền vào) | Ảnh to hơn sẽ chiếm chỗ của chữ; icon ô chọn đã to theo chữ ở nơi dùng | Giữ cỡ |
| 12 | Bo góc thẻ, nút, ô nhập | Mọi màn | Giữ như thiết kế, như app hệ thống ở chữ lớn; ô bo tròn kiểu viên thuốc vẫn tròn khi cao lên | Góc bo như cỡ thường trên khung to hơn |
| 13 | Chữ "G" trang trí | Màn Chào mừng (`WelcomeScreen.tsx`) | Hình trang trí, không phải nội dung | Giữ cỡ |
| 14 | Thanh tiến độ, chấm trạng thái, thanh trượt số món | Vòng 1/2, phòng chờ kết quả, Tạo phòng | Vạch mảnh, không chứa chữ | Giữ cỡ |
| 15 | Lề màn hình | `CONTAINER_GUTTER` = 24dp | Lề rộng hơn sẽ lấy chỗ của chữ trên máy hẹp | Giữ 24dp |
| 16 | Giới hạn chữ | Chữ tối đa 2 lần, tiêu đề tối đa khoảng 30dp | Quá mức này nội dung không còn vừa màn | — |
| 17 | Màn công cụ QA | `dev/*`, `bootstrap/RoomRepositoryProvider.tsx` | Không có trong bản phát hành | — |
| 18 | Đường kẻ mảnh giữa các dòng | Cá nhân, danh sách, thẻ Lịch sử | Đường phân cách, không phải viền ô | Giữ 1 điểm ảnh |

Icon trên thanh tiêu đề không còn trong bảng: nay to theo tiêu đề (luật 4). Icon trong các file giữ cố định ở trên (thẻ
Vòng 1, lịch tháng, minh họa) vẫn to theo chữ nếu từ 32dp trở xuống; chỉ khung và hình lớn giữ cỡ.

## Kiểm

- `npx tsc --noEmit`, `npm run lint`, `npm run check:architecture`: đạt.
- Jest: 128 bộ, 1676 test đạt, 1 test bỏ qua sẵn (lần chạy toàn bộ cuối với `--maxWorkers=3`, sau mọi sửa của review). Các lần chạy trước, trong
  lúc máy ảo cũng chạy, có lúc 3 bộ quá giờ 5 giây hoặc `liveDishResultScreen` (test đợi kết quả vốn hay chập chờn); chạy
  riêng đều đạt. Test mới: `scaledStyles.test.ts` (cỡ thường
  trả lại đúng bảng cũ, giãn dọc/ngang, giữ khóa `padding`, viên thuốc, ô vuông nhỏ, hình lớn giữ cỡ); `largeText.test.tsx`
  (giới hạn tiêu đề mới, `box`, `iconSize`, hộp thoại xếp dọc từ 130%); `dishPreferences.test.tsx` (nhãn dài
  không có dấu tách chỉ dán hai chữ cuối); `largeText.test.tsx` (icon to theo chữ, theo tiêu đề, giữ cỡ; viền; dòng cài
  đặt xếp hàng ở 200%); `socialAndHistoryScreens.test.tsx` (tab Lịch sử xếp hàng từ 130%, tab chọn được đánh dấu).
- Python `python -m unittest discover -s tests -p "test_*.py"`: 763 test, 2 lỗi do máy Windows này, không liên quan UI:
  `test_gm40_manifest` cần quyền tạo symlink (WinError 1314); `test_release_catalogue_check` lỗi bảng mã cp1252 của
  console, chạy lại với `PYTHONIOENCODING=utf-8` thì đạt 8/8. `python scripts/validate_repository.py` và
  `python scripts/task_readiness.py --check-docs`: đạt.
- Máy ảo `Medium_Phone_API_37.0` nối backend QA local `gcd-test`, tài khoản thử local. 200% chụp ở 360dp
  (`wm density 480`); 100% và 150% ở 411dp. Đã chơi một ván đủ Vòng 1 → Vòng 2 → Kết quả ở 200%.

## Review code sau khi sửa

Trí yêu cầu review lại toàn bộ code chữ lớn sau khi sửa. Review code tìm 7 điểm, chụp lại trên máy ảo tìm thêm 1 điểm
(số 8); đã sửa 7:

| # | Lỗi | Sửa |
| --- | --- | --- |
| 1 | Icon trong 15 vòng tròn trạng thái (Hộp thư trống, Phòng chờ chưa mời ai, Vòng 1 gửi lỗi, Vòng 2, Báo lỗi đã gửi, tham gia phòng lỗi…) to gấp đôi ở 200% trong khi vòng tròn giữ 56–72dp, nên icon lấp kín hoặc chạm viền. | Đã chuyển các vòng trạng thái `< 96dp` (`56–92dp`) sang `IconBadge` để vòng tròn và icon lớn cùng tỷ lệ `×1,5` (tối đa `96dp`), còn ảnh món nhỏ (`68dp`) và vòng `112dp` giữ cỡ cùng khung (`scaleWith="none"`). |
| 2 | Icon nút Trang chủ 48dp cạnh chữ 30dp | Icon nút to đúng bằng nhãn của nút |
| 3 | Icon dự phòng trong ảnh món (bục kết quả trên máy rất hẹp) to theo chữ trong khung ảnh giữ cỡ | `ChoiceIconView` có `scaleWith="none"`; ảnh món dùng nó |
| 4 | Dòng bạn bè ở "Mời bạn" xê dịch khoảng 0,3dp khi tích, vì viền dày theo chữ còn phần đệm bù thì không | Đệm tính từ viền đã giãn |
| 5 | Đường kẻ mảnh dày lên trên máy mật độ 1× | Giữ đường kẻ mảnh |
| 6 | Thiếu test cho icon trong khung giữ cỡ và icon trong nút | Thêm 2 test |
| 8 | Sheet "Rủ bạn ăn cùng" ở 200%: khung danh sách cao cố định đẩy nút "Chọn … người bạn" và "Đóng" ra khỏi màn hình (sheet không cuộn, không bấm được); tên bạn bị cắt "Lan Bạn T.."; gợi ý tìm bị cắt "Tìm theo tên bạ..." | Từ cỡ chữ lớn (130%), mọi sheet cuộn được phần dưới tiêu đề nên nút cuối luôn tới được; 4 sheet tự cuộn (hẹn giờ, xác nhận, món thắng, mời thêm bạn) giữ như cũ. Danh sách bạn trong sheet xếp từng dòng, tên xuống dòng đủ chữ, gợi ý ngắn "Tìm theo tên". Thêm 2 test. Ảnh 06 |
| 7 | Máy chủ: `find_partner_by_code` nhận mã có dấu cách "ABCD EFGH" nhưng `invite_partner` (0004) chỉ nhận mã liền | **Chưa sửa**: app luôn gửi mã liền nên không lỗi; sửa cần migration mới `0021`, không sửa 0004/0020 đã áp |

## Ảnh

| Ảnh | Nội dung |
| --- | --- |
| `01-200-truoc-sau.jpg` | Trước/sau ở 200% theo góp ý thứ hai của Trí: Lịch sử (3 cột → mỗi tab một hàng, dấu tích), Cá nhân (thẻ hồ sơ và dòng cài đặt xếp theo hàng, icon to theo chữ, viền dày hơn), Trang chủ (icon nút to bằng nhãn) |
| `02-200-man-chinh.jpg` | 200%: hộp thoại xếp dọc, Bạn bè ("Tên hoặc mã"), tìm không thấy (icon giữ cỡ trong vòng tròn), Hộp thư (2 tab vẫn cạnh nhau), Phòng chờ ("Chia sẻ / lời mời"), "Bữa ăn hôm nay" ("Không / giới hạn"), cuối Cá nhân, sheet Cỡ chữ |
| `03-200-van-choi.jpg` | 200%: Vòng 1, Vòng 2, modal món thắng, Kết quả, liên kết |
| `04-150-100.jpg` | 150%: Trang chủ, Lịch sử (tab đã xếp hàng), Cá nhân, Bạn bè. 100%: Lịch sử, Cá nhân, Trang chủ như trước khi sửa |
| `05-200-tao-phong-khau-vi-qr.jpg` | 200%: Tạo phòng, Số món, Hẹn giờ (bánh xe), Lịch tháng, Khẩu vị trước/sau sửa "bánh mặn", Mã QR |
| `06-200-moi-ban.jpg` | 200%: sheet "Rủ bạn ăn cùng" trước sửa (tên cắt, nút "Chọn … người bạn" và "Đóng" ra khỏi màn hình) và sau sửa (tên đủ, cuộn xuống thấy cả hai nút). Đo trên ảnh: tên bạn không xê dịch khi tích |

Ảnh 03 và 05 chụp sau khi icon và viền giãn theo chữ, trước 8 sửa của review; các sửa đó không đổi gì trên các màn
trong hai ảnh này.

## Chưa kiểm

- Sau khi mọi sheet cuộn được từ 130%, mới chụp lại ở 200% sheet "Rủ bạn ăn cùng", sheet Cỡ chữ và hộp thoại "Xóa lịch
  sử?"; các sheet khác (Giao diện, sửa bữa ăn ở Phòng chờ, Nguồn ảnh, rời màn bình chọn…) có test chung nhưng chưa nhìn
  lại trên máy ảo.

- Chưa thử trên điện thoại thật; chưa chụp máy tính bảng; chưa bật TalkBack thật.
- Chưa chụp lại sau khi quét: các màn đăng nhập/đăng ký, Báo lỗi, Hướng dẫn, Tham gia phòng (cả khung quét camera), Sửa hồ
  sơ, Xóa tài khoản, vòng đếm giờ ở phòng chờ kết quả, các trạng thái lỗi. Các màn này đi qua cùng hook, đã có test, nhưng chưa nhìn trên máy ảo ở 200%.
- Chưa đối chiếu Figma; Figma vẽ cho cỡ chữ thường, và cỡ thường không đổi.
