"""Worker verification follows migration replacements and renamed wrappers."""
import hashlib
import importlib.util
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('worker_versions', ROOT / 'scripts/dish_policy_worker.py')
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


ARCHIVE = ROOT / 'supabase/archive/migrations-2026-11'


class MigratedDefinitions:
    """Replay checked SQL definitions without trusting the worker's source map."""
    def __init__(self, through, ledger_name='core_schema'):
        self.bodies = {}
        self.versions = set()
        self.checked = set()
        self.ledger_name = ledger_name
        pattern = re.compile(
            r'alter function ([\w.]+)\([^;]*?\) rename to (\w+);'
            r'|create(?: or replace)? function ([\w.]+)\(.*? as \$\$(.*?)\$\$;', re.S)
        for path in sorted(ARCHIVE.glob('*.sql')):
            if int(path.name[:4]) > through:
                break
            sql = path.read_text(encoding='utf-8')
            self.versions.update(re.findall(r"values\s*\(\s*'([0-9]+\.[0-9]+\.[0-9]+)'", sql, re.I))
            for match in pattern.finditer(sql):
                old, new, name, body = match.groups()
                if old:
                    if old in self.bodies:
                        self.bodies[old.rsplit('.', 1)[0] + '.' + new] = self.bodies.pop(old)
                else:
                    self.bodies[name] = body

    def apply_forward_migrations(self, after=14):
        """Files added after the ADR-032 baseline redefine functions on top of it; replay them too."""
        pattern = re.compile(r'create or replace function ([\w.]+)\(.*?\bas\s+(\$\w*\$)(.*?)\2;', re.I | re.S)
        for path in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
            if int(path.name[:4]) <= after:
                continue
            sql = path.read_text(encoding='utf-8')
            self.versions.update(re.findall(r"\(\s*'([0-9]+\.[0-9]+\.[0-9]+)'\s*,", sql))
            for name, _, body in pattern.findall(sql):
                self.bodies[name.lower()] = body

    def psql(self, query):
        if 'to_regclass' in query:
            return 't'
        if 'from supabase_migrations.schema_migrations' in query:
            return self.ledger_name
        if 'schema_version=' in query:
            version = re.search(r"schema_version='([^']+)'", query)[1]
            return '1' if version in self.versions else '0'
        if 'to_regprocedure' in query:
            return 't'
        namespace = re.search(r"n.nspname='([^']+)'", query)[1]
        name = namespace + '.' + re.search(r"p.proname='([^']+)'", query)[1]
        self.checked.add(name)
        if 'p.prosecdef' in query:
            return 't'
        return hashlib.sha256(self.bodies[name].encode()).hexdigest()


class WorkerSourceVersionsTests(unittest.TestCase):
    def test_baseline_and_each_forward_version(self):
        for migration in (35, 46, 47, 48, 49, 50, 54, 55, 56, 57):
            with self.subTest(migration=migration):
                self.assertTrue(worker.verify(MigratedDefinitions(migration)))

    def test_consolidated_files_match_the_replayed_history(self):
        # A database built from the ADR-032 set is checked against the active files; its function
        # bodies must equal the ones replayed independently from the archived history, then the later files.
        database = MigratedDefinitions(9999, ledger_name='foundation')
        database.apply_forward_migrations()
        self.assertIn('0.35.0', database.versions)
        self.assertEqual(worker.detect_source_set(database), 'baseline')
        self.assertTrue(worker.verify(database))
        self.assertIn('public.dish_session_before_gm46', database.checked)
        database.bodies['public.dish_session'] += '\n-- unreviewed deployed change'
        with self.assertRaisesRegex(RuntimeError, 'Deployed function differs'):
            worker.verify(database)

    def test_latest_verifies_the_entire_entrypoint_wrapper_chain(self):
        database = MigratedDefinitions(57)
        worker.verify(database)
        for name in ('dish_session', 'dish_session_before_pace',
                     'dish_session_before_rejoin', 'dish_session_before_ready'):
            self.assertIn('public.' + name, database.checked)

    def test_tampering_is_not_accepted_as_a_new_baseline(self):
        for name in ('public.dish_session', 'public.dish_session_before_pace',
                     'dish_v4_private.finish_baseline_0111',
                     'gm20_canonical_private.finish', 'gm20_canonical_private.dispatch'):
            with self.subTest(function=name):
                database = MigratedDefinitions(57)
                database.bodies[name] += '\n-- unreviewed deployed change'
                with self.assertRaisesRegex(RuntimeError, 'Deployed function differs'):
                    worker.verify(database)


if __name__ == '__main__':
    unittest.main()
