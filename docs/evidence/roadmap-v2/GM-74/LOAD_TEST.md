# Kiểm thử tải luồng bỏ phiếu (GM-74) — 14/12/2026

Script: `scripts/e2e/load_rooms.mjs`. Mọi người trong mọi phòng gửi phiếu cùng một lúc; yêu cầu bị 5xx được gửi lại nguyên
`requestId`, như hàng đợi gửi của app. Một phần ba số phòng chốt ở Vòng 1, một phần ba sang Vòng 2, một phần ba để chủ
phòng chốt sớm khi mới quá nửa đã gửi.

## Môi trường

| Lượt | Máy chủ | Quy mô |
| --- | --- | --- |
| A | Stack Supabase local `gcd-test` (Docker trên máy tính Windows, `0001`–`0021`, PostgREST pool mặc định 10) | 10 phòng × 20 người |
| B | `gcd-staging` (Supabase hosted) | 1 phòng × 8 khách, xóa khách sau khi chạy |

## Kết quả đúng đắn

| Kiểm | A | B |
| --- | --- | --- |
| Mỗi phòng đúng một kết quả, mọi thành viên đọc giống nhau | Đạt, 10/10 | Đạt |
| Phiếu trùng trong database (`room_id, user_id, round`) | 0 trên 266 phiếu | Không đọc database hosted |
| Gửi lại cùng `requestId` | Được ghi nhận lại | Được ghi nhận lại |
| Cùng người gửi phiếu khác nội dung | Từ chối `ALREADY_SUBMITTED`, 10/10 | Từ chối |
| Đọc được phiếu người khác | Không | Không |
| Người phòng khác đọc kết quả | Từ chối `NOT_MEMBER` | Không kiểm (một phòng) |

## Độ trễ (mili giây)

| Lệnh | A: số lần | A: p50 | A: p95 | B: số lần | B: p50 | B: p95 |
| --- | --- | --- | --- | --- | --- | --- |
| Gửi phiếu Vòng 1 | 183 | 3281 | 10005 | 8 | 329 | 564 |
| Gửi phiếu Vòng 2 | 93 | 1095 | 3600 | 8 | 244 | 544 |
| Vào phòng chờ kết quả (`waiting`) | 266 | 703 | 2345 | 16 | 150 | 422 |
| Chủ phòng chốt sớm (`finalize`) | 6 | 474 | 2144 | — | — | — |
| Đọc phòng (`snapshot`) | 574 | 1210 | 7559 | 34 | 144 | 421 |

Lượt A mất 34 giây từ lúc 200 người bắt đầu gửi tới khi cả 10 phòng có kết quả.

## Giới hạn quan sát được

Ở lượt A có 24 yêu cầu bị HTTP 504 (`PGRST003`, hết kết nối trong pool của PostgREST): 10 lần gửi phiếu và 14 lần đọc
phòng. Gửi lại thì đều thành công và không tạo phiếu trùng. Đây là số đo của một máy tính chạy Docker với pool mặc định, ép
200 người bấm trong cùng một giây; không phải năng lực của production, và lượt B quá nhỏ để suy ra năng lực đó.
