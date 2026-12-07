# Bàn giao đợt kiểm trước store và sửa góp ý — 30/11/2026

Tài liệu cho AI hoặc người làm tiếp. Viết chiều 30/11/2026 (UTC+7). Khi tài liệu lệch với `git log` hoặc mã nguồn thì
tin `git log` và mã nguồn. Tài liệu này không ghi nghiệm thu hay Done cho task nào.

## Cập nhật 03/12/2026: hosted

`gcd-staging` và `gcd-production` đã được reset (Trí cho phép), áp migration `0001–0018`, nạp 506 ảnh và 253 món từ repo,
bật lại `pg_cron`. Các câu "hosted chưa được đụng tới", D07 và D08 còn mở ở dưới là trạng thái ngày 30/11.
Đăng nhập khách production đã bật, smoke HTTP 8/8. Còn mở: captcha đăng nhập khách, SMTP, rollback catalogue hosted.

## 0. Đọc trước: đã làm gì, còn gì, làm tiếp thế nào

Kết luận ngày 30/11: **chưa bàn giao được bản nộp.** Phát hiện đầy đủ, công cụ kiểm và kế hoạch nằm ở
[pre-store-2026-11-30/](pre-store-2026-11-30/README.md).

### Đã làm được

| Phần | Kết quả |
| --- | --- |
| Gộp mã | #223, #224, #221 vào `main`; migration gộp 0001–0014, thêm 0015 và 0016 |
| Giao diện theo góp ý | Chữ bấm được thay nút phụ; sắp lại Cá nhân; ảnh món ở Lịch sử; giá ở góc ảnh; hỏi lại trước khi xóa; nút xin vị trí; viết hoa nhãn |
| Backend | Database mới tạo được phòng; xóa lịch sử chỉ ẩn ở người xóa |
| Lỗi tìm thêm | Màn đăng nhập còn dưới Trang chủ; "Quán ăn gần đây" không đọc được vị trí; chữ bấm khó đọc trên nền tối |
| Kiểm | Jest 1656 đạt, 1 bỏ qua; typecheck, lint, kiến trúc, validator đạt; job database đạt; CI xanh ở `7ea3fd1a` (lần chạy thứ ba, hai lần trước cổng 54322 trên runner bị chiếm) |

### Việc AI làm tiếp được ngay (sửa lỗi, không đổi phạm vi)

Trước khi push thẳng `main`, hỏi Trí xem ngoại lệ của đợt 30/11 còn hiệu lực không; nếu không thì mở PR. Mỗi lỗi: viết
test tái hiện, sửa, chạy cổng ở cuối mục, chụp lại trên máy ảo, cập nhật `FINDINGS.md`.

| Mã | Việc | Bắt đầu từ | Xong khi |
| --- | --- | --- | --- |
| V01 | Tạo phòng lỗi lặp lại phải có "Báo lỗi" | `useDishSetupFlow` (chưa tính `reportable`) | Giống phòng chờ và vào phòng |
| V03 | Sheet Báo lỗi né bàn phím | `mobile/src/features/support/components/ReportErrorSheet.tsx` | Ô ghi chú và nút Gửi không bị che trên Android |
| V05 | Một lỗi chỉ hiện một lần | Quy tắc của `StatusNotice` cùng toast | Không còn toast trùng khối trên trang; xem ADR-026 trước |
| V06 | Mất kết nối báo lỗi mạng | Chỗ ánh xạ lỗi ở vào phòng và lịch sử, `shared/errors/` | Không còn "Có lỗi xảy ra" khi mất mạng |
| V08 | Người bị mời ra rời phòng chờ nhanh hơn | Realtime và polling của phòng chờ | Đo lại trên máy ảo |
| T08, T18 | Tắt nút Bắt đầu khi chỉ một người; "YouTube" không bị cắt ở chữ 200% | Phòng chờ; `NearbyPlacesSection.tsx` | Có test |
| Còn lại | T01, T02, T05–T07, T09–T13, T15–T17, D03 | [FINDINGS.md](pre-store-2026-11-30/FINDINGS.md) | |
| Kiểm thiếu | Ca HTTP cho "tránh món gần đây" sau xóa mềm; chụp lại Đổi mật khẩu ở chữ 200% nền tối | `scripts/gm20_canonical_http.mjs` | |

