# GM-70 — Kiểm tra và bằng chứng

- **Contract:** `ie307-final/2026-12-02/GM-70.1`
- **Ngày kiểm:** 09/12/2026 · **Base:** `origin/main` tại `45676eff`
- **Phụ trách:** Tuấn (`@mtuan2491`) · **Reviewer:** Trí (`@ThanhTris`)

| Hạng mục | Kết quả | Bằng chứng hoặc việc còn lại |
| --- | --- | --- |
| Chương 5 | Đã soạn bản nháp | Đối chiếu phạm vi Android, luật hai vòng, ADR-033 và catalogue 1.5.1. Cập nhật mức nghiệm thu sau bàn giao GM-64 và GM-69. |
| Phụ lục | Đã đối chiếu phân công | Sáu tài khoản GitHub và phạm vi công việc đối chiếu Project #2. Họ tên chính thức và MSSV còn thiếu. Xem [HANDOFF](HANDOFF.md). |
| PPTX và PDF | Pass trên Windows | PowerPoint Microsoft 365 mở tệp và xuất 18 trang khổ 16:9. Đã rà cả 18 trang PDF, dấu tiếng Việt và bảng phân công. [Tệp và SHA-256](../../../deliverables/SLIDES_MANIFEST.md). |
| Ảnh và số liệu trong slide | Bản nháp | Hai ảnh Android từ [GM-53, 28/11/2026](../GM-53/avd-2026-11-28/RESULTS.md). Các chỉ số phân biệt smoke staging, Jest và lượt kiểm thiết bị còn chờ. |
| Tectonic với `report/main.tex` | Có PDF, còn cảnh báo | Xuất 24 trang. Bản kiểm tra có cảnh báo font tiếng Việt nên chưa đạt yêu cầu biên dịch sạch. |
| `pdflatex` với `report/main.tex` | Not run | Chạy theo [report/README.md](../../../../report/README.md) khi rà báo cáo ghép. |
| `validate_repository.py` và `task_readiness.py --check-docs` | Pass | Liên kết, task metadata và chỉ mục hợp lệ. |
| Start gate | `READY_TO_CLAIM` | GM-35 ở `Done` trên Project #2. |
| Merge gate với `--verify-outputs` | `BLOCKED` | GM-35 và GM-53 đã qua dependency. GM-64 còn `In Progress` trên Project #2. |

Chạy lại lệnh sau sau khi GM-64 bàn giao và đủ bằng chứng nghiệm thu.

```powershell
python scripts/task_readiness.py --task GM-70 --gate merge --base-ref origin/main --verify-outputs
```
