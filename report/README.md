# Báo cáo cuối kỳ môn học IE307 — Gì Cũng Được

Thư mục này chứa mã nguồn **LaTeX** của báo cáo đồ án cuối kỳ môn **IE307 — Công nghệ lập trình đa nền tảng cho ứng dụng di động** (Trường ĐH Công nghệ Thông tin — ĐHQG-HCM).

## Cấu trúc thư mục (tách file theo thành viên để không xung đột Git)

| Đường dẫn | Nội dung | Phụ trách | Task |
| --- | --- | --- | --- |
| [main.tex](main.tex), [uit-thesis.sty](uit-thesis.sty), `misc/` | Mẫu LaTeX chính thức của UIT (bìa, lời cảm ơn, mục lục, danh mục bảng/hình, từ viết tắt, tóm tắt). Bìa sửa ở `misc/cover.tex`, từ viết tắt ở `misc/abbreviation.tex`. **Không đổi tên, không xóa file trong `misc/`** | Trí (`@ThanhTris`) | [GM-80](../tasks/backlog/GM-80.md) |
| [references.bib](references.bib) | Tài liệu tham khảo BibTeX (slide IE307, tài liệu chính thức, ứng dụng khảo sát) | Trung (`@TrungNQ2645`) | [GM-75](../tasks/backlog/GM-75.md) |
| [chapters/ch01_introduction.tex](chapters/ch01_introduction.tex) | Chương 1: Giới thiệu đề tài (lý do chọn đề tài, mục đích, đối tượng, phạm vi) | Trung (`@TrungNQ2645`) | [GM-75](../tasks/backlog/GM-75.md) |
| [chapters/ch02_related_work.tex](chapters/ch02_related_work.tex) | Chương 2: Các nghiên cứu và công nghệ liên quan (8 ứng dụng thầy gợi ý + cách áp dụng công nghệ cụ thể) | Trung (`@TrungNQ2645`) | [GM-75](../tasks/backlog/GM-75.md) |
| [chapters/ch03_system_design.tex](chapters/ch03_system_design.tex) | Chương 3 (Phần 3.1–3.3): Kiến trúc tổng thể, thành phần chính, luồng dữ liệu | Tâm (`@HoaiTam`) | [GM-76](../tasks/backlog/GM-76.md) |
| [chapters/ch03_backend_data.tex](chapters/ch03_backend_data.tex) | Chương 3 (Phần 3.4–3.6): Backend/API, Cơ sở dữ liệu & bộ dữ liệu 253 món, Auth/RLS | Tâm (`@HoaiTam`) | [GM-76](../tasks/backlog/GM-76.md) |
| [chapters/ch03_mobile_client.tex](chapters/ch03_mobile_client.tex) | Chương 3 (Phần 3.7–3.8): Mobile Client (consensus 2 vòng, ngữ cảnh, offline outbox, V09) & Dịch vụ bên thứ ba | Vinh (`@Vinh5905`) | [GM-77](../tasks/backlog/GM-77.md) |
| [chapters/ch04_results_discussion.tex](chapters/ch04_results_discussion.tex) | Chương 4: Kết quả thực hiện và thảo luận (Backend, UI Android, 201 test case, Maestro, hiệu năng, đánh giá) | Vinh (`@Vinh5905`) | [GM-77](../tasks/backlog/GM-77.md) |
| [chapters/ch05_conclusion.tex](chapters/ch05_conclusion.tex) | Chương 5: Kết luận và khuyến nghị | Trung (`@TrungNQ2645`) | [GM-75](../tasks/backlog/GM-75.md) |
| [chapters/appendix_contributions.tex](chapters/appendix_contributions.tex) | Phụ lục A: Bảng phân công công việc và đóng góp từng thành viên | Trí (`@ThanhTris`) | [GM-80](../tasks/backlog/GM-80.md) |
| `figures/` | Ảnh chụp màn hình thực tế từ thiết bị Android/AVD, sơ đồ kiến trúc, biểu đồ kiểm thử | Từng thành viên đặt theo tiền tố chương (`ch01_`, `ch03_`, `ch04_`) | `GM-75..GM-80` |

