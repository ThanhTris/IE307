# Phát hành catalogue hosted v1

[GM-51](../../tasks/backlog/GM-51.md) giữ một release bất biến theo ID và SHA trong
`dish_v3_private.catalogues`. Bản `1.5.1` dùng projection GM-18.2. Catalogue
GM-40/41/47 vẫn qua lệnh QA hiện có, với `test_only=true`. Hosted dùng bundle
`usageScope=production` và ghi `test_only=false`.

| Đích | Project ref | Nguồn ảnh |
| --- | --- | --- |
| Staging | `cijknqhnmzdsturkzyiz` | Bucket `dish-images` staging, cần receipt cho 506 object |
| Production | `ijkuoizconywuddokdhh` | Bucket `dish-images` production, cần receipt riêng cho 506 object |

## Một lệnh: xóa hosted và nạp lại từ repo (Trí chốt 2026-12-03)

Repo là nguồn gốc dữ liệu món. Người dùng, phòng, bạn bè, lịch sử không có trong repo
và không được nạp lại. Nguồn gồm:

- `data-preparation/editorial/gm47-release/*.json`: dữ kiện, mô tả, ảnh của 253 món.
- `data-preparation/editorial/gm47-release/{images,thumbnails,ai-images}/`: 506 WebP
  đặt đúng như key Storage (`images/` nằm ở gốc bucket), kèm `ATTRIBUTION.md`.
- `supabase/seed/catalogue/hosted/{staging,production}/`: bản phát hành đã dựng.
  Hai đích chỉ khác URL ảnh, nên mỗi đích có `dishes.json` và SHA riêng.

Cần Node, Python 3 và `npx supabase login` trên máy chạy. Không cần mật khẩu DB:
CLI dùng đăng nhập để chạy SQL và lấy khóa service khi tải ảnh (khóa không được in).

```powershell
npm run catalogue:check
```

```powershell
npm run catalogue:push -- --target staging --confirm-project cijknqhnmzdsturkzyiz --reset --apply
```

- Bỏ `--apply` để chạy thử, chỉ in các bước.
- `--reset` xóa toàn bộ database hosted (mọi tài khoản, phòng, lịch sử) rồi áp lại
  `supabase/migrations`, sau đó deploy lại `delete-account`. Không có `--reset` thì chỉ
  tải ảnh và nạp catalogue (lặp lại an toàn).
- Lệnh tải 506 ảnh (ghi đè), đọc lại qua URL công khai để so SHA, dựng bundle và so
  từng byte với bản trong repo, nạp `test_only=false`, rồi đọc lại.
- Production: `--target production --confirm-project ijkuoizconywuddokdhh`.
- Sửa dữ liệu món hoặc ảnh thì chạy `npm run catalogue:build` và commit kết quả.

Các mục bên dưới là quy trình từng bước của GM-51, giữ để đối chiếu.

## Dựng và kiểm release

Các lệnh chạy từ thư mục repo với Python 3. Sau khi tải ảnh lên đúng bucket,
chạy verifier GM-47 để đọc lại và đối chiếu SHA-256 của 506 WebP. Dùng ảnh chính
ở gốc bucket và ảnh nhỏ ở `thumbnails/` cho ảnh chụp. Cặp ảnh AI giữ nguyên
`ai-images/` và `ai-images/thumbnails/`. Chạy riêng cho mỗi môi trường.

```sh
target=staging
project=cijknqhnmzdsturkzyiz
bucket="https://${project}.supabase.co/storage/v1/object/public/dish-images"
out=".work/gm51-hosted-release/$target"
mkdir -p "$out"

python3 data-preparation/scripts/gm47_storage_receipt.py \
  --bucket-url "$bucket" --candidate-version 1.4.9 --image-prefix "" \
  --thumbnail-prefix thumbnails --ai-artwork \
  --photo-additions data-preparation/editorial/gm47-release/photo-additions-batch3-2026-11-28.json
```

Sau khi verifier báo đủ 506 object, lưu receipt riêng cho đích. Ghi SHA của
receipt vừa xác minh và của bundle tạo từ receipt đó vào hồ sơ review. Có thể
đổi thời điểm xác minh mà vẫn giữ SHA bundle nếu ảnh, đường dẫn và dữ liệu nguồn
khớp. Với production dùng project ref production và tạo receipt riêng.

