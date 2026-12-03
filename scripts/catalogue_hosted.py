"""Dish catalogue: repo source of truth and one command to (re)publish it to Supabase hosted.

Source of truth in the repo (only dish data; users, rooms, friends are never seeded):
- data-preparation/editorial/gm47-release/*.json   dish facts, descriptions, image inventory (GM-47)
- data-preparation/editorial/gm47-release/{images,thumbnails,ai-images}/  the 506 WebP files,
  laid out exactly like the Storage keys (`images/` goes to the bucket root)
- supabase/seed/catalogue/hosted/<target>/          the built release (dishes.json, manifest.json)

Commands (run from the repo root):
  python scripts/catalogue_hosted.py check
      Offline. Every image matches its SHA-256, ATTRIBUTION.md and both built releases are current.
  python scripts/catalogue_hosted.py build
      Offline. Rewrites ATTRIBUTION.md and supabase/seed/catalogue/hosted/<target>/.
  python scripts/catalogue_hosted.py push --target staging --confirm-project <ref> [--reset] [--apply]
      Dry run unless --apply. With --reset it first wipes the hosted database and re-applies
      supabase/migrations (all users, rooms and history are deleted), then redeploys delete-account.
      It then uploads the 506 images, verifies them over the public URL, imports the release with
      test_only=false and reads it back.

Hosted access uses the Supabase CLI login on this machine (`npx supabase login`); no password or key is
stored in the repo, and the service key fetched for the upload is never printed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'data-preparation/scripts'), str(ROOT / 'scripts'), str(ROOT / 'supabase/seed')]

import gm47_release_editorial as editorial  # noqa: E402
import import_hosted_catalogue as hosted  # noqa: E402

dc = editorial.gm41.dc
SOURCE = editorial.AI_ARTWORK.parent
ADDITIONS = hosted.ADDITIONS
ATTRIBUTION = SOURCE / 'ATTRIBUTION.md'
RELEASES = ROOT / 'supabase/seed/catalogue/hosted'
BUCKET = 'dish-images'
NPX = 'npx.cmd' if os.name == 'nt' else 'npx'


def inventory():
    art = editorial.load_artwork(ADDITIONS)
    ai = dc.load_json(editorial.AI_ARTWORK)
    return art, ai


def objects():
    """Every Storage object of the release: (objectKey, storedKey, sha256, bytes)."""
    art, ai = inventory()
    rows = []
    for row in art['images'] + ai['images']:
        for asset in (row, row['thumbnail']):
            key = asset['objectKey']
            rows.append((key, key.removeprefix('images/'), asset['sha256'], asset['bytes']))
    if len(rows) != hosted.STORAGE_OBJECT_COUNT or len({r[0] for r in rows}) != len(rows):
        raise ValueError(f'Expected {hosted.STORAGE_OBJECT_COUNT} unique image objects, found {len(rows)}')
    return rows


def check_images():
    problems = []
    for key, _, sha, size in objects():
        path = SOURCE / key
        if not path.is_file():
            problems.append(f'missing {path.relative_to(ROOT)}')
            continue
        data = path.read_bytes()
        if len(data) != size or hashlib.sha256(data).hexdigest() != sha:
            problems.append(f'SHA-256 differs for {path.relative_to(ROOT)}')
    if problems:
        raise ValueError('; '.join(problems[:5]) + (f' (+{len(problems) - 5} more)' if len(problems) > 5 else ''))


def bucket_url(target):
    return f'https://{hosted.PROJECTS[target]}.supabase.co/storage/v1/object/public/{BUCKET}'


def local_receipt(target):
    """The receipt the public bucket must reproduce. The bundle does not depend on checkedAt."""
    return {
        'bucketPublicUrl': bucket_url(target), 'candidateDatasetVersion': hosted.UPSTREAM_VERSION,
        'checkedAt': '2026-12-03T00:00:00Z',
        'objects': [{'objectKey': key, 'storedObjectKey': stored, 'sha256': sha} for key, stored, sha, _ in objects()],
    }


def build_release(target, receipt):
    raw_receipt = dc.encoded(receipt)
    raw, manifest, report = hosted.build(target, raw_receipt, dc.sha(raw_receipt))
    return raw, manifest, report


def attribution_text():
    art, ai = inventory()
    lines = [
        '# Ghi công ảnh món ăn', '',
        'Tệp sinh bởi `python scripts/catalogue_hosted.py build`; không sửa tay.',
        'Ảnh chụp lấy từ Wikimedia Commons theo giấy phép ghi ở từng dòng (đã thu nhỏ và cắt về 4:3).',
        'Ảnh AI do nhóm tạo, chủ dự án xác nhận cho dùng (ADR-031).', '',
        '| Món | Tệp | Tác giả | Giấy phép | Nguồn |', '| --- | --- | --- | --- | --- |',
    ]
    for row in sorted(art['images'], key=lambda r: r['name']):
        lines.append(f"| {row['name']} | `{row['objectKey']}` | {row['author']} | "
                     f"[{row['license']}]({row.get('licenseUrl', '')}) | [Commons]({row['source']}) |")
    for row in sorted(ai['images'], key=lambda r: r['name']):
        lines.append(f"| {row['name']} | `{row['objectKey']}` | {row['attribution']} | {row['license']} | — |")
    return '\n'.join(lines) + '\n'


def release_files(target):
    raw, manifest, report = build_release(target, local_receipt(target))
    return {
        'dishes.json': raw,
        'manifest.json': dc.encoded(manifest),
        'linked-artwork.json': dc.encoded(report['linkedArtwork']),
    }


def build_all():
    ATTRIBUTION.write_text(attribution_text(), encoding='utf-8', newline='\n')
    for target in hosted.PROJECTS:
        folder = RELEASES / target
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in release_files(target).items():
            (folder / name).write_bytes(data)
        floor = hosted.evaluate(folder / 'dishes.json', require_photo_ratio=True)
        if not floor['pass']:
            raise ValueError(f'{target}: release catalogue floor failed')
    return {target: dc.load_json(RELEASES / target / 'manifest.json')['bundleSha256'] for target in hosted.PROJECTS}


def check_all():
    check_images()
    stale = []
    if not ATTRIBUTION.is_file() or ATTRIBUTION.read_text(encoding='utf-8') != attribution_text():
        stale.append(str(ATTRIBUTION.relative_to(ROOT)))
    for target in hosted.PROJECTS:
        for name, data in release_files(target).items():
            path = RELEASES / target / name
            if not path.is_file() or path.read_bytes() != data:
                stale.append(str(path.relative_to(ROOT)))
    if stale:
        raise ValueError('Out of date, run `python scripts/catalogue_hosted.py build`: ' + ', '.join(stale))
    return {'images': hosted.STORAGE_OBJECT_COUNT, 'targets': list(hosted.PROJECTS)}


# ---------------------------------------------------------------- hosted

def cli(*args, capture=True, timeout=600):
    result = subprocess.run([NPX, 'supabase', *args], cwd=ROOT, capture_output=capture, text=True,
                            encoding='utf-8', timeout=timeout)
    if result.returncode:
        detail = (result.stderr or result.stdout or '').strip().splitlines()[-1:] if capture else []
        raise RuntimeError(f'supabase {args[0]} {args[1] if len(args) > 1 else ""} failed {detail}')
    return result.stdout if capture else ''


def query(ref, sql):
    """Run SQL through the Management API with the CLI login; returns the rows of the last statement."""
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as handle:
        handle.write(sql)
        path = handle.name
    try:
        out = cli('db', 'query', '--linked', '--project-ref', ref, '--file', path, '--output-format', 'json')
    finally:
        os.unlink(path)
    start = out.find('[') if out.find('[') != -1 and (out.find('{') == -1 or out.find('[') < out.find('{')) else out.find('{')
    data = json.loads(out[start:])
    if isinstance(data, dict):
        data = data.get('rows', data.get('result', data))
    return data


def service_key(ref):
    keys = json.loads(cli('projects', 'api-keys', '--project-ref', ref, '--output', 'json'))
    for key in keys:
        if key.get('name') == 'service_role' or key.get('id') == 'service_role':
            return key['api_key']
    raise RuntimeError('service_role key not returned for this project')


def storage(ref, key, method, path, body=None, content_type='application/json', extra=None):
    headers = {'Authorization': 'Bearer ' + key, 'apikey': key, 'Content-Type': content_type, **(extra or {})}
    request = Request(f'https://{ref}.supabase.co/storage/v1/{path}', data=body, method=method, headers=headers)
    for attempt in range(5):
        try:
            with urlopen(request, timeout=60) as response:
                return response.status
        except HTTPError as error:
            status = error.code
            error.close()
            if status not in (408, 429, 500, 502, 503, 504) or attempt == 4:
                return status
        except (URLError, OSError):
            if attempt == 4:
                raise RuntimeError(f'Storage unreachable for {path.split("/", 1)[0]}') from None
        time.sleep(2 ** attempt)
    return 0


def upload_images(ref):
    key = service_key(ref)
    status = storage(ref, key, 'POST', 'bucket', json.dumps({'id': BUCKET, 'name': BUCKET, 'public': True}).encode())
    if status not in (200, 400, 409):
        raise RuntimeError(f'Cannot create bucket {BUCKET}: HTTP {status}')
    storage(ref, key, 'PUT', f'bucket/{BUCKET}', json.dumps({'public': True}).encode())
    failed = []
    for object_key, stored, _, _ in objects():
        data = (SOURCE / object_key).read_bytes()
        status = storage(ref, key, 'POST', f'object/{BUCKET}/{stored}', data, 'image/webp',
                         {'x-upsert': 'true', 'cache-control': 'max-age=31536000'})
        if status not in (200, 201):
            failed.append(f'{stored}: HTTP {status}')
    if failed:
        raise RuntimeError('Upload failed: ' + '; '.join(failed[:5]))
    return hosted.STORAGE_OBJECT_COUNT


def verify_public(target):
    subprocess.run([sys.executable, str(ROOT / 'data-preparation/scripts/gm47_storage_receipt.py'),
                    '--bucket-url', bucket_url(target), '--candidate-version', hosted.UPSTREAM_VERSION,
                    '--image-prefix', '', '--thumbnail-prefix', 'thumbnails', '--ai-artwork',
                    '--photo-additions', str(ADDITIONS)], cwd=ROOT, check=True)
    return (editorial.OUTPUT / 'storage-receipt.json').read_bytes()


def ensure_schedules(ref):
    """A remote reset drops pg_cron, and 0011 then skips the GM-48 jobs. Re-enable both and confirm."""
    migration = (ROOT / 'supabase/migrations/0011_realtime_schedules.sql').read_text(encoding='utf-8')
    start = migration.index('do $gm48$')
    end = migration.index('$gm48$;', start + len('do $gm48$')) + len('$gm48$;')
    query(ref, 'create extension if not exists pg_cron with schema pg_catalog;\n' + migration[start:end] + '\nselect 1 as ok;')
    jobs = query(ref, "select jobname from cron.job where active and jobname in ('ie307-gm48-tick','ie307-gm48-prune');")
    if sorted(row['jobname'] for row in jobs) != ['ie307-gm48-prune', 'ie307-gm48-tick']:
        raise RuntimeError('GM-48 pg_cron jobs are not active after reset')
    return [row['jobname'] for row in jobs]


def push(target, confirm, reset, apply):
    ref = hosted.PROJECTS[target]
    if confirm != ref:
        raise ValueError(f'Confirm the exact project ref with --confirm-project {ref}')
    check_all()
    plan = {'target': target, 'projectRef': ref, 'reset': reset, 'dryRun': not apply,
            'release': dc.load_json(RELEASES / target / 'manifest.json')['releaseId'],
            'steps': (['db reset (drop all data, apply supabase/migrations)', 'deploy delete-account'] if reset else [])
            + ['enable pg_cron and GM-48 jobs', 'upload 506 images', 'verify public bytes', 'import release (test_only=false)', 'read back']}
    if not apply:
        return plan
    if reset:
        cli('db', 'reset', '--linked', '--project-ref', ref, '--no-seed', '--yes', capture=False, timeout=1800)
        cli('functions', 'deploy', 'delete-account', '--project-ref', ref, '--use-api', capture=False)
    schedules = ensure_schedules(ref)
    upload_images(ref)
    receipt = verify_public(target)
    raw, manifest, _ = hosted.build(target, receipt, dc.sha(receipt))
    if raw != (RELEASES / target / 'dishes.json').read_bytes():
        raise RuntimeError('Hosted bytes produce a different bundle than the committed release')
    bundle = json.loads(raw)
    current = query(ref, 'select id, source_sha from dish_v3_private.catalogues where active;')
    expected = (current[0]['id'], current[0]['source_sha']) if current else (None, None)
    desired = (manifest['releaseId'], manifest['bundleSha256'])
    query(ref, hosted.switch_sql(desired, expected, bundle=bundle, target=target))
    active = query(ref, hosted.readback_sql())
    active = active[0] if isinstance(active, list) else active
    active = next(iter(active.values())) if isinstance(active, dict) and len(active) == 1 else active
    if isinstance(active, str):
        active = json.loads(active)
    counts = {meal: row['dishes'] for meal, row in manifest['coverage'].items()}
    if active != {'releaseId': desired[0], 'sourceSha256': desired[1], 'count': len(bundle['entities']['dishes']),
                  'testOnly': False, 'active': True, 'coverage': counts}:
        raise RuntimeError(f'Readback mismatch: {active}')
    return {**plan, 'schedules': schedules, 'activeRelease': active}


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('command', choices=('check', 'build', 'push'))
    parser.add_argument('--target', choices=hosted.PROJECTS)
    parser.add_argument('--confirm-project')
    parser.add_argument('--reset', action='store_true', help='Wipe the hosted database and re-apply migrations first')
    parser.add_argument('--apply', action='store_true', help='Actually write to Supabase (default is a dry run)')
    args = parser.parse_args(argv)
    try:
        if args.command == 'check':
            result = check_all()
        elif args.command == 'build':
            check_images()
            result = build_all()
        else:
            if not args.target:
                raise ValueError('--target is required for push')
            result = push(args.target, args.confirm_project, args.reset, args.apply)
    except (ValueError, RuntimeError, OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f'catalogue: {exc}\n')
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main(sys.argv[1:])
