# Bàn giao bản build Android — Gì Cũng Được

Nhóm gửi thầy để đăng lên Google Play. File build để trên Google Drive được chia sẻ riêng, không nằm trong git.

## Trong gói

| File | Dùng để |
| --- | --- |
| `app-release.aab` | Upload lên Google Play |
| `app-release.apk` | Cài thử trực tiếp trên điện thoại Android (cùng mã nguồn, cùng versionCode với AAB) |
| `upload_certificate.pem` | Đối chiếu chứng chỉ ký, hoặc khi Play Console yêu cầu chứng chỉ upload |
| `BUILD_MANIFEST.json` | Package, phiên bản, commit, SHA-256 từng file, vân tay chứng chỉ |
| `LISTING.md`, `assets/` | Nội dung trang cửa hàng, Data safety, phân loại nội dung, hình ảnh |
| `REVIEW_NOTES.md` | Tài khoản thử và các bước cho người review |
| `demo-hai-nguoi.mp4` | Video một ván hai người, để đính kèm cho người review |

Kiểm file sau khi tải (PowerShell), so với `BUILD_MANIFEST.json`:

```powershell
Get-FileHash .\app-release.aab, .\app-release.apk -Algorithm SHA256
```

## Các bước trên Play Console

Nhãn menu có thể khác theo thời điểm; thầy đối chiếu với giao diện hiện hành.

1. **Create app**: tên `Gì Cũng Được`, ngôn ngữ mặc định tiếng Việt, loại App, miễn phí; chấp nhận các khai báo.
2. **App content** (Policy): điền theo `LISTING.md`.
   - Privacy policy: `https://thanhtris.github.io/IE307/privacy/`
   - App access: chọn "cần đăng nhập để dùng một phần chức năng", nhập tài khoản trong `REVIEW_NOTES.md`.
   - Ads: không. Content rating: làm questionnaire IARC. Target audience: 18 trở lên.
   - Data safety: theo bảng trong `LISTING.md`; URL xóa tài khoản `https://thanhtris.github.io/IE307/delete-account/`.
3. **Store listing**: tên, mô tả ngắn, mô tả đầy đủ, icon, feature graphic, ảnh điện thoại, email liên hệ.
4. **Phát hành thử trước** (Internal testing hoặc Closed testing): tạo release, upload `app-release.aab`. Ở lần upload đầu, Play App Signing tự bật; chứng chỉ ký của AAB trở thành upload key.
5. **Production**: tạo release, chọn lại AAB đã upload, ghi release notes, gửi duyệt.

## Điều kiện phía người đăng

- Tài khoản Play loại **cá nhân** mới phải chạy closed test đủ số người và số ngày Google yêu cầu (hiện là ít nhất 12 người trong 14 ngày liên tục) trước khi được phát hành production. Tài khoản tổ chức không cần.
- Đăng ký tên gói `vn.gicungduoc.mobile` theo yêu cầu xác minh nhà phát triển.
- Khai trader hoặc non-trader khi Play Console yêu cầu.

## Sau khi nộp

- Backend production (Supabase) phải chạy trong lúc Google duyệt; nhóm giữ việc này.
- Báo nhóm ngày nộp, ngày được duyệt và link cửa hàng.
- Khóa ký do nhóm giữ trên EAS. Bản cập nhật sau do nhóm build và gửi lại, không build lại bằng khóa khác.
