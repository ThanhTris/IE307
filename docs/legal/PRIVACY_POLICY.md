---
layout: default
title: Chính sách quyền riêng tư
permalink: /privacy/
---

# Chính sách quyền riêng tư

**Nhà phát hành:** Nguyễn Thanh Trí. **Ngày hiệu lực / cập nhật lần cuối:** 2026-12-14.

Gì Cũng Được giúp một nhóm chọn món ăn. Ứng dụng không phải dịch vụ đặt bàn, đặt món, giao hàng hay thanh toán. Chính sách này mô tả dữ liệu theo phạm vi phát hành Android v1 hiện đã chốt trong repo; cần đối chiếu lại với bản build và cấu hình dịch vụ trước khi công bố.

## Đơn vị vận hành và liên hệ

- Ứng dụng: **Gì Cũng Được** (`vn.gicungduoc.mobile`).
- Nhà phát hành/pháp nhân: **Nguyễn Thanh Trí**.
- Email quyền riêng tư và hỗ trợ: [uit.gicungduoc@gmail.com](mailto:uit.gicungduoc@gmail.com).

## Dữ liệu và cách sử dụng

| Dữ liệu | Nguồn và mục đích | Nơi xử lý/chia sẻ |
| --- | --- | --- |
| Tên hiển thị, biệt danh | Người dùng nhập khi tạo hồ sơ/phiên khách hoặc tham gia phòng; dùng để hiển thị thành viên | Supabase; thành viên trong cùng phòng thấy tên hiển thị phù hợp với quyền truy cập của phòng |
| Email và thông tin xác thực | Người dùng cung cấp khi tạo hoặc liên kết tài khoản email, hoặc Google cung cấp (email, tên, thông tin hồ sơ cơ bản) khi người dùng chọn Đăng nhập với Google; dùng đăng nhập, khôi phục và bảo vệ tài khoản | Supabase Auth xử lý email/xác thực; Google xác thực người dùng chọn đăng nhập bằng Google. Ứng dụng không nhận mật khẩu Google và không yêu cầu mật khẩu gửi qua email hỗ trợ |
| Mã tài khoản, session/token đăng nhập | Tạo bởi hệ thống xác thực để xác định phiên và gọi dịch vụ | Supabase xử lý session; token phiên được lưu cục bộ trong vùng bảo mật của hệ điều hành. Không đăng token vào log |
| Mã nhận thông báo đẩy (Expo push token) và mã thiết bị ngẫu nhiên | Chỉ khi tài khoản đã đăng nhập cho phép Thông báo (bản 1.0.1 trở đi; khách không đăng ký). Dùng gửi thông báo lời mời vào phòng và kết quả phòng | Supabase lưu mã; Expo (650 Industries) và Google (Firebase Cloud Messaging) nhận mã cùng nội dung thông báo để chuyển tới máy. Nội dung không có tên người, món ăn hay phiếu |
| Bạn bè, lời mời, thành viên và trạng thái phòng | Tạo khi người dùng gửi/nhận lời mời hoặc tham gia phòng; dùng kết nối người dùng, quản lý phòng và đồng bộ trạng thái | Supabase; chỉ người có quyền theo quan hệ/phòng đọc được các trường được phép |
| Tùy chọn món ăn, phiếu lựa chọn và kết quả phòng | Người dùng chọn sở thích và gửi lựa chọn để tạo kết quả chung. Phiếu chi tiết chỉ phục vụ xử lý phiên; không hiển thị phiếu riêng của người khác | Supabase. Không dùng để quảng cáo hoặc huấn luyện mô hình AI |
| Lịch sử bữa ăn và lựa chọn chia sẻ lịch sử | Lịch sử cá nhân bật sẵn cho mọi tài khoản, kể cả khách; tắt được ở màn chào lần đầu, Cá nhân hoặc Lịch sử. Lịch sử nhóm chỉ lưu khi mọi thành viên cùng bật | Supabase. Lịch sử được lưu tối đa 30 ngày theo thời hạn/đồng thuận trong dữ liệu; có thể xóa hoặc rút đồng thuận trong ứng dụng |
| Liên kết ra ngoài (Google Maps, TikTok, YouTube) | Chỉ mở khi người dùng bấm ở màn kết quả; đường dẫn chứa từ khóa là tên món | Ứng dụng không gửi dữ liệu tài khoản hay vị trí. Dịch vụ được mở xử lý theo chính sách và quyền bạn đã cấp cho chính dịch vụ đó |
| Camera/QR | Camera chỉ được bật sau khi người dùng chọn quét QR; ứng dụng đọc mã mời trên thiết bị | Ứng dụng không tải ảnh/video camera lên máy chủ. Mã mời chỉ được gửi tới Supabase khi người dùng chủ động xem trước/gửi yêu cầu tham gia |
| Dữ liệu cần thiết lưu trên thiết bị | Session bảo mật, cache/nháp/outbox phiên và dữ liệu giao diện để tiếp tục hoạt động | Lưu cục bộ; dữ liệu riêng tư được dọn khi đăng xuất, đổi tài khoản hoặc xóa tài khoản theo khả năng của phiên bản ứng dụng |
| Báo lỗi sự cố do người dùng gửi (`report_app_error`) | Khi người dùng bấm "Báo lỗi", ứng dụng gửi danh sách trường kỹ thuật cố định: mã lỗi (`errorCode`), mã HTTP (`httpStatus` nếu có), màn hình, thao tác, `requestId`, phiên bản app, nền tảng (`platform`), phiên bản hệ điều hành (`osVersion`), mã cài đặt ngẫu nhiên (`installId`, dùng giới hạn chống spam, không định danh cá nhân), thời điểm và ghi chú người dùng tự nhập | Supabase (bảng riêng tư, chỉ quản trị viên đọc được sau khi ẩn `installId`/`reporterId`, tự xóa sau 30 ngày). Không gửi token, email, mật khẩu, OTP, phiếu bầu, mã phòng hay tọa độ |
| Chẩn đoán crash (Sentry, khi bản build có cấu hình DSN) | Ghi nhận lỗi sập ứng dụng/lỗi render kèm stack trace, phiên bản app và màn hình đang mở để sửa lỗi | Sentry (khi bật `EXPO_PUBLIC_SENTRY_DSN`); bộ lọc phía app xóa token, header `Authorization`, email, mã phòng, OTP, tọa độ và phiếu bầu trước khi gửi. Sentry còn tự ghi kèm thành phố suy ra từ địa chỉ IP và một mã cài đặt ngẫu nhiên; app không dùng GPS và không xin quyền vị trí |

