<p align="center">
  <img src="docs/release/handoff/assets/play-feature-1024x500.png" alt="Gì Cũng Được. Cả nhóm ăn gì? Cùng chọn, rồi chốt món." width="720">
</p>

# Gì Cũng Được

Hỏi ăn gì thì ai cũng nói "gì cũng được", rồi không ai chọn. **Gì Cũng Được** là ứng dụng Android giúp cả nhóm chốt món: mọi người vào chung một phòng, mỗi người bỏ phiếu kín cho từng món trên máy của mình, rồi ứng dụng chọn ra một món mà không ai từ chối.

- **Đồ án cuối kỳ môn:** IE307, Công nghệ lập trình đa nền tảng cho ứng dụng di động
- **Nhóm thực hiện:** Nhóm 4, lớp IE307.R11, Trường Đại học Công nghệ Thông tin, ĐHQG-HCM
- **Giảng viên hướng dẫn:** ThS. Phạm Nhật Duy
- **Phiên bản:** 1.0.1 cho Android, đã bàn giao để đăng lên Google Play. Chưa có link tải công khai và chưa có bản iOS.

## Thành viên

| Họ tên, MSSV, GitHub | Phần việc chính |
| --- | --- |
| **Trần Minh Hoài Tâm**<br>23521394 · [@HoaiTam](https://github.com/HoaiTam) | Cơ sở dữ liệu, dữ liệu món, lọc món, lịch sử |
| **Lê Thị Thùy Trang**<br>23521627 · [@rosy179](https://github.com/rosy179) | Hợp đồng API; tạo phòng, phòng chờ, bình chọn, kết quả, mã QR; kiểm thử tự động |
| **Nguyễn Thanh Trí**<br>23521645 · [@ThanhTris](https://github.com/ThanhTris) | Điều phối và duyệt; máy chủ: đăng nhập, phân quyền, phòng, thông báo, xóa tài khoản; bản cài đặt |
| **Nguyễn Quốc Trung**<br>23521680 · [@TrungNQ2645](https://github.com/TrungNQ2645) | Thành phần giao diện dùng chung, bạn bè, lịch sử, hộp thư, khôi phục phiên; chính sách quyền riêng tư |
| **Nguyễn Minh Tuấn**<br>23521720 · [@mtuan2491](https://github.com/mtuan2491) | Trang chủ, thiết lập phòng, kết quả, tài khoản; tốc độ tải ảnh và danh sách |
| **Phạm Hoàng Vinh**<br>23521793 · [@Vinh5905](https://github.com/Vinh5905) | Quy ước dữ liệu, thuật toán đồng thuận, ghi kết quả; kiểm thử trên thiết bị |

## Giao diện

<p align="center">
  <img src="docs/release/handoff/assets/phone-1-home.png" alt="Trang chủ với nút Tạo phòng và Tham gia phòng" width="150">
  <img src="docs/release/handoff/assets/phone-2-create.png" alt="Màn tạo phòng: buổi ăn, thời gian, số món, ngân sách" width="150">
  <img src="docs/release/handoff/assets/phone-3-lobby.png" alt="Phòng chờ với mã phòng, mã QR và danh sách thành viên" width="150">
  <img src="docs/release/handoff/assets/phone-4-vote.png" alt="Thẻ món trong vòng 1 với ảnh, giá và mô tả" width="150">
  <img src="docs/release/handoff/assets/phone-5-result.png" alt="Bục Top 3 món và lý do xếp hạng" width="150">
</p>

Lần lượt: trang chủ, tạo phòng, phòng chờ, bình chọn vòng 1 và kết quả. Ảnh chụp bản 1.0.0 trên điện thoại thật, tên người dùng là tên thử.

## Cả nhóm chốt món như thế nào

1. **Tạo phòng.** Chủ phòng chọn buổi ăn, thời gian, ngân sách và số món đưa ra chọn (10 đến 20). Mọi người vào phòng bằng mã, mã QR, đường dẫn hoặc lời mời trong ứng dụng. Một phòng có từ 2 đến 20 người.
2. **Chọn khẩu vị.** Mỗi người chọn loại món, ẩm thực và hương vị mình thích cho phòng này. Máy chủ dựa vào đó để chọn món đưa vào phòng.
3. **Vòng 1.** Với từng món, mỗi người chọn **Muốn ăn**, **Ăn được** hoặc **Không ăn**. Món có người chọn "Không ăn" bị loại. Nếu có món ai cũng chọn "Muốn ăn" thì chốt luôn.
4. **Vòng 2.** Nếu vòng 1 chưa chốt được, mỗi người có thể loại thêm tối đa 30% số món còn lại. Trong những món không bị ai loại, món có nhiều người "Muốn ăn" nhất sẽ thắng.
5. **Kết quả.** Mọi máy thấy cùng một món thắng, kèm Top 3, điểm và mức đồng thuận. Từ đây có thể mở Google Maps, TikTok hoặc YouTube để tìm quán và xem review.

Ở mỗi vòng, khi người đầu tiên gửi phiếu xong thì những người còn lại có 60 giây. Nếu không còn món nào cả nhóm chấp nhận được, ứng dụng nói rõ và gợi ý cách thử lại, không chọn đại một món.

## Tính năng khác

- Vào dùng ngay với tư cách khách, hoặc đăng nhập bằng email hay Google.
- Kết bạn, rủ bạn vào phòng, nhận lời mời trong hộp thư và xem lại những lần đã chốt món.
- Tài khoản đã đăng nhập nhận được thông báo khi có lời mời và khi phòng có kết quả, kể cả lúc ứng dụng đang đóng.
- Rớt mạng thì phiếu đã bấm gửi được giữ trên máy và gửi tiếp khi có mạng lại.
- 253 món, món nào cũng có mô tả và ảnh.
- Giao diện sáng và tối, có nút bấm thay cho thao tác vuốt.
- Không quảng cáo, không xin quyền vị trí, xóa được tài khoản ngay trong ứng dụng.

## Kiến trúc và công nghệ

```mermaid
flowchart LR
    app["Ứng dụng Android<br/>React Native, Expo"]
    subgraph supabase["Supabase"]
        auth["Auth<br/>khách, email, Google"]
        rpc["Hàm PostgreSQL<br/>luật phòng và chốt món"]
        db[("PostgreSQL<br/>phòng, phiếu, kết quả, món")]
        realtime["Realtime"]
        push["Edge Function<br/>gửi thông báo"]
    end
    fcm["Expo Push và FCM"]

    app -->|đăng nhập| auth
    app -->|gọi API| rpc
    rpc --> db
    db --> realtime
    realtime -->|báo có thay đổi| app
    db --> push
    push --> fcm
    fcm -->|thông báo đẩy| app
```

- **Máy chủ chốt kết quả.** Luật bình chọn chạy trong cơ sở dữ liệu, nên mọi máy nhận cùng một món thắng, kể cả khi có người rớt mạng rồi vào lại.
- **Phiếu được giữ kín từ cơ sở dữ liệu.** Không ai đọc được phiếu của người khác, kể cả chủ phòng.

| Phần | Công nghệ |
| --- | --- |
| Ứng dụng | React Native 0.88, Expo SDK 58, Expo Router, TypeScript, SQLite trên máy |
| Máy chủ | Supabase: PostgreSQL, Auth, Realtime, Storage, Edge Functions |
| Dịch vụ ngoài | Google (đăng nhập), Expo Push và Firebase Cloud Messaging (thông báo), Sentry (báo lỗi) |
| Kiểm thử | Jest, React Native Testing Library, Maestro, kiểm thử SQL và API trên Supabase chạy bằng Docker |

## Chạy trên máy

Cần có Node.js 22.13 trở lên, Python 3.12 trở lên, Docker Desktop đang mở, `adb`, và máy ảo Android hoặc điện thoại Android cắm USB có cài Expo Go cho SDK 58.

**1. Chạy máy chủ**, tại thư mục gốc của repo:

```powershell
npm ci
python -m pip install -r scripts/ci-requirements.txt
npm run qa:start -- --run-id demo
```

Lần đầu Docker phải tải image nên sẽ lâu. Khi lệnh báo `READY`, mở `.work/qa/demo/credentials.private.json` và chép hai giá trị `apiUrl`, `anonKey`. File này còn có `serviceRoleKey`: không đưa khóa đó vào ứng dụng.

**2. Cài ứng dụng**, trong thư mục `mobile`:

```powershell
cd mobile
npm ci
copy .env.example .env.local
```

Điền hai giá trị vừa chép vào `mobile/.env.local`:

```text
EXPO_PUBLIC_SUPABASE_URL=<apiUrl>
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<anonKey>
```

**3. Mở ứng dụng.** Lệnh `adb reverse` giúp thiết bị thấy máy chủ đang chạy trên máy tính:

```powershell
adb reverse tcp:54361 tcp:54361
npm start
```

Bấm `a` trong terminal để mở trên máy ảo hoặc điện thoại đang cắm.

Vài điều cần biết khi chạy thử:

- Một phòng cần ít nhất 2 người, nên phải có hai thiết bị. Khi đó chạy `adb -s <mã thiết bị> reverse tcp:54361 tcp:54361` cho từng máy.
- Dữ liệu mẫu có 39 món, không phải 253. Chọn buổi sáng hoặc buổi trưa thì mới đủ 10 món.
- Vào bằng tư cách khách. Đăng nhập email, đăng nhập Google và thông báo đẩy cần cấu hình thêm.

Dừng máy chủ và xóa dữ liệu thử, tại thư mục gốc:

```powershell
npm run qa:stop -- --run-id demo
```

Hướng dẫn chi tiết: [ứng dụng](mobile/README.md), [máy chủ](supabase/README.md), [các script](scripts/README.md).

## Kiểm thử

Dự án có 201 ca kiểm thử, chia 16 nhóm. [Báo cáo kiểm thử](docs/testing/TEST_REPORT.md) ghi kết quả hiện tại, gồm cả ca chưa đạt và chưa chạy; từng bước của mỗi ca nằm trong [danh sách ca kiểm thử](docs/testing/TEST_CASES.md).

Kiểm tra mã nguồn của ứng dụng (kiểu dữ liệu, lint, Jest, ranh giới kiến trúc):

```powershell
cd mobile
npm run check
```

## Cấu trúc thư mục

```text
mobile/             Ứng dụng React Native (Expo)
supabase/           Cơ sở dữ liệu, Edge Function, dữ liệu món, kiểm thử API
docs/               Quyết định kiến trúc, kiểm thử, phát hành, vận hành
scripts/            Công cụ chạy máy chủ và kiểm tra
tests/              Kiểm thử cho script và dữ liệu
data-preparation/   Thu thập và chuẩn hóa dữ liệu món
design/             Design system và prototype ban đầu
report/             Mã nguồn LaTeX của báo cáo
tasks/              Phạm vi và tiêu chí của từng task
```

## Tài liệu

| Muốn biết | Đọc |
| --- | --- |
| Vì sao nhóm chọn cách làm này | [Các quyết định kiến trúc](docs/architecture/decisions) |
| Phạm vi của bản đầu tiên | [RELEASE_V1_SCOPE](docs/project/RELEASE_V1_SCOPE.md) |
| Góp ý của thầy ứng với phần nào trong ứng dụng | [ACCEPTANCE](docs/testing/ACCEPTANCE.md) |
| Dữ liệu món được phát hành ra sao | [CATALOGUE_RELEASE](docs/data/CATALOGUE_RELEASE.md) |
| Vận hành máy chủ | [SUPABASE_HOSTED_RUNBOOK](docs/ops/SUPABASE_HOSTED_RUNBOOK.md) |
| Cách nhóm làm việc | [CONTRIBUTING](CONTRIBUTING.md), [AGENTS](AGENTS.md), [bảng công việc](https://github.com/users/ThanhTris/projects/2) |
| Quyền riêng tư và hỗ trợ | [Chính sách quyền riêng tư](https://thanhtris.github.io/IE307/privacy/), [Hỗ trợ](https://thanhtris.github.io/IE307/support/), [Xóa tài khoản](https://thanhtris.github.io/IE307/delete-account/) |

Một số tài liệu trong `docs/product`, `docs/specs` và `docs/architecture` được viết từ đầu dự án, khi ứng dụng còn lọc quán theo vị trí. Chỗ nào khác với ứng dụng hiện tại thì lấy các quyết định kiến trúc làm chuẩn.

## Thay đổi phạm vi: không dùng Google Places

Ban đầu màn kết quả hiện quán gần bạn và bản đồ ngay trong ứng dụng bằng Google Places. Ngày 08/12/2026 nhóm bỏ phần này vì Google yêu cầu trả trước 800.000₫ mới cấp key. Hiện nay ứng dụng mở Google Maps để tìm quán bán món vừa chốt và không xin quyền vị trí; cách chọn món và bỏ phiếu không đổi. Chi tiết: [ADR-033](docs/architecture/decisions/ADR-033-remove-google-places.md).

## Bản quyền và liên hệ

Repo chưa kèm giấy phép mã nguồn. Ảnh món có nguồn và giấy phép riêng, ghi trong [ATTRIBUTION](data-preparation/editorial/gm47-release/ATTRIBUTION.md); một phần là ảnh minh họa do AI tạo.

Liên hệ nhóm: [uit.gicungduoc@gmail.com](mailto:uit.gicungduoc@gmail.com)
