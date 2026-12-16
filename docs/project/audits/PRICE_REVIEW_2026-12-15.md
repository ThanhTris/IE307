# Rà soát giá món, đề xuất giá bình dân (15/12/2026)

Nguồn: `supabase/seed/catalogue/hosted/staging/dishes.json` (253 món, 352 quan sát giá cho 137 món, 116 món chưa có giá nên app ẩn giá). Quy tắc hiển thị hiện hành: app lấy **quan sát mới nhất theo thời gian**. Với món có nhiều quan sát, giá mới nhất có thể nhiều khả năng là giá nồi, cả mâm hay combo nên lệch rất xa giá một phần bình dân.

**Kết quả:** 51 món có giá hiển thị chưa phù hợp. 33 món đề xuất giá bình dân mới, 18 món chia sẻ/cả con/nồi đề xuất ẩn giá. Chưa sửa dữ liệu nào; chờ Trí duyệt.

**Tiêu chí "bình dân":** giá một phần cho một người ở quán vỉa hè hoặc quán cơm bình dân (món chính khoảng 25–65 nghìn, ăn vặt 15–45 nghìn). Giá đề xuất là ước lượng theo các quan sát cùng nhóm trong chính dữ liệu và mặt bằng giá phổ biến, **chưa đối chiếu lại với menu nguồn**; Trí nên lướt qua và chỉnh số nào không hợp.

