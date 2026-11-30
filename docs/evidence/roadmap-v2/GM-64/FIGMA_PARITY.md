# GM-64 — Đối chiếu UI / Figma & Trợ năng (`FIGMA_PARITY.md`)

- **Task:** `GM-64` (`release-v1/2026-11-23/GM-64.1`)
- **Phạm vi UI:**
  - Thành phần `DishImage` (`mobile/src/shared/ui/media/DishImage.tsx`): giữ nguyên tỷ lệ khung hình, màu nền `colors.warm`, bán kính góc và icon fallback của `ResultDishArtwork`, `SwipeDishCard`, `HistoryCard`. Không thay đổi bố cục thẻ bầu chọn và không thêm chữ ghi công lên thẻ bầu chọn (đúng quyết định của Trí 2026-11-23).
  - Màn `ImageCreditsScreen` (`mobile/src/features/account/screens/ImageCreditsScreen.tsx`, route `/image-credits`): dùng `ApiFeatureFrame` với header quay lại tiêu chuẩn, thanh tìm kiếm đạt chiều cao chạm tối thiểu `48dp`, danh sách `FlatList` dùng token `colors.surface`, `colors.line`, `colors.text`, `colors.muted`, hỗ trợ Dark mode (`useShellTheme`) và tự bỏ `getItemLayout` cố định khi `fontScale >= 1.3` để chữ cỡ lớn 200% không bị cắt xén.
  - Đường dẫn mở từ Hồ sơ: mục `"Nguồn ảnh món ăn"` nằm trong thẻ `"Thông tin ứng dụng"` của `ProfileLegalLinks` (trước `"Đăng xuất"` và `"Xóa tài khoản"`).
- **Trạng thái đối chiếu trực quan trên AVD:** `Not run` (chưa chụp ảnh màn hình trên AVD cho màn `/image-credits` và thẻ ảnh món dùng `expo-image`).
