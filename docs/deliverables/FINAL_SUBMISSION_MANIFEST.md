# Bảng kê đóng gói nộp đồ án cuối kỳ môn IE307 — GM-71

- **Task sở hữu:** [GM-71](../../tasks/backlog/GM-71.md)
- **Người thực hiện & duyệt chốt:** Nguyễn Thanh Trí (`@ThanhTris`)
- **Trạng thái hiện tại:** `Not run` (chờ hợp nhất nội dung từ `GM-66..GM-70` và bản dựng Android từ `GM-59`/`GM-61`).

## Danh mục 4 thành phần bắt buộc theo yêu cầu giảng viên

| STT | Hạng mục nộp | Nguồn trong kho mã / Hồ sơ liên kết | Phụ trách đầu vào | Trạng thái kiểm định |
| --- | --- | --- | --- | --- |
| 1 | **Báo cáo `PDF`** (5 chương + Tài liệu tham khảo + Phụ lục phân công) | Biên dịch từ [`../../report/main.tex`](../../report/main.tex) | Trung (`GM-66`), Tâm (`GM-67`), Trang (`GM-68`), Vinh (`GM-69`), Tuấn (`GM-70`), Trí (`GM-71`) | `Not run` |
| 2 | **Slide thuyết trình `PPTX`** | Kiểm kê tại [SLIDES_MANIFEST.md](SLIDES_MANIFEST.md) (theo [SLIDES_OUTLINE.md](SLIDES_OUTLINE.md)) | Tuấn (`GM-70`) | `Not run` |
| 3 | **Mã nguồn `CODE + LATEX`** | Nhánh `main` sạch (ứng dụng `mobile/`, backend `supabase/`, kiểm thử `tests/` & `scripts/`, báo cáo `report/`) + gói bàn giao Android `docs/release/handoff/` (`GM-59`) | Toàn nhóm (`GM-01..GM-71`) | `Not run` |
| 4 | **Video trình diễn `DEMO`** | Kiểm kê tại [DEMO_MANIFEST.md](DEMO_MANIFEST.md) (theo [DEMO_SCRIPT.md](DEMO_SCRIPT.md)) | Vinh (`GM-69`) | `Not run` |

## Cổng kiểm tra bắt buộc trước khi đóng gói nộp (`GM-71`)

- [ ] `pdflatex` + `bibtex` biên dịch `report/main.tex` ra `IE307_GiCungDuoc_Report.pdf` không còn tham chiếu `??`, không tràn lề bảng/hình và khớp số liệu thực tế.
- [ ] Kiểm tra chéo Phụ lục phân công công việc khớp với `docs/project/TEAM_AND_RESPONSIBILITIES.md` và trạng thái thực tế trên GitHub Project #2.
- [ ] Gói mã nguồn nộp không chứa tệp rác dung lượng lớn ngoài Git, không chứa `.env` hay khóa bí mật thật.
- [ ] Ghi đầy đủ SHA-256 của 4 tệp nén/thành phần nộp cuối cùng vào bảng kê này trước khi đóng `GM-71`.
