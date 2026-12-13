# Báo cáo kết quả test case

Sinh bằng `python scripts/test_cases.py --write` từ `docs/testing/cases` và `docs/testing/results`; không sửa tay. `Not run` nghĩa là chưa có kết quả được ghi, không phải đạt.

- Tổng số test case: **190** (15 module)
- Có liên kết test tự động: **158**; chưa có: **32**
- Trạng thái: Pass 140, Fail 3, Blocked 7, Partial 33, Not run 7

## Theo module

| Module | Pass | Fail | Blocked | Partial | Not run | Tổng |
| --- | --- | --- | --- | --- | --- | --- |
| AUTH — Tài khoản và phiên | 5 | 0 | 1 | 8 | 0 | 14 |
| ENTRY — Khởi động, hướng dẫn và quyền | 4 | 0 | 0 | 1 | 1 | 6 |
| ROOM — Phòng, lobby và tham gia | 19 | 0 | 1 | 1 | 0 | 21 |
| PREF — Khẩu vị và bộ lọc | 9 | 0 | 0 | 0 | 1 | 10 |
| VOTE1 — Bình chọn vòng 1 và chờ kết quả | 17 | 1 | 2 | 2 | 0 | 22 |
| VOTE2 — Bình chọn vòng 2 | 12 | 0 | 0 | 1 | 0 | 13 |
| RES — Kết quả, Top 3 và liên kết ngoài | 10 | 1 | 1 | 0 | 0 | 12 |
| SOC — Bạn bè, lời mời và hộp thư | 13 | 0 | 0 | 0 | 0 | 13 |
| HIS — Lịch sử và đồng ý lưu | 9 | 0 | 0 | 0 | 1 | 10 |
| RT — Realtime, phục hồi và ngoại tuyến | 13 | 0 | 0 | 0 | 0 | 13 |
| SEC — Bảo mật và quyền riêng tư | 9 | 0 | 0 | 2 | 0 | 11 |
| DATA — Dữ liệu món ăn | 9 | 0 | 0 | 1 | 0 | 10 |
| UI — Giao diện và trợ năng | 5 | 1 | 1 | 5 | 1 | 13 |
| REL — Phát hành và nâng cấp | 6 | 0 | 1 | 3 | 3 | 13 |
| IOS — iOS | 0 | 0 | 0 | 9 | 0 | 9 |

## Theo ưu tiên

| Giá trị | Số ca |
| --- | --- |
| P0 | 143 |
| P1 | 43 |
| P2 | 4 |

## Theo loại

| Giá trị | Số ca |
| --- | --- |
| accessibility | 8 |
| boundary | 18 |
| compatibility | 5 |
| functional | 76 |
| negative | 20 |
| privacy | 11 |
| resilience | 31 |
| security | 21 |

## Theo tầng

| Giá trị | Số ca |
| --- | --- |
| api | 33 |
| component | 62 |
| e2e | 33 |
| sql | 15 |
| unit | 47 |

## Các lượt chạy đã ghi

