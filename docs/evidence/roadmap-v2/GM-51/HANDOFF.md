# GM-51 · Bàn giao catalogue hosted v1

[Issue #187](https://github.com/ThanhTris/IE307/issues/187)  ·
[PR #209](https://github.com/ThanhTris/IE307/pull/209)  ·
Tâm thực hiện, Trí review. Track DATA, stage import. Nhánh
`codex/gm-51-hosted-catalogue`, target `main`. Contract task
`release-v1/2026-11-20/GM-51.1`. Spec
[RELEASE_V1_CATALOGUE_SPEC](../../../data/RELEASE_V1_CATALOGUE_SPEC.md).

| Input | Artifact và bản merge có trên `origin/main` | Kiểm trong GM-51 |
| --- | --- | --- |
| GM-08 | Food provenance và import, [#103](https://github.com/ThanhTris/IE307/pull/103), `3076c3deb2937223a007b82211a61a2d61b63c84` | Đối chiếu dependency và manifest dự án |
| GM-40 | Catalogue và importer QA, [#144](https://github.com/ThanhTris/IE307/pull/144), `ac428b202176df93f2742197fdbcbb83966e5dae` | Guard QA và nạp lại bản demo 39 món |
| GM-41 | Bundle/taxonomy 1.1.0, [#201](https://github.com/ThanhTris/IE307/pull/201), `0174746a2c2e132c96e973b3af7730fd97b73839` | Build đối chiếu SHA upstream, schema và taxonomy |
| GM-47 | Candidate `1.4.9` từ [#217](https://github.com/ThanhTris/IE307/pull/217), [#226](https://github.com/ThanhTris/IE307/pull/226) và [hồ sơ 79 ảnh AI](https://github.com/ThanhTris/IE307/commit/98b64c23) | 253 mô tả, 188 nguồn tham khảo, 506 object theo inventory. Đã kiểm phiên bản và floor với receipt QA giả lập. |

## Output

- [Importer hosted](../../../../supabase/seed/import_hosted_catalogue.py) cung cấp
  `hosted-build`, `hosted-import`, `hosted-readback`, `hosted-rollback`.
  Đường nạp QA hiện hữu vẫn dùng importer GM-40.
- [Migration GM-51](../../../../supabase/migrations/0018_dish_catalogue_hosted.sql)
  cho phép release hosted có version trong bảng private hiện hữu. Bản ghi giữ
  cùng schema, RLS, ràng buộc bất biến và tối đa một release active. Schema registry `0.37.0`. Migration nối sau `0017` trên
  baseline theo ADR-032.
- [Runbook](../../../data/CATALOGUE_RELEASE.md) có lệnh dựng, nạp, rollback, và smoke
  tạo phòng cho cả bốn bữa với hai tài khoản. Bản `1.5.1` dùng GM-41 schema
  `1.1.0`, projection `GM18.2` và runtime `dish-session-v4/roadmap-v2/GM-07.B`.
- Release ID dự kiến `dish-catalogue-v1:1.5.1:gm18.2`, 253 món với 174 ảnh chụp,
  79 ảnh AI và 0 minh họa nhóm. Sinh manifest, release floor, quyền mô tả và
  `linked-artwork.json` khi có receipt thật. [CHECKS](CHECKS.md) ghi các lần chạy
  và giới hạn xác minh.

## Cập nhật 03/12/2026: staging và production đã nạp từ repo

Cả hai project đã reset, áp `0001–0018` và nạp release `1.5.1` bằng `npm run catalogue:push`; số đo ở [CHECKS](CHECKS.md).
Mục "Bước còn lại" bên dưới giữ làm lịch sử. Đăng nhập khách production đã bật và smoke HTTP đạt 8/8. Còn mở: rollback hosted
chưa thử, captcha đăng nhập khách và SMTP chưa cấu hình/kiểm (GM-52), Trí review.

## Bước còn lại

Tâm đã đối chiếu 22/22 WebP của ZIP lô 1–2 với hồ sơ GM-47. Trí đang giữ ZIP lô 3 (27 cặp) và gói 79 cặp
ảnh AI. Xem đường dẫn bucket trong [runbook](../../../data/CATALOGUE_RELEASE.md).
Khi 506 object đọc công khai và khớp SHA, sinh receipt, manifest và floor riêng
cho staging. Trí phối hợp GM-52 xác nhận ledger mới, áp migration và chạy nạp,
readback, smoke staging. GM-52 nhận release/hash cho parity. GM-64 nhận
`linked-artwork.json` theo UUID để nối ảnh và ghi công. Production cần receipt
riêng của bucket production và review trên revision hiện tại.
