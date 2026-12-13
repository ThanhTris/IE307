# Độ phủ mã bằng Jest (GM-74) — 14/12/2026

Đo trên bản gộp của `main` với GM-72 và GM-73 (đúng mã của 1.0.1, commit gộp cục bộ, chưa gộp vào `main`), bằng
`npx jest --maxWorkers=2 --coverage`. 320 tệp trong `mobile/src` đều được tính, kể cả tệp không test nào chạm tới.
142 bộ test đạt, 1 bộ bỏ qua; 1.804 test đạt, 1 test bỏ qua. Typecheck, lint, `check:architecture`, `check:expo` thoát mã 0.

| Chỉ số | Toàn bộ | Đã chạy / tổng |
| --- | --- | --- |
| Câu lệnh | 78,4% | 11.990 / 15.297 |
| Nhánh | 73,4% | 11.169 / 15.221 |
| Hàm | 79,1% | 2.574 / 3.254 |
| Dòng | 83,0% | 10.014 / 12.059 |

| Tầng | Số tệp | Câu lệnh | Nhánh |
| --- | --- | --- | --- |
| `shared` | 72 | 87,5% | 79,6% |
| `data` (API client, wire) | 27 | 84,6% | 84,3% |
| `domain` (luật quyết định phía app) | 3 | 79,1% | 73,0% |
| `features` | 177 | 77,8% | 71,6% |
| `bootstrap` | 5 | 76,8% | 58,2% |
| `app` (route) | 7 | 62,8% | 62,7% |

Theo feature (câu lệnh): preferences 98,8; permissions 90,7; home 89,3; release 88,4; account 84,5; support 81,8;
result 81,6; context 80,6; history 79,0; rooms 78,4; voting 74,8; inbox 70,8; friends 54,3; auth 47,4.

Hai chỗ thấp nhất là `auth` và `friends`. Không đặt ngưỡng chặn; đây là số mô tả, không phải bằng chứng màn hình chạy đúng
trên máy thật.
