# Báo cáo kết quả test case

Sinh bằng `python scripts/test_cases.py --write` từ `docs/testing/cases` và `docs/testing/results`; không sửa tay. `Not run` nghĩa là chưa có kết quả được ghi, không phải đạt.

- Tổng số test case: **201** (16 module)
- Có liên kết test tự động: **166**; chưa có: **35**
- Trạng thái: Pass 169, Fail 1, Blocked 8, Partial 13, Not run 10

## Theo module

| Module | Pass | Fail | Blocked | Partial | Not run | Tổng |
| --- | --- | --- | --- | --- | --- | --- |
| AUTH — Tài khoản và phiên | 12 | 0 | 1 | 1 | 3 | 17 |
| ENTRY — Khởi động, hướng dẫn và quyền | 6 | 0 | 0 | 0 | 0 | 6 |
| ROOM — Phòng, lobby và tham gia | 20 | 0 | 1 | 0 | 0 | 21 |
| PREF — Khẩu vị và bộ lọc | 9 | 1 | 0 | 0 | 0 | 10 |
| VOTE1 — Bình chọn vòng 1 và chờ kết quả | 20 | 0 | 2 | 0 | 0 | 22 |
| VOTE2 — Bình chọn vòng 2 | 13 | 0 | 0 | 0 | 0 | 13 |
| RES — Kết quả, Top 3 và liên kết ngoài | 11 | 0 | 1 | 0 | 0 | 12 |
| SOC — Bạn bè, lời mời và hộp thư | 13 | 0 | 0 | 0 | 0 | 13 |
| HIS — Lịch sử và đồng ý lưu | 10 | 0 | 0 | 0 | 0 | 10 |
| RT — Realtime, phục hồi và ngoại tuyến | 13 | 0 | 0 | 0 | 0 | 13 |
| SEC — Bảo mật và quyền riêng tư | 10 | 0 | 0 | 1 | 0 | 11 |
| DATA — Dữ liệu món ăn | 9 | 0 | 0 | 1 | 0 | 10 |
| UI — Giao diện và trợ năng | 11 | 0 | 3 | 1 | 0 | 15 |
| REL — Phát hành và nâng cấp | 12 | 0 | 0 | 0 | 1 | 13 |
| IOS — iOS | 0 | 0 | 0 | 9 | 0 | 9 |
| NOTI — Thông báo đẩy | 0 | 0 | 0 | 0 | 6 | 6 |

## Theo ưu tiên

| Giá trị | Số ca |
| --- | --- |
| P0 | 148 |
| P1 | 49 |
| P2 | 4 |

## Theo loại

| Giá trị | Số ca |
| --- | --- |
| accessibility | 8 |
| boundary | 19 |
| compatibility | 7 |
| functional | 81 |
| negative | 22 |
| privacy | 12 |
| resilience | 31 |
| security | 21 |

## Theo tầng

