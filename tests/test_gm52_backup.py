"""GM-52: the weekly backup must cover every application schema the migrations create, and restore must stay guarded."""
from fnmatch import fnmatch
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
BACKUP = (ROOT / 'scripts/gm52_backup.sh').read_text(encoding='utf-8')
RESTORE = (ROOT / 'scripts/gm52_restore.sh').read_text(encoding='utf-8')
WORKFLOW = (ROOT / '.github/workflows/supabase-backup.yml').read_text(encoding='utf-8')
# Owned by Supabase, not application data.
PLATFORM_SCHEMAS = {'extensions'}


def patterns():
    line = re.search(r'^APP_SCHEMAS=\((.*)\)$', BACKUP, re.M).group(1)
    return re.findall(r"--schema='?([^'\s]+)'?", line)


class BackupCoverageTest(unittest.TestCase):
    def test_every_migration_schema_is_backed_up(self):
        sql = '\n'.join(p.read_text(encoding='utf-8') for p in sorted((ROOT / 'supabase/migrations').glob('*.sql')))
        created = {name.lower() for name in re.findall(r'^\s*CREATE SCHEMA\s+(?:IF NOT EXISTS\s+)?"?(\w+)', sql, re.I | re.M)}
        self.assertIn('gm06_canonical', created)
        missed = [s for s in sorted(created - PLATFORM_SCHEMAS) if not any(fnmatch(s, p) for p in patterns())]
        self.assertEqual(missed, [])

    def test_accounts_can_sign_in_after_restore(self):
        self.assertIn('--table=auth.users --table=auth.identities', BACKUP)

    def test_restore_is_atomic_and_refuses_a_used_or_different_project(self):
        for needle in ('--single-transaction', 'ON_ERROR_STOP=1', 'select count(*) from auth.users', 'migrations differ'):
            self.assertIn(needle, RESTORE)

    def test_workflow_uses_the_script_and_uploads_only_ciphertext(self):
        self.assertIn('bash scripts/gm52_backup.sh', WORKFLOW)
        self.assertIn('rm -f "${plain}"', WORKFLOW)
        self.assertIn('echo "BACKUP_FILE=${plain}.gpg"', WORKFLOW)


if __name__ == '__main__':
    unittest.main()
