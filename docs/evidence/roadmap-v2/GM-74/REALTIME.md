# Độ trễ realtime (GM-74) — 14/12/2026

Script: `scripts/e2e/realtime_latency.mjs`. Hai khách trong một phòng chờ; máy A đổi khẩu vị của mình, máy B nghe
`room_version_signals` bằng đúng kiểu đăng ký của app. Đo bằng đồng hồ một máy tính, 30 lần, cách nhau 1 giây.

Môi trường: `gcd-staging`, chạy từ máy Windows của nhóm (độ trễ gồm cả đường mạng của máy đó).

| Số đo (ms) | p50 | p95 | Lớn nhất |
| --- | --- | --- | --- |
| Từ lúc máy A gửi yêu cầu tới lúc máy B nhận tín hiệu | 438 | 867 | 926 |
| Từ lúc máy A nhận trả lời tới lúc máy B nhận tín hiệu | 297 | 382 | 496 |

30/30 tín hiệu tới, không mất. Đây là tín hiệu "phòng đã đổi"; sau đó app còn đọc lại phòng (snapshot) rồi mới vẽ lên màn.
Chưa đo trên điện thoại và chưa đo thời gian gửi lại phiếu sau khi mất mạng.

Lượt chạy đầu dừng ở bước dọn (tài khoản đang trong phòng chờ thì không xóa được), để lại 2 khách `Latency host` và
`Latency member` trên staging, không có phiếu nào. Script đã sửa để đóng phòng trước khi xóa.
