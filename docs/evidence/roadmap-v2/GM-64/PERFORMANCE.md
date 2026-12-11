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

- **Trạng thái:** `Not run` (catalogue GM-51 đã có trên staging. Còn thiếu phép đo từ APK trước/sau trên cùng thiết bị Android thật).
- **Kế hoạch đo bắt buộc trước khi chuyển `Done`:**
  1. Build APK với cùng cấu hình và chế độ profile từ baseline `88be7b24` và revision GM-64 được nghiệm thu. Ghi SHA commit, SHA-256 APK và công cụ đo thực tế cho từng bản.
  2. Cài trên điện thoại Android thật qua USB, nối backend staging có đủ 253 món (`GM-51`).
  3. Chạy React Native DevTools Profiler 5 lần cho mỗi kịch bản (mở màn Vòng 2 với 20 món; mở màn Kết quả & Lịch sử có ảnh).
  4. Ghi trung vị (median) thời gian mở màn, số lần render mỗi mục, FPS cuộn, tên thiết bị Android, phiên bản OS và SHA-256 APK vào bảng dưới đây.

| Kịch bản | Thiết bị & Build | Trước (median) | Sau (median) | Trạng thái |
| --- | --- | --- | --- | --- |
| Vòng 2 (20 món) — số lần render mỗi mục | Chờ APK + thiết bị thật | — | — | `Not run` |
| Tải ảnh món lần 1 vs lần 2 (memory-disk cache) | Chờ APK + thiết bị thật | — | — | `Not run` |

## Đối chiếu ảnh thu nhỏ ngày 08/12/2026

Đọc hai cặp WebP công khai trên bucket `dish-images` của staging. Cả bốn object khớp SHA-256 với tệp đã lưu trong repo. Đây là số byte của tệp tải xuống.

| Mẫu | UUID | Ảnh gốc | Ảnh nhỏ |
| --- | --- | ---: | ---: |
| Ảnh chụp | `00115c43-e3bd-5c0c-aaeb-86f36da99655` | 46.226 byte | 10.322 byte |
| Ảnh AI | `019a510e-2f95-5726-a448-fd3d9d67731d` | 144.230 byte | 25.376 byte |

Thẻ Lịch sử chọn ảnh nhỏ theo đường dẫn bucket GM-51 và thử ảnh gốc khi tải lỗi. Hai mẫu trên chưa cung cấp số liệu cache, thời gian mở màn, số lần render hay FPS trên Android. AC 253 món vẫn cần Trí chốt màn hoặc kịch bản đo sau C10.
