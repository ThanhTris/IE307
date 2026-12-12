# Bàn giao kỹ thuật: Cỡ chữ lớn, Hệ thống thông báo lỗi & 5 cải tiến UI/UX (2026-12-11)

Tài liệu này tổng hợp đầy đủ các thay đổi hiện có trong working tree của repo `c:\Code\IE307\Project` (chưa commit/push) để AI hoặc thành viên kế nhiệm đọc và nắm ngay bối cảnh, phạm vi code, quyết định của chủ dự án và kết quả kiểm chứng thực tế.

---

## 1. Trạng thái Git & Môi trường hiện tại

- **Nhánh:** `main` (`ahead 40` so với `origin/main`, nằm trong ngoại lệ đợt ổn định trước store theo `AGENTS.md`).
- **Trạng thái working tree:** `66` file đã chỉnh sửa (`+676 / -300` dòng), `1` file mới (`mobile/src/shared/ui/icons/IconBadge.tsx`), **chưa `git commit` và chưa `git push`**.
- **File untracked ngoài phạm vi (KHÔNG ĐỘNG TỚI):** `gm47-storage-with-illustrations.zip`.
- **Môi trường local đã dọn sạch:**
  - Đã tắt toàn bộ daemon QA nền (`images`, Expo Metro, `functions-gateway`, `gm65_fault_proxy`, `dish_policy_worker`).
  - Đã khôi phục `mobile/.env.local` về cấu hình ban đầu và xóa `.work/stacks/fault-rule.json`.
  - Switch `"Chọn món bằng nút bấm"` trên thiết bị test đã được đưa về mặc định (`false` — chế độ vuốt).
- **Ghi chú về PR #216 vs PR #221:**
  - PR #216 là PR khác, không chứa hệ thống thông báo lỗi mới.
  - Hệ thống thông báo lỗi 5 tầng thuộc **PR #221 (`GM-65`)** đã được gộp trước đó vào `main` và được hợp nhất/nâng cấp thêm trong đợt làm việc này.

---

## 2. Tóm tắt 3 đợt công việc đã thực hiện

### Đợt A — Hoàn thiện UI cỡ chữ lớn (`130%`–`200%`, `large-text-3`)

Mục tiêu: bảo đảm mọi màn hình, modal, sheet, header và form đều hiển thị trọn vẹn, không cắt chữ, không tràn khung và không bị khóa cuộn khi tăng cỡ chữ hệ thống lên `130%`–`200%`.

- Chuẩn hóa helper cỡ chữ lớn trong `mobile/src/shared/lib/textScale.ts` và áp dụng nhất quán `useLargeTextLayout` (gồm cờ `large`, `compact`, `scale`).
- Cập nhật bố cục co giãn / cho phép cuộn dọc / xếp chồng nút khi `large` trên các nhóm màn:
  - **Tài khoản & Xác thực:** `AccountFormFrame.tsx`, `PasswordField.tsx`, `AccountAccessScreen.tsx`, `AccountEditScreen.tsx`, `DeleteAccountScreen.tsx`, `ProfileSettings.tsx`.
  - **Tạo phòng & Cài đặt phòng:** `ScheduleSheet.tsx`, `SetupFriendsSheet.tsx`, `SetupShortageDialog.tsx`, `DishCount.tsx`, `FormField.tsx`, `PreferenceChoice.tsx`.
  - **Phòng chờ & Tham gia phòng:** `LobbyScreen.tsx`, `JoinRoomScreen.tsx`, `RoomQrModal.tsx`, `AvatarRow.tsx`.
  - **Bình chọn & Hướng dẫn:** `FlashcardRoundView.tsx`, `RoundTwoDishRow.tsx`, `RoundTwoNotice.tsx`, `RoundWaitingView.tsx`, `FinalRoundScreen.tsx`, `VoteScreen.tsx`, `TutorialScreen.tsx`, `TutorialSampleCard.tsx`, `TutorialRoundTwoScene.tsx`.
  - **Kết quả, Lịch sử, Hộp thư, Bạn bè & Header dùng chung:** `ResultLinksSection.tsx`, `HistoryScreen.tsx`, `InboxRow.tsx`, `InboxScreen.tsx`, `FriendsScreen.tsx`, `AppHeader.tsx`, `AppIcon.tsx`.
