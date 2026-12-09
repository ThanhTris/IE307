# GM-70 — Bàn giao bản nháp

- **Contract:** `ie307-final/2026-12-02/GM-70.1`
- **Task:** [GM-70 / issue #232](https://github.com/ThanhTris/IE307/issues/232)
- **Phụ trách:** Tuấn (`@mtuan2491`) · **Reviewer:** Trí (`@ThanhTris`)

## Tệp bàn giao

- [Chương 5](../../../../report/chapters/ch05_conclusion.tex) và [Phụ lục phân công](../../../../report/chapters/appendix_contributions.tex).
- [Dàn ý 18 slide](../../../deliverables/SLIDES_OUTLINE.md), [PowerPoint](../../../deliverables/IE307_GiCungDuoc_Slides.pptx) và [PDF xuất từ PowerPoint](../../../deliverables/IE307_GiCungDuoc_Slides.pdf).
- [Bảng kê và SHA-256](../../../deliverables/SLIDES_MANIFEST.md), [Kết quả kiểm](CHECKS.md).

## Bàn giao để chốt bản nộp

| Người phụ trách | Đầu vào cần nhận | Phần cập nhật |
| --- | --- | --- |
| Trung · GM-66 | Tiêu chí và kết luận đối chiếu các ứng dụng khảo sát | Slide 4 |
| Tâm · GM-67 | Lược đồ và số liệu dữ liệu đã chốt trong báo cáo | Slide 12 |
| Trang · GM-68 | Sơ đồ kiến trúc và luồng phiên đã chốt | Slide 6–8 |
| Vinh · GM-69 | Ảnh Android đúng revision, ma trận kết quả kiểm thử và video/kịch bản demo cuối | Slide 13–15 và mức nghiệm thu trong Chương 5 |
| Tuấn · GM-64 | Hồ sơ hiệu năng trên điện thoại và APK, kèm thiết bị, revision, số đo trước/sau và trạng thái bàn giao | Slide 14, 16 và Chương 5. [PR #234](https://github.com/ThanhTris/IE307/pull/234). |
| Trí và cả nhóm · GM-71 | Họ tên chính thức, MSSV sáu thành viên, tên giảng viên, thư mục Drive nhóm và bản dùng khi bảo vệ | Phụ lục, bìa/slide phân công và manifest. |

Khi nhận đầu vào, cập nhật slide và Chương 5 theo đúng phạm vi đã kiểm. Biên dịch báo cáo ghép bằng `pdflatex`, kiểm PowerPoint trên máy trình chiếu, xuất lại PDF và ghi SHA-256 của hai tệp đã chốt. Đưa liên kết thư mục Drive chính thức vào manifest sau khi Trí xác nhận. GM-71 tổng hợp báo cáo và slide.

Merge gate của GM-70 còn chờ GM-64 ở trạng thái `Done` trên Project #2. Chạy lại kiểm tra merge và cập nhật [CHECKS](CHECKS.md) trước khi xin Trí duyệt.