| Món | Bữa | App đang hiện | Đề xuất | Lý do |
|---|---|---:|---:|---|
| Ức gà nướng thảo mộc | lunch/dinner | 350.000đ | 65.000đ | 350.000đ nhiều khả năng là giá nhà hàng, phần bình dân 55–70 nghìn |
| Cháo hải sản | breakfast | 329.000đ | 55.000đ | 329.000đ nhiều khả năng là giá nồi/combo, một bát cháo hải sản bình dân 50–60 nghìn |
| Mì lá đút lò | lunch/dinner | 305.000đ | 60.000đ | 305.000đ nhiều khả năng là giá khay chia sẻ |
| Gỏi xoài tôm khô | snack | 268.000đ | 45.000đ | 268.000đ nhiều khả năng là giá đĩa lớn nhà hàng, đĩa vỉa hè 35–50 nghìn |
| Súp kem nấm | lunch/dinner | 238.000đ | 45.000đ | 238.000đ nhiều khả năng là giá nồi/bàn, một bát súp bình dân 35–50 nghìn |
| Súp hoành thánh | lunch/dinner | 238.000đ | 45.000đ | 238.000đ nhiều khả năng là giá nồi/bàn, một bát bình dân 35–50 nghìn |
| Cơm chiên | lunch/dinner | 220.000đ | 45.000đ | Quan sát 33k, 65k, 220k; 220k nhiều khả năng là giá mâm. Bình dân khoảng 40–50 nghìn |
| Cánh gà chiên nước mắm | snack | 198.000đ | 59.000đ | 198.000đ nhiều khả năng là đĩa lớn, phần bình dân 50–60 nghìn |
| Bánh xèo | snack | 169.000đ | 45.000đ | 169.000đ nhiều khả năng là cả mâm, đĩa 2–3 cái 40–50 nghìn |
| Cháo yến mạch | breakfast | 160.000đ | 35.000đ | 160.000đ nhiều khả năng là giá bát cao cấp, bát thường 30–40 nghìn |
| Cơm mắm kho | lunch | 115.000đ | 55.000đ | 115.000đ cao so với các món cơm phần khác (45–60 nghìn) |
| Khô mực nướng | snack | 115.000đ | 60.000đ | 115.000đ nhiều khả năng là con lớn, phần vỉa hè 50–70 nghìn |
| Cháo gà | breakfast/lunch/dinner | 110.000đ | 40.000đ | Chỉ có 1 quan sát 110.000đ, cao gấp ~3 lần bát cháo bình dân (cháo sườn, cháo cá: 25.000đ) |
| Bạch tuộc nướng | snack | 100.000đ | 60.000đ | 100.000đ cao, phần vỉa hè 50–70 nghìn |
| Đậu hũ ky cuộn tôm | snack | 96.120đ | 40.000đ | 96.120đ nhiều khả năng là đĩa nhiều cuộn, phần ăn vặt 35–45 nghìn |
| Hoành thánh chiên | snack | 96.120đ | 40.000đ | 96.120đ nhiều khả năng là đĩa lớn, phần ăn vặt 35–45 nghìn |
| Xíu mại hấp | snack | 95.040đ | 35.000đ | 95.040đ nhiều khả năng là suất nhiều viên, phần ăn vặt 30–40 nghìn |
| Bánh da lợn | breakfast/snack | 95.000đ | 25.000đ | 95.000đ nhiều khả năng là hộp; phần ăn vặt 20–30 nghìn |
| Bưởi chấm muối tôm | snack | 90.000đ | 35.000đ | 90.000đ nhiều khả năng là cả trái, phần ăn vặt 30–40 nghìn |
| Cơm canh sườn hầm bí đỏ | lunch | 85.000đ | 55.000đ | Các cơm canh khác 49–50 nghìn |
| Bánh hẹ chiên | snack | 84.240đ | 30.000đ | 84.240đ nhiều khả năng là cả khay; phần bình dân khoảng 30 nghìn (bột chiên 45k cùng nhóm) |
| Bún thịt nướng | lunch | 75.000đ | 45.000đ | Quan sát 32k, 55k, 75k; bát bình dân ~45 nghìn |
| Bún nem nướng | lunch | 75.000đ | 45.000đ | Quan sát 32k, 75k, 75k, 75k; 75k nhiều khả năng là bát đầy đủ ở quán lớn |
| Bánh bột củ cải chiên | snack | 73.440đ | 30.000đ | 73.440đ nhiều khả năng là cả khay; phần bình dân khoảng 30 nghìn |
| Cơm lươn xào sả ớt | lunch | 72.000đ | 60.000đ | Lươn đắt hơn cá/thịt, nhưng 72.000đ vẫn cao so với phần cơm bình dân |
| Cơm gà kho sả ớt | lunch | 69.000đ | 49.000đ | Cùng nhóm cơm phần 45–50 nghìn |
| Phở gà | breakfast/lunch/dinner | 65.000đ | 50.000đ | Quan sát 45k và 65k; phở bò bình dân là 45–50 nghìn |
| Miến | breakfast/lunch/dinner | 65.000đ | 40.000đ | Quan sát 35k, 35k, 45k, 65k; mức giữa 40 nghìn |
| Bánh pía | snack | 65.000đ | 35.000đ | 65.000đ nhiều khả năng là hộp nhiều bánh, 1–2 cái 30–40 nghìn |
| Cơm sườn | lunch | 64.000đ | 50.000đ | Quan sát 45k, 45k, 60k, 64k; lấy mức giữa bình dân |
| Chè sen long nhãn | snack | 60.000đ | 30.000đ | 60.000đ cao, ly chè bình dân 25–35 nghìn |
| Trái cây cắt sẵn thập cẩm | snack | 54.000đ | 30.000đ | 54.000đ nhiều khả năng là hộp lớn, phần bình dân 25–35 nghìn |
| Dưa lưới cắt sẵn | snack | 52.000đ | 30.000đ | 52.000đ nhiều khả năng là hộp lớn, phần bình dân 25–35 nghìn |
| Thăn bò nướng | lunch/dinner | 670.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Tôm hùm nướng | lunch/dinner | 600.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Cá hồi nướng | lunch/dinner | 540.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Gà nướng lá chúc | lunch/dinner | 537.900đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Sườn nướng BBQ | lunch/dinner | 390.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu gà ớt hiểm | lunch/dinner | 389.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu dê | lunch/dinner | 359.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu cá kèo | lunch/dinner | 350.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu cá thác lác khổ qua | lunch/dinner | 349.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Cá tầm nướng | lunch/dinner | 330.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu gà lá giang | lunch/dinner | 306.900đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu gà lá é | lunch/dinner | 306.900đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu mắm | lunch/dinner | 289.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu Thái | lunch/dinner | 289.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu nấm | lunch/dinner | 289.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Lẩu ếch | dinner | 269.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Mực nướng muối ớt | lunch/dinner | 235.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |
| Gà nướng lá chanh | lunch/dinner | 210.000đ | ẩn giá | Nhiều khả năng là giá nồi hoặc cả phần chia sẻ, không phải giá bình dân cho một người; ẩn giá (quy tắc dự án: không quy đổi thành giá/người) |

## Cách áp dụng nếu duyệt

Giá nằm trong `data-preparation` (nguồn) rồi được dựng thành `dishes.json` của hai đích. Sửa `priceReferences` của các món trên (thêm quan sát mới với `checkedAt` mới hơn, hoặc đổi giá), chạy `npm run catalogue:build`, commit kết quả, rồi `npm run catalogue:push` cho staging trước. Đó là dữ liệu phát hành, đổi `datasetVersion`/SHA, nên cần Trí cho phép trước khi nạp lên production. Món ẩn giá: bỏ quan sát hoặc đặt `value = null` (app đã ẩn giá khi amount null).

Một lựa chọn khác, đổi chung cho cả bộ: thay quy tắc "mới nhất" bằng "trung vị các quan sát cùng đơn vị `portion`/`menu_item_unspecified`, loại `group`". Cách này tự sửa một phần các món nhiều quan sát nhưng không cứu được món chỉ có một quan sát cao (Cháo gà, Bánh xèo...).

CSV cùng nội dung: [PRICE_REVIEW_2026-12-15.csv](PRICE_REVIEW_2026-12-15.csv).