- Cập nhật tài liệu bằng chứng `docs/evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/large-text-3/README.md`.

### Đợt B — Thống nhất UI thông báo lỗi 5 tầng (PR #221 / `GM-65` + nâng cấp `U1`–`U6`)

Mục tiêu: thống nhất ngôn ngữ thị giác cho 5 tầng phản hồi (Toast, Notification Banner, Inline Status Notice, Full-state Error Recovery / Collection State, Report Error Sheet) và tối ưu cho cả cỡ chữ lớn lẫn Dark Mode.

- **Component mới:** `mobile/src/shared/ui/icons/IconBadge.tsx` (export qua `mobile/src/shared/ui/index.ts`) — huy hiệu icon tròn đồng bộ theo semantic tone (`error`, `warning`, `info`, `success`, `neutral`).
- **Nâng cấp các component phản hồi dùng chung:**
  - `Toast.tsx`: phân cấp 2 tầng rõ ràng, hỗ trợ wrap chữ khi cỡ chữ lớn.
  - `NotificationBanner.tsx`: banner thông báo sự kiện server (lời mời kết bạn, rủ ăn, kết quả chốt) tách bạch khỏi toast lỗi API (theo ADR-026).
  - `StatusNotice.tsx`: dùng `IconBadge`, hỗ trợ bố cục co giãn khi cỡ chữ lớn.
  - `ErrorRecovery.tsx` & `CollectionState.tsx`: leo thang nút trợ giúp dần (retry trước, lặp lỗi mới hiện nút `Báo lỗi & trợ giúp`), tương thích cỡ chữ lớn.
  - `ReportErrorSheet.tsx`: sheet báo lỗi/góp ý gọn gàng, hỗ trợ đính kèm ngữ cảnh lỗi gần nhất, nút chọn loại dùng màu tương phản cao trên Dark Mode.
- **Tích hợp đồng bộ trên các màn hình lỗi/trạng thái đặc biệt:**
  - `FriendsScreen.tsx`, `InboxScreen.tsx`, `GuestFeatureNotice.tsx`, `RequireActiveSession.tsx`, `GuestSessionExpiredScreen.tsx`, `UpdateRequiredScreen.tsx`, `JoinEntryProblem.tsx`, `JoinRoomScreen.tsx`, `VoteScreen.tsx`, `RoundWaitingView.tsx`.

### Đợt C — 5 cải tiến UI/UX theo phê duyệt trực tiếp của chủ dự án (2026-12-11)

Sau khi chụp và rà soát toàn bộ luồng app (Light/Dark, 100%/200%, luồng phòng 2 người, lỗi 503), chủ dự án chốt thực hiện đúng 5 hạng mục sau:

1. **Màn hình Lịch sử (`mobile/src/features/history/screens/HistoryScreen.tsx`):**
   - Sửa thanh lọc phân đoạn `Tất cả | Đã chốt | Chưa chốt`: bỏ giới hạn độ rộng gây cắt `"Đã chốt"` thành `"Đã"`, dùng track `colors.soft` và pill đang chọn `colors.primary` + chữ `colors.onPrimary` sắc nét ở Dark Mode.
   - Rút gọn thanh bật/tắt lưu lịch sử thành đúng 1 hàng **`Lưu lịch sử bữa ăn`** (bỏ dòng chú thích dài 30 ngày).