Cổng kiểm: trong `mobile/` chạy `npm run check`; ở gốc chạy `python scripts/validate_repository.py` và
`python -m unittest discover -s tests -p "test_*.py"` (đặt `PYTHONUTF8=1`). Đổi SQL thì thêm `0017+`, chạy
`python scripts/migration_baseline_check.py` và các job database.

### Phải có Trí quyết trước, AI không tự làm

| Việc | Câu hỏi | Đề xuất |
| --- | --- | --- |
| B06, xóa mềm mục cá nhân | App chỉ tạo mục cá nhân. Có xóa thật chúng không? | Migration `0017`: xóa thật mục cá nhân, chỉ ẩn mục nhóm. **Chưa được duyệt** |
| V13, ảnh AI trên thẻ | Thẻ bình chọn cắt mất chữ AI. Có thêm nhãn không? | Nhãn nhỏ "Ảnh AI" |
| B04, B05 | Sửa trước khi nộp? | Sửa cả hai |
| V09 | Lưu nháp thẻ chưa gửi khi ép dừng app? | Lưu vào outbox cục bộ |
| D07 (**Cao**, GM-47/GM-51) | Ai tải 234 file ảnh lên Storage và dựng bundle cuối? | Đã chốt 03/12: 506 ảnh commit trong repo, `npm run catalogue:push` tải và nạp (xem `docs/data/CATALOGUE_RELEASE.md`) |
| D08 (**Cao**) | Sửa schema `test_only` hay sửa spec §8? | Đã chốt 03/12: sửa schema (`0017`, `0018` của PR #209) và nạp bằng importer GM-51 với `test_only=false` |
| GM-50 (V04, B06) | Cập nhật chính sách và Data safety | Làm sau khi chốt B06 |
| Reset hosted, B03 (**Cao**) | Đã chọn reset, nhưng phải liệt kê dữ liệu rồi hỏi lại ngay trước khi làm | Sau đó kiểm job pg_cron `ie307-gm48-tick` |
| Key Google | Tách ba key? | Tách, giới hạn theo gói Android |

### Chưa làm được

- **APK/AAB (GM-59):** build cục bộ trên Windows lỗi đường dẫn dài ở bước native của `react-native-reanimated`; `subst`
  không giúp. Chưa mở bản release trên máy nào. Cần tài khoản EAS của Trí. Hỏi trước khi build trên dịch vụ ngoài.
- **Cần thiết bị, key hoặc tài khoản thật:** điện thoại USB, quét QR bằng camera thật, Places/Maps key (chưa thấy danh
  sách quán lần nào), Gmail và SMTP hosted, TalkBack.
- **Job GM-47 đọc ảnh Storage staging:** chưa chạy cho các commit push thẳng vì workflow chỉ chạy trên pull request, dù
  `ai-artwork.json` đã đổi.
- **PR mở #209, #216:** chưa chỉnh theo migration mới, chưa comment.
- **Tài liệu lệch quyết định:** AGENTS.md và TC-VOTE1-005 còn đòi nút thay thao tác quẹt; frame Figma 622:8962 chưa có
  nút xin vị trí; chưa báo Tâm việc đổi chữ ghi công ảnh AI.
- **Ghi công ảnh CC BY, CC BY-SA:** app chỉ ghi công ở màn món thắng; Trí bỏ màn ghi công (C10, xóa màn 03/12). Danh sách đầy đủ nằm trong `data-preparation/editorial/gm47-release/ATTRIBUTION.md`.

### Mã chưa gộp

- Nhánh `claude/card-price-badge` (đã push), commit `1e8a9a09`: bỏ dòng ghi công dài dưới từng món trên bục Top 3. Phần
  giá của nhánh đã vào `main`; commit này **chưa** vào, chưa review trong đợt này và có thể xung đột. Liên quan T06 và
  quyết định ghi công: hỏi Trí trước khi gộp.
- Trên máy của Trí còn 8 stash cũ, vài nhánh tạm cũ và thay đổi chưa commit trong các worktree của công cụ khác. Chúng
  không thuộc đợt này nên **không được push**.

## 1. Trạng thái

- Tới `1a23759d` (15:38), mọi sửa đổi mã đã push thẳng lên `main`, không mở PR (ngoại lệ ghi trong
  [AGENTS.md](../../../AGENTS.md), đoạn 30/11).
- Phiên làm việc gốc đã xong phần còn lại: rà ảnh chụp sau góp ý và đăng lại trang báo cáo (bản 2, cùng đường dẫn).
  Ai làm tiếp thì tự kiểm `git log` xem có commit mới hơn không.
- Hosted (`gcd-staging`, `gcd-production`) **chưa** được đụng tới.

## 2. Quyết định của Trí trong đợt này (phải giữ)

1. Gộp #223, #224, #221 vào `main`, kiểm lại toàn dự án trước khi bàn giao, sửa lỗi bằng cách push thẳng `main`.
2. Gộp migration theo chức năng, đánh số lại ([ADR-032](../../architecture/decisions/ADR-032-consolidated-migrations.md)).
3. Docker chỉ giữ hai stack: một chạy dự án thật, một để kiểm thử và bảo trì.
4. Góp ý giao diện: "Quên mật khẩu?" và "Gửi lại mã" là chữ bấm được; "Xóa tài khoản" ở cuối màn Cá nhân; màn đổi mật
   khẩu dùng liên kết chữ; thẻ Lịch sử có ảnh món; giá nằm ở góc ảnh thẻ bình chọn (màn kết quả không có dòng giá); hạn
   chế nút trên toàn app (mỗi màn một nút chính).
5. Làm thêm: nút xin vị trí, chữ ghi công "Ảnh tạo bằng AI", hỏi lại trước khi xóa lịch sử, viết hoa nhãn nhóm món.
6. **Không làm:** nút thay thao tác quẹt trên thẻ bình chọn, và màn ghi công ảnh.
7. Xóa lịch sử dùng **xóa mềm, chỉ ẩn ở người xóa**; thành viên khác vẫn giữ.
8. Reset hai project hosted rồi áp bộ migration mới: **đã chọn, nhưng phải liệt kê dữ liệu đang có và hỏi lại Trí ngay
   trước khi làm**. Từ giờ tới lúc đó không `db push` lên hosted.

## 3. Commit đã push (theo thứ tự)

| Commit | Nội dung |
| --- | --- |
| `0fc51404`, `25832b6f`, `f1e69aa3` | Gộp PR #223 (xóa tài khoản, liên kết pháp lý), #224 (EAS Android, phiên bản tối thiểu, Places), #221 (xử lý lỗi, báo lỗi) |
| `39a5f006` | Migration gộp 0001–0014; bộ cũ 0001–0070 chuyển sang `supabase/archive/migrations-2026-11/` |
| `5f9fc1b0` | Bản dev được tải ảnh QA từ loopback; bản release chỉ nhận https |
| `c76a1649` | `qa:start --release-bundle` nạp bundle phát hành vào stack QA |
| `054ccf07` | Giá ở kết quả không còn lộ UUID, ngày vi-VN, bộ lọc "Đã chốt", mã lỗi `MEMBERS_NOT_READY`/`REMOVE_LIMIT` |
| `f8cb0f7e` | Mở app lúc mất mạng, đăng nhập sau khi tạo khách lỗi, từ chối camera |
| `2f6bb988` | Bố cục ở 320dp với chữ 200% |
| `f3598df1`, `820fff7c` | Tuân thủ Google Play: tắt push từ xa mặc định, chặn quyền thừa, `allowBackup=false` |
| `15ff7b2f` | Test không còn chờ bằng thời gian ngủ cố định |
| `40e6394a` | `AppButton` có thêm biến thể `text` và `dangerText`; các hành động tài khoản phụ thành chữ |
| `0bf2ddb5` | Sắp lại màn Cá nhân; thẻ Lịch sử dùng ảnh món thắng |
| `a83a8126` | Giá thành nhãn ở góc ảnh thẻ bình chọn; bỏ dòng giá ở kết quả |
| `3a14ec39` | Toàn app: mỗi màn một nút chính, hành động phụ là chữ |
| `63ef8d6f` | Nút xin vị trí, hỏi lại khi vuốt xóa lịch sử và xóa bạn, viết hoa nhãn nhóm món |
| `8a932d83` | Data GM-47: ghi công 79 ảnh AI đổi thành "Ảnh tạo bằng AI" |
| `61b7abb8` | Cập nhật test case theo các thay đổi trên (CI đỏ từ `a83a8126` tới commit này) |
| `dfa2ab9b` | Migration 0015 (xóa mềm) và 0016 (bật tạo phòng) |
| `f4be23cb` | Lỗi N1 ở mục 5: đăng nhập xong không còn màn đăng nhập bên dưới Trang chủ |
| `918b589f` | Lỗi N2 ở mục 5: "Quán ăn gần đây" đọc được vị trí; có giới hạn 12 giây |
| `c87198e9` | Tài liệu này và đoạn trỏ tới nó trong AGENTS.md |
| `1a23759d` | Chữ bấm được trên nền tối chỉ đạt tương phản 3,9:1; thêm token màu `link` cho `AppButton` kiểu chữ |

## 4. Backend: điều phải biết khi làm tiếp

- **Migration kế tiếp là `0017_<nhóm>_<việc>.sql`.** Không sửa 0001–0016 đã push nếu đã áp lên project phục vụ app trên
  store. Xem [supabase/migrations/README.md](../../../supabase/migrations/README.md).
- **`0015_history_hide_per_member.sql`:** bảng `gm21_private.canonical_history_hidden(history_id, user_id)`; định nghĩa
  lại `gm20_canonical_private.dispatch`, `public.delete_history`, `public.dish_session`,
  `public.dish_session_before_gm42`, `public.dish_session_before_gm44`.
  - **Không** đưa điều kiện "đã ẩn" vào `gm06_canonical.history_visible`: trigger thu hồi đồng ý và luồng xóa tài khoản
    dùng hàm đó để xóa dòng thật. Đưa vào thì dòng bị ẩn sẽ bị xóa của cả nhóm.
  - Bảng đặt ở `gm21_private` vì script rollback lịch sử chạy `drop schema gm21_canonical_private`.
  - Ai thêm đường đọc lịch sử mới cho người dùng thì phải lọc bảng ẩn.
- **`0016_results_enable_new_sessions.sql`:** đặt `allow_new_sessions=true`. Trước đó DB dựng mới không tạo được phòng,
  vì 0014 tắt cờ và chỉ script QA bật. `scripts/backend-qa.mjs` nay chỉ kiểm cờ và báo
  `QA_SUPPLEMENT_CREATION_DISABLED`.
- **Đính chính:** thông điệp commit `dfa2ab9b` viết rằng cả nhóm mất bữa khi một người xóa. Điều đó chỉ đúng với mục
  lịch sử **nhóm**. App hiện tại chỉ bật đồng ý loại `personal`, nên chỉ tạo mục cá nhân và người dùng app chưa gặp.
  Mục nhóm chỉ có khi gọi API hoặc chạy script kiểm.
- **Hệ quả của xóa mềm:** mục cá nhân đã xóa (trước đây bị xóa thật) nay còn trong DB tới hết hạn 30 ngày. Tắt
  "Lưu lịch sử" vẫn xóa thật, kể cả dòng đang ẩn (đã kiểm trên `gcd-test`). Cần ghi vào chính sách và Data safety
  (GM-50).

## 5. Hai lỗi tìm thấy chiều 30/11 (đều có từ trước) và cách sửa

Trong trang báo cáo: N1 là V11, N2 là C11, lỗi màu chữ trên nền tối là V12.

### N1. Đăng nhập xong vẫn còn màn đăng nhập bên dưới Trang chủ

- Tái hiện: phiên hết hạn → "Đăng nhập lại" → màn Chào mừng → Đăng nhập → Đăng ký → Đăng nhập → đăng nhập.
- Biểu hiện: chữ thanh trạng thái trắng trên nền kem; nút Back ở Trang chủ quay lại màn Đăng ký rồi Đăng nhập.
- Nguyên nhân: `router.dismissTo('/')` khi `/` không có trong ngăn xếp chỉ thay màn trên cùng.
- Sửa: `mobile/src/app/account/[flow].tsx` dùng `dismissAll()` rồi `replace('/')`. Luồng `link` giữ nguyên.
- Test: `mobile/tests/component/accountSignInStack.test.tsx` (đã thấy trượt trước khi sửa).

### N2. "Quán ăn gần đây" không đọc được vị trí trên thiết bị

- Nguyên nhân: `LivePlacesRepository` tạo `new NativeLocationAdapter()` không truyền `expo-location`. Theo mã,
  `getCurrentCoordinates` luôn ném lỗi nên không bao giờ có tọa độ, kể cả khi đã cấp quyền.
- Nút "Cho phép vị trí" (thêm ở `63ef8d6f`) làm lộ thêm: sau khi từ chối quyền, lệnh xin quyền không trả về, nên nút
  đó, Google Maps, TikTok và YouTube bị khóa luôn.
- Sửa: `mobile/src/features/result/services/placesRepository.ts` dùng `createDefaultLocationAdapter()` và giới hạn 12
  giây khi lấy tọa độ.
- Test: `mobile/tests/unit/placesDeviceLocation.test.ts` (3 ca, đã thấy trượt trước khi sửa).
- Đã kiểm trên máy ảo: từ chối thì các nút dùng được và có "Mở cài đặt vị trí"; cấp quyền thì qua được bước lấy vị trí
  và chỉ còn "Mở Google Maps" vì máy không có Maps key. Chưa kiểm với Places key thật.

## 6. Đã kiểm gì

- **Job DB trên máy, trên bản 0015 cuối cùng hoặc DB sạch:** gm20, gm21, gm23 canonical, nâng cấp gm23, gm21 lịch sử
  bản cũ, gm17, dish-policy, dish-v4, gm06 (smoke, schema, canonical, HTTP, pgTAP), gm08, gm18, gm40 (100 ca), gm48 với
  pg_cron: đều đạt. `migration_baseline_check.py`: `identical`. Không chạy gm47 trên máy vì phải tải ảnh từ hosted.
- **CI trên `dfa2ab9b`:** mọi job xanh.
- **Python:** 751 test; 1 lỗi đã biết vì Windows không cho tạo symlink (`test_foreign_checkout_and_symlink_rejected`).
- **Mobile:** Jest toàn bộ 1656 đạt, 1 bỏ qua, chạy trên đúng nội dung mã của `1a23759d` (lượt 15:29–15:35).
  `tsc --noEmit`, ESLint trên các file của N1 và N2, `check:architecture` và validator đạt trước khi commit `f4be23cb`.
- **CI trên `c87198e9`** (gồm N1, N2) và **trên `1a23759d`** (gồm màu chữ): mọi job xanh.
- Sau `1a23759d`: `tsc --noEmit`, ESLint toàn bộ và `check:architecture` đạt trên đúng nội dung đó.
- **Máy ảo:** Expo Go trên `Medium_Phone_API_37.0` với `gcd-test` dựng lại từ migration 0001–0016. Ảnh `H01`–`H18` (đăng
  nhập, mã xác minh, Cá nhân, đổi mật khẩu, xóa tài khoản, Lịch sử có ảnh, hỏi lại khi xóa, phòng chờ, thẻ bình chọn
  có giá, kết quả, xin vị trí) và `H20`–`H34` (chữ 200% trên 320dp nền tối, Cá nhân của khách, vào phòng, trước và
  sau khi sửa N1) nằm ở `.work/full-test/shots/`, chỉ có trên máy của Trí.
- Trên app, tắt "Lưu lịch sử" xóa thật cả dòng đang ẩn; xóa mục của một người không đụng mục của người kia.

## 7. Việc còn mở

### Chờ Trí quyết

- **Xóa mềm cho mục cá nhân (B06):** lý do chọn xóa mềm là để thành viên khác vẫn giữ bữa, nhưng app chỉ tạo mục cá
  nhân. Với người dùng app, 0015 chỉ khiến dữ liệu họ đã xóa còn lưu tới hết hạn. Chờ Trí chọn: `0017` xóa thật mục cá
  nhân và chỉ ẩn mục nhóm, hoặc giữ nguyên. Chưa được chọn thì không viết 0017.
- **GM-50 (V04, B06):** khai thêm `platform`, phiên bản hệ điều hành, `install_id` khi báo lỗi; ghi rõ xóa mềm.
- **D07:** tải 234 file ảnh lên Storage rồi dựng bundle cuối (GM-47/GM-51, việc của Tâm). Chưa làm thì hosted còn 117
  món dùng ảnh minh họa nhóm.
- **D08:** schema bắt buộc `test_only`, spec §8 yêu cầu bỏ `test_demo` trước khi phát hành.
- **V13:** thẻ bình chọn cắt ảnh về 16:10 nên **mất hẳn** chữ "Minh hoạ do AI làm" in sát đáy ảnh AI (ảnh `H12`). Thẻ
  không còn dấu hiệu nào cho biết đó là ảnh AI. Đề xuất: nhãn nhỏ "Ảnh AI" trên thẻ. Chưa thêm.
- **B04, B05:** giới hạn gửi báo lỗi ẩn danh lách được; Edge Function xóa tài khoản không tự kiểm mật khẩu ở server.
- **V09:** ép dừng app giữa vòng 1 mất các thẻ đã quẹt chưa gửi.
- Tách key Google (Places, Maps Embed, Static Maps đang chung một key).

### Lỗi còn mở

| Mã | Nội dung |
| --- | --- |
| V01 | Tạo phòng lỗi chỉ có toast thoáng qua, không có "Báo lỗi" |
| V03 | Sheet Báo lỗi không né bàn phím |
| V05 | Một lỗi hiện hai lần (toast và khối trên trang) |
| V06 | Mất kết nối hiện "Có lỗi xảy ra" thay vì lỗi mạng |
| V08 | Người bị mời ra còn ở phòng chờ 13–25 giây |
| T01, T02 | Không vào được màn hướng dẫn; logo "G" ở màn đăng nhập mất nền xanh |
| T05–T07 | Nền đỏ vuốt xóa lòi quanh dòng bạn bè; chữ ghi công ở bục Top 3 lệch; nút "Lưu thay đổi" khi đang tạo phòng mới |
| T08 | Bắt đầu một mình: nút Bắt đầu vẫn bật |
| T09–T13 | Toast hết hạn, chữ "đủ người", Trang chủ không tự cập nhật, lời mời hết hạn còn nút, nút đỏ khi rời màn bình chọn |
| T15–T17 | Nhãn nhóm dài ngắt giữa chữ; báo lỗi thiếu `http_status`; camera hỏng cũng hiện "Camera bị từ chối" |
| T18, T19 | Chữ 200%: nút "YouTube" ở kết quả bị cắt; nền tối còn vài chục chỗ dùng `primary` làm màu chữ (3,9:1) |
| D01, D03–D06 | 11 ảnh thiếu trên máy này; ghi công còn sót chữ thừa; ảnh AI độn dải mờ; ảnh "Bún riêu chay" nghi sai món; giá ngoại lệ |
| D09–D11 | 79 ảnh AI chưa khai công cụ và điều khoản; 88% dòng giá không rõ đơn vị; artwork không có thumbnail, không bắt buộc https |
| B03 | **Cao:** trên hosted phải kiểm pg_cron và job `ie307-gm48-tick`, thiếu thì không chuyển vòng, không dọn dữ liệu |
| B07–B09 | Quyền anon thừa ở `list_friends`, hợp đồng cũ còn mở; mọi lệnh `dish_session` khóa chung một dòng; token push bị chiếm, phòng 2 người suy được phiếu |

Bản đầy đủ: [FINDINGS.md](pre-store-2026-11-30/FINDINGS.md). Ảnh bằng chứng không có trong repo.

### Chưa làm

- Màn đổi mật khẩu ở chữ lớn nền tối chưa chụp lại sau khi sửa màu (màu mới chỉ chụp ở màn đăng nhập).
- Build APK/AAB (GM-59). Build cục bộ trên Windows lỗi đường dẫn dài ở bước native; nên dùng EAS.
- Điện thoại thật, Places key thật, gửi mail qua Gmail thật và SMTP hosted, TalkBack.
- Bộ lọc "tránh món gần đây" sau xóa mềm chưa có ca kiểm riêng.
- PR đang mở #209 và #216 cần chỉnh theo bộ migration mới; chưa comment lên PR.
- Báo Tâm: chữ ghi công trong `data-preparation/editorial/gm47-release/ai-artwork.json` đã đổi.
- Frame Figma 622:8962 không có nút xin vị trí, app đã thêm.
- AGENTS.md và TC-VOTE1-005 vẫn đòi nút thay thao tác quẹt, trái với quyết định số 6; chưa sửa.
- Ảnh CC BY và CC BY-SA đòi ghi công, app chưa đáp ứng do quyết định số 6.

Trang báo cáo: <https://claude.ai/artifact/YKcvZFGJUbma1fgzccJVG1> (bộ dựng `.work/full-test/build_report.py`).
Trang soát data 253 món: <https://claude.ai/artifact/9tcyRURk6MwzB7zGc4h8Hd>.

## 8. Môi trường trên máy của Trí

- Sau khi pull, reset DB local một lần: `npm run backend:start` rồi `npm run backend:reset:local -- --confirm-local`.
- Hai stack: `gcd-main` (cổng 54401, không dữ liệu thử) và `gcd-test` (cổng 54501, proxy giả lỗi 54505). Lệnh ở
  `.work/stacks/README.md`; script ở `.work/` không nằm trong git.
- Chạy Metro **không** đặt `CI=1`, nếu đặt thì Metro không theo dõi file và app chạy mã cũ.
- Script Python đọc catalogue cần `PYTHONUTF8=1`.
- `mobile/.env.local` quyết định app trỏ vào stack nào (`node .work/stacks/stack.mjs env main|test`).
- Máy 12 GB RAM: tạm dừng container của hai stack trước khi chạy job DB.
- `gm47-storage-with-illustrations.zip` ở gốc repo cố ý không commit.

## 9. Điều không được làm

- Không đưa secret hay `service_role` vào client; không log phiếu bầu hay token; bằng chứng không chứa mật khẩu, OTP,
  token.
- Không dùng ảnh không rõ quyền; ảnh AI chỉ theo ADR-031.
- Không nhập liệu vào DB ứng dụng hay production; chỉ dùng QA tự dựng.
- Không tự ghi approval, Status hay Done.
- Không `db push` lên hosted khi chưa được Trí xác nhận lại.