```sh
receipt="$out/storage-receipt.json"
cp .work/gm47-release-editorial/storage-receipt.json "$receipt"
receipt_sha=$(python3 -c 'import hashlib, pathlib, sys; print(hashlib.sha256(pathlib.Path(sys.argv[1]).read_bytes()).hexdigest())' "$receipt")
python3 supabase/seed/import_hosted_catalogue.py hosted-build --target "$target" \
  --storage-receipt "$receipt" --receipt-sha256 "$receipt_sha" --output "$out"
python3 scripts/release_catalogue_check.py --bundle "$out/dishes.json" \
  --require-photo-ratio --json "$out/release-floor.json"
```

Đối chiếu `manifest.json`, `release-floor.json`, `description-rights.json` và
`linked-artwork.json` cho cùng bundle. Nguồn mô tả được giữ để tham khảo dữ kiện
theo hồ sơ Tâm đã duyệt. Mô tả là nội dung do nhóm viết. Giữ nguyên trạng thái
quyền của trang tham khảo và nguồn, license, ghi công từng ảnh.
[Hồ sơ GM-47](../evidence/roadmap-v2/GM-47/HANDOFF.md).

Bản `1.5.1` dự kiến có 253 món, gồm 174 ảnh chụp, 79 ảnh AI và 0 minh họa
nhóm. Sau khi kiểm Storage, lưu manifest, floor report và SHA vào CHECKS cùng
revision chạy. Hai đích có URL ảnh và SHA bundle riêng.

## Trí chạy nạp hosted

1. Đối chiếu project ref, migration ledger, hàm chạy thật và worker GM-48 theo
   GM-52. Chờ Trí xác nhận ledger đã chuyển sang bộ gộp theo
   [ADR-032](../architecture/decisions/ADR-032-consolidated-migrations.md).
   Dùng đường triển khai schema của GM-52 để áp `0018_dish_catalogue_hosted.sql`
   đã review và kiểm schema registry `0.37.0`.
   Importer chỉ ghi catalogue, không áp migration hoặc reset DB.
2. Lấy `GM51_SUPABASE_DB_URL` qua kênh bí mật của đội. Dùng libpq/psql 17+,
   kết nối trực tiếp hoặc Supabase session pooler cổng 5432. CLI bắt buộc
   `sslmode=verify-full` và kiểm project ref qua host trực tiếp hoặc username
   của pooler. Nếu cần CA riêng, đặt `GM51_SUPABASE_CA_FILE` đến PEM CA đã
   xác minh của project. Giữ DSN và JWT ngoài terminal output, Git và evidence.
3. Đọc bản active hiện tại rồi lưu ID và SHA để dùng cho kỳ vọng lúc ghi
   và rollback. Nếu `activeRelease` là `null`, dùng `--expect-active-id none`
   và bỏ `--expect-active-sha`.

```sh
python3 supabase/seed/import_hosted_catalogue.py hosted-readback --target "$target" \
  --confirm-project "$project"
```

Ví dụ nạp mới khi chưa có release active. Với release active có sẵn, thay
`none` bằng ID và thêm `--expect-active-sha` cùng SHA từ readback.

```sh
sha='SHA-256-cua-bundle-da-review'
python3 supabase/seed/import_hosted_catalogue.py hosted-import --target "$target" \
  --storage-receipt "$receipt" --receipt-sha256 "$receipt_sha" \
  --input "$out/dishes.json" --manifest "$out/manifest.json" \
  --sha256 "$sha" --expect-active-id none
```

Dry-run không mở kết nối. Khi dry-run và dự định release đã được review, dùng
chính lệnh đó với `--apply --confirm-project "$project"`. Importer so lại SHA,
manifest và bundle từ nguồn đã duyệt, khóa giao dịch, kiểm bản active dự kiến,
nạp và kích hoạt nguyên tử. Lặp lại đúng release và nội dung là an toàn. Nếu
có lỗi, kết nối đứt hoặc mất ACK, dùng `hosted-readback` trước khi thử lại.

Sau khi nạp staging, readback phải trả `dish-catalogue-v1:1.5.1:gm18.2`,
đúng SHA, `testOnly=false`, `count=253` và coverage sáng/trưa/tối/ăn vặt
`68/100/72/114`. Chạy smoke bên dưới rồi ghi kết quả vào
[CHECKS GM-51](../evidence/roadmap-v2/GM-51/CHECKS.md) trước khi review production.