2. **Tăng độ tương phản màu xanh Dark Mode & Stepper:**
   - Chuyển màu nhấn trạng thái đang chọn trên Dark Mode từ `colors.primary` sang `colors.link` (`#46C34F` ở Dark Mode, giữ `#238633` ở Light Mode) tại:
     - `mobile/src/shared/ui/forms/PreferenceChoice.tsx` (pill bộ lọc, loại báo lỗi `"Báo lỗi ✓"`, v.v.).
     - `mobile/src/features/context/components/SetupChoice.tsx` (icon/viền chọn buổi ăn, ngân sách).
     - `mobile/src/features/context/components/SetupCheckboxRow.tsx`.
     - `mobile/src/shared/ui/forms/DishCount.tsx` (slider + nút `-`/`+` dạng `inline` có nền `colors.soft` và viền `borderWidth: 1` rõ nét).
     - `mobile/src/features/voting/components/SwipeDishCard.tsx` (icon đồng xu giá món và icon thẻ thông tin trên `DishCardFace`).
3. **Bục Top 3 Kết quả — CHỈ đổi màu cho Dark Mode:**
   - Cập nhật 6 file SVG `mobile/assets/brand/result/rank-{1,2,3}-{base,laurel}.svg` dùng `currentColor` (được `react-native-svg` v15.16.0 hỗ trợ native).
   - Cập nhật `mobile/src/shared/ui/result/ResultPodiumGraphic.tsx`:
     - **Light Mode:** giữ nguyên 100% bảng màu cũ.
     - **Dark Mode:** bục `#1` dùng `#238633` + vòng nguyệt quế `#8CE395` + chữ trắng; bục `#2` & `#3` dùng nền tối `#252C38` + vòng nguyệt quế `#2E7D3E` + số trắng + điểm màu muted.
   - Cập nhật icon `(i)` trong `mobile/src/features/result/screens/DishResultScreen.tsx` dùng `colors.link` cho rõ trên Dark Mode.
   - Không thay đổi bất kỳ bố cục, cấu trúc hay nội dung chữ nào của màn Kết quả.
4. **Phòng chờ (`mobile/src/features/rooms/screens/LobbyScreen.tsx`):**
   - Rút ngắn nhãn nút `"Chia sẻ lời mời"` → `"Chia sẻ"` để cân đối trên đúng 1 dòng cùng nút `"Hiện QR"`.
5. **Switch đổi chế độ chọn món Vòng 1 (Vuốt mặc định ↔ 3 nút bấm):**
   - Thêm tùy chọn `buttonVoting: boolean` (mặc định `false`, lưu trong `AppPreferences`) tại `mobile/src/shared/lib/AppPreferences.tsx`.
   - Thêm dòng công tắc **`Chọn món bằng nút bấm`** (mô tả: `"Đổi thao tác vuốt ở Vòng 1 sang 3 nút bấm"`) trong mục `Cài đặt` tại `mobile/src/features/account/components/ProfileSettings.tsx`.
   - Cập nhật `mobile/src/features/voting/components/FlashcardRoundView.tsx`:
     - Khi `buttonVoting === false` (mặc định): giữ nguyên `SwipeDishCard` thuần túy, không trộn nút bấm vào màn vuốt.
     - Khi `buttonVoting === true`: thay thẻ vuốt bằng `DishCardFace` tĩnh + 3 nút **`Không ăn` / `Muốn ăn` / `Ăn được`** (khớp 100% hướng thao tác: Trái = Vuốt trái, Giữa = Chạm 2 lần, Phải = Vuốt phải), đồng thời bật cuộn dọc cho `CardStack` (`large || useButtons`) để không bị khuất nút trên màn hình nhỏ.

---

## 3. Ranh giới & Điều KHÔNG ĐƯỢC LÀM (Chủ dự án đã chốt)

AI kế nhiệm **bắt buộc tôn trọng** các quyết định sau của chủ dự án trừ khi có chỉ đạo mới:

1. **Không sửa `HomeScreen.tsx`**, không thay `BrandLogo` hay `AvatarRow` trên Trang chủ.
2. **Không ghim (sticky) nút CTA** trên `DishSetupFrame.tsx` — giữ nút ở cuối trang cuộn để người dùng chọn xong các mục mới bấm.
3. **Không trộn 3 nút bấm vào chung với chế độ vuốt mặc định** ở Vòng 1; người dùng muốn bấm nút thì bật switch trong `Cài đặt`.
4. **Không thêm mục "Gợi ý quán gần bạn"**, không gọi Google Places, không thêm bản đồ nhúng hay xin quyền vị trí (ADR-033).
5. **Không đổi bố cục/nội dung màn `Kết quả`** — chỉ giữ chỉnh màu Dark Mode đã làm.
6. **Không thêm lại dòng chú thích dài 30 ngày** ở thanh `"Lưu lịch sử bữa ăn"` trên `HistoryScreen`.
7. **Không động vào `gm47-storage-with-illustrations.zip`**.
8. **Không tự `git commit` hoặc `git push`** khi chưa có yêu cầu trực tiếp từ chủ dự án.

---

## 4. Danh sách file đã thay đổi (66 sửa + 1 mới)

### Assets (6 file)
- `mobile/assets/brand/result/rank-1-base.svg`
- `mobile/assets/brand/result/rank-1-laurel.svg`
- `mobile/assets/brand/result/rank-2-base.svg`
- `mobile/assets/brand/result/rank-2-laurel.svg`
- `mobile/assets/brand/result/rank-3-base.svg`
- `mobile/assets/brand/result/rank-3-laurel.svg`

### Shared UI & Lib (15 file: 14 sửa + 1 mới)
- `mobile/src/shared/ui/icons/IconBadge.tsx` *(mới)*
- `mobile/src/shared/ui/index.ts`
- `mobile/src/shared/lib/AppPreferences.tsx`
- `mobile/src/shared/lib/textScale.ts`
- `mobile/src/shared/ui/feedback/CollectionState.tsx`
- `mobile/src/shared/ui/feedback/ErrorRecovery.tsx`
- `mobile/src/shared/ui/feedback/NotificationBanner.tsx`
- `mobile/src/shared/ui/feedback/StatusNotice.tsx`
- `mobile/src/shared/ui/feedback/Toast.tsx`
- `mobile/src/shared/ui/forms/DishCount.tsx`
- `mobile/src/shared/ui/forms/FormField.tsx`
- `mobile/src/shared/ui/forms/PreferenceChoice.tsx`
- `mobile/src/shared/ui/icons/AppIcon.tsx`
- `mobile/src/shared/ui/layout/AppHeader.tsx`
- `mobile/src/shared/ui/result/ResultPodiumGraphic.tsx`
- `mobile/src/shared/ui/room/AvatarRow.tsx`

### Features (37 file)
- **Account:** `AccountFormFrame.tsx`, `PasswordField.tsx`, `ProfileSettings.tsx`, `AccountAccessScreen.tsx`, `AccountEditScreen.tsx`, `DeleteAccountScreen.tsx`
- **Auth:** `GuestFeatureNotice.tsx`, `RequireActiveSession.tsx`
- **Context / Setup:** `ScheduleSheet.tsx`, `SetupCheckboxRow.tsx`, `SetupChoice.tsx`, `SetupFriendsSheet.tsx`, `SetupShortageDialog.tsx`
- **Friends & Inbox & History:** `FriendsScreen.tsx`, `HistoryScreen.tsx`, `InboxRow.tsx`, `InboxScreen.tsx`
- **Home & Tutorial & Release:** `TutorialRoundTwoScene.tsx`, `TutorialSampleCard.tsx`, `GuestSessionExpiredScreen.tsx`, `TutorialScreen.tsx`, `UpdateRequiredScreen.tsx`
- **Result:** `ResultLinksSection.tsx`, `DishResultScreen.tsx`
- **Rooms:** `JoinEntryProblem.tsx`, `RoomQrModal.tsx`, `JoinRoomScreen.tsx`, `LobbyScreen.tsx`
- **Support:** `ReportErrorSheet.tsx`
- **Voting:** `FlashcardRoundView.tsx`, `RoundTwoDishRow.tsx`, `RoundTwoNotice.tsx`, `RoundWaitingView.tsx`, `SwipeDishCard.tsx`, `FinalRoundScreen.tsx`, `VoteScreen.tsx`

