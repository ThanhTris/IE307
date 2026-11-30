# ADR-031 — Ảnh món tạo bằng AI cho catalogue release v1

**Trạng thái:** Accepted. Trí (`ThanhTris`) yêu cầu ngày 2026-11-29 và yêu cầu đưa thẳng lên `main`.

## Bối cảnh

Sau lô ảnh thứ ba trên PR #226, 79/253 món vẫn dùng ảnh minh họa theo nhóm, vượt giới hạn 10%. Tìm thêm ảnh chụp có quyền chậm. Dùng thẳng ảnh tìm trên Google thì vướng bản quyền.

## Quyết định

Bỏ lệnh cấm ảnh AI ngày 2026-11-25 đối với ảnh của món chưa có ảnh chụp có quyền, với hai điều kiện Trí đặt ra:

1. Ảnh AI phải dựa trên ảnh gốc tìm được (kể cả qua Google) để ra đúng món.
2. Tâm kiểm kỹ từng ảnh AI trước khi push.

Cách áp dụng điều kiện 1 (phần này do AI agent diễn đạt khi ghi ADR, khác cách hiểu "tạo trực tiếp từ ảnh gốc"; Trí xác nhận hoặc điều chỉnh): ảnh gốc chưa có quyền chỉ để người tạo nhận diện món và viết câu lệnh, không đưa vào công cụ tạo ảnh. Lý do: ảnh sinh từ một ảnh gốc là tác phẩm phái sinh, giữ nguyên rủi ro bản quyền mà quyết định này muốn tránh. Chi tiết, trường bắt buộc và cách kiểm nằm ở mục 5 của [spec catalogue](../../data/RELEASE_V1_CATALOGUE_SPEC.md).

## Hệ quả và giới hạn

- Ảnh AI gắn `kind=ai_generated` và ghi công "Ảnh tạo bằng AI", không tính là ảnh chụp.
- Quy tắc này giảm rủi ro bản quyền, không loại hết: ảnh AI vẫn có thể giống một tác phẩm có sẵn, và chính ảnh AI có thể không được bảo hộ bản quyền. AI cũng có thể vẽ sai món, nên người duyệt là bước bắt buộc.
- Script kiểm chỉ kiểm hồ sơ đủ trường; không chứng minh được ai đã điền, ảnh đầu vào có được khai đủ hay ảnh đúng món.
- Bộ dựng GM-47, receipt Storage và test của chúng chưa nhận ảnh AI. Phần này làm sau trên nhánh PR #226 hoặc sau khi PR đó merge.
- Quyết định này không duyệt ảnh nào, không đổi ngưỡng 10% và không đổi trạng thái task.

## Bổ sung 2026-11-29 — ngoại lệ cho 79 ảnh đầu tiên

Trí (`ThanhTris`) xác nhận trong chat rằng Tâm và Trí đã duyệt, và yêu cầu đưa ảnh thẳng lên `main` (nguyên văn ở [ai-approval-chat-2026-11-29.json](../../evidence/roadmap-v2/GM-47/ai-approval-chat-2026-11-29.json)).

- 79 ảnh trong tệp đó được nhận với `reviewBasis=owner_attestation`, `reviewedBy=Trí`. Ngoại lệ này thay điều kiện "Tâm tự xác nhận" và bảng kiểm từng ảnh, chỉ cho đúng các tệp đã ghi SHA-256.
- Công cụ, phiên bản, điều khoản, câu lệnh, ảnh tham khảo, ảnh đầu vào, người và ngày tạo **chưa được khai** (`null`, `imageInputs=unknown`). Vì vậy chưa kiểm được điều khoản dùng thương mại, và chưa kiểm được ảnh Google có bị đưa vào công cụ hay không.
- Lời xác nhận được ghi lại từ chat của chủ dự án, không phải xác nhận do Tâm tự gửi.
- Script kiểm đếm riêng số ảnh chưa khai nguồn gốc. Ảnh AI thêm sau phải đủ hồ sơ theo spec, trừ khi có quyết định mới.
- Bộ dựng và receipt GM-47 nhận ảnh AI qua `--ai-artwork` và đối chiếu SHA-256 với tệp trong repo; việc đối chiếu với tệp trên Storage do bước receipt làm.
- 2026-11-30: Trí đổi dòng ghi công hiển thị của 79 ảnh này thành "Ảnh tạo bằng AI" (bỏ "(chưa khai công cụ)" vì đọc như ghi chú nội bộ trong app). Việc đổi chữ không bổ sung hồ sơ: công cụ và điều khoản vẫn chưa khai như trên.