| Giá trị | Số ca |
| --- | --- |
| api | 33 |
| component | 62 |
| e2e | 44 |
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
| rc-101-avd-20261214 | 16d3a8e2 | 2026-12-14 | local release APK 1.0.1 x86_64 (main + PR #239 + PR #240, branch tmp/gm-101-integration, local debug signing), AVD Medium_Phone_API_37.0, owned QA stack gm03qa-gcd-test | 23 |
| rc-101-jest-20261214 | 9aea02a9 | 2026-12-14 | main at 9aea02a9 (which adds these tests), Windows, Node v24 | 3 |
| rc-101-qa-local-20261214 | 21ed0131 | 2026-12-14 | owned GM-03 QA stack gm03qa-gcd-test (migrations 0001-0021) and Jest, Windows, Node v24 | 5 |
| rc-101-review-20261214 | e38a2c5e | 2026-12-14 | code review of main, checked on the 1.0.1 APK against the owned QA database gm03qa-gcd-test | 1 |
| rc-101b-avd-20261214 | e795f2e8 | 2026-12-14 | local release APK 1.0.1 x86_64 (main + PR #239 + PR #240, branch tmp/gm-101-integration-b, local debug signing), AVD Medium_Phone_API_37.0, owned QA stack gm03qa-gcd-test | 4 |
| rc-android-phone-20261213 | 5031b87f | 2026-12-13 | EAS preview APK 1.0.0 (1), SHA-256 67a258b7dc0bcbf75ff6e98e759d813882e9fb1ba8f106ac9a18a0860e145921, OPPO CPH2797 Android 17 over USB, hosted gcd-staging | 16 |
| rc-android-phone-20261213b | dfb4357e | 2026-12-13 | EAS preview APK 1.0.0 (2), build 10ad9163, SHA-256 6dc5997d6405dc67369acbbe177e77462916af0e99db056da1001ad3222bcc11 (built from the tree committed as dfb4357e), OPPO CPH2797 Android 17 over USB, hosted gcd-staging | 9 |
| rc-auto-jest-20261213 | 5031b87f | 2026-12-13 | EAS preview 5031b87f (app code); tests run at HEAD, docs/script commits only | 90 |
| rc-auto-unittest-20261213 | 5031b87f | 2026-12-13 | EAS preview 5031b87f (app code); tests run at HEAD, docs/script commits only | 7 |
| rc-ci-mixed-20261213 | 5031b87f | 2026-12-13 | Jest at HEAD 20451303 (mobile/ identical to 5031b87f): 138 suites, 1770 passed, 1 skipped | 28 |
| rc-ios-na-20261213 | 5031b87f | 2026-12-13 | no iOS build in release v1 | 27 |
| rc-qa-local-20261213 | 5031b87f | 2026-12-13 | owned GM-03 QA stack gm03qa-gcd-test, migrations 0001-0021 rebuilt on 2026-12-13 (schema 0.40.0), Windows, Node v24 | 53 |
| rc-staging-20261213 | 5031b87f | 2026-12-13 | hosted gcd-staging (cijknqhnmzdsturkzyiz), migrations 0001-0021, catalogue 1.5.1:gm18.2 | 6 |
| rc-staging-20261213c | 5031b87f | 2026-12-13 | hosted gcd-staging smoke of 2026-12-13 (access part) and gcd-test local QA deletion probe at c5693c34 (history of the other member) | 1 |
| release-candidate-20261213 | 90e5363e4b320811410f652e0c0b3a78eede3a8e | 2026-12-13 | EAS production-apk 1.0.0 (3), build 628d6576-eeaa-4fdd-8e92-8e3cf2b44364, SHA-256 28dd8cc4e3580652a5493bf4ac22d1eaed23a668b16ba43fb2f1d071aa8358ea; AAB build 6070b43f-57ff-477e-aa50-27756442fefb, SHA-256 88420e8f77f3f9565f2d667bc331c6246553849ec43e793f7ce5480bdd4b5179 | 2 |
| release-candidate2-20261213 | 3646f40b02f224999db3d4647d165d348f2776c3 | 2026-12-13 | EAS production-apk 1.0.0 (4), build eec83965-996f-493c-96b6-82b5cfe38a29, SHA-256 3cd8c2dc40dc4cd7231b2e30ecdab26eca2e8a312db226dc31601eb22b4782b9; AAB build b04bc5ef-25cd-4db5-b03b-19564b75f8a8, SHA-256 93ba57a1faddcdda66dd86c93b0d20497cf35cebee03bbcc59cb31802c9f2ff6 | 3 |

## Ca chưa có test tự động

| ID | Tầng | Lý do |
| --- | --- | --- |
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
| TC-NOTI-001 | e2e |  |
| TC-NOTI-002 | e2e |  |
| TC-NOTI-003 | e2e | Test Jest (pushLifecycle, notificationsAllowed) nằm ở PR #240; nối và thêm môi trường ci sau khi gộp. |
| TC-NOTI-004 | e2e |  |
| TC-NOTI-005 | e2e |  |
| TC-NOTI-006 | e2e | Kiểm bằng truy vấn trên stack QA khi 0022 đã gộp; bằng chứng đầu tiên ở GM-73 CHECKS. |
| TC-RT-005 | e2e |  |
| TC-RT-013 | e2e |  |
| TC-REL-001 | e2e |  |
| TC-REL-002 | e2e |  |
| TC-REL-005 | e2e |  |
| TC-REL-006 | e2e |  |
| TC-REL-010 | e2e |  |
| TC-REL-011 | e2e |  |
| TC-REL-012 | e2e |  |
| TC-SEC-012 | e2e |  |
| TC-UI-001 | e2e |  |
| TC-UI-007 | e2e |  |
| TC-UI-010 | e2e |  |
| TC-UI-012 | e2e |  |
| TC-UI-013 | e2e |  |
| TC-UI-014 | e2e |  |
| TC-UI-015 | e2e |  |
| TC-VOTE1-004 | e2e |  |
| TC-VOTE1-014 | e2e |  |

## Ca Fail

| ID | Tiêu đề | Kết quả thực tế | Lỗi |
| --- | --- | --- | --- |
| TC-PREF-001 | Lưu khẩu vị mặc định theo tài khoản | App chỉ đọc mặc định (getDefaultPreferences), không nơi nào gọi updateDefaultPreferences. Sau khi khách lưu khẩu vị trong phòng: có 1 bản ghi room_preferences, 0 bản ghi default_preferences. Hai test đang liên kết với ca này không kiểm việc ghi mặc định |  |