### Tests & Docs (9 file)
- `mobile/tests/component/dishResultPodium.test.tsx`
- `mobile/tests/component/feedbackRules.test.tsx`
- `mobile/tests/component/guestEntryScreen.test.tsx`
- `mobile/tests/component/largeText.test.tsx`
- `mobile/tests/component/profileScreen.test.tsx`
- `mobile/tests/component/reportErrorSheet.test.tsx`
- `mobile/tests/component/socialAndHistoryScreens.test.tsx`
- `mobile/tests/component/votingScreens.test.tsx`
- `docs/evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/large-text-3/README.md`

---

## 5. Kết quả kiểm thử & kiểm chứng thực tế

### Kiểm thử tự động (tất cả ĐẠT)
- **Jest (`mobile`):** `128/128` suite hoạt động đạt (`1686` test pass; suite live `gm32OutboxLive` skip theo mặc định). Sau lần tinh chỉnh cuối cho `SwipeDishCard.tsx` và `FlashcardRoundView.tsx`, chạy lại `votingScreens.test.tsx` + `largeText.test.tsx` đạt `76/76` test.
- **Typecheck (`npm run typecheck`):** `0` lỗi.
- **Lint (`npm run lint`):** `0` lỗi, `0` cảnh báo.
- **Architecture (`npm run check:architecture`):** `Architecture boundaries OK`.
- **Repository & Docs checks:** `python scripts/validate_repository.py` và `python scripts/task_readiness.py --check-docs` đều đạt.

### Kiểm chứng trực quan trên Android Emulator (`emulator-5554`)
Đã chạy Expo Go nối với stack QA local thật (`images` + `functions-gateway` + `gm65_fault_proxy` + `dish_policy_worker`) và xác nhận bằng ảnh chụp thực tế:
- **Lịch sử (Dark 100%):** `Tất cả | Đã chốt | Chưa chốt` không cắt chữ, pill xanh sắc nét; `"Lưu lịch sử bữa ăn"` gọn 1 dòng.
- **Tạo phòng (Dark 100%):** icon `"Ăn trưa"` / `"Không giới hạn"` xanh `#46C34F` sáng rõ, nút `-` / `+` có viền/nền nổi bật, CTA giữ cuối trang cuộn.
- **Báo lỗi (Dark 100%):** pill `"Báo lỗi ✓"` xanh `#46C34F` tương phản rõ.
- **Phòng chờ (Dark 100%):** `"Chia sẻ"` và `"Hiện QR"` cân đối trên 1 hàng.
- **Cài đặt & Vòng 1 (Dark 100%):** mặc định Tắt hiển thị chế độ vuốt thuần túy; bật `"Chọn món bằng nút bấm"` chuyển sang thẻ tĩnh + 3 nút `Không ăn` / `Ăn được` / `Muốn ăn`, icon giá & tag sáng `#46C34F`.
- **Bục Top 3 Kết quả (Dark 100%):** chốt luồng phòng 2 người thực tế (Vòng 1 → Vòng 2 → Kết quả); bục `#1` xanh `#238633` + vòng nguyệt quế `#8CE395`, bục `#2`/`#3` nền tối `#252C38`, icon `(i)` xanh `#46C34F`.

### Danh sách ảnh đối chiếu TRƯỚC | SAU (lưu trong repo)

Toàn bộ `13` ảnh bằng chứng đã được lưu tại `docs/evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/`:

