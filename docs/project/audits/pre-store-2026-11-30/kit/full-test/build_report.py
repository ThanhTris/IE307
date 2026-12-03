"""Build the pre-store test report page: findings, per-flow results and compressed screenshots.

Reads FINDINGS.md, results.json, report_extra.json and shots/*.png. Writes report/index.html plus
shots-*.json (JPEG data URIs) so the page publishes as a handful of files.
"""
import base64
import html
import io
import json
import re
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
SHOTS, OUT = HERE / 'shots', HERE / 'report'
OUT.mkdir(exist_ok=True)
EXTRA = json.loads((HERE / 'report_extra.json').read_text(encoding='utf-8'))
RESULTS = json.loads((HERE / 'results.json').read_text(encoding='utf-8'))
NAMES = sorted(p.stem for p in SHOTS.glob('*.png'))
# G01/G02 were taken while Metro still served the old bundle, so they are not evidence of the fix.
# E10-06a/b/c and E10-00 are timing probes.
DROP = {'G01-offline-launch-fixed', 'G02-offline-notice', 'E10-00-current', 'E10-06a', 'E10-06b', 'E10-06c'}


def pick(*prefixes):
    return [n for n in NAMES if n not in DROP and any(n.startswith(p) for p in prefixes)]


E_SHOTS = {
    'E01': pick('E01-05', 'E01-06', 'E01-07', 'E01-08', 'E01-09', 'E01-1') ,
    'E02': pick('E02-'),
    'E03': pick('E01-01', 'E01-02', 'E01-15', 'E01-16', 'E01-17', 'E01-18', 'E03-01', 'E03-02'),
    'E04': pick('E04-', 'E12-01', 'E12-02'),
    'E05': pick('E05-'),
    'E06': pick('E06-', 'E03-03', 'E03-04', 'E03-05'),
    'E07': pick('E07-'),
    'E08': pick('E08-', 'E12-03', 'E12-04', 'E12-05', 'E12-06'),
    'E09': pick('E09-'),
    'E10': pick('E10-'),
    'E11': pick('E11-'),
    'E12': [],
}
E_SHOTS['E01'] = [n for n in E_SHOTS['E01'] if not re.match(r'E01-1[5-8]', n)]


def shots_for(flow):
    if isinstance(flow, int):
        return pick(f'D{flow:02d}-')
    return E_SHOTS.get(flow, [])


CAPTIONS = {
    'E01-05-wrong-password': 'Phiên đang bị khóa sau lỗi tạo khách (C02), không phải lỗi sai mật khẩu',
    'H01-sign-in': 'Đăng nhập: "Quên mật khẩu?" và "Đăng ký" là chữ',
    'H02-verify-code': 'Nhập mã: "Gửi lại mã" là chữ',
    'H03-profile-top': 'Cá nhân, phần đầu (chụp trước khi sửa màu thanh trạng thái)',
    'H04-profile-bottom': 'Cá nhân: "Đăng xuất" rồi "Xóa tài khoản" ở cuối',
    'H05-change-password': 'Đổi mật khẩu: "Quên mật khẩu?" là chữ',
    'H06-delete-account': 'Xóa tài khoản: quên mật khẩu và Hủy là chữ',
    'H07-history-photos': 'Lịch sử có ảnh món thắng (chụp trước khi sửa thanh trạng thái)',
    'H08-history-delete-confirm': 'Vuốt xóa: hỏi lại trước khi xóa',
    'H09-history-after-delete': 'Sau khi xóa: chỉ mục của người xóa bị ẩn',
    'H10-setup-complete': 'Phòng chờ: một nút chính',
    'H11-vote-card': 'Thẻ không có giá: không hiện nhãn, nhãn nhóm viết hoa',
    'H12-vote-ai-price': 'Giá ở góc ảnh; ảnh AI bị cắt mất chữ in sẵn (V13)',
    'H13-round1-end': 'Chờ thành viên còn lại',
    'H14-result': 'Chúc mừng: ghi "Ảnh tạo bằng AI"',
    'H15-result-page': 'Kết quả: bỏ dòng giá, "Cho phép vị trí" là chữ',
    'H16-location-prompt': 'Bấm "Cho phép vị trí": Android hỏi quyền',
    'H17-location-denied': 'Sau khi từ chối: các nút vẫn dùng được (đã sửa C11)',
    'H18-location-granted': 'Đã cấp quyền, chưa có Maps key: còn Mở Google Maps',
    'H20-large-history': '320dp, chữ 200%, tối: Lịch sử',
    'H21-large-history-card': '320dp, chữ 200%, tối: thẻ lịch sử',
    'H22-large-profile-bottom': '320dp, chữ 200%, tối: cuối màn Cá nhân',
    'H24-large-result': '320dp, chữ 200%, tối: chúc mừng',
    'H25-large-result-bottom': '320dp, chữ 200%, tối: cuối kết quả; "YouTube" bị cắt (T18)',
    'H27-large-sign-in-links': '320dp, chữ 200%, tối: link đã đổi sang xanh sáng',
    'H28-guest-profile-top': 'Cá nhân của khách: "Liên kết email" là chữ',
    'H29-guest-profile-bottom': 'Cá nhân của khách: "Xóa tài khoản" ở cuối',
    'H30-join-room': 'Vào phòng',
    'H31-truoc-sua-trang-chu': 'V11 trước khi sửa: thanh trạng thái trắng sau khi đăng nhập lại',
    'H32-truoc-sua-back-ve-dang-ky': 'V11 trước khi sửa: bấm Back ở Trang chủ về màn Đăng ký',
    'H33-sau-sua-trang-chu': 'V11 sau khi sửa: thanh trạng thái đọc rõ',
    'H34-sau-sua-back-thoat-app': 'V11 sau khi sửa: Back ở Trang chủ thoát app',
    'E01-07-blocked-correct-password': 'C02: mật khẩu đúng vẫn bị từ chối',
    'E01-08-wrong-password-after-restart': 'Sai mật khẩu sau khi mở lại app',
}


