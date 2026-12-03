"""Collect the dish images and build the 253-dish QA bundle with local image URLs (QA only).

Writes .work/dish-images/<objectKey> and .work/stacks/bundle/{release-253.qa.json,report.json}.
The storage receipt is synthetic, so this bundle must never be published.
"""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / 'data-preparation/scripts'), str(ROOT / 'scripts'), str(ROOT / 'supabase/seed')]
import gm47_release_editorial as editorial  # noqa: E402

IMAGE_BASE = 'http://127.0.0.1:54630'
FAKE_BUCKET = 'https://cijknqhnmzdsturkzyiz.supabase.co/storage/v1/object/public/dish-images'
IMAGES = ROOT / '.work/dish-images'
OUT = ROOT / '.work/stacks/bundle'
ARCHIVES = [ROOT / 'gm47-storage-with-illustrations.zip',
            ROOT / '.work/gm47-search/delivery/GM-47-anh-da-duyet-batch3-27-mon.zip']


def main():
    art = editorial.load_artwork(ROOT / 'data-preparation/editorial/gm47-release/photo-additions-batch3-2026-11-28.json')
    ai = editorial.gm41.dc.load_json(editorial.AI_ARTWORK)
    blobs = {}
    for archive in ARCHIVES:
        if archive.exists():
            with zipfile.ZipFile(archive) as bundle_zip:
                for name in bundle_zip.namelist():
                    if not name.endswith('/'):
                        data = bundle_zip.read(name)
                        blobs[hashlib.sha256(data).hexdigest()] = data
    for path in (editorial.AI_ARTWORK.parent / 'ai-images').rglob('*.webp'):
        data = path.read_bytes()
        blobs[hashlib.sha256(data).hexdigest()] = data

    objects, missing = [], {}
    for row in art['images'] + ai['images']:
        for asset in (row, row['thumbnail']):
            objects.append({'objectKey': asset['objectKey'], 'sha256': asset['sha256']})
            if asset['sha256'] in blobs:
                target = IMAGES / asset['objectKey']
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(blobs[asset['sha256']])
        if row['sha256'] not in blobs:
            missing[row['dishId']] = True

    bundle, _ = editorial.build(artwork=art, ai_artwork=ai, storage_receipt={
        'bucketPublicUrl': FAKE_BUCKET, 'candidateDatasetVersion': '1.4.9',
        'checkedAt': '2026-11-30T00:00:00Z', 'objects': objects})
    names = []
    for dish in bundle['entities']['dishes']:
        if dish['id'] in missing:
            dish['artwork'] = None
            names.append(dish['name'])
        elif dish['artwork']:
            dish['artwork']['url'] = dish['artwork']['url'].replace(FAKE_BUCKET, IMAGE_BASE)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'release-253.qa.json').write_bytes(editorial.gm41.dc.encoded(bundle))
    report = {'dishes': len(bundle['entities']['dishes']), 'missingImages': names,
              'aiImages': len(ai['images']), 'files': sum(1 for p in IMAGES.rglob('*') if p.is_file())}
    (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({**report, 'missingImages': len(names)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
