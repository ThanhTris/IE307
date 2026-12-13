# Mô phỏng thuật toán đồng thuận (GM-74)

Sinh bởi `node mobile/scripts/simulate-consensus.mjs --sessions 5000 --seed 20261214`. Dữ liệu chi tiết ở `consensus-simulation.csv`.

Phiếu là **dữ liệu giả lập**, không phải hành vi đo được từ người dùng. Mỗi cấu hình 5000 phiên; nhóm 2, 4, 6, 10, 15, 20 người; 10 hoặc 20 món; tỉ lệ Không ăn 10%, 20%, 30%; tỉ lệ Muốn ăn 35%. Mỗi món có độ phổ biến chung, mỗi người thích = trung bình của độ phổ biến và một số ngẫu nhiên. Mọi người đều gửi đủ hai vòng. Luật quyết định lấy nguyên từ `dishPolicyV4.ts`.

## Trung bình trên mọi cấu hình (%)

| Cách chọn | Chốt được | Món thắng bị có người Không ăn | Cả nhóm Muốn ăn | Hơn nửa Muốn ăn | Thỏa hiệp | Không chốt được |
| --- | --- | --- | --- | --- | --- | --- |
| App (Vòng 2 loại hết lượt) | 55.5 | 0 | 38.8 | 14.6 | 2.1 | 44.5 |
| App (Vòng 2 không loại món mình Muốn ăn) | 59.3 | 0 | 38.8 | 18.4 | 2.1 | 40.7 |
| App (Vòng 2 mỗi người loại 0 tới mức trần) | 81.3 | 0 | 38.8 | 39.6 | 2.9 | 18.7 |
| Chỉ chọn món cả nhóm Muốn ăn | 38.8 | 0 | 38.8 | 0 | 0 | 61.2 |
| Bỏ món có Không ăn rồi chọn ngẫu nhiên | 99.7 | 0 | 9.4 | 45.3 | 44.9 | 0.3 |
| Món nhiều Muốn ăn nhất, kể cả có người Không ăn | 100 | 1.9 | 38.8 | 57.2 | 2.1 | 0 |

"Cả nhóm Muốn ăn", "Hơn nửa Muốn ăn" và "Thỏa hiệp" chỉ tính món không ai từ chối; cộng với hai cột "bị từ chối" và "không chốt" thì đủ 100% (sai số làm tròn).

## Tỉ lệ chốt được theo số người (%)

| Số người | App (Vòng 2 loại hết lượt) | App (Vòng 2 không loại món mình Muốn ăn) | App (Vòng 2 mỗi người loại 0 tới mức trần) | Chỉ chọn món cả nhóm Muốn ăn | Bỏ món có Không ăn rồi chọn ngẫu nhiên | Món nhiều Muốn ăn nhất, kể cả có người Không ăn |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 99.7 | 99.8 | 100 | 93.7 | 100 | 100 |
| 4 | 90.7 | 92.3 | 98.4 | 69.4 | 99.9 | 100 |
| 6 | 72.7 | 77 | 94.6 | 45.2 | 99.9 | 100 |
| 10 | 40.6 | 47.4 | 81.9 | 17.4 | 99.6 | 100 |
| 15 | 19.2 | 25.2 | 64.3 | 5.3 | 99.4 | 100 |
| 20 | 10 | 14.2 | 48.9 | 1.7 | 99.2 | 100 |

## Món thắng bị có người Không ăn, theo số người (%)

| Số người | App (Vòng 2 loại hết lượt) | App (Vòng 2 không loại món mình Muốn ăn) | App (Vòng 2 mỗi người loại 0 tới mức trần) | Chỉ chọn món cả nhóm Muốn ăn | Bỏ món có Không ăn rồi chọn ngẫu nhiên | Món nhiều Muốn ăn nhất, kể cả có người Không ăn |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 0 | 0 | 0 | 0 | 0 | 0.7 |
| 4 | 0 | 0 | 0 | 0 | 0 | 1.9 |
| 6 | 0 | 0 | 0 | 0 | 0 | 2.1 |
| 10 | 0 | 0 | 0 | 0 | 0 | 2.5 |
| 15 | 0 | 0 | 0 | 0 | 0 | 2.2 |
| 20 | 0 | 0 | 0 | 0 | 0 | 2.2 |

## Tỉ lệ phải sang Vòng 2 (%)

| Số người | App |
| --- | --- |
| 2 | 6.3 |
| 4 | 30.5 |
| 6 | 54.7 |
| 10 | 82.2 |
| 15 | 94.1 |
| 20 | 97.5 |
