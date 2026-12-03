# GM-64 — Bàn giao (`HANDOFF.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Trạng thái hiện tại:** Đã hoàn tất phần mã nguồn, kiểm thử component Jest và hồ sơ evidence local. Chưa chạy kiểm trực quan AVD và đo DevTools Profiler trên APK release/máy thật; upstream `GM-51` chưa `Done` trên Project #2.

## Đầu ra đã bàn giao

- `mobile/src/shared/ui/media/DishImage.tsx` & `mobile/src/shared/ui/media/index.ts` — thành phần ảnh món dùng `expo-image` (`cachePolicy="memory-disk"`, `preferThumbnail`, chặn `http://` ở release, fallback không nhảy bố cục).
- Cập nhật dùng `DishImage` / `expo-image` tại:
  - `mobile/src/shared/ui/result/ResultDishArtwork.tsx`
  - `mobile/src/features/voting/components/SwipeDishCard.tsx`
  - `mobile/src/features/history/components/HistoryCard.tsx` (kèm `React.memo`)
- Ảo hóa danh sách bằng `FlatList`:
  - `mobile/src/features/voting/components/RoundTwoView.tsx` + `RoundTwoDishRow.tsx` (`React.memo`)
  - `mobile/src/shared/ui/layout/ApiFeatureFrame.tsx` (thêm prop `scrollable?: boolean` để màn dùng `FlatList` không lồng trong `ScrollView`)
- Kiểm thử: `mobile/tests/component/dishListVirtualization.test.tsx`
- Màn "Nguồn ảnh món ăn" (`ImageCreditsScreen`, route `/image-credits`, `dishImageCredits.json`) đã xóa ngày 2026-12-03 theo quyết định của Trí.
- Hồ sơ: `PERFORMANCE.md`, `CHECKS.md`, `FIGMA_PARITY.md`, `HANDOFF.md`

## Việc còn lại trước khi merge / Done

1. Hoàn tất & merge `GM-51` trên Project #2.
2. Kiểm trực quan Dark mode, chữ 200%, TalkBack cho Vòng 2, Kết quả và Lịch sử trên Android AVD.
3. Chạy React Native DevTools Profiler trước/sau trên APK release + điện thoại Android thật và điền số liệu thật vào `PERFORMANCE.md`.
4. Trí (`ThanhTris`) review và duyệt.
