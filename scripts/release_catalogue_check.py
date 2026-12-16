"""Check a catalogue bundle against the release v1 floor in docs/data/RELEASE_V1_CATALOGUE_SPEC.md.

Usage:
  python scripts/release_catalogue_check.py [--bundle <dishes.json>] [--json <report.json>]

Exit 0 only when every required threshold passes. Offline: reads the bundle, never the network or a database.
Counting rules (same as the app filters and scripts/dish_filter_coverage.py):
- a dish belongs to a meal when its mealSlots contains that meal;
- a dish belongs to a display group when it has ANY family of the group; main groups count dishes that have a
  non-snack meal, snack groups count dishes that have the snack meal;
- a dish belongs to a region when cuisineIds contains the region ID;
- flavours: Cay = spicy.present, Chua / Chua cay = sour.present, Ngọt = sweet.present, Béo / Ngậy = fatty.present,
  Mặn / Đậm đà = salty.present with intensity medium or high, Thanh đạm = salty.present with intensity low.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import dish_filter_coverage as cov  # noqa: E402

DEFAULT_BUNDLE = ROOT.parent / 'supabase/seed/catalogue/hosted/production/dishes.json'

# Floor set by Trí on 2026-11-21 for the store release. Keep in sync with RELEASE_V1_CATALOGUE_SPEC.md.
FLOOR = {
    'total': 250,
    'meal': {'breakfast': 60, 'lunch': 60, 'dinner': 60, 'snack': 80},
    'group': 10,
    'region': 25,
    'flavour': 15,
    'description_ratio': 1.0,
    'artwork_ratio': 1.0,
}
ADVISORY = {'price_ratio': 0.8}
# Spec section 2, set by Trí on 2026-11-27: at most this share may lack a dish photo, rounded down.
MAX_NO_PHOTO_RATIO = 0.10
RIGHTS = {'licensed', 'public_domain', 'granted'}
# Spec section 5: a shared category illustration is told apart from a dish photo by its attribution prefix.
ILLUSTRATION_PREFIX = 'Ảnh minh họa nhóm'
# Spec section 5, ADR-031 (2026-11-29): AI dish images are labelled, recorded and reviewed by Tâm.
AI_PREFIX = 'Ảnh tạo bằng AI'
AI_RECORDS = ROOT.parent / 'data-preparation/editorial/gm47-release/ai-artwork.json'
AI_REVIEWER = 'Tâm'
# Owner exception of 2026-11-29 (ADR-031): only the exact files listed in this file, with provenance not declared.
AI_ATTESTATION_PATH = 'docs/evidence/roadmap-v2/GM-47/ai-approval-chat-2026-11-29.json'
AI_ATTESTATION = ROOT.parent / AI_ATTESTATION_PATH
AI_TEXT_FIELDS = ('tool', 'toolVersion', 'prompt', 'generatedBy', 'generatedAt', 'reviewedAt', 'reviewEvidence')
AI_CHECKS = ('dishCorrect', 'noArtifacts', 'noLogoWatermarkPerson', 'notCopyOfReference')
AI_INPUT_LICENSE = re.compile(r'^(CC0|Public [Dd]omain|CC BY(-SA)? \d|Ảnh nhóm tự chụp)')


def flavour_hits(flavor: dict | None) -> set[str]:
    flavor = flavor or {}
    present = lambda key: (flavor.get(key) or {}).get('present') is True
    intensity = (flavor.get('salty') or {}).get('intensity')
    hits = {label for label, key in (('Cay', 'spicy'), ('Chua / Chua cay', 'sour'), ('Ngọt', 'sweet'),
                                    ('Béo / Ngậy', 'fatty')) if present(key)}
    if present('salty') and intensity in ('medium', 'high'):
        hits.add('Mặn / Đậm đà')
    if present('salty') and intensity == 'low':
        hits.add('Thanh đạm')
    return hits


def artwork_ok(artwork: dict | None) -> bool:
    if not artwork or not artwork.get('url') or artwork.get('usageRights') not in RIGHTS or not artwork.get('license'):
        return False
    return bool(artwork.get('attribution')) or artwork.get('usageRights') == 'public_domain'


def is_illustration(artwork: dict | None) -> bool:
    return artwork_ok(artwork) and (artwork.get('attribution') or '').startswith(ILLUSTRATION_PREFIX)


def is_ai(artwork: dict | None) -> bool:
    return bool(artwork) and (artwork.get('attribution') or '').startswith(AI_PREFIX)


def load_ai_records(path: Path) -> dict:
    if not path.exists():
        return {}
    rows = json.loads(path.read_text(encoding='utf-8'))['images']
    records = {row['dishId']: row for row in rows}
    if len(records) != len(rows):
        raise ValueError(f'Duplicate dishId in {path}')
    return records


def load_attested(path: Path = AI_ATTESTATION) -> dict:
    if not path.exists():
        return {}
    document = json.loads(path.read_text(encoding='utf-8'))
    if document.get('attestedBy') != 'Trí':
        raise ValueError(f'Unexpected attester in {path}')
    return {row['dishId']: row['sha256'] for row in document['images']}


def attested_problems(artwork: dict, record: dict, attested: dict) -> list[str]:
    problems = []
    if not artwork_ok(artwork) or artwork.get('usageRights') != 'granted':
        problems.append('artwork')
    if not record.get('sha256') or attested.get(record.get('dishId')) != record.get('sha256'):
        problems.append('sha256 ngoài danh sách chủ dự án xác nhận')
    if record.get('reviewedBy') != 'Trí':
        problems.append('reviewedBy')
    if record.get('reviewEvidence') != AI_ATTESTATION_PATH:
        problems.append('reviewEvidence')
    if not record.get('reviewedAt'):
        problems.append('reviewedAt')
    return problems


def ai_problems(artwork: dict, record: dict | None, attested: dict | None = None) -> list[str]:
    """Return the fields that keep an AI image out of the release. Completeness only, offline."""
    if record is None:
        return ['bản ghi']
    if record.get('reviewBasis') == 'owner_attestation':
        return attested_problems(artwork, record, attested or {})
    text = lambda value: isinstance(value, str) and bool(value.strip())
    https = lambda value: text(value) and value.startswith('https://')
    problems = [key for key in AI_TEXT_FIELDS if not text(record.get(key))]
    if not artwork_ok(artwork) or artwork.get('usageRights') != 'granted':
        problems.append('artwork')
    if not re.fullmatch(r'[0-9a-f]{64}', str(record.get('sha256'))):
        problems.append('sha256')
    if not https(record.get('termsUrl')):
        problems.append('termsUrl')
    references = record.get('referenceUrls')
    if not isinstance(references, list) or not references or not all(map(https, references)):
        problems.append('referenceUrls')
    if record.get('referenceUse') != 'identification_only':
        problems.append('referenceUse')
    inputs = record.get('imageInputs')
    if not isinstance(inputs, list) or not all(
            isinstance(item, dict) and https(item.get('url')) and AI_INPUT_LICENSE.match(str(item.get('license')))
            for item in inputs):
        problems.append('imageInputs')
    if record.get('reviewedBy') != AI_REVIEWER:
        problems.append('reviewedBy')
    checklist = record.get('checklist') or {}
    problems += [f'checklist.{key}' for key in AI_CHECKS if checklist.get(key) is not True]
    return problems


def evaluate(bundle: Path, require_photo_ratio: bool = False, ai_records: Path = AI_RECORDS) -> dict:
    data, rows = cov.build(bundle)
    n = len(rows)
    results: list[dict] = []

    def need(name: str, actual, floor, passed: bool | None = None, names: list[str] | None = None):
        ok = actual >= floor if passed is None else passed
        entry = {'check': name, 'actual': actual, 'required': floor, 'pass': ok}
        if names:
            entry['examples'] = names[:15]
        results.append(entry)

    need('Tổng số món', n, FLOOR['total'])
    for meal, floor in FLOOR['meal'].items():
        need(f'Bữa {meal}', sum(meal in r['meals'] for r in rows), floor)
    for label in cov.MAIN_GROUPS:
        need(f'Nhóm bữa chính · {label}', sum(label in r['main'] and bool(set(r['meals']) - {'snack'}) for r in rows), FLOOR['group'])
    for label in cov.SNACK_GROUPS:
        need(f'Nhóm ăn vặt · {label}', sum(label in r['snack'] and 'snack' in r['meals'] for r in rows), FLOOR['group'])
    for code, label in cov.REGIONS.items():
        need(f'Miền · {label}', sum(code in r['regions'] for r in rows), FLOOR['region'])
    for label in ('Cay', 'Chua / Chua cay', 'Ngọt', 'Mặn / Đậm đà', 'Thanh đạm', 'Béo / Ngậy'):
        need(f'Vị · {label}', sum(label in flavour_hits(r['dish'].get('flavor')) for r in rows), FLOOR['flavour'])

    no_meal = [r['dish']['name'] for r in rows if not r['meals']]
    need('Món thiếu mealSlots', len(no_meal), 0, passed=not no_meal, names=no_meal)
    no_group = [r['dish']['name'] for r in rows
                if not ((r['main'] and set(r['meals']) - {'snack'}) or (r['snack'] and 'snack' in r['meals']))]
    need('Món không thuộc nhóm hiển thị nào', len(no_group), 0, passed=not no_group, names=no_group)
    no_desc = [r['dish']['name'] for r in rows if not (r['dish'].get('description') or '').strip()]
    need('Món có mô tả', n - len(no_desc), n, passed=n > 0 and len(no_desc) <= n * (1 - FLOOR['description_ratio']), names=no_desc)
    no_art = [r['dish']['name'] for r in rows if not artwork_ok(r['dish'].get('artwork'))]
    need('Món có ảnh hợp lệ (url, quyền, license, ghi công)', n - len(no_art), n,
         passed=n > 0 and len(no_art) <= n * (1 - FLOOR['artwork_ratio']), names=no_art)

    illustrated = sum(is_illustration(r['dish'].get('artwork')) for r in rows)
    records = load_ai_records(ai_records)
    attested = load_attested()
    ai_rows = [r for r in rows if is_ai(r['dish'].get('artwork'))]
    rejected = {}
    for r in ai_rows:
        problems = ai_problems(r['dish']['artwork'], records.get(r['dish'].get('id')), attested)
        if problems:
            rejected[r['dish'].get('id')] = f"{r['dish']['name']} ({', '.join(problems)})"
    if ai_rows:
        need('Ảnh AI thiếu hồ sơ hoặc chưa được Tâm duyệt', len(rejected), 0, passed=not rejected,
             names=list(rejected.values()))
    if require_photo_ratio:
        has_photo = lambda r: (artwork_ok(r['dish'].get('artwork')) and not is_illustration(r['dish'].get('artwork'))
                               and r['dish'].get('id') not in rejected)
        scopes = [('Cả bộ', rows)]
        scopes += [(f'Nhóm bữa chính · {label}',
                    [r for r in rows if label in r['main'] and set(r['meals']) - {'snack'}]) for label in cov.MAIN_GROUPS]
        scopes += [(f'Nhóm ăn vặt · {label}',
                    [r for r in rows if label in r['snack'] and 'snack' in r['meals']]) for label in cov.SNACK_GROUPS]
        for label, scope in scopes:
            lacking = [r['dish']['name'] for r in scope if not has_photo(r)]
            allowed = int(len(scope) * MAX_NO_PHOTO_RATIO)
            need(f'Thiếu ảnh chụp tối đa 10% · {label}', len(lacking), allowed,
                 passed=bool(scope) and len(lacking) <= allowed, names=lacking)

    advisory = {
        'Món có ảnh chụp hợp lệ': {
            'actual': sum(artwork_ok(a) and not is_illustration(a) and not is_ai(a)
                          for a in (r['dish'].get('artwork') for r in rows)), 'target': None},
        'Món dùng ảnh AI đã duyệt': {'actual': len(ai_rows) - len(rejected), 'target': None},
        'Ảnh AI chưa khai nguồn gốc (theo xác nhận của chủ dự án)': {
            'actual': sum(records.get(r['dish'].get('id'), {}).get('reviewBasis') == 'owner_attestation'
                          and r['dish'].get('id') not in rejected for r in ai_rows), 'target': None},
        'Món dùng ảnh minh họa nhóm': {'actual': illustrated, 'target': None},
        'Món có giá quan sát': {'actual': sum(r['prices'] > 0 for r in rows), 'target': round(ADVISORY['price_ratio'] * n)},
        'Món có nhiệt độ': {'actual': sum(bool(r['temperature']) for r in rows), 'target': None},
    }
    return {
        'bundle': bundle.resolve().relative_to(ROOT.parent).as_posix() if bundle.resolve().is_relative_to(ROOT.parent) else str(bundle),
        'datasetVersion': data.get('datasetVersion'), 'usageScope': data.get('usageScope'),
        'pass': all(r['pass'] for r in results), 'checks': results, 'advisory': advisory,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--bundle', type=Path, default=DEFAULT_BUNDLE)
    parser.add_argument('--json', type=Path, help='write the full report as JSON')
    parser.add_argument('--require-photo-ratio', action='store_true',
                        help='also require dish photos or reviewed AI images (not illustrations) for all but 10%% of dishes, overall and per group')
    parser.add_argument('--ai-artwork', type=Path, default=AI_RECORDS, help='review records for AI dish images')
    args = parser.parse_args()
    report = evaluate(args.bundle, args.require_photo_ratio, args.ai_artwork)
    print(f"Bundle {report['bundle']} · dataset {report['datasetVersion']} · {report['usageScope']}")
    for r in report['checks']:
        mark = 'PASS' if r['pass'] else 'FAIL'
        line = f"{mark}  {r['check']}: {r['actual']} (cần {r['required']})"
        if not r['pass'] and r.get('examples'):
            line += ' · ví dụ: ' + ', '.join(r['examples'])
        print(line)
    for name, a in report['advisory'].items():
        print(f"INFO  {name}: {a['actual']}" + (f" (mục tiêu {a['target']})" if a['target'] else ''))
    failed = sum(not r['pass'] for r in report['checks'])
    print('Release catalogue floor: ' + ('PASS' if report['pass'] else f'FAIL ({failed} mục chưa đạt)'))
    if args.json:
        args.json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return 0 if report['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
