# GM-64 — Báo cáo hiệu năng danh sách và ảnh món (`PERFORMANCE.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Phạm vi đo:** Ảo hóa danh sách dài (`FlatList`) và tải/cache ảnh món bằng `expo-image`.

## 1. Thay đổi kỹ thuật đã triển khai

| Khu vực | Trước (`main` @ `88be7b24`) | Sau (`GM-64`) |
| --- | --- | --- |
| Thành phần ảnh món dùng chung | `Image` lõi React Native rải rác ở `ResultDishArtwork`, `SwipeDishCard`, `HistoryCard` (không có `cachePolicy="memory-disk"` thống nhất, chưa ưu tiên thumbnail) | `mobile/src/shared/ui/media/DishImage.tsx` bọc `expo-image` với `cachePolicy="memory-disk"`, `transition={150}`, `preferThumbnail` cho hàng danh sách, chặn `http://` ở release, giữ kích thước cố định khi fallback lỗi |
| Danh sách Vòng 2 (`RoundTwoView`) | `ScrollView` + `candidates.map(...)` (mount toàn bộ phần tử, không memo hàng) | `FlatList` (`testID="round-two-list"`) với `keyExtractor` theo `roundDishId`, `useCallback` `renderItem`, `RoundTwoDishRow` bọc `React.memo`, `initialNumToRender=10`, `maxToRenderPerBatch=10`, `windowSize=5` |
| Thẻ lịch sử (`HistoryCard`) | Chưa bọc `React.memo`, ảnh dùng `Image` lõi | Bọc `React.memo`, dùng `DishImage` với `preferThumbnail` |

## 2. Kết quả kiểm tự động trên Jest (`dishListVirtualization.test.tsx`)

- Màn "Nguồn ảnh món ăn" và test ảo hóa 253 dòng của nó đã xóa ngày 2026-12-03 theo quyết định của Trí.
- `keyExtractor` trả về `dishId` / `roundDishId` ổn định, không dùng chỉ số mảng.
- `DishImage` xác nhận dùng `cachePolicy="memory-disk"`, ưu tiên `thumbnailUri`, tự chuyển sang `uri` gốc khi lỗi thumbnail, chuyển về icon fallback khi lỗi toàn bộ và chặn URL `http://` khi `__DEV__ === false`.

## 3. Đo React Native DevTools Profiler trên bản release & máy thật

- **Trạng thái:** `Not run` (chờ merge `GM-51` dữ liệu 253 món lên môi trường staging và build APK `preview`/`release` bằng EAS trên máy Android thật).
- **Kế hoạch đo bắt buộc trước khi chuyển `Done`:**
  1. Build APK release/preview từ cùng commit trước và sau `GM-64`.
  2. Cài trên điện thoại Android thật qua USB, nối backend staging có đủ 253 món (`GM-51`).
  3. Chạy React Native DevTools Profiler 5 lần cho mỗi kịch bản (mở màn Vòng 2 với 20 món; mở màn Kết quả & Lịch sử có ảnh).
  4. Ghi trung vị (median) thời gian mở màn, số lần render mỗi mục, FPS cuộn, tên thiết bị Android, phiên bản OS và SHA-256 APK vào bảng dưới đây.

| Kịch bản | Thiết bị & Build | Trước (median) | Sau (median) | Trạng thái |
| --- | --- | --- | --- | --- |
| Vòng 2 (20 món) — số lần render mỗi mục | Chờ APK + thiết bị thật | — | — | `Not run` |
| Tải ảnh món lần 1 vs lần 2 (memory-disk cache) | Chờ APK + thiết bị thật | — | — | `Not run` |
