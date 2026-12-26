# Bảng kê đóng gói nộp đồ án cuối kỳ môn IE307 — GM-80

- **Task sở hữu:** [GM-80](../../tasks/backlog/GM-80.md)
- **Người thực hiện và duyệt chốt:** Nguyễn Thanh Trí (`@ThanhTris`)
- **Tên gói:** `IE307.R11_DoAn_Nhom4.ZIP`
- **Trạng thái:** Đã đóng gói ngày 26/12/2026, chờ Trí duyệt và nộp.

## Bốn thành phần theo yêu cầu của giảng viên

| STT | Hạng mục nộp | Vị trí trong gói | Dung lượng (byte) | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | Báo cáo `PDF` | `IE307.R11_DoAn_Nhom4_BaoCao.pdf` | 1.831.147 | `5a0bd8503b5cdb2ab7f0bf646aa3d4b558ef2409c4582f9b33d0e5a515921e8d` |
| 2 | Slide `PPTX` | `IE307.R11_DoAn_Nhom4_Slide.pptx` | 3.226.701 | `3f463ba0dec786a5f457be0b7afbaaa7d125666ffdb5fd0b3e14db0af84e56c7` |
| 3 | Mã nguồn `CODE + LATEX` | `MaNguon_Code/`, `MaNguon_LaTeX/` | Thư mục | Không ghi |
| 4 | Video `DEMO` | `IE307_Video_demo.mp4` | 5.468.440 | `4b4ede37377479dc6d04fe47e09326666f75ad3bae953daaadd9e89763932d5f` |

Bản cài Android 1.0.1 (APK 149,3 MB và AAB 99,5 MB) nằm trên Google Drive, có liên kết ở Phụ lục B của báo cáo. Kích thước và mã băm của hai tệp này ghi trong [BUILD_MANIFEST](../release/handoff/BUILD_MANIFEST.json).

## Mã nguồn trong gói

- Lấy từ commit `a83d5102` cộng các sửa đổi đến ngày 26/12/2026, gồm các sửa lỗi làm sau khi dựng bản cài 1.0.1.
- Bỏ ảnh chụp màn hình trong `docs/evidence` và bản nháp slide 18 trang để gói nhẹ hơn. Các tệp này vẫn có trên GitHub.
- `MaNguon_LaTeX/main.pdf` là bản biên dịch sẵn từ bộ LaTeX trong gói. Tệp này không đưa lên GitHub.
- Không có `.env`, khóa, mật khẩu, `node_modules` hay thư mục `.git`.

## Cổng kiểm tra trước khi nộp

- [x] Báo cáo đủ năm chương, tài liệu tham khảo, Phụ lục A phân công công việc và Phụ lục B liên kết. Mục lục khớp số trang.
- [x] Gói mã nguồn đã quét khóa bí mật và không có tệp ngoài danh sách cho phép.
- [x] Đã giải nén thử và so từng tệp với bản gốc.
- [x] Đã biên dịch `MaNguon_LaTeX/main.tex` bằng `pdflatex` và `biber` (TeX Live 2026): 64 trang, không lỗi. Nội dung giống báo cáo PDF 61 trang xuất từ bản Word.
- [ ] Trí đọc lại lần cuối và nộp.