## Mẫu UIT

Báo cáo dùng mẫu `UIT KLTN Templates` của khoa (gốc: file `UIT_KLTN_Templates.zip`). Ba chỗ khác với mẫu gốc, đều có lý do:

- Bìa liệt kê sáu thành viên trong một khối (mẫu chỉ có hai dòng tác giả).
- Bỏ trang thông tin hội đồng và danh mục công bố khoa học, vì chỉ dành cho khóa luận tốt nghiệp.
- Thêm gói `booktabs` cho các bảng của báo cáo.

Chữ đỏ trong PDF là chỗ còn phải điền (số nhóm, tên giảng viên, lời cảm ơn, tóm tắt). Trí điền ở GM-80; trước khi nộp không được còn chữ đỏ nào.

## Quy tắc biên soạn bắt buộc

1. **Mỗi thành viên chỉ sửa file `.tex` thuộc task của mình** và thêm ảnh vào `figures/` với tiền tố chương rõ ràng để tránh xung đột khi mở PR.
2. **Số liệu trung thực theo trạng thái thực tế của dự án**:
   - Chỉ ghi nhận tính năng đã triển khai và kiểm chứng trên nhánh `main` (xem [PROJECT_READINESS](../docs/project/PROJECT_READINESS.md), [COURSE_SKILLS_MAP](../docs/project/COURSE_SKILLS_MAP.md) và `docs/evidence/roadmap-v2/`).
   - Các hạng mục hoãn sang giai đoạn sau (`GM-36` OCR menu, `GM-37` AI sở thích, `GM-38` thời tiết, `GM-60` phát hành App Store iOS, thông báo đẩy APNs trên iOS) phải đặt đúng vào **Phạm vi giới hạn (Chương 1)** và **Hướng phát triển (Chương 5)** — tuyệt đối không viết như tính năng đã phát hành.
3. **Trình bày Chương 2 ngắn gọn, đúng trọng tâm yêu cầu của giảng viên**: không chép lý thuyết dài dòng về React Native hay PostgreSQL; tập trung phân tích trực diện cách công nghệ đó giải quyết bài toán cụ thể của *Gì Cũng Được*.

## Hướng dẫn biên dịch sang PDF

### Cách 1: Trên Overleaf (khuyến nghị cho cả nhóm)
1. Nén **nội dung** thư mục `report/` (để `main.tex` nằm ngay ở gốc file zip) rồi **New Project → Upload Project**.
2. Chọn trình biên dịch **pdfLaTeX**, file gốc `main.tex`. Mẫu UIT dùng `biblatex` với `biber`, Overleaf đã tự chạy `biber`.
3. Thấy `??` ở tài liệu tham khảo hoặc mục lục là chưa biên dịch đủ lượt: bấm **Recompile** thêm một lần.

### Cách 2: Biên dịch cục bộ (TeX Live / MiKTeX)
```bash
cd report
pdflatex -interaction=nonstopmode main.tex
biber main
pdflatex -interaction=nonstopmode main.tex
pdflatex -interaction=nonstopmode main.tex
```

## Hồ sơ nộp cuối kỳ đi kèm

Xem thêm tại [docs/deliverables/README.md](../docs/deliverables/README.md):
- Dàn ý slide thuyết trình (`PPTX`): [SLIDES_OUTLINE.md](../docs/deliverables/SLIDES_OUTLINE.md)
- Kịch bản quay video demo (`DEMO`): [DEMO_SCRIPT.md](../docs/deliverables/DEMO_SCRIPT.md)
- Bảng kê gói nộp cuối kỳ (`PDF` + `PPTX` + `CODE+LATEX` + `DEMO`): [FINAL_SUBMISSION_MANIFEST.md](../docs/deliverables/FINAL_SUBMISSION_MANIFEST.md)