## Smoke phòng staging

Trên staging đã bật `allow_new_sessions` và worker GM-48 đang tick, dùng hai tài
khoản test. Đặt publishable key, JWT của chủ phòng và JWT của thành viên test
qua biến `GM51_STAGING_KEY`, `GM51_STAGING_HOST_JWT`, `GM51_STAGING_MEMBER_JWT`.
Lệnh Node 22+ tạo phòng staging, kiểm ACK/join, snapshot và hủy phòng thử. Chỉ
in bữa, số món và trạng thái. Chạy với các JWT có đủ thời gian sử dụng.

```sh
GM51_EXPECTED_SHA="$sha" node --input-type=module <<'JS'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'

const contractVersion = 'dish-session-v4/roadmap-v2/GM-07.B'
const releaseId = 'dish-catalogue-v1:1.5.1:gm18.2'
const sha = process.env.GM51_EXPECTED_SHA
assert(/^[a-f0-9]{64}$/.test(sha ?? ''), 'Cần SHA bundle staging đã review')
const key = process.env.GM51_STAGING_KEY
const host = process.env.GM51_STAGING_HOST_JWT
const member = process.env.GM51_STAGING_MEMBER_JWT
assert(key && host && member && host !== member, 'Cần hai JWT staging khác nhau và publishable key')
const preferences = { cuisineIds: [], categoryIds: [], temperature: null,
  flavor: null, budget: null, avoidRecent: false }

async function call(command, payload, jwt = host) {
  const response = await fetch(
    'https://cijknqhnmzdsturkzyiz.supabase.co/rest/v1/rpc/dish_session',
    { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${jwt}`,
      'Content-Type': 'application/json' },
      body: JSON.stringify({ command, payload: { contractVersion, ...payload } }),
      signal: AbortSignal.timeout(15000) })
  const body = await response.json()
  assert(response.ok && body.ok, `${command} HTTP ${response.status} ${body.error?.messageKey ?? ''}`)
  return body.data
}
for (const mealSlot of ['breakfast', 'lunch', 'dinner', 'snack']) {
  for (const dishCount of [10, 20]) {
    const { roomId, code } = await call('create', { requestId: randomUUID(), displayName: 'GM51 QA',
      settings: { mealSlot, dishCount, desiredAt: null }, preferences })
    assert(roomId && code, 'ACK thiếu ID hoặc mã phòng')
    try {
      const joined = await call('join', { requestId: randomUUID(), code, displayName: 'GM51 member' }, member)
      assert.equal(joined.roomId, roomId)
      const snapshot = await call('snapshot', { roomId }, member)
      assert.equal(snapshot.catalogueVersion, releaseId)
      assert.equal(snapshot.catalogueSha, sha)
      assert.equal(snapshot.settings.mealSlot, mealSlot)
      assert.equal(snapshot.pool.length, dishCount)
      assert.equal(new Set(snapshot.pool.map(dish => dish.dishId)).size, dishCount)
      assert(snapshot.pool.every(dish => dish.mealSlots.includes(mealSlot)))
      console.log(`${mealSlot} ${dishCount} PASS`)
    } finally {
      const snapshot = await call('snapshot', { roomId })
      await call('cancel', { roomId, requestId: randomUUID(), expectedVersion: snapshot.version })
    }
  }
}
JS
```

## Rollback

Dùng ID và SHA từ readback trước release làm cặp `--release-id` và `--sha256`.
Dùng ID và SHA release hiện tại làm kỳ vọng để tránh đè người phát hành khác.
Dry-run mặc định. Ghi sau khi review bằng `--apply --confirm-project "$project"`.

```sh
python3 supabase/seed/import_hosted_catalogue.py hosted-rollback --target "$target" \
  --release-id "$previous_id" --sha256 "$previous_sha" \
  --expect-active-id dish-catalogue-v1:1.5.1:gm18.2 --expect-active-sha "$sha"
```

Nếu trước release chưa có bản active, dùng `--release-id none` và bỏ `--sha256`.
Production chỉ khôi phục release hosted đã có trong DB. Đọc lại active để xác
nhận kết quả. Những phòng đã tạo giữ release được ghim khi tạo, còn phòng mới
dùng release vừa khôi phục.