| Lượt | Commit | Ngày | Build | Số kết quả |
| --- | --- | --- | --- | --- |
| automated-jest-20261120 | 08f3bc3 | 2026-11-20 | main 08f3bc3 + GM-55 working tree, Windows, Node v24.15.0, jest-expo | 79 |
| automated-jest-20261120-app-gaps | ab8c63f | 2026-11-20 | GM-56 tests on top of GM-55, Windows, Node v24.15.0 | 3 |
| automated-jest-20261120-rerun | 08f3bc3 | 2026-11-20 | rerun of the two result-screen suites on an idle machine, Windows, Node v24.15.0 | 3 |
| automated-python-20261120 | 08f3bc3 | 2026-11-20 | main 08f3bc3 + GM-55 working tree, Windows, Python 3.14.5 | 7 |
| qa-local-e2e-20261120 | 028ba6a | 2026-11-20 | owned GM-03 QA stack gm03qa-gm57-e2e (migrations checked in at this commit, contract dish-session-v4/roadmap-v2/GM-07.B-supplement), Windows, Node v24.15.0 | 1 |
| rc-android-phone-20261213 | 5031b87f | 2026-12-13 | EAS preview APK 1.0.0 (1), SHA-256 67a258b7dc0bcbf75ff6e98e759d813882e9fb1ba8f106ac9a18a0860e145921, OPPO CPH2797 Android 17 over USB, hosted gcd-staging | 16 |
| rc-auto-jest-20261213 | 5031b87f | 2026-12-13 | EAS preview 5031b87f (app code); tests run at HEAD, docs/script commits only | 90 |
| rc-auto-unittest-20261213 | 5031b87f | 2026-12-13 | EAS preview 5031b87f (app code); tests run at HEAD, docs/script commits only | 7 |
| rc-ci-mixed-20261213 | 5031b87f | 2026-12-13 | Jest at HEAD 20451303 (mobile/ identical to 5031b87f): 138 suites, 1770 passed, 1 skipped | 28 |
| rc-ios-na-20261213 | 5031b87f | 2026-12-13 | no iOS build in release v1 | 27 |
| rc-qa-local-20261213 | 5031b87f | 2026-12-13 | owned GM-03 QA stack gm03qa-gcd-test, migrations 0001-0021 rebuilt on 2026-12-13 (schema 0.40.0), Windows, Node v24 | 53 |
| rc-staging-20261213 | 5031b87f | 2026-12-13 | hosted gcd-staging (cijknqhnmzdsturkzyiz), migrations 0001-0021, catalogue 1.5.1:gm18.2 | 5 |

## Ca chưa có test tự động

| ID | Tầng | Lý do |
| --- | --- | --- |
| TC-AUTH-012 | component | Test của GM-35 nằm ở PR #182; nối vào bộ test case khi PR đó merge (GM-56). |
| TC-AUTH-013 | component | Test của GM-35 nằm ở PR #182; nối vào bộ test case khi PR đó merge (GM-56). |
| TC-DATA-003 | unit | Chức năng thuộc GM-51 chưa có; test thêm khi GM-51 hoàn tất. |
| TC-DATA-010 | unit | Bundle kế tiếp thuộc GM-41/GM-47 chưa có; kiểm bằng scripts/dish_filter_coverage.py khi bàn giao. |
| TC-IOS-001 | e2e |  |
| TC-IOS-002 | e2e |  |
| TC-IOS-004 | e2e |  |
| TC-IOS-005 | e2e |  |
| TC-IOS-006 | e2e |  |
| TC-IOS-007 | e2e |  |
| TC-IOS-008 | e2e |  |
| TC-IOS-009 | e2e |  |
| TC-IOS-010 | e2e |  |
| TC-RT-005 | e2e |  |
| TC-RT-013 | e2e |  |
| TC-REL-001 | e2e |  |
| TC-REL-002 | e2e |  |
| TC-REL-005 | e2e |  |
| TC-REL-006 | e2e |  |
| TC-REL-007 | component | Tính năng của task release v1 chưa merge; test được thêm khi task đó hoàn tất (GM-56/57). |
| TC-REL-010 | e2e |  |
| TC-REL-011 | e2e |  |
| TC-REL-012 | e2e |  |
| TC-SEC-006 | e2e | Chưa có script quét secret; bổ sung ở GM-57. |
| TC-SEC-012 | e2e |  |
| TC-UI-001 | e2e |  |
| TC-UI-007 | e2e |  |
| TC-UI-010 | e2e |  |
| TC-UI-012 | e2e |  |
| TC-UI-013 | e2e |  |
| TC-VOTE1-004 | e2e |  |
| TC-VOTE1-014 | e2e |  |

## Ca Fail

| ID | Tiêu đề | Kết quả thực tế | Lỗi |
| --- | --- | --- | --- |
| TC-RES-016 | Kết quả chỉ liên kết ra ngoài, không Places, không vị trí | Google Maps and TikTok open and no place list, map or location request appears, but YouTube shows "Chưa thực hiện được thao tác" although YouTube is installed |  |
| TC-UI-002 | Chữ phóng 200% không cắt nội dung | at 200% the welcome screen loses the second heading line and the guest-name screen draws the back button over the title (320 dp and 412 dp) |  |
| TC-VOTE1-014 | Mất mạng sau ACK không gia hạn hay đặt lại đồng hồ | with the network off for 20 s the waiting countdown stayed at 43 (the cached snapshot recalibrates the clock); the server deadline did not change and no ballot was added |  |
