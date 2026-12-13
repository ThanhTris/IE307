# GM-59 — Bàn giao bản build Android

Ngày 13/12/2026. Bản nộp: `1.0.0` (4), commit `3646f40b02f224999db3d4647d165d348f2776c3`. Mã băm và chứng chỉ ở [BUILD_MANIFEST](../../../release/handoff/BUILD_MANIFEST.json).

## Build và kiểm

| Bước | Kết quả |
| --- | --- |
| `npm run check:expo` trước build | Pass |
| `eas build -p android --profile production` (AAB) rồi `--profile production-apk` | Pass, cùng commit và `versionCode` |
| SHA-256 file tải về khớp manifest | Pass (`sha256sum`) |
| Chứng chỉ ký AAB và APK trùng nhau, khớp `upload_certificate.pem` | Pass (`keytool`, `apksigner`) |
| Quét secret trong AAB và APK | Pass, app chỉ nối project Supabase production (mã project staging còn trong mẫu lọc địa chỉ ảnh món, không kèm khóa) |
| Quyền trong APK | Không có vị trí, không có ghi âm |
| Sentry trong bản nộp | Pass: DSN có trong bundle, source map đã tải lên ([GM-62](../GM-62/CHECKS.md)) |
| Cài APK lên OPPO CPH2797 và mở | Pass: `versionCode` 4, hiện màn chào, không có log crash; mở lạnh trung vị 534 ms |
| Một ván hai người trên production bằng tài khoản review | `Partial`: 13/12 Trí chơi trọn một ván trên APK bản nộp `1.0.0 (4)` giữa hai **khách** (người thứ hai chạy từ máy tính, đã xóa sau ván), kết quả `DECIDED` có món thắng. Sau đó Trí đăng nhập được cả hai tài khoản review trên điện thoại. Chưa chạy một ván giữa hai tài khoản review vì chỉ có một điện thoại |

## AC

| AC | Kết quả |
| --- | --- |
| AAB, APK đúng commit; hash khớp; `versionCode` tăng | Đạt |
| Manifest đủ trường, không chứa keystore, mật khẩu, token | Đạt |
| README đủ để thầy làm; Trí đối chiếu Play Console | Đã viết; **Trí chưa đọc lại** |
| LISTING đủ mục; Data safety khớp; URL mở được | Đã viết, 6 ảnh chụp (từ bản `preview` cùng mã, backend staging), icon, feature graphic. Trí đối chiếu trên Play Console |
| REVIEW_NOTES có hai tài khoản đăng nhập được, video | Đạt: video có; Trí đã điền tài khoản vào bản trong gói nộp và đăng nhập được cả hai trên điện thoại (13/12) |
| APK `preview` và AAB `production` được GM-58 chạy đúng hash | **Chưa đạt đủ**: ca thủ công chạy trên build `preview` trước các sửa cuối ([GM-58](../GM-58/CHECKS.md)); Maestro 4/4 đạt trên preview có `mobile/` giống bản nộp. APK bản nộp đã kiểm: cài, mở, chơi một ván hai khách tới kết quả, màn Cá nhân không có nút thử, đường dẫn dev không mở được |
| Không có secret hay quyền vị trí | Đạt |
| Mọi issue `release:v1` khác đã Done; GM-65 Done | **Chưa**: Trí review và chuyển trạng thái |

Lệch so với bước 1 của task: task yêu cầu mọi task `release:v1` còn lại đã Done trước khi build bản nộp. Bản này build trước theo kế hoạch Trí duyệt ngày 13/12. Nếu review làm đổi mã app thì phải build lại và thay mã băm.

Cổng merge (13/12): `python scripts/task_readiness.py --task GM-59 --gate merge --base-ref origin/main --verify-outputs` trả `BLOCKED` vì GM-52 và GM-54 đang `In Progress`, GM-58 đang `Todo` trên Project #2.