def caption(name):
    return CAPTIONS.get(name) or re.sub(r'^[A-Z]\d+[a-z]?-', '', name).replace('-', ' ')


def jpeg_uri(name):
    image = Image.open(SHOTS / f'{name}.png').convert('RGB')
    image.thumbnail((540, 1200))
    buffer = io.BytesIO()
    image.save(buffer, 'JPEG', quality=72, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buffer.getvalue()).decode()


def tables(markdown):
    findings = []
    area = ''
    for line in markdown.splitlines():
        if line.startswith('## '):
            area = line[3:].strip()
            continue
        match = re.match(r'^\| ([CVTDUB]\d\d) \| (.*) \|$', line)
        if not match:
            continue
        key, cells = match.group(1), [c.strip() for c in match.group(2).split(' | ')]
        severity = {'C': 'Cao', 'V': 'Vừa', 'T': 'Thấp', 'D': 'Thấp', 'U': 'Vừa', 'B': 'Thấp'}[key[0]]
        group = {'U': 'ui', 'B': 'be', 'D': 'data'}.get(key[0], 'fe')
        if len(cells) == 4:
            zone, text, shots, status = cells
        elif len(cells) == 3:
            severity, text, status = cells
            zone, shots = {'U': 'UI', 'B': 'BE', 'D': 'Data'}[key[0]], ''
        else:
            zone, text, shots, status = ('Data' if key[0] == 'D' else 'FE'), cells[0], '', 'mở'
            if 'Chờ Trí' in text:
                status = 'chờ Trí'
            fixed = re.search(r'Đã sửa[^`]*(`[0-9a-f]{8}`)', text)
            if fixed:
                status = f'đã sửa {fixed.group(1)}'
            # Fixed only in part: keep the row open so the remaining half is not hidden.
            if re.search('còn mở|vẫn bật|còn bị cắt', text, re.I):
                status = 'mở'
        kind =('fixed' if status.startswith('đã sửa') else 'ask' if status.startswith('chờ Trí')
                else 'dropped' if status.startswith('không làm') else 'open')
        findings.append({'id': key, 'severity': severity, 'area': zone, 'group': group, 'text': text, 'shots': shots, 'status': status, 'kind': kind})
    return findings


def md_inline(text):
    return re.sub(r'`([^`]+)`', r'<code>\1</code>', html.escape(text))


FINDINGS = tables((HERE / 'FINDINGS.md').read_text(encoding='utf-8'))
STATUS = {'pass': ('Đạt', 'ok'), 'fixed': ('Đã sửa', 'ok'), 'issue': ('Có lỗi', 'bad'), 'partial': ('Một phần', 'warn')}

groups = [
    ('users', 'Luồng người dùng', [r for r in RESULTS if isinstance(r['flow'], int)]),
    ('errors', 'Luồng lỗi và thông báo', [r for r in RESULTS if not isinstance(r['flow'], int)]),
]
extra_groups = [
    ('feedback', 'Sau góp ý 30/11', pick('H')),
    ('fixed', 'Chụp lại sau đợt sửa đầu', pick('G')),
    ('a11y', 'Trợ năng: 320dp, chữ 200%, nền tối (trước khi sửa)', pick('A')),
]

# One image file per flow, so opening a flow loads only its screenshots.
chunks = {}
for key, _, rows in groups:
    for r in rows:
        chunks[f"{key}-{r['flow']}"] = shots_for(r['flow'])
for key, _, names in extra_groups:
    chunks[key] = names
for old in OUT.glob('shots-*.json'):
    old.unlink()
for key, names in chunks.items():
    if names:
        (OUT / f'shots-{key}.json').write_text(json.dumps({n: jpeg_uri(n) for n in names}), encoding='utf-8')


def grid(chunk, names):
    if not names:
        return '<p class="muted">Không có ảnh riêng.</p>'
    items = ''.join(
        f'<button type="button" class="shot" data-chunk="{chunk}" data-name="{n}"><img alt="{html.escape(caption(n))}" loading="lazy" data-chunk="{chunk}" data-name="{n}"><span>{html.escape(caption(n))}</span></button>'
        for n in names)
    return f'<div class="grid">{items}</div>'


