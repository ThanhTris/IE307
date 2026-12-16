# Số liệu và chỗ cần sửa cho báo cáo, slide, demo (GM-74)

Cho người viết Chương 4–5, làm slide và quay demo. Lập ngày 14/12/2026. Số ở đây lấy từ bằng chứng trong repo; dòng ghi
**chưa có** thì đừng tự điền, chờ bản cập nhật của tệp này. Bảng nối góp ý của thầy với tính năng: [ACCEPTANCE](../testing/ACCEPTANCE.md).

## 1. Số liệu cho Chương 4

| Nội dung | Số để viết | Ghi chú bắt buộc kèm theo |
| --- | --- | --- |
| Bộ test case | 198 ca, 70 yêu cầu, 16 nhóm | Số đạt/chưa đạt lấy từ [TEST_REPORT](../testing/TEST_REPORT.md) tại ngày nộp |
| Jest + React Native Testing Library | 144 bộ, 1.811 test đạt (1 bộ, 1 test bỏ qua) | Bản gộp 1.0.1 |
| Luật quyết định (`node --test`) | 288/288 test đạt | Chạy riêng, không tính trong độ phủ Jest |
| Độ phủ mã | Câu lệnh 75,9%, nhánh 70,7%, hàm 74,3%, dòng 80,6% (mọi tệp trong `mobile/src`) | [COVERAGE](../evidence/roadmap-v2/GM-74/COVERAGE.md) |
| Maestro | 4 luồng × 3 lần đạt 12/12 trên AVD và điện thoại OPPO | APK `preview` 1.0.0, chưa chạy lại trên 1.0.1 |
| Maestro, 3 luồng mới (vào phòng bằng mã, gửi lại sau mất mạng, Vòng 2) | Mỗi luồng đạt 1 lần | Máy ảo, stack QA local; mất mạng được giả bằng proxy, chưa chạy trên điện thoại |
| Kiểm thử tải | 10 phòng × 20 người: 10/10 phòng một kết quả, 0 phiếu trùng trên 266, không đọc được phiếu người khác | Có 24 lần HTTP 504 do hết kết nối, gửi lại thì đạt; đo trên Supabase local |
| Thời gian gửi phiếu | Vòng 1: p50 329 ms, p95 564 ms | Staging, 1 phòng 8 người |
| Realtime | 30/30 tín hiệu; p50 438 ms, p95 867 ms | Staging, đo từ máy tính, chưa gồm thời gian vẽ màn |
| Mô phỏng đồng thuận | Xem bảng dưới | Phiếu giả lập; xem [ACCEPTANCE mục 3](../testing/ACCEPTANCE.md) |
| Mở lạnh / dung lượng | 534 ms; APK 149,2 MB, AAB 99,4 MB | Số của 1.0.0. Số của 1.0.1: **chưa có** |
| iOS | **Chưa có** | Chưa có bản iOS; kiểm trên iPad qua Expo Go còn chờ |
| Thông báo đẩy trên điện thoại | **Chưa có** | Máy chủ gửi đã chạy trên staging; chưa nhận thử trên máy |
| Lỗi tìm ra khi kiểm xoay ngang | 5 lỗi bố cục: thẻ món đè nút, hộp hướng dẫn mất nút đóng, khuất tên món ở chế độ nút bấm, ảnh co hẹp sau khi xoay, hộp chúc mừng bị cắt | Đã sửa trong PR #239 và kiểm lại trên máy ảo; TC-UI-014 lượt đầu không đạt |

Mô phỏng, trung bình mọi cấu hình (nhóm 2–20 người, 10 và 20 món):

| Cách chọn | Chốt được món | Món thắng có người Không ăn |
| --- | --- | --- |
| App, Vòng 2 mỗi người loại 0 tới mức trần | 81,3% | 0% |
| App, Vòng 2 ai cũng loại hết lượt (xấu nhất) | 55,5% | 0% |
| Chỉ chọn món cả nhóm Muốn ăn | 38,8% | 0% |
| Bỏ món có Không ăn rồi chọn ngẫu nhiên | 99,7% (chỉ 9,4% là món cả nhóm Muốn ăn) | 0% |
| Món nhiều Muốn ăn nhất, kể cả có người Không ăn | 100% | 1,9% |

Ý để thảo luận: luật của app đảm bảo không ai bị ép ăn món mình từ chối, đổi lại nhóm càng đông càng dễ không chốt được
ở Vòng 2. Đây là giới hạn cần viết ra.

