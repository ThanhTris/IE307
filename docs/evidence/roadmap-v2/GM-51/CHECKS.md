# GM-51 · Kiểm thử catalogue hosted v1

Ngày 03/12/2026 (ICT). Nhánh `codex/gm-51-hosted-catalogue` của [PR #209](https://github.com/ThanhTris/IE307/pull/209) đã tích hợp `origin/main` tại `aa0efd99f5bb9862d538f0f4227b5b21a11118d6`. Candidate GM-47 `1.4.9`, release GM-51 `1.5.1`, schema DB `0.37.0`.

| AC | Trạng thái | Dữ liệu, lệnh và kết quả |
| --- | --- | --- |
| Floor, version, schema, coverage | Pass QA | Bundle dựng từ inventory GM-47 đã merge và receipt giả lập. `release_catalogue_check.py --require-photo-ratio` đạt 49/49, gồm 253 món, 174 ảnh chụp, 79 ảnh AI, 0 minh họa nhóm. Sáng 68, trưa 100, tối 72 và ăn vặt 114. |
| Nguồn mô tả và hồ sơ ảnh | Pass QA | 253 mô tả do nhóm viết, 188 nguồn `team_authored_fact_reference`. Builder giữ nguồn, quyền và ghi công theo UUID, kiểm hash ảnh AI trong repo theo hồ sơ GM-47 và chuẩn đường dẫn 506 object. |
| Guard, dry-run, hash, demo cũ | Pass QA | `python3 -m unittest discover -s tests -p test_catalogue_release.py`. Từ chối sai project/TLS, receipt hoặc bundle khác SHA ghim, thiếu ảnh AI, sai đường dẫn, sai checksum và manifest lệch. Dry-run ngoại tuyến và guard GM-40 còn hiệu lực. |
| Import, readback và rollback SQL | Pass QA | PostgreSQL 17.11 trong container không có mạng. Áp `0001–0017` trên DB riêng, nạp demo 39 món, xác nhận `0017` đã bỏ constraint cũ rồi áp `0018_dish_catalogue_hosted.sql`. Migrate giữ active demo. Bundle mới readback đúng SHA và 253 món, nạp lại giữ một hàng, lỗi giữa giao dịch giữ trạng thái trước đó. Kiểm ACL, bất biến, kỳ vọng active và rollback. |
| Smoke phòng qua SQL | Pass QA | `public.dish_session` chạy với hai tài khoản QA và role `authenticated`. Kiểm 8 ca tạo, join, snapshot với pool 10/20 cho bốn bữa, đúng SHA, số món và UUID duy nhất. Giao dịch thử được rollback. |
| Readback ảnh staging | Pass staging | 03/12: 506 ảnh commit trong repo (`data-preparation/editorial/gm47-release/`, gồm 22 tệp lô 1–2 Tâm đính kèm, kiểm 22/22 SHA). `npm run catalogue:push` tải lên bucket `dish-images` staging, verifier GM-47 đọc lại 506/506 qua URL công khai, khớp byte và SHA. |
| Import, readback, pool và rollback staging hosted | Pass staging (chưa thử rollback) | 03/12: reset staging, áp `0001–0018`, deploy lại `delete-account`, bật lại `pg_cron` và hai job GM-48. Readback `dish-catalogue-v1:1.5.1:gm18.2`, SHA `694c3428…bd37`, 253 món, `testOnly=false`, coverage 68/100/72/114. Smoke HTTP runbook với hai tài khoản khách: 8/8 ca (4 bữa × 10/20 món) đạt. Rollback hosted chưa chạy. |
| Bundle, receipt và kích hoạt production | Pass production (chưa thử rollback) | 03/12, Trí cho phép reset. Trước reset: 0 người dùng, 0 object, sổ migration cũ tới `0065`. `npm run catalogue:push -- --target production … --reset --apply`: áp `0001–0018`, deploy `delete-account`, bật lại `pg_cron` và hai job GM-48, 506/506 ảnh khớp SHA qua URL công khai. Readback `dish-catalogue-v1:1.5.1:gm18.2`, SHA `09e30368…5509`, 253 món, `testOnly=false`, coverage 68/100/72/114. Rollback hosted chưa chạy. |
| Smoke phòng production | Pass production | 03/12: Trí cho phép bật đăng nhập khách trên Auth production (Dashboard, chỉ đổi `Allow anonymous sign-ins`). Smoke HTTP runbook với hai tài khoản khách tạm: 8/8 ca (4 bữa × 10/20 món) tạo, join, snapshot đúng release, SHA `09e30368…5509`, bữa và UUID duy nhất; phòng được hủy. Hai tài khoản xóa bằng Edge Function `delete-account` (2/2 đạt); sau đó 0 người dùng, 0 phòng. Captcha cho đăng nhập khách và SMTP chưa cấu hình/kiểm. |

Receipt QA được dựng từ SHA đã có trong hồ sơ ảnh để kiểm logic offline.
SHA bundle trên fixture thử nghiệm là
`694c3428dfe46562e9bbaba5caaf65a6301d86e8fcbd35902cb0e8796b4dbd37`.
Các artifact staging `1.5.0` cũ nằm trong [revision trước](https://github.com/ThanhTris/IE307/tree/27475aabba84bed9a167cadcae0c7dfa668a3e30/docs/evidence/roadmap-v2/GM-51).

## Lệnh và bằng chứng

Trên container PostgreSQL Supabase `17.11.0.004` có nhãn `ie307.gm51=disposable-qa`,
tắt mạng và áp `0001–0017`, đặt `GM51_QA_CONTAINER` và chạy
`python3 -m unittest discover -s tests -p test_catalogue_release.py -v`.
GM-51 đạt 9/9 ca. Migration `0018` có SHA-256
`d2d195f26c63fdc978de60ee879cabc29cae3dfe6fb7c8193d815e0cd531f11e`.

Ngày 03/12/2026, `python3 scripts/task_readiness.py --task GM-51 --gate merge --base-ref origin/main --verify-outputs`
trả `READY_FOR_MERGE_REVIEW` trên Project thật. Gate xác nhận dependency và file đầu ra.
Hai ca hosted vẫn cần bằng chứng thực thi trên revision này và Trí review.

Baseline ADR-032 chạy riêng bằng `python3 scripts/migration_baseline_check.py`
và trả `RESULT: identical` cho `0001–0014` so với bản lưu trữ. Chuỗi nâng cấp
`0015–0018` được kiểm trong PostgreSQL QA ở trên.

- D01: ZIP lô 1–2 có 22/22 tệp đúng SHA trong hồ sơ GM-47. SHA-256 của ZIP là
  `7c074eec6db7bf5b85a5182a3662755a6c0ae6e3b822e29355ef72c2b4d61425`.
- D03: Chuẩn hóa 5 dòng ghi công Phương Huy trong inventory và màn Nguồn ảnh.
  Cập nhật SHA hồ sơ liên kết. Tệp ảnh, license, source URL và SHA ảnh giữ nguyên.
- D05: Đọc ảnh Bún riêu chay từ staging và đối chiếu đúng SHA đã duyệt
  `610bb94e534658f8e95c2782ede82a32e4b4591ef849d06049cf835cd6724164`.
  Trang của tác giả ghi đây là bún riêu chay tại quán chay Việt Nam ở Viêng Chăn.
  [Nguồn Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Vietnamese_vegetarian_crab_noodle_soup.jpg)

## Báo cáo kiểm bundle hosted (2026-12-08)

Chạy trên bundle trong repo, đúng mã băm đã nạp ngày 03/12, ngoại tuyến:

```
python scripts/release_catalogue_check.py --bundle <bundle> --require-photo-ratio --json <báo cáo>
```

| Đích | Bundle | SHA-256 | Kết quả | Báo cáo (gồm coverage theo bữa, nhóm, miền, vị) |
| --- | --- | --- | --- | --- |
| staging | `supabase/seed/catalogue/hosted/staging/dishes.json` | `694c3428dfe46562e9bbaba5caaf65a6301d86e8fcbd35902cb0e8796b4dbd37` | PASS 49/49 | [release-floor-staging.json](release-floor-staging.json) |
| production | `supabase/seed/catalogue/hosted/production/dishes.json` | `09e303681cec8822a4fba097ca3249d55c5181ef83667bae464ff00656265509` | PASS 49/49 | [release-floor-production.json](release-floor-production.json) |

Cảnh báo không chặn trong báo cáo: 137 món có giá quan sát (mục tiêu 202); 79 ảnh AI chưa khai nguồn gốc theo xác nhận của chủ dự án. `usageRights=unknown` còn lại trong bundle nằm ở nguồn tham chiếu (`dataSources`); mô tả hiển thị do nhóm tự viết theo quyết định ghi ở CHECKS GM-47. Rollback trên project hosted chưa chạy.
