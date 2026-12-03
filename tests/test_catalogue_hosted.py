"""The committed dish catalogue (images, attribution, hosted releases) rebuilds byte for byte."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

import catalogue_hosted  # noqa: E402


class CatalogueHostedTest(unittest.TestCase):
    def test_committed_release_is_current(self):
        result = catalogue_hosted.check_all()
        self.assertEqual(result['images'], 506)

    def test_push_refuses_wrong_project(self):
        with self.assertRaises(ValueError):
            catalogue_hosted.push('production', 'cijknqhnmzdsturkzyiz', reset=True, apply=True)

    def test_dry_run_writes_nothing(self):
        plan = catalogue_hosted.push('staging', 'cijknqhnmzdsturkzyiz', reset=True, apply=False)
        self.assertTrue(plan['dryRun'])
        self.assertEqual(plan['release'], 'dish-catalogue-v1:1.5.1:gm18.2')


if __name__ == '__main__':
    unittest.main()
