# 抓取全部历史公告，写成 data/announcements.json。
# 只用 Python 自带的功能。抓到的公告都标"自动收录，未核对"，需要人工对照原文后再改核验程度。
# 用法：python tools/announcements.py [起始日期]
import datetime as dt, html, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
CST = dt.timezone(dt.timedelta(hours=8)); NOW = dt.datetime.now(CST); PAUSE = 1
SCODE, ORGID = '603800', '9900024532'

def path(n): return os.path.join(ROOT, 'data', n)
def read(n, d):
    try:
        with open(path(n), encoding='utf-8') as f: return json.load(f)
    except (OSError, ValueError): return d
def write(n, v, rows=False):
    with open(path(n), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in v) + '\n]\n' if rows else json.dumps(v, ensure_ascii=False, separators=(',', ':')) + '\n')
def get(url, data=None, ref=None):
    h = {'User-Agent': AGENT}
    if ref: h['Referer'] = ref
    req = urllib.request.Request(url, urllib.parse.urlencode(data).encode() if data else None, h)
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode('utf-8'))

# 公告编号：从标题里找"2026-030"这类写法
def num(t):
    m = re.search(r'(20\d{2})\s*[-—]\s*(\d{2,4})', t)
    return f'{m.group(1)}-{m.group(2)}' if m else ''

if __name__ == '__main__':
    frm = sys.argv[1] if len(sys.argv) > 1 else '2015-01-01'
    meta = read('meta.json', {}); rules = meta.get('分类规则', [])
    known = read('announcements.json', []); link = {a['原文链接'] for a in known}
    got, page = [], 1
    while page <= 60:
        try:
            j = get('https://www.cninfo.com.cn/new/hisAnnouncement/query', {'pageNum': page, 'pageSize': 30, 'column': 'sse', 'tabName': 'fulltext', 'plate': '', 'stock': f'{SCODE},{ORGID}', 'searchkey': '', 'secid': '', 'category': '', 'trade': '', 'seDate': f'{frm}~{NOW.date().isoformat()}', 'sortName': '', 'sortType': '', 'isHLtitle': 'true'}, ref='https://www.cninfo.com.cn/')
        except Exception as e:
            print('第', page, '页出错', repr(e)[:150]); time.sleep(5); page += 1; continue
        anns = j.get('announcements') or []
        got += anns
        if page % 5 == 0: print('已拉到第', page, '页，共', len(got), '份')
        if len(got) >= (j.get('totalAnnouncement') or 0) or not anns: break
        page += 1; time.sleep(PAUSE)
    n = 0
    for a in got:
        u = 'https://static.cninfo.com.cn/' + a['adjunctUrl'].lstrip('/')
        if u in link: continue
        t = html.unescape(re.sub(r'<[^>]*>', '', a['announcementTitle'])).strip()
        d = dt.datetime.fromtimestamp(a['announcementTime'] / 1000, CST).strftime('%Y-%m-%d')
        kind, group = next(((r['类别'], r['事项分组']) for r in rules for w in re.split('[、，, ]', r['关键词']) if w and w in t), ('其他', ''))
        known.append({'唯一编号': f"A-{a['announcementId']}", '标题': t, '公告披露日': d, '公告编号': num(t), '类别': kind,
                      '所属事项': [], '状态': '有效', '状态说明': '', '前序公告': [], '原文链接': u,
                      '来源': '巨潮资讯网', '核验程度': '待核实', '最后核验日': '', '收录状态': '已确认',
                      '自动收录': NOW.strftime('%Y-%m-%d %H:%M')})
        link.add(u); n += 1
    known.sort(key=lambda a: (a['公告披露日'], a['唯一编号']), reverse=True)
    write('announcements.json', known, True)
    print('公告：抓到', len(got), '份，新增', n, '份，库内共', len(known), '份')
    kinds = {}
    for a in known: kinds[a['类别']] = kinds.get(a['类别'], 0) + 1
    for k, v in sorted(kinds.items(), key=lambda x: -x[1]): print(f'  {k}: {v}')