## 2. Chỗ cần sửa trong báo cáo (`report/`)

| Tệp | Đang viết | Sửa thành |
| --- | --- | --- |
| `chapters/ch05_conclusion.tex` | Tên chương "Kết luận và hướng phát triển" | Đề bài yêu cầu "Kết luận và khuyến nghị" |
| `chapters/ch05_conclusion.tex` | "190 test case: 146 đạt, 31 một phần, 8 bị chặn, 5 chưa chạy" | Số mới từ TEST_REPORT tại ngày nộp |
| `chapters/ch05_conclusion.tex`, `chapters/ch01_introduction.tex` | Thông báo đẩy khi app tắt nằm ngoài v1 | 1.0.1 có thông báo đẩy FCM cho lời mời và kết quả; iOS/APNs vẫn chưa có. Chỉ viết "đã kiểm" sau khi có kết quả NOTI |
| `chapters/ch01_introduction.tex` | "phiên bản v1 sử dụng thông báo đẩy thời gian thực trong ứng dụng" | Trong app gọi là "thông báo trong ứng dụng", không gọi là thông báo đẩy |
| `chapters/ch04_results_discussion.tex` | "15 mô-đun nghiệp vụ", bảng kiểm thử chưa có số | 16 nhóm; thêm số ở mục 1; thêm kiểm thử tải, realtime, mô phỏng, độ phủ |
| `chapters/ch04_results_discussion.tex` | Chỉ nói Android | Thêm mục iOS theo đề bài, ghi đúng là chưa có bản iOS |
| `chapters/ch04_results_discussion.tex` | Lý do đề xuất bằng "nhãn khớp ngữ cảnh bữa ăn" | 1.0.1 hiện mức đồng thuận ("Hợp ý tuyệt đối", "Đa số đồng thuận", "Thỏa hiệp") kèm một câu lý do |
| `chapters/ch04_results_discussion.tex` | Chưa có ảnh chụp | Ảnh chụp bản 1.0.1 |
| Mọi chương nói về khẩu vị | (nếu có) "khẩu vị lưu mặc định theo tài khoản" | Chỉ viết "khẩu vị theo từng phòng": app chưa lưu mặc định (TC-PREF-001 không đạt) |
| `main.tex` / phụ lục | Chưa có link Drive; tên thành viên "Chờ xác nhận" | Thêm phụ lục link Drive (chia sẻ cho `duypn@uit.edu.vn`); điền họ tên, MSSV |

## 3. Slide ([SLIDES_OUTLINE](SLIDES_OUTLINE.md))

| Slide | Sửa |
| --- | --- |
| 9 | Thêm gợi ý bữa theo giờ và câu lý do ở màn kết quả |
| 12 | "18 migration" đã cũ: repo có 22 tệp (`0001`–`0022`); `0022` mới áp lên staging |
| 14 | Thay "chờ số đo" bằng số ở mục 1 |
| 16 | Bỏ "số liệu còn chờ" với những số đã có; giữ giới hạn Vòng 2 ở nhóm đông, chưa có iOS |
| 17 | Bỏ "push nền" khỏi hướng phát triển khi NOTI đã đạt trên máy |
| Câu hỏi 3 | Trả lời đúng cơ chế: mỗi người một phiếu mỗi vòng (khóa chính `phòng, người, vòng`); gửi lại y nguyên được ghi nhận, gửi nội dung khác bị từ chối `ALREADY_SUBMITTED`; đã thử ở kiểm thử tải |

## 4. Demo ([DEMO_SCRIPT](DEMO_SCRIPT.md))

- Quay trên bản **1.0.1**.
- Cảnh 2: thêm lúc máy B đã đóng app mà vẫn nhận thông báo đẩy, chạm vào mở đúng lời mời (chỉ quay sau khi NOTI đạt).
- Cảnh 5: cho thấy nhãn mức đồng thuận và câu lý do.
- Cảnh 6: màn không chốt có ba gợi ý thử lại.

## 5. Gói nộp

- Tên: `IE307.R11_DoAn_NhomX.ZIP` (X là số nhóm).
- Gồm PDF báo cáo, PPTX, mã nguồn và LaTeX, DEMO. Tệp lớn để trên Drive, chia sẻ cho `duypn@uit.edu.vn`, dán link vào báo cáo.
- Lấy mã nguồn bằng `git archive` từ `main` sau khi đã gộp hai PR, để không lẫn `.work/`, `.env` hay khóa.