**Không thu thập trong phạm vi v1 đã chốt:** danh bạ, SMS, dữ liệu thanh toán, dữ liệu quảng cáo, vị trí thiết bị (ứng dụng không xin quyền vị trí) hoặc ảnh/video camera.

## Bên cung cấp dịch vụ

- **Google (đăng nhập)**: xác thực người chọn Đăng nhập với Google và trả về email, tên, thông tin hồ sơ cơ bản.
- **Supabase**: xác thực, lưu trữ và cung cấp backend cho tài khoản, phòng, lời mời, đồng thuận, lịch sử và báo lỗi kỹ thuật theo quyền. Dữ liệu có thể được xử lý tại hạ tầng của nhà cung cấp theo cấu hình dự án.
- **Sentry**: xử lý nhật ký crash kỹ thuật đã lọc sạch dữ liệu cá nhân/nhạy cảm khi bản build bật `EXPO_PUBLIC_SENTRY_DSN`.
- **Expo (650 Industries) và Google (Firebase Cloud Messaging)**: chuyển thông báo đẩy tới máy của người đã cho phép.
- **GitHub Pages**: lưu trữ các trang thông tin pháp lý công khai khi trang được bật.

Ứng dụng không bán dữ liệu cá nhân, không dùng dữ liệu cho quảng cáo cá nhân hóa và không chia sẻ dữ liệu nhóm với AI. Không có SDK quảng cáo trong phạm vi v1 hiện được mô tả ở hồ sơ release.

## Lưu trữ và xóa