| Nhóm | Hạng mục đối chiếu | Tệp ảnh |
| --- | --- | --- |
| **Đợt C (5 cải tiến duyệt cuối)** | TRƯỚC / SAU: Lịch sử, Tạo phòng (Stepper + Xanh Dark Mode) & Bục Top 3 Kết quả | [verify_after_01_dark_fixes.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/verify_after_01_dark_fixes.png) |
| **Đợt C (5 cải tiến duyệt cuối)** | TRƯỚC / SAU: Báo lỗi Dark Mode, Phòng chờ `"Chia sẻ"`, Cài đặt Switch & Vòng 1 (Vuốt vs 3 nút bấm) | [verify_after_02_report_lobby_voting.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/verify_after_02_report_lobby_voting.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Trang chủ — Badge & nút đầu trang (200%) | [ba_00_home_badge_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_00_home_badge_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Tài khoản — Ô nhập & mật khẩu (200%) | [ba_01_account_inputs_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_01_account_inputs_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Vào phòng & Quét QR (200%) | [ba_02_join_qr_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_02_join_qr_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Lịch sử — Dòng thông tin (200%) | [ba_04a_history_inforow_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_04a_history_inforow_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | SAU: Hộp thoại xác nhận xóa (200%) | [ba_04b_delete_dialog_after_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_04b_delete_dialog_after_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Toast phản hồi 2 tầng (200%) | [ba_06_toast_two_tier_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_06_toast_two_tier_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | SAU: Sheet Báo lỗi / Góp ý (200%) | [ba_07_report_sheet_after_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_07_report_sheet_after_200.png) |
| **Đợt A+B (Cỡ chữ 200% & Lỗi 5 tầng)** | TRƯỚC / SAU: Bạn bè — Nút trợ giúp leo thang khi lặp lỗi 503 (200%) | [ba_08_friends_progressive_help_200.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/ba_08_friends_progressive_help_200.png) |
| **Kiểm chứng tổng thể** | Ma trận Sáng / Tối × Cỡ chữ 100% / 200% | [audit_07_theme_and_scale_matrix.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/audit_07_theme_and_scale_matrix.png) |
| **Kiểm chứng tổng thể** | Luồng phòng 2 người E2E (Tạo phòng → Vòng 1 → Vòng 2 → Kết quả) | [audit_08_e2e_room_flow_strip.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/audit_08_e2e_room_flow_strip.png) |
| **Kiểm chứng tổng thể** | Tổng hợp các trạng thái lỗi thực tế (503, lỗi nhập mã, báo lỗi) | [audit_09_error_states_strip.png](../../evidence/roadmap-v2/GM-58/ui-polish-2026-12-09/handoff-2026-12-11/audit_09_error_states_strip.png) |

---

## 5b. Đợt chỉnh theo góp ý trực tiếp của chủ dự án (12/12/2026)

Trí xem app trên 2 máy qua Expo Go và yêu cầu trực tiếp các thay đổi dưới đây. Chúng thay thế các điều cấm tương ứng ở mục 3, **chỉ trong phạm vi nêu ở đây**; phần còn lại của mục 3 giữ nguyên.

| Yêu cầu của Trí | Thay đổi | Điều cấm ở mục 3 liên quan |
| --- | --- | --- |
| Nút "Tạo phòng"/"Tham gia phòng" bo quá tròn | `scaledStyles.ts`: chỉ coi là viên thuốc khi `minHeight > 0`. Không sửa `HomeScreen.tsx`. | Điều 1 (chỉ riêng bo góc) |
| Ba nút Vòng 1 cần hiệu ứng, "Muốn ăn" ở giữa | `ButtonVoteCard.tsx` + `VoteChoiceRow.tsx` dùng chung với hướng dẫn; dấu chọn, con dấu trên thẻ, thẻ trượt đi. Vuốt vẫn là mặc định, không trộn nút vào chế độ vuốt. | Điều 3 giữ nguyên |
| Dấu ? ở Vòng 1 | Một hộp giải thích cả hai cách chọn, điểm và chỗ đổi chế độ. | — |
| Cỡ chữ "Lớn" phải đổi mọi màn | `appTextScales.large` 1.15 → 1.3 (người đã chọn "Lớn" nhận mức mới). | — |
| Hướng dẫn chưa rõ, bỏ "Bỏ qua", iOS vuốt phải thành quay lại | Văn bản 2 dòng mỗi bước, bỏ nút Bỏ qua, tắt cử chỉ quay lại của route `tutorial`. | — |
| Đổi mật khẩu hiện "Ít nhất 8 ký tự" khi chưa nhập | Bỏ dòng gợi ý. | — |
| "Rủ ăn" xuống dòng khi chữ lớn, "Cùng ăn" chữ nhỏ, xếp hạng quá sát | `NameWithAction` (nút cùng hàng khi đủ chỗ), chữ "Cùng ăn" 18/15, hàng xếp hạng ở cỡ lớn tách dòng. | — |
| Nút Báo lỗi phải đỏ | `variant="danger"` với `dangerStrong`. | — |
| Màn Kết quả nền tối bị chìm | Chỉ màu: thẻ "Cùng ăn", chip, nút TikTok/YouTube, bục hạng 2–3 dùng token `lineStrong`/`softRaised`; chữ "Cùng ăn" to hơn. Bố cục giữ nguyên. | Điều 5 (chỉ màu và cỡ chữ) |

Kiểm tra: Jest, typecheck, lint, kiểm kiến trúc đạt; AVD đã xem Vòng 1, hướng dẫn, Kết quả nền tối, Trợ giúp. **Chưa xem trên máy thật:** Kèo nhanh/Bạn bè/Lịch sử khi đăng nhập (AVD chỉ có tài khoản khách), iPad, và vuốt phải trên iOS.

### 5c. Đợt chỉnh thứ hai ngày 12/12/2026 (Trí kiểm trên iPhone và Android)

Cũng là yêu cầu trực tiếp của Trí; chúng thay các điều cấm ở mục 3 chỉ trong phạm vi nêu ở đây.

| Yêu cầu của Trí | Thay đổi | Ghi chú |
| --- | --- | --- |
| Hướng dẫn bước 3: phải vuốt trái, chạm 2 lần, vuốt phải thì mới bấm được "Tiếp"; card không được nhảy lên xuống (iOS) | `TutorialScreen.tsx` khóa "Tiếp" tới khi đủ 3 cử chỉ trên card (nút bên dưới không tính, trừ khi bật trình đọc màn hình); `useTutorialCardMotion.ts` và `SwipeDishCard.tsx` chỉ chạy ngang (`y = 0`) và giữ cử chỉ, ScrollView tắt nảy (`bounces`, `overScrollMode`). Bỏ dấu tick ở dòng chú thích (`VoteChoiceRow.tsx`, viền luôn 2px). | Android không nảy nên Trí chỉ thấy ở iOS; chưa chạy được iOS trên máy này. |
| Tiêu đề "Kèo nhanh" thành "Kèo nhanh với bạn" ở mọi cỡ chữ | `HomeScreen.tsx` | Sửa `HomeScreen.tsx` theo yêu cầu trực tiếp. |
| Báo lỗi `GCD-EA42D63787` (iOS, `room/vote`, `submit_ballot`, `UNKNOWN_ERROR`) | `mapErrorHelper` nhận thêm các lỗi mạng kiểu iOS ("timed out", "connection was lost", "Load failed"...) thành `NETWORK_ERROR`; `VoteScreen` gửi kèm `requestId` khi báo lỗi. | **Chưa xác định nguyên nhân gốc** vì không chạy được iOS. Cần Trí thử lại trên iPhone; báo lỗi mới sẽ có `requestId` để tra. Vòng 2 (`FinalRoundScreen`) chưa gửi `requestId`. |
| "Lịch sử báo lỗi" có thanh trạng thái, đặt cạnh "Trợ giúp & báo lỗi" | Migration `0021_support_error_report_status.sql` (cột `reply`, `status_updated_at`; RPC `error_report_status`, `gm65_admin_update_error_report`; `gm65_admin_list_error_reports` trả thêm `reply`); app: `errorReportHistory.ts`, `ErrorReportHistoryScreen.tsx`, `ReportStatusBar.tsx`, route `report-history`, hàng "Lịch sử báo lỗi" trong sheet Trợ giúp. Lệnh trả lời báo lỗi ở `docs/ops/SUPABASE_HOSTED_RUNBOOK.md`. | **Chưa áp 0021 lên staging/production** (cần Trí đồng ý ngay lúc áp). Trước đó màn lịch sử chỉ hiện "Đã gửi" cho mọi báo lỗi vì RPC chưa có. |
| Bấm ngoài modal để tắt, thêm lớp phủ cho nổi | `SheetDialog.tsx` bật `dismissOnBackdrop` cho mọi hộp thoại; màu phủ chung `overlayColors` (0,5 sáng, 0,65 tối); viền `lineStrong` ở nền tối; bỏ lớp phủ xanh của `SetupConfirmDialog`; `RoomQrModal` cùng màu; `ReportErrorSheet` là sheet 90% chiều cao có lớp phủ bấm để tắt. | `WinnerCelebration` giữ lớp phủ riêng 0,72. |
| Vuốt từ mép trái hoặc phải để quay lại, chỉ vài trang con, tắt ở flashcard | `EdgeSwipeBack.tsx` bọc `Stack` ở `_layout.tsx`, bật theo danh sách ở `bootstrap/edgeSwipeRoutes.ts` (tài khoản, xóa tài khoản, cài đặt thông báo, hộp thư, chi tiết hộp thư, lịch sử báo lỗi, tham gia phòng). Cử chỉ quay lại gốc của iOS đã tắt toàn app để hai cử chỉ không chạy cùng lúc, nên phòng chờ, chọn món và kết quả không còn vuốt quay lại trên iOS. `backGuard.ts` chặn vuốt khi đang gửi thay đổi tài khoản. | Cần Trí kiểm trên iPhone. |
| Chế độ tối: xanh sáng hơn cho nổi | `darkColors.primary` `#238633` → `#46C34F`, `primaryPressed` `#3AAE44`, `onPrimary` `#062B12`, `warm` `#1F4029`; token mới `hero` (nền màn Welcome/Guest giữ xanh đậm cũ) và `switchThumb` (núm công tắc luôn trắng); chữ "GIỮ" trên nền primary dùng `onPrimary`. | Màu #46C34F trên nền tối 7,9:1, chữ `onPrimary` trên nó 6,7:1. |

## 6. Việc tiếp theo gợi ý cho AI kế nhiệm

1. Khi chủ dự án yêu cầu lưu thay đổi: rà `git diff`, tách commit gọn theo nhóm (ví dụ: `large-text-3` + `error-ui-polish` + `ui-refinements-5-items`) rồi chỉ `push` khi có lệnh rõ ràng.
2. Nếu cần chạy lại toàn bộ kiểm thử trước khi commit:
   - Trong `mobile/`: `npm test`, `npm run typecheck`, `npm run lint`, `npm run check:architecture`.
   - Ở root repo: `python scripts/validate_repository.py`, `python scripts/task_readiness.py --check-docs`.
3. Chạy kiểm thử trên điện thoại Android thật qua USB (Chặng 3B / GM-33, GM-34) hoặc tiếp tục các task release v1 còn lại theo `AGENTS.md`.

### 5d. Sửa sau rà soát code (12/12/2026)

- **Vuốt cạnh:** bỏ hai dải phủ 20dp; chạm và cuộn ở mép trang giờ đi thẳng vào nội dung. Chỉ khi một chạm bắt đầu trong 20dp ở mép và biến thành cú kéo ngang rõ ràng thì mới quay lại.
- **Màn lỗi gốc:** `HelpProvider` nhận `canOpenHistory`; `ErrorBoundary` gốc đặt `false` nên không hiện nút "Lịch sử báo lỗi" khi chưa có điều hướng.
- **Lịch sử báo lỗi:** thêm trạng thái "Chưa gửi được" cho báo lỗi bị đẩy khỏi hàng đợi (giữ 3) hoặc bị server từ chối khi gửi lại; lịch sử giữ 5 mục (giới hạn 2 KB của SecureStore trên iOS) và các thao tác ghi xếp hàng nhau để không mất mục.
- **Hướng dẫn bước 3:** sau 25 giây nút "Tiếp" tự mở cho người không vuốt được (Voice Access, Switch Access).
- Chưa làm: vuốt cạnh dùng `router.back()` chung, chưa theo `returnTo` của hộp thư.

