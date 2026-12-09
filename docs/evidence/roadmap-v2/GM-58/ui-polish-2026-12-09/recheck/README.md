# Kiểm lại lần nữa và sửa lỗi tìm thêm (09/12/2026)

Trí yêu cầu: "Kiểm tra lại các kết quả đã làm 1 lần nữa… xem UI đã phù hợp chưa… kiểm tra các lỗi khác để fix luôn".
Trang này ghi cách kiểm, lỗi tìm thấy, cách sửa và kết quả kiểm. Chưa ai duyệt nghiệm thu; Trí review.

## Cách kiểm

- Máy ảo Android `Medium_Phone_API_37.0` (1080×2400, 420 dpi), Expo Go, backend QA local `gcd-test`, tài khoản thử local.
  Không dùng staging hay production.
- Đi hết các luồng ở cỡ chữ thường, giao diện sáng: Trang chủ, Bạn bè, Lịch sử, Cá nhân, Tạo phòng, Khẩu vị, Phòng chờ,
  Vòng 1, Vòng 2, chờ, món thắng, Kết quả, Hộp thư, Tham gia phòng, tìm mã bạn bè, Sửa hồ sơ, Đổi mật khẩu, Trợ giúp.
- Giao diện tối: Cá nhân, Trang chủ, Bạn bè, Lịch sử, rồi trọn một phòng 2 người từ Tạo phòng tới Kết quả.
- Chữ lớn đã chụp ở lần trước (`../large-text/`); lần này kiểm bằng test cho các chỗ mới sửa.

## Lỗi tìm thấy và đã sửa

| # | Lỗi | Sửa | Ảnh / test |
| --- | --- | --- | --- |
| 1 | Vòng 1: nhiều lần vuốt không được nhận (3/15 lần trên máy ảo). Ghi log cho thấy app tưởng thẻ chỉ kéo 43 px, trong khi ngón tay đã đi 650 px: máy bận gửi điểm chạm cuối trễ | Khi nhả tay, app tính cả điểm nhả tay và cú vuốt nhanh (`features/voting/services/swipeVote.ts`). Sau sửa: 3/3 lần vuốt tiếp theo được nhận (13/15, 14/15, rồi thẻ cuối gửi phiếu) | `tests/unit/swipeVote.test.ts` |
| 2 | Vòng 1: một lần kéo không đủ xa bị tính thành một lần chạm; hai lần như vậy liền nhau thành "chạm 2 lần" = **Muốn ăn** ngoài ý muốn | Chạm trong 0,4 giây sau một lần kéo bị bỏ qua | Lỗi thấy trong log lúc tìm nguyên nhân; chưa có test và chưa kiểm lại trên máy sau khi sửa |
| 3 | Giao diện tối, màn Bạn bè: chữ cái trên ảnh đại diện màu trắng trên nền pastel, gần như không thấy | Chữ màu xanh đậm như giao diện sáng | `01-ban-be-toi-truoc-sau.jpg` |
| 4 | Vòng 2: khi phòng đã có kết quả, màn chờ vẫn ghi "Đang chờ các thành viên khác chọn xong." kèm nút "Xem kết quả". Vòng 1 cũng vậy trong lúc chờ mở kết quả sau phiếu cuối | Cả 2 vòng ghi "Đã có kết quả" / "Đang mở kết quả…", icon dấu tích, ẩn đồng hồ và "Chốt ngay". Chữ trung tính vì phòng có thể kết thúc mà không chốt được món | `tests/component/roundWaitingView.test.tsx` (màn chờ); phần vòng 1 chỉ kiểm bằng code |
| 5 | Khung tải của Tạo phòng ghi sai tiêu đề và khác bố cục màn thật | Cùng tiêu đề ("Tạo phòng" / "Khẩu vị"), ô 2 cột như màn thật | Kiểm bằng code; khung tải hiện quá ngắn nên chưa chụp được |
| 6 | Trang chủ: khung tải "Kèo nhanh" là các dòng ngang rồi nhảy thành hàng ảnh đại diện | Khung tải là hàng ảnh tròn (`shared/ui/room/AvatarRowSkeleton.tsx`); chữ lớn vẫn dùng dạng dòng | `tests/component/homeScreen.test.tsx`, `largeText.test.tsx` |
| 7 | Khung tải Vòng 1 có 3 nút tròn mà màn thật không có (vòng 1 dùng vuốt) | Bỏ 3 nút | `03-toi-tao-phong-den-vong-1.jpg` (ảnh 3) |
| 8 | Bấm "Bắt đầu chọn món": thông báo "Phòng chuyển sang vòng 1." nổi đè lên màn tải vòng 1 | Bỏ thông báo này; vòng 1 mở ngay là đủ (ADR-026: thông báo chỉ cho lỗi và tạo/sửa/xóa) | Kiểm bằng code; ảnh `03-…` chụp trước lúc sửa nên không dùng làm bằng chứng cho mục này |
| 9 | Tiêu đề "Tham gia phòng" lệch trái, các màn phụ khác căn giữa | Căn giữa (cả "Tiếp tục phiên", "Phiên khách"). Chưa đối chiếu frame Figma; Trí xác nhận | `02-tham-gia-phong-truoc-sau.jpg` |
| 10 | `maxFontSizeMultiplier={0}` (nghĩa là "không giới hạn") bị đổi thành 1 sau lần sửa chữ lớn trước | Giữ 0 | `largeText.test.tsx` |

