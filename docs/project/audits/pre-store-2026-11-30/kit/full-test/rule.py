"""QA only: write the fault proxy rule. Examples:
  python .work/full-test/rule.py rpc:start status --status 503 --times 4
  python .work/full-test/rule.py /auth/v1/signup malformed --body display_name
  python .work/full-test/rule.py rpc:previewJoin code --code ROOM_FULL
  python .work/full-test/rule.py clear
"""
import argparse
import json
from pathlib import Path

RULE = Path(__file__).resolve().parents[1] / 'stacks/fault-rule.json'

parser = argparse.ArgumentParser()
parser.add_argument('match')
parser.add_argument('mode', nargs='?')
parser.add_argument('--body')
parser.add_argument('--status', type=int)
parser.add_argument('--code')
parser.add_argument('--times', type=int, default=6)
parser.add_argument('--delay', type=int)
parser.add_argument('--response')
args = parser.parse_args()
if args.match == 'clear':
    RULE.unlink(missing_ok=True)
    print('rule cleared')
    raise SystemExit
match, body = args.match, args.body
if match.startswith('rpc:'):  # a dish_session command, matched by its JSON body
    match, body = '/rpc/dish_session', f'"command":"{match[4:]}"'
rule = {'match': match, 'mode': args.mode, 'times': args.times}
for key, value in (('bodyContains', body), ('status', args.status), ('code', args.code), ('delayMs', args.delay)):
    if value is not None:
        rule[key] = value
if args.response:
    rule['body'] = json.loads(args.response)
RULE.write_text(json.dumps(rule), encoding='utf-8')
print(json.dumps(rule))
