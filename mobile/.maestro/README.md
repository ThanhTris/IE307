# Maestro E2E Tests — Gì Cũng Được (`GM-63`)

Bộ kiểm thử E2E giao diện trên APK thật (`vn.gicungduoc.mobile`) bằng [Maestro](https://maestro.mobile.dev/).
Tất cả selector đều dùng `id:` (`testID`) ổn định — không phụ thuộc chuỗi hiển thị hay tọa độ tuyệt đối. Không lưu secret hay tài khoản thật trong repo; mỗi lượt chạy khởi tạo trạng thái sạch (`clearState: true`) và sinh tên khách mới lúc chạy.

## 1. Cài đặt Maestro CLI

- **macOS / Linux / WSL2:**
  ```bash
  curl -Ls "https://get.maestro.mobile.dev" | bash
  export PATH="$PATH:$HOME/.maestro/bin"
  maestro --version
  ```
- **Windows:** chạy Maestro trong WSL2 (chuyển tiếp `adb` server hoặc `ANDROID_HOME`) hoặc dùng bản CLI Java tương ứng. Yêu cầu Java 17+ và `adb devices` nhìn thấy thiết bị/AVD.

## 2. Chuẩn bị APK `preview` nối staging

1. Cài đúng APK `preview` có SHA-256 ghi trong hồ sơ GM-54 / GM-59:
   ```bash
   adb install -r path/to/gi-cung-duoc-preview.apk
   ```
2. Đảm bảo thiết bị kết nối được backend staging (hoặc local QA stack khi chạy kiểm thử vòng 3A).

## 3. Các luồng E2E

| File | Luồng kiểm tra | Ghi chú |
| --- | --- | --- |
| `guest_create_room.yaml` | Vào bằng khách → bỏ qua màn quyền (nếu hiện) → Trang chủ → Tạo phòng → Khẩu vị → Phòng chờ (`lobby-room-code`) | Tự tạo khách mới mỗi lần chạy |
| `vote_and_result.yaml` | Tham gia phòng do người chơi thứ 2 tạo bằng `scripts/e2e/two_client_flow.mjs` (truyền `ROOM_CODE`) → Khẩu vị → Vòng 1 → (Vòng 2 nếu chưa chốt) → Màn Kết quả (`dish-result-screen`) | Phối hợp 2 client trên cùng backend |
| `permissions_denied.yaml` | Vào bằng khách với mọi quyền bị từ chối (`permissions: { all: deny }`) → bỏ qua màn quyền → mở Quét QR khi camera bị từ chối → quay lại nhập mã bằng tay → app vẫn dùng bình thường | Không crash, có đường quay lại |
| `delete_account.yaml` | Vào bằng khách → Cá nhân (`nav-tab-profile`) → Xóa dữ liệu khách (`profile-delete-account-btn`) → nhập `XÓA` → xác nhận → quay lại màn Chào mừng (`welcome-screen`) | Tự dọn sạch tài khoản thử sau khi chạy |

## 4. Cách chạy từng luồng

```bash
# 1. Khách tạo phòng đến Phòng chờ
maestro test mobile/.maestro/guest_create_room.yaml

# 2. Luồng từ chối quyền
maestro test mobile/.maestro/permissions_denied.yaml

# 3. Luồng xóa tài khoản
maestro test mobile/.maestro/delete_account.yaml

# 4. Luồng bỏ phiếu & kết quả (cần người chơi 2 qua REST tạo phòng trước)
# Chạy script hỗ trợ tạo phòng 2 client trên cùng backend để lấy ROOM_CODE:
#   node scripts/e2e/two_client_flow.mjs ...
maestro test -e ROOM_CODE=ABCDEF mobile/.maestro/vote_and_result.yaml
```

## 5. Kiểm lặp 3 lần liên tiếp và lưu bằng chứng

```bash
mkdir -p maestro-artifacts
for i in 1 2 3; do
  maestro test --format junit --output "maestro-artifacts/run-${i}.xml" \
    mobile/.maestro/guest_create_room.yaml \
    mobile/.maestro/permissions_denied.yaml \
    mobile/.maestro/delete_account.yaml
done

# Quay video một luồng mẫu làm bằng chứng
maestro record mobile/.maestro/guest_create_room.yaml maestro-artifacts/guest_create_room.mp4
```

## 6. Đọc kết quả

- Thành công khi Maestro thoát mã `0`, mọi lệnh trong luồng hiển thị `COMPLETED`, và file JUnit (`run-1.xml`..`run-3.xml`) ghi `failures="0" errors="0"`.
- Khi thất bại, mở thư mục debug Maestro in ra cuối log (`~/.maestro/tests/<timestamp>/`) để xem ảnh chụp màn hình và cây view (`testID`) tại bước lỗi.
- Ghi phiên bản `maestro --version`, tên thiết bị/AVD, SHA-256 APK và kết quả từng lần chạy vào `docs/evidence/roadmap-v2/GM-63/CHECKS.md`.
