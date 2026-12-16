# GM-72 — Bàn giao

## Đã làm

- `resultPresentation.ts`: `matchTierOf` và `matchSummary`. Mức tính trên app từ điểm món thắng và `round1BallotCount`: món thắng không bị ai chọn Không ăn nên số Muốn ăn bằng điểm trừ số phiếu. Phép xếp mức dùng lại `classifyTier` của engine.
- `MatchTierNote.tsx` ở màn kết quả; `WinnerCelebration.tsx` hiện cùng nhãn (câu giải thích ẩn khi màn hình thấp).
- `DishNoConsensusScreen.tsx`: lý do theo `reasonCode` và ba gợi ý thử lại.
- Màn thấp hơn 640dp (điện thoại xoay ngang): thẻ Vòng 1 cuộn được, ảnh cao 30% màn; `SheetDialog` và màn chờ cũng cuộn. Ngưỡng ở `shared/lib/shortScreen.ts`. Hộp chúc mừng dưới 480dp bỏ ảnh và huy chương. Màn dọc không đổi.
- Vòng 2 gửi `requestId` vào báo lỗi; hai vòng đều ghi `requestId` khi mạng ném lỗi.

## Điều người nhận cần biết

- Không đổi dữ liệu server trả về, nên bản 1.0.0 không bị ảnh hưởng.
- Nhãn không lộ thêm gì ngoài số điểm đang hiện; không có tên hay phiếu từng người (ADR-020).
- Lỗi iOS `GCD-EA42D63787` chưa tìm ra nguyên nhân. `requestId` chỉ giúp tra lần báo sau.

## Còn mở

- Kiểm trên điện thoại Android và iPad.
- Tăng `version` lên `1.0.1` và build (cùng PR hoặc PR phát hành, sau khi GM-73 xong).
