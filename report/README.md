# Báo cáo cuối kỳ môn học IE307 — Gì Cũng Được

Thư mục này chứa mã nguồn **LaTeX** của báo cáo đồ án cuối kỳ môn **IE307 — Công nghệ lập trình đa nền tảng cho ứng dụng di động** (Trường ĐH Công nghệ Thông tin — ĐHQG-HCM).

## Cấu trúc thư mục (tách file theo thành viên để không xung đột Git)

| Đường dẫn | Nội dung | Phụ trách | Task |
| --- | --- | --- | --- |
| [main.tex](main.tex) | Khung tài liệu chuẩn UIT, bìa, lời cảm ơn, mục lục, cấu hình biên dịch PDF | Trí (`@ThanhTris`) | [GM-71](../tasks/backlog/GM-71.md) |
| [references.bib](references.bib) | Tài liệu tham khảo BibTeX (slide IE307, tài liệu chính thức, ứng dụng khảo sát) | Trung (`@TrungNQ2645`) khởi tạo, cả nhóm bổ sung | [GM-66](../tasks/backlog/GM-66.md) |
| [chapters/ch01_introduction.tex](chapters/ch01_introduction.tex) | Chương 1: Giới thiệu đề tài (lý do chọn đề tài, mục đích, đối tượng, phạm vi) | Trung (`@TrungNQ2645`) | [GM-66](../tasks/backlog/GM-66.md) |
| [chapters/ch02_related_work.tex](chapters/ch02_related_work.tex) | Chương 2: Các nghiên cứu và công nghệ liên quan (8 ứng dụng thầy gợi ý + cách áp dụng công nghệ cụ thể) | Trung (`@TrungNQ2645`) | [GM-66](../tasks/backlog/GM-66.md) |
| [chapters/ch03_system_design.tex](chapters/ch03_system_design.tex) | Chương 3 (Phần 3.1–3.3): Kiến trúc tổng thể, thành phần chính, luồng dữ liệu | Trang (`@rosy179`) | [GM-68](../tasks/backlog/GM-68.md) |
| [chapters/ch03_backend_data.tex](chapters/ch03_backend_data.tex) | Chương 3 (Phần 3.4–3.6): Backend/API, Cơ sở dữ liệu & bộ dữ liệu 253 món, Auth/RLS | Tâm (`@HoaiTam`) | [GM-67](../tasks/backlog/GM-67.md) |
| [chapters/ch03_mobile_client.tex](chapters/ch03_mobile_client.tex) | Chương 3 (Phần 3.7–3.8): Mobile Client (consensus 2 vòng, ngữ cảnh, offline outbox, V09) & Dịch vụ bên thứ ba | Trang (`@rosy179`) | [GM-68](../tasks/backlog/GM-68.md) |
| [chapters/ch04_results_discussion.tex](chapters/ch04_results_discussion.tex) | Chương 4: Kết quả thực hiện và thảo luận (Backend, UI Android, 194 test case, Maestro, hiệu năng, đánh giá) | Vinh (`@Vinh5905`) | [GM-69](../tasks/backlog/GM-69.md) |
| [chapters/ch05_conclusion.tex](chapters/ch05_conclusion.tex) | Chương 5: Kết luận và hướng phát triển | Tuấn (`@mtuan2491`) | [GM-70](../tasks/backlog/GM-70.md) |
| [chapters/appendix_contributions.tex](chapters/appendix_contributions.tex) | Phụ lục A: Bảng phân công công việc và đóng góp từng thành viên | Tuấn (`@mtuan2491`) | [GM-70](../tasks/backlog/GM-70.md) |
| `figures/` | Ảnh chụp màn hình thực tế từ thiết bị Android/AVD, sơ đồ kiến trúc, biểu đồ kiểm thử | Từng thành viên đặt theo tiền tố chương (`ch01_`, `ch03_`, `ch04_`) | `GM-66..GM-71` |

## Quy tắc biên soạn bắt buộc

1. **Mỗi thành viên chỉ sửa file `.tex` thuộc task của mình** và thêm ảnh vào `figures/` với tiền tố chương rõ ràng để tránh xung đột khi mở PR.
2. **Số liệu trung thực theo trạng thái thực tế của dự án**:
   - Chỉ ghi nhận tính năng đã triển khai và kiểm chứng trên nhánh `main` (xem [PROJECT_READINESS](../docs/project/PROJECT_READINESS.md), [COURSE_SKILLS_MAP](../docs/project/COURSE_SKILLS_MAP.md) và `docs/evidence/roadmap-v2/`).
   - Các hạng mục hoãn sang giai đoạn sau (`GM-36` OCR menu, `GM-37` AI sở thích, `GM-38` thời tiết, `GM-60` phát hành App Store iOS, Remote Push FCM khi tắt hẳn ứng dụng) phải đặt đúng vào **Phạm vi giới hạn (Chương 1)** và **Hướng phát triển (Chương 5)** — tuyệt đối không viết như tính năng đã phát hành.
3. **Trình bày Chương 2 ngắn gọn, đúng trọng tâm yêu cầu của giảng viên**: không chép lý thuyết dài dòng về React Native hay PostgreSQL; tập trung phân tích trực diện cách công nghệ đó giải quyết bài toán cụ thể của *Gì Cũng Được*.

## Hướng dẫn biên dịch sang PDF

### Cách 1: Trên Overleaf (khuyến nghị cho cả nhóm)
1. Nén thư mục `report/` thành `report.zip` hoặc đồng bộ từ GitHub.
2. Chọn trình biên dịch **pdfLaTeX** (TeX Live 2023 trở lên), file gốc `main.tex`.

### Cách 2: Biên dịch cục bộ (TeX Live / MiKTeX)
```bash
cd report
pdflatex -interaction=nonstopmode main.tex
bibtex main
pdflatex -interaction=nonstopmode main.tex
pdflatex -interaction=nonstopmode main.tex
```

## Hồ sơ nộp cuối kỳ đi kèm

Xem thêm tại [docs/deliverables/README.md](../docs/deliverables/README.md):
- Dàn ý slide thuyết trình (`PPTX`): [SLIDES_OUTLINE.md](../docs/deliverables/SLIDES_OUTLINE.md)
- Kịch bản quay video demo (`DEMO`): [DEMO_SCRIPT.md](../docs/deliverables/DEMO_SCRIPT.md)
- Bảng kê gói nộp cuối kỳ (`PDF` + `PPTX` + `CODE+LATEX` + `DEMO`): [FINAL_SUBMISSION_MANIFEST.md](../docs/deliverables/FINAL_SUBMISSION_MANIFEST.md)
