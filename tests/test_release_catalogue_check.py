import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import release_catalogue_check as rc  # noqa: E402

# These tests pin the older 72-dish bundle, which fails the floor on purpose.
GM41 = ROOT / 'supabase/seed/catalogue/gm41/dishes.json'


class ReleaseCatalogueCheckTests(unittest.TestCase):
    def test_default_bundle_is_the_released_one(self):
        self.assertTrue(rc.evaluate(rc.DEFAULT_BUNDLE)['pass'])

    def test_current_bundle_reports_known_gaps(self):
        report = rc.evaluate(GM41)
        by_name = {c['check']: c for c in report['checks']}
        self.assertFalse(report['pass'])
        self.assertEqual(by_name['Tổng số món']['actual'], 72)
        self.assertEqual(by_name['Món thiếu mealSlots']['actual'], 0)
        self.assertIn('Burger', by_name['Món không thuộc nhóm hiển thị nào']['examples'])
        self.assertEqual(by_name['Vị · Mặn / Đậm đà']['actual'], 0)

    def test_flavour_rules_follow_the_app_filters(self):
        salty = lambda level: {'salty': {'present': True, 'intensity': level}}
        self.assertEqual(rc.flavour_hits(salty('high')), {'Mặn / Đậm đà'})
        self.assertEqual(rc.flavour_hits(salty('low')), {'Thanh đạm'})
        self.assertEqual(rc.flavour_hits(salty('unknown')), set())
        self.assertEqual(rc.flavour_hits({'spicy': {'present': True}, 'fatty': {'present': True}}), {'Cay', 'Béo / Ngậy'})
        self.assertEqual(rc.flavour_hits(None), set())

    def test_artwork_requires_rights_license_and_attribution(self):
        base = {'url': 'https://example.test/a.webp', 'usageRights': 'licensed', 'license': 'CC BY 4.0', 'attribution': 'A'}
        self.assertTrue(rc.artwork_ok(base))
        self.assertFalse(rc.artwork_ok({**base, 'usageRights': 'unknown'}))
        self.assertFalse(rc.artwork_ok({**base, 'license': None}))
        self.assertFalse(rc.artwork_ok({**base, 'attribution': None}))
        self.assertTrue(rc.artwork_ok({**base, 'usageRights': 'public_domain', 'attribution': None}))
        self.assertFalse(rc.artwork_ok(None))

    def test_category_illustration_is_counted_apart_from_photos(self):
        base = {'url': 'https://example.test/a.webp', 'usageRights': 'licensed', 'license': 'Apache-2.0',
                'attribution': 'Ảnh minh họa nhóm Cơm · biểu tượng rice (Apache-2.0)'}
        self.assertTrue(rc.is_illustration(base))
        self.assertFalse(rc.is_illustration({**base, 'attribution': 'Ảnh: A / Wikimedia Commons, CC BY 4.0'}))
        self.assertFalse(rc.is_illustration({**base, 'url': None}))
        self.assertFalse(rc.is_illustration(None))
        advisory = rc.evaluate(GM41)['advisory']
        self.assertEqual(advisory['Món dùng ảnh minh họa nhóm']['actual'], 0)

    def test_photo_ratio_is_opt_in_and_counts_illustrations_as_missing(self):
        default = rc.evaluate(GM41)
        self.assertFalse([c for c in default['checks'] if c['check'].startswith('Thiếu ảnh chụp')])
        photo = {'url': 'https://example.test/a.webp', 'usageRights': 'licensed', 'license': 'CC BY 4.0', 'attribution': 'A'}
        art = {**photo, 'license': 'Apache-2.0', 'attribution': 'Ảnh minh họa nhóm Cơm'}
        data, rows = rc.cov.build(GM41)
        total = len(rows)

        def report(illustrated):
            for index, row in enumerate(rows):
                row['dish']['artwork'] = art if index < illustrated else photo
            with mock.patch.object(rc.cov, 'build', return_value=(data, rows)):
                checks = rc.evaluate(GM41, require_photo_ratio=True)['checks']
            return {c['check']: c for c in checks}['Thiếu ảnh chụp tối đa 10% · Cả bộ']

        allowed = total // 10
        self.assertTrue(report(allowed)['pass'])
        self.assertFalse(report(allowed + 1)['pass'])
        self.assertEqual(report(allowed + 1)['actual'], allowed + 1)

    def test_ai_image_counts_only_with_a_complete_record_reviewed_by_tam(self):
        data, rows = rc.cov.build(GM41)
        photo = {'url': 'https://example.test/a.webp', 'usageRights': 'licensed', 'license': 'CC BY 4.0', 'attribution': 'A'}
        ai = {**photo, 'usageRights': 'granted', 'license': 'Tool terms', 'attribution': 'Ảnh tạo bằng AI (Tool)'}
        for row in rows:
            row['dish']['artwork'] = photo
        rows[0]['dish']['artwork'] = ai
        dish_id = rows[0]['dish']['id']
        good = {
            'dishId': dish_id, 'sha256': 'a' * 64, 'tool': 'Tool', 'toolVersion': '1', 'termsUrl': 'https://example.test/terms',
            'prompt': 'p', 'referenceUrls': ['https://example.test/ref'], 'referenceUse': 'identification_only',
            'imageInputs': [], 'generatedBy': 'Vinh', 'generatedAt': '2026-11-29T00:00:00Z', 'reviewedBy': 'Tâm',
            'reviewedAt': '2026-11-29T01:00:00Z', 'reviewEvidence': 'https://example.test/comment',
            'checklist': {key: True for key in rc.AI_CHECKS},
        }
        self.assertEqual(rc.ai_problems(ai, good), [])
        bad = [
            ({'reviewedBy': 'Trí'}, 'reviewedBy'),
            ({'reviewEvidence': ''}, 'reviewEvidence'),
            ({'referenceUrls': []}, 'referenceUrls'),
            ({'referenceUse': 'image_input'}, 'referenceUse'),
            ({'imageInputs': [{'url': 'https://example.test/google.jpg', 'license': 'unknown'}]}, 'imageInputs'),
            ({'imageInputs': [{'url': 'https://example.test/nc.jpg', 'license': 'CC BY-NC 2.0'}]}, 'imageInputs'),
            ({'checklist': {**good['checklist'], 'dishCorrect': False}}, 'checklist.dishCorrect'),
        ]
        for change, field in bad:
            self.assertIn(field, rc.ai_problems(ai, {**good, **change}))
        self.assertIn('artwork', rc.ai_problems({**ai, 'usageRights': 'public_domain'}, good))
        cc = {'imageInputs': [{'url': 'https://example.test/own.jpg', 'license': 'CC BY-SA 4.0'}]}
        self.assertEqual(rc.ai_problems(ai, {**good, **cc}), [])

        with tempfile.TemporaryDirectory() as folder, mock.patch.object(rc.cov, 'build', return_value=(data, rows)):
            path = Path(folder) / 'ai-artwork.json'
            missing = rc.evaluate(GM41, True, path)
            path.write_text(json.dumps({'images': [good]}), encoding='utf-8')
            reviewed = rc.evaluate(GM41, True, path)
        name = 'Ảnh AI thiếu hồ sơ hoặc chưa được Tâm duyệt'
        for report, passed, lacking, counted in ((missing, False, 1, 0), (reviewed, True, 0, 1)):
            checks = {c['check']: c for c in report['checks']}
            self.assertEqual(checks[name]['pass'], passed)
            self.assertEqual(checks['Thiếu ảnh chụp tối đa 10% · Cả bộ']['actual'], lacking)
            self.assertEqual(report['advisory']['Món dùng ảnh AI đã duyệt']['actual'], counted)
            self.assertEqual(report['advisory']['Món có ảnh chụp hợp lệ']['actual'], len(rows) - 1)

    def test_owner_attestation_covers_only_the_listed_files(self):
        artwork = {'url': 'https://example.test/a.webp', 'usageRights': 'granted', 'license': 'L',
                   'attribution': 'Ảnh tạo bằng AI'}
        record = {'dishId': 'd', 'sha256': 'a' * 64, 'reviewBasis': 'owner_attestation', 'reviewedBy': 'Trí',
                  'reviewedAt': '2026-11-29T04:30:00Z', 'reviewEvidence': rc.AI_ATTESTATION_PATH}
        self.assertEqual(rc.ai_problems(artwork, record, {'d': 'a' * 64}), [])
        self.assertTrue(rc.ai_problems(artwork, record, {}))
        self.assertTrue(rc.ai_problems(artwork, record, {'d': 'b' * 64}))
        self.assertIn('reviewEvidence', rc.ai_problems(artwork, {**record, 'reviewEvidence': 'khác'}, {'d': 'a' * 64}))
        real = rc.load_ai_records(rc.AI_RECORDS)
        self.assertEqual({key: row['sha256'] for key, row in real.items()}, rc.load_attested())

    def test_json_report_and_exit_code(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'report.json'
            sys.argv = ['release_catalogue_check.py', '--bundle', str(GM41), '--json', str(out)]
            self.assertEqual(rc.main(), 1)
            data = json.loads(out.read_text(encoding='utf-8'))
            self.assertFalse(data['pass'])
            self.assertEqual(data['datasetVersion'], '1.2.0')


if __name__ == '__main__':
    unittest.main()
