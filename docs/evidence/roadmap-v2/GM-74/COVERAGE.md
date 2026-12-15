# Độ phủ mã bằng Jest (GM-74) — 14/12/2026

Đo trên bản gộp của `main` với GM-72 và GM-73 (commit gộp cục bộ `e795f2e8`, chưa gộp vào `main`), bằng
`npx jest --maxWorkers=2 --coverage --collectCoverageFrom="src/**/*.{ts,tsx}"`. Lệnh này tính mọi tệp trong
`mobile/src` (324 tệp), kể cả tệp không test nào chạm tới. 144 bộ test đạt, 1 bộ bỏ qua; 1.811 test đạt, 1 test bỏ qua.

| Chỉ số | Toàn bộ | Đã chạy / tổng |
| --- | --- | --- |
| Câu lệnh | 75,9% | 11.476 / 15.122 |
| Nhánh | 70,7% | 10.728 / 15.179 |
| Hàm | 74,3% | 2.459 / 3.309 |
| Dòng | 80,6% | 9.586 / 11.889 |

| Tầng | Số tệp | Câu lệnh | Nhánh |
| --- | --- | --- | --- |
| `shared` | 73 | 87,6% | 79,7% |
| `data` (API client, wire) | 27 | 84,6% | 84,3% |
| `features` | 185 | 77,3% | 71,4% |
| `bootstrap` | 5 | 76,8% | 58,2% |
| `domain` (luật quyết định phía app) | 5 | 39,8% | 29,5% |
| `app` (route) | 28 | 21,4% | 23,3% |
| `types` | 1 | 100% | 100% |

Theo feature (câu lệnh): preferences 98,8; permissions 90,7; home 89,3; release 88,4; account 84,5; result 81,7;
context 80,6; support 80,3; history 79,0; rooms 77,7; voting 74,8; inbox 68,9; friends 54,3; auth 40,9.

Đọc số này:

- `domain` thấp vì phần lớn test luật quyết định chạy bằng `node --test`, không qua Jest nên không được tính ở bảng.
  Bốn tệp `decision*.test.mjs` và `dishPolicy*.test.mjs` chạy ngày 14/12: 288/288 đạt. `domain/eligibility` là luật
  lọc quán của luồng cũ.
- `app` là các tệp route mỏng; Jest phần lớn kiểm thẳng màn hình trong `features`.
- `auth` và `friends` là hai chỗ thấp nhất trong `features`.
- Không đặt ngưỡng chặn; đây là số mô tả, không phải bằng chứng màn hình chạy đúng trên máy thật.

Bản trước của tệp này ghi 78,4% câu lệnh và nói đã tính mọi tệp. Số đó thật ra chỉ tính 292 tệp mà Jest đã nạp.
