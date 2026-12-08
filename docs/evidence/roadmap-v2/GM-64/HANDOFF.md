# GM-64 — Bàn giao (`HANDOFF.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Trạng thái hiện tại:** Đã hoàn tất phần mã nguồn, kiểm thử component Jest và hồ sơ evidence local. Chưa chạy kiểm trực quan AVD và đo DevTools Profiler trên APK release/máy thật. GM-51 đã `Done` trên Project #2.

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

## Đối chiếu với main ngày 03/12/2026

- `5f7f48bd` đã đưa bản triển khai GM-64 vào `main`. Quyết định C10 ở `184a6d33` bỏ màn Nguồn ảnh. Draft lưu lịch sử các commit local `31c65a60`, `9f2f78ea`, `32cc9882` và dùng bản triển khai hiện hành trên `main` `47c4d775`. Kết quả 17/17 ca Jest trên bản local cũ chỉ áp dụng cho revision đó.
- [Hồ sơ GM-51](../GM-51/CHECKS.md) ghi staging và production đã nạp release `1.5.1` gồm 253 món và xác minh ảnh qua URL công khai. GM-51 và GM-52 vẫn `In Progress` trên Project #2. Khi nhận bàn giao, kiểm đúng release ID/hash theo môi trường, biến thể ảnh nhỏ, ghi công món thắng và phiên Auth dùng để kiểm. Auth production cho khách vẫn là mục mở theo hồ sơ GM-51.
- AC đo danh sách 253 món cần chốt điểm vào với Trí. Luồng tạo phòng hiện gửi tiêu chí và số lượng cho server dựng pool, màn kết quả hiển thị Top 3, và C10 đã bỏ màn Nguồn ảnh. Cần xác định danh sách sẽ đo và baseline tương ứng trước khi ghi kết quả hiệu năng.

## Việc còn lại trước khi merge / Done

1. Xác nhận môi trường và phiên Auth kiểm thử với GM-52. Catalogue GM-51 1.5.1 có trên staging, GM-51 đã Done.
2. Kiểm trực quan Dark mode, chữ 200%, TalkBack cho Vòng 2, Kết quả và Lịch sử trên Android AVD.
3. Chạy React Native DevTools Profiler trước/sau trên APK release + điện thoại Android thật và điền số liệu thật vào `PERFORMANCE.md`.
4. Trí (`ThanhTris`) review và duyệt.

## Cập nhật 08/12/2026

- Đã đồng bộ `main` `45676eff`, gồm hồ sơ GM-51 đã nghiệm thu. Merge gate trả `READY_FOR_MERGE_REVIEW`. AVD và phép đo trên điện thoại vẫn là đầu ra riêng.
- Danh sách Vòng 2 giữ tham chiếu callback và màu của hàng khi giá trị tương ứng giữ nguyên, giúp `React.memo` bỏ qua các hàng không đổi khi chọn một món dưới giới hạn.
- Thẻ Lịch sử dùng cặp đường dẫn ảnh GM-51 đã công bố cho bucket staging và production. Khi không nhận diện được đường dẫn ảnh nhỏ, thẻ dùng URL ảnh gốc. Kết quả tiếp tục dùng ảnh hiện có và hiển thị ghi công món thắng.