## Đã kiểm, giữ nguyên

- Khẩu vị: nút "Lưu thay đổi" không bị che khi cuộn hết.
- Vòng 1: thẻ có khoảng trống phía dưới phần chữ. Mọi thẻ cùng chiều cao để màn không nhảy giữa món ngắn và món dài,
  và thẻ nằm giữa màn; giữ nguyên.
- Kết quả, món thắng, Vòng 2 ở giao diện tối: đọc rõ (`04-toi-vong-2-den-ket-qua.jpg`).

## Chậm, rất có thể do máy test

Gửi phiếu mất khoảng 10 giây, màn chờ trễ khoảng 20 giây mới thấy nhóm đã chốt, nút bấm phản hồi chậm. Lúc đó máy ảo
còn 188 MB RAM trống trên 4 GB và đang dùng swap, Expo Go chiếm 920 MB, Android báo bỏ 360 khung hình liền; đồng hồ
đếm ngược đứng ở 41 giây trong 2 ảnh cách nhau 4 giây; máy tính chạy CPU 68%. Proxy backend local trả lời trong 5 ms.
Chưa loại trừ được việc app hỏi trạng thái phòng chậm: cần đo lại trên điện thoại thật qua Metro staging.

## Kết quả kiểm

- `npm run typecheck`, `npm run lint`, `npm run check:architecture`: đạt.
- `npx jest --silent --maxWorkers=3` (cả bộ): 1655 đạt, 1 bỏ qua, 1 lỗi. Test lỗi
  (`liveDishResultScreen.test.tsx` › "polls NOT_READY and transitions to DECIDED") chạy riêng 2 lần đều đạt 19/19: lỗi
  thời gian khi cả bộ chạy trên máy bận, không liên quan phần sửa.
- Sau 2 sửa cuối (bỏ thông báo bắt đầu, tiêu đề căn giữa) chạy lại 18 file test liên quan: 251/251 đạt.
- Sau khi đổi chữ màn chờ sang trung tính cho cả 2 vòng: typecheck, lint, check:architecture đạt; 8 file test bỏ phiếu
  93/93 đạt.
- `python scripts/validate_repository.py`, `python scripts/migration_baseline_check.py` (`identical`),
  `python scripts/task_readiness.py --check-docs`: đạt.
- `python scripts/test_cases.py --check`: đạt (190 test case).
- `python -m unittest discover -s tests -p "test_*.py"`: 763 test, 3 bỏ qua, 2 lỗi do máy Windows, không liên quan phần sửa:
  tạo symlink cần quyền quản trị (`WinError 1314`, `test_gm40_manifest`), và console cp1252 không in được chữ Việt
  (`test_release_catalogue_check`, chạy lại với `PYTHONUTF8=1` thì đạt).

## Sau khi kiểm

- Expo Go trên máy ảo chiếm 920 MB RAM sau nhiều giờ nạp lại code nên giật; khởi động lại Expo Go thì còn 152 MB.
- Máy ảo trả về giao diện "Theo hệ thống", cỡ chữ "Vừa".

## Chưa làm

- Chưa kiểm trên điện thoại Android thật cho các sửa này.
- Chưa build APK mới. APK mới và migration 0020 trên production phải đi cùng nhau (xem `../large-text/README.md`).