def flow_block(chunk, row):
    label, tone = STATUS[row['status']]
    number = f"{row['flow']:02d}" if isinstance(row['flow'], int) else row['flow']
    names = shots_for(row['flow'])
    cases = ', '.join(f'TC-{c}' for c in row['cases'])
    return (f'<details class="flow"><summary><span class="num">{number}</span><span class="name">{html.escape(row["name"])}</span>'
            f'<span class="pill {tone}">{label}</span><span class="count">{len(names)} ảnh</span></summary>'
            f'<p>{html.escape(row["note"])}</p><p class="muted">Ca đối chiếu: {html.escape(cases)}</p>{grid(f"{chunk}-{row['flow']}", names)}</details>')


def subline(detail):
    return f'<div class="muted">{detail}</div>' if detail else ''


def finding_row(f):
    sev = {'Cao': 'bad', 'Vừa': 'warn', 'Thấp': 'info'}[f['severity']]
    state = {'fixed': 'ok', 'ask': 'ask', 'open': 'warn', 'dropped': 'info'}[f['kind']]
    state_label = {'fixed': 'Đã sửa', 'ask': 'Chờ bạn', 'open': 'Còn mở', 'dropped': 'Không làm'}[f['kind']]
    detail = md_inline(f['status']) if f['kind'] != 'open' else ''
    return (f'<tr data-kind="{f["kind"]}" data-sev="{f["severity"]}"><td class="id">{f["id"]}</td><td><span class="pill {sev}">{f["severity"]}</span></td>'
            f'<td>{bold(f["text"])}{subline(detail)}</td>'
            f'<td><span class="pill {state}">{state_label}</span></td></tr>')


def bold(text):
    return re.sub(r'\*\*([^*]+)\*\*', lambda m: f'<strong>{m.group(1)}</strong>', md_inline(text))


def list_items(items):
    return ''.join(f'<li><strong>{html.escape(t)}</strong> {bold(d)}</li>' for t, d in items)


counts = {k: sum(1 for f in FINDINGS if f['kind'] == k) for k in ('fixed', 'ask', 'open', 'dropped')}
high_left = sum(1 for f in FINDINGS if f['severity'] == 'Cao' and f['kind'] not in ('fixed', 'dropped'))
ORDER = {'Cao': 0, 'Vừa': 1, 'Thấp': 2}


def rows_of(*groups_wanted):
    chosen = [f for f in FINDINGS if f['group'] in groups_wanted]
    return ''.join(finding_row(f) for f in sorted(chosen, key=lambda f: (ORDER[f['severity']], f['id'])))


def pairs_table(rows):
    return ''.join(f'<tr><th scope="row">{html.escape(k)}</th><td>{bold(v)}</td></tr>' for k, v in rows)
shot_total = sum(len(c) for c in chunks.values())

page = (HERE / 'report_template.html').read_text(encoding='utf-8')
values = {
    'VERDICT': bold(EXTRA['verdict']),
    'FIXED': str(counts['fixed']), 'ASK': str(len(EXTRA['decide'])), 'OPEN': str(counts['open']), 'HIGH': str(high_left),
    'SHOTS': str(shot_total),
    'DECIDE': list_items(EXTRA['decide']),
    'RELEASE': ''.join(f'<tr><th scope="row">{html.escape(k)}</th><td>{bold(v)}</td></tr>' for k, v in EXTRA['release']),
    'FINDINGS': rows_of('fe'),
    'UIROWS': rows_of('ui'),
    'BEROWS': rows_of('be'),
    'DATAROWS': rows_of('data'),
    'BEOK': list_items(EXTRA['be_ok']),
    'DBJOBS': pairs_table(EXTRA['db_jobs']),
    'DATANUMBERS': pairs_table(EXTRA['data_numbers']),
    'FLOWS': ''.join(f'<section id="{key}"><h2>{title}</h2>{"".join(flow_block(key, r) for r in rows)}</section>' for key, title, rows in groups)
    + ''.join(f'<section id="{key}"><h2>{title}</h2><details class="flow"><summary><span class="name">Xem ảnh</span><span class="count">{len(names)} ảnh</span></summary>{grid(key, names)}</details></section>' for key, title, names in extra_groups),
    'ENV': list_items(EXTRA['environment']),
    'NOTRUN': list_items(EXTRA['not_run']),
    'FOLLOW': list_items(EXTRA['follow_up']),
    'CATALOGUE': html.escape(EXTRA['catalogue_url']),
}
for key, value in values.items():
    page = page.replace('{{' + key + '}}', value)
left = re.findall(r'\{\{[A-Z]+\}\}', page)
if left:
    raise SystemExit(f'unfilled {left}')
(OUT / 'index.html').write_text(page, encoding='utf-8')
print(len(FINDINGS), 'findings', counts, 'high left', high_left)
for path in sorted(OUT.iterdir()):
    print(f'{path.name}: {path.stat().st_size / 1e6:.2f} MB')
