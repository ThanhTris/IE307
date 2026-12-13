# Output checks — GM-72 / roadmap-v2

Status: đã chạy Jest, tsc, lint và kiểm một phần trên máy ảo; các dòng Not run còn chờ. Không là review Approved.

- Task / owner / reviewer: `GM-72` / Trí / Trí (`@ThanhTris`).
- Branch: `codex/gm-72-consensus-tier`, tách từ `main` `464302a3`.
- Contract: `release-v1.0.1/2026-12-14/GM-72.1`. Không đổi schema, migration hay dữ liệu server trả về.
- Mode: expo-api. Máy chạy kiểm: Windows 11, Jest của `mobile/`.

## Cách chạy lại

Trong `mobile/`: `npm ci`, `npx jest`, `npm run typecheck`, `npm run lint`, `npm run check:architecture`.

## Kết quả

| AC/case | Lệnh hoặc cách kiểm | Kết quả thật | Pass/Fail/Not run |
| --- | --- | --- | --- |
| Mức đồng thuận khớp số phiếu Muốn ăn | `resultMatchTier.test.tsx`: 4.000 phiên ngẫu nhiên qua `decideDishSessionV4`, so với phiếu đếm trực tiếp, kèm ca biên | Khớp cả ba mức PERFECT, CONSENSUS, COMPROMISE | Pass |
| Thiếu `round1BallotCount` thì không có nhãn | Cùng file | Không hiện nhãn | Pass |
| Màn kết quả và hộp chúc mừng hiện nhãn | Cùng file (RNTL) | Đạt | Pass |
| Màn không chốt nói đúng hai lý do và gợi ý, giữ hai nút | Cùng file (RNTL) | Đạt | Pass |
| Báo lỗi gửi phiếu Vòng 2 có `requestId` (cả khi server từ chối và khi mạng ném lỗi) | `votingSnapshotLifecycle.test.tsx` | 2 ca đạt | Pass |
| Toàn bộ Jest | `npx jest --runInBand` ngày 14/12 sau bản sửa thẻ món (khi nhánh còn đặt version `1.0.1`) | 1.798 đạt, 1 bỏ qua; 2 trượt là hai ca GM-54 đợi version `1.0.0`. Đã chuyển việc đổi version sang PR GM-73; sau khi cho màn chờ cuộn được, chạy lại 6 bộ liên quan: 56/56 đạt | Pass |
| Typecheck, lint, ranh giới kiến trúc | Ba lệnh ở trên | Thoát mã 0 | Pass |
| Màn kết quả và màn không chốt trên điện thoại Android thật, chữ 200%, dark mode | Cần bản preview | Chưa chạy | Not run — Trí và agent |
| Vòng 1 trên màn thấp: thẻ cuộn dưới tiêu đề, màn dọc giữ nguyên | `roundOneShortScreen.test.tsx` | 2 ca đạt. Trước khi sửa, máy ảo xoay ngang (APK `16d3a8e2`) cho thấy thẻ đè mất tiêu đề, tiến độ, Hoàn tác và Hướng dẫn | Pass |
| Màn chờ sau khi gửi phiếu cuộn được khi màn thấp | `roundWaitingView.test.tsx`, kiểm tay trên máy ảo | Test đạt; kiểm tay chưa chạy | Not run |
| Lỗi gửi phiếu iOS `GCD-EA42D63787` | iPad qua Expo Go | Chưa chạy, chưa biết nguyên nhân gốc | Not run — Trí cầm iPad |
| Build production 1.0.1 và hash khớp manifest | EAS | Chưa build | Not run |
