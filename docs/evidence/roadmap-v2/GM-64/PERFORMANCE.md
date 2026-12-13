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

## Đo trên điện thoại thật ngày 13/12/2026

OPPO CPH2797, Android 17, qua USB, backend `gcd-staging` (253 món). APK `preview` từ commit `5031b87f` (SHA-256 `67a258b7…5921`). Số đo lấy bằng `dumpsys gfxinfo` (reset trước ván) và `dumpsys meminfo` (cuối ván), trong một ván Vòng 1 do Maestro bình chọn 10 món bằng chạm hai lần rồi tới màn kết quả. Đây không phải React Native DevTools Profiler (bản release không gắn được Profiler), nên không có số lần render mỗi mục.

| Ván | Khung hình | Khung giật | p50 | p90 | p95 | p99 | PSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1, giao diện sáng | 1544 | 5,18% | 5 ms | 11 ms | 16 ms | 40 ms | 362 MB |
| 2, giao diện sáng | 1619 | 4,94% | 5 ms | 10 ms | 16 ms | 34 ms | 308 MB |
| 3, giao diện sáng | 1542 | 4,67% | 5 ms | 11 ms | 17 ms | 38 ms | 377 MB |
| Giao diện tối | 1523 | 5,12% | 5 ms | 11 ms | 16 ms | 38 ms | 369 MB |
| Preview `c5693c34` (`cd825831…1a26`, `mobile/` giống bản nộp), sáng | 1510 | 5,36% | 5 ms | 11 ms | 18 ms | 38 ms | 359 MB |

- APK bản nộp `1.0.0 (4)`: mở lạnh trung vị 534 ms (7 lần: 561, 534, 543, 539, 519, 524, 501); APK 149,2 MB, AAB 99,4 MB.
- Số "trước" (APK baseline `88be7b24`): `Not run`. Không build lại bản cũ, nên bảng này không chứng minh cải thiện so với trước GM-64.
- Màn Vòng 2 20 món, màn Lịch sử có ảnh, số lần render và thời gian mở màn: `Not run`.
- Tải ảnh lần 1 so với lần 2 (cache `memory-disk`): `Not run`.