- Hồ sơ, tên hiển thị, email tài khoản, mã tài khoản và sở thích giữ trong thời gian tài khoản còn hoạt động; bị xóa khi tài khoản được xóa. Session cục bộ hết hạn/được xoay vòng theo xác thực và được xóa khi đăng xuất hoặc xóa tài khoản.
- Bạn bè giữ tới khi một bên bỏ kết bạn hoặc xóa tài khoản. Lời mời bạn bè hết hạn sau 7 ngày; lời mời phòng hết hạn khi phòng hết hạn hoặc tối đa 7 ngày. Bản ghi lời mời/sự kiện/inbox đã hết hạn được dọn trong chu kỳ retention tiếp theo (tối đa thêm 24 giờ theo lịch cleanup hiện hành).
- Phiếu lựa chọn, thành viên, preferences gắn với phòng và dữ liệu vận hành của phòng được dọn sau khi phòng kết thúc/hết hạn cộng 24 giờ. Phòng chưa kết thúc được giữ để các thành viên hoàn tất phiên.
- Mã nhận thông báo được gỡ khi đăng xuất, tắt công tắc "Thông báo" hoặc xóa tài khoản, và ngừng dùng khi dịch vụ gửi báo mã không còn hiệu lực. Nếu đăng xuất khi máy không có mạng thì máy chủ chưa gỡ được mã; ứng dụng hủy đăng ký nhận thông báo ngay trên máy. Nếu bước này cũng không thành công, thông báo của tài khoản đó vẫn có thể tới máy cho tới khi đăng nhập lại hoặc tắt thông báo của ứng dụng trong cài đặt máy.
- Cache và outbox riêng tư trên thiết bị hết hạn sau 24 giờ; đăng xuất, đổi tài khoản hoặc xóa tài khoản cũng kích hoạt việc dọn dữ liệu riêng tư cục bộ.
- Lịch sử cá nhân được lưu từ lúc tài khoản bắt đầu chơi, trừ khi người dùng tắt "Lưu lịch sử bữa ăn"; lịch sử nhóm chỉ phát sinh khi mọi thành viên cùng bật. Cả hai được giữ tối đa 30 ngày kể từ khi kết quả được chốt, hoặc ngắn hơn nếu đồng thuận hết hạn. Xóa từng mục lịch sử sẽ ẩn mục đó ngay với người xóa (để không ảnh hưởng lịch sử của thành viên khác) và dữ liệu gốc tự xóa khi hết hạn 30 ngày; tắt "Lưu lịch sử" hoặc xóa tài khoản sẽ xóa dữ liệu cá nhân tương ứng ngay lập tức.
- Báo lỗi kỹ thuật gửi qua ứng dụng được lưu tối đa 30 ngày; khi xóa tài khoản, liên kết tới tài khoản gửi báo lỗi bị xóa rỗng.
- Khi xóa tài khoản, hồ sơ, quan hệ bạn bè/lời mời, thiết bị push nếu có, preferences, đồng thuận, lịch sử cá nhân và dữ liệu phòng đã kết thúc liên quan sẽ được xóa. Trong lịch sử nhóm còn hợp lệ của thành viên khác, tên có thể được thay bằng “Thành viên đã xóa”; không giữ ID/tên tài khoản đã xóa. Phòng đã kết thúc mà bạn từng tham gia đóng ngay cả với người cùng phòng; bữa ăn đó vẫn còn trong lịch sử của họ cho tới khi hết thời hạn 30 ngày rồi bị xóa hẳn. Tài khoản đang ở phòng hoạt động chưa thể xóa cho tới khi rời/kết thúc phòng.
- Bản sao lưu do nhà cung cấp vận hành có thể lưu tới khi hết chu kỳ backup/retention cấu hình cho project. Thời hạn backup của production phải được đối chiếu với cấu hình Supabase trước khi phát hành; không dùng bản sao lưu làm hồ sơ người dùng hoạt động.

## Quyền và lựa chọn

Bạn có thể từ chối quyền camera hoặc thông báo; các tính năng cần quyền đó sẽ không hoạt động, nhưng các chức năng khác vẫn có thể dùng. Thông báo đẩy tắt được bằng công tắc "Thông báo" trong Cá nhân hoặc trong Cài đặt của điện thoại. Bạn có thể quản lý đồng thuận lịch sử, yêu cầu xóa lịch sử, đăng xuất hoặc xóa tài khoản trong ứng dụng khi phiên bản đã hỗ trợ. Để yêu cầu xóa từ web, xem [Yêu cầu xóa tài khoản](https://thanhtris.github.io/IE307/delete-account/).

## An toàn

Ứng dụng dùng xác thực và quyền truy cập theo tài khoản/phòng, truyền dữ liệu qua HTTPS và không đặt khóa quản trị Supabase trong ứng dụng. Không gửi mật khẩu, mã xác thực, session token hoặc dữ liệu thanh toán qua email hỗ trợ.

## Thay đổi chính sách

Chúng tôi sẽ cập nhật trang này khi cách xử lý dữ liệu thay đổi. Ngày hiệu lực và cập nhật lần cuối được ghi ở đầu trang.

## Tóm tắt bằng tiếng Anh

Gì Cũng Được (“Whatever Works”), published by Nguyễn Thanh Trí, helps a group choose a meal. Supabase processes authentication, display names, room membership, preferences, submitted choices, and meal history. The app does not request location permission or use GPS. When crash reporting is enabled, Sentry receives technical crash reports, derives an approximate location (city) from the IP address and attaches a random installation ID. Buttons that open Google Maps, TikTok or YouTube only pass the dish name as a search query. Camera access is used to scan an invitation QR code on-device; camera images and videos are not uploaded. Personal meal history is on by default for every account, including guests, and can be turned off in the app; group history is opt-in. Both are kept for no more than 30 days. Account and data deletion is available through the app or through the web request page. From version 1.0.1, a signed-in account that allows notifications registers an Expo push token; room invitations and room results are delivered through Expo and Google Firebase Cloud Messaging, with no names, dishes or ballots in the message. It is removed on sign-out, when notifications are turned off, or when the account is deleted. Effective date / last updated: 2026-12-14.

## Tham chiếu chính sách

- [Google Play User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Apple App Review Guidelines, section 5.1](https://developer.apple.com/app-store/review/guidelines/)
