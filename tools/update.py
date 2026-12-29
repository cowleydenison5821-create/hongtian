# 每天自动更新行情、公告、质押登记和分红。
# 只用 Python 自带的功能，不装任何东西。
# 写四个文件：data/quotes.json 行情，data/new.json 新公告，data/watch.json 质押登记和本次运行结果，data/dividends.json 分红。
# 只取每天收盘后的数据，不取盘中价格。取不到就保留原来的数据，并把原因写进 watch.json。
import datetime as dt, html, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
CST = dt.timezone(dt.timedelta(hours=8)); NOW = dt.datetime.now(CST); PAUSE = 2
# 洪田股份 603800，加上三个指数做对照
CODES = [('603800', 'sh', '洪田股份'), ('000001', 'sh', '上证指数'), ('399001', 'sz', '深证成指'), ('399006', 'sz', '创业板指')]
SCODE, ORGID = '603800', '9900024532'
START = '2015-12-10'  # 上市日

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
    last = None
    for i in range(3): # 有的接口偶尔会直接断开连接，重试一下
        try:
            with urllib.request.urlopen(req, timeout=25) as r: return json.loads(r.read().decode('utf-8'))
        except Exception as e:
            last = e; time.sleep(2 + i * 2)
    raise last
def why(e):
    if isinstance(e, urllib.error.HTTPError): return f'网站返回错误 {e.code}'
    if isinstance(e, (OSError, TimeoutError)): return '连不上网站'
    if isinstance(e, ValueError): return str(e)[:60]
    return '返回的内容认不出来'

# ---------- 行情 ----------
# 每行：日期、开盘、最高、最低、收盘、成交量（股）、成交额（元）、涨跌额、涨跌幅（%）
def from_sse(code, mk, beg):
    if mk != 'sh': raise ValueError('上交所没有深圳指数')
    j = get(f'https://yunhq.sse.com.cn:32042/v1/sh1/dayk/{code}?begin=-{days(beg)}&end=-1&select=date,open,high,low,close,volume,amount', ref='https://www.sse.com.cn/')
    k = 1 if code == SCODE else 100  # 上交所给股票的成交量是股，给指数的是手，统一成股
    return [[f'{str(x[0])[:4]}-{str(x[0])[4:6]}-{str(x[0])[6:8]}', *map(float, x[1:5]), float(x[5]) * k, float(x[6])] for x in j['kline']]
def from_em(code, mk, beg):
    j = get(f"https://push2his.eastmoney.com/api/qt/stock/kline/get?secid={1 if mk == 'sh' else 0}.{code}&klt=101&fqt=0&beg={beg.replace('-', '')}&end=20500101&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61", ref='https://quote.eastmoney.com/')
    o = []
    for l in j['data']['klines']:
        p = l.split(',')
        o.append([p[0], float(p[1]), float(p[3]), float(p[4]), float(p[2]), float(p[5]) * 100, float(p[6]), float(p[9]), float(p[8])])
    return o

# ---------- 同花顺 iFinD ----------
# 两条路：配了密钥（环境变量 IFIND_MCP_KEY）就直连接口；没配就读 data/ifind.json 里的缓存。
# 缓存由连接器取数后写入：python tools/update.py --ifind缓存 <表格文件>，或者直连成功时自动更新。
IFIND_URL = 'https://api-mcp.51ifind.com:8643/ds-mcp-servers/hexin-ifind-financial-mcp'
IFIND_KEY = os.environ.get('IFIND_MCP_KEY', '').strip()
IFIND_FRESH = 5  # 缓存超过这么多天就不用了，宁可退到下一个来源
UNIT = {'股': 1, '元': 1, '万': 1e4, '万元': 1e4, '亿': 1e8, '亿元': 1e8, '万亿': 1e12, '万亿元': 1e12}
_ifind_sid = None

def num(s):
    try: return float(str(s).replace(',', '').strip())
    except ValueError: return None

def parse_ifind(md):
    """把 iFinD 返回的表格变成 {代码: [日线行]}。列顺序和单位每次都可能变，一律按表头认。"""
    out, lines = {}, [l.strip() for l in md.splitlines()]
    i = 0
    while i < len(lines):
        head = lines[i]
        if not (head.startswith('|') and '日期' in head and i + 1 < len(lines) and re.fullmatch(r'[\|\-:\s]+', lines[i + 1])):
            i += 1; continue
        cols = []
        for c in head.strip('|').split('|'):
            m = re.match(r'^(.+?)(?:[（(]单位[:：]\s*([^）)]+)[）)])?$', c.strip())
            cols.append((m.group(1).strip(), (m.group(2) or '').strip()))
        i += 2
        while i < len(lines) and lines[i].startswith('|'):
            cells = [c.strip() for c in lines[i].strip('|').split('|')]; i += 1
            if len(cells) != len(cols): continue
            d = {n: (cells[k], u) for k, (n, u) in enumerate(cols)}
            def pick(*names):
                for n in names:
                    if n in d: return d[n]
                return ('', '')
            code, date = pick('证券代码')[0], pick('日期')[0]
            op, hi, lo, cl = (num(pick(n)[0]) for n in ('开盘价', '最高价', '最低价', '收盘价'))
            if '.' not in code or len(date) != 8 or None in (op, hi, lo, cl): continue  # 非交易日只有收盘价，跳过
            v, vu = pick('成交量'); a, au = pick('成交额', '成交金额'); vol, amt = num(v), num(a)
            key = code.split('.')[1].lower() + code.split('.')[0]
            out.setdefault(key, []).append([f'{date[:4]}-{date[4:6]}-{date[6:8]}', op, hi, lo, cl,
                                            vol * UNIT.get(vu, 1) if vol is not None else None,
                                            amt * UNIT.get(au, 1) if amt is not None else None,
                                            num(pick('涨跌')[0]), num(pick('涨跌幅')[0])])
    for k, rows in out.items():
        uniq = {r[0]: r for r in rows}; l = [uniq[d] for d in sorted(uniq)]
        for j, r in enumerate(l):  # 有的表不给涨跌幅，用涨跌额和前一天收盘价算
            if r[8] is None and r[7] is not None and j and l[j - 1][4]: r[8] = round(r[7] / l[j - 1][4] * 100, 4)
        out[k] = l
    return out

def ifind_rpc(payload, sid=None):
    h = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'Authorization': IFIND_KEY, 'User-Agent': 'hongtian-workbench'}
    if sid: h['Mcp-Session-Id'] = sid
    with urllib.request.urlopen(urllib.request.Request(IFIND_URL, json.dumps(payload).encode('utf-8'), h), timeout=60) as r:
        return r.headers.get('Mcp-Session-Id'), r.read().decode('utf-8')

def ifind_ask(market, query):
    global _ifind_sid
    if not _ifind_sid:
        sid, _ = ifind_rpc({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'hongtian-workbench', 'version': '1.0'}}})
        if not sid: raise ValueError('iFinD 没有返回会话编号')
        ifind_rpc({'jsonrpc': '2.0', 'method': 'notifications/initialized'}, sid); _ifind_sid = sid
    _, body = ifind_rpc({'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': 'get_security_indicators', 'arguments': {'market': market, 'query': query}}}, _ifind_sid)
    txt = body.strip()
    if not txt.startswith('{'):  # 流式返回时取最后一条 data
        parts = [l[5:].strip() for l in txt.splitlines() if l.startswith('data:')]; txt = parts[-1] if parts else txt
    j = json.loads(txt)
    if 'error' in j: raise ValueError('iFinD 报错：' + str(j['error'])[:80])
    text = ''.join(c.get('text', '') for c in j['result']['content'])
    try: return json.loads(text).get('data', {}).get('answer') or text
    except ValueError: return text

def ifind_query(code, mk, a, b):
    name = next(n for c, m, n in CODES if c == code and m == mk)
    return f'{name} {code} 从{a.year}年{a.month}月{a.day}日到{b.year}年{b.month}月{b.day}日 每个交易日的开盘价、最高价、最低价、收盘价、成交量、成交额、涨跌额、涨跌幅'

def ifind_live(code, mk, beg):
    a, b, got = dt.date.fromisoformat(beg), NOW.date(), {}
    while a <= b:  # 一次问太多年会被截断，按年拆开问
        z = min(dt.date(a.year, 12, 31), b)
        for k, rows in parse_ifind(ifind_ask('A股' if code == SCODE else '指数', ifind_query(code, mk, a, z))).items(): got.setdefault(k, []).extend(rows)
        a = z + dt.timedelta(days=1); time.sleep(PAUSE)
    uniq = {r[0]: r for r in got.get(mk + code, [])}
    if not uniq: raise ValueError('iFinD 没有返回这段日期的数据')
    return [uniq[d] for d in sorted(uniq)]

def ifind_save(key, rows):
    c = read('ifind.json', {}); allr = c.get('行情', {}); cur = {r[0]: r for r in allr.get(key, [])}
    for r in rows: cur[r[0]] = r
    allr[key] = [cur[d] for d in sorted(cur)]
    write('ifind.json', {'更新时间': NOW.strftime('%Y-%m-%d %H:%M'), '来源': '同花顺iFinD', '行情': allr})

def from_ifind(code, mk, beg):
    key = mk + code
    if IFIND_KEY:
        try:
            rows = ifind_live(code, mk, beg); ifind_save(key, rows); return rows
        except Exception as e: print('iFinD 直连没成功，改读缓存', repr(e)[:150])
    c = read('ifind.json', {}); rows = c.get('行情', {}).get(key) or []
    if not rows: raise ValueError('没有 iFinD 数据（没配 IFIND_MCP_KEY，也没有缓存）')
    try: age = (NOW - dt.datetime.strptime(c.get('更新时间', ''), '%Y-%m-%d %H:%M').replace(tzinfo=CST)).days
    except ValueError: age = 999
    if age > IFIND_FRESH: raise ValueError(f'iFinD 缓存是 {c.get("更新时间") or "未知时间"} 的，超过 {IFIND_FRESH} 天')
    got = [r for r in rows if r[0] >= beg]
    if not got: raise ValueError('iFinD 缓存里没有这段日期')
    return got

SOURCES = [('上海证券交易所', from_sse), ('同花顺iFinD', from_ifind), ('东方财富', from_em)]
def days(beg): return max(10, (NOW.date() - dt.date.fromisoformat(beg)).days * 5 // 7 + 5)

def check(rows):
    if not rows: raise ValueError('没有数据')
    for r in rows:
        dt.date.fromisoformat(r[0])
        if not (0 < r[3] <= min(r[1], r[4]) and max(r[1], r[4]) <= r[2]): raise ValueError('价格前后对不上')
    return rows

def quotes(log):
    old = read('quotes.json', {}); have = old.get('行情', {}); done = NOW.strftime('%H:%M') >= '15:30'; ok = True
    out = {}
    for code, mk, name in CODES:
        cur = have.get(mk + code, {}); rows = {r[0]: r for r in cur.get('日线', [])}
        beg = (dt.date.fromisoformat(max(rows)) - dt.timedelta(days=15)).isoformat() if rows and '--全部' not in sys.argv else START
        fails, used = [], ''
        for sname, fn in SOURCES:
            if mk == 'sz' and fn is from_sse: continue
            try: new = check(fn(code, mk, beg)); used = sname
            except Exception as e: fails.append(f'{sname}：{why(e)}'); print(name, sname, repr(e)[:200]); time.sleep(PAUSE); continue
            break
        time.sleep(PAUSE)
        if not used:
            ok = False; log.append(f'{name}没有更新（{"；".join(fails)}）'); out[mk + code] = cur; continue
        # 上交所不给涨跌额。除权除息日不能直接减前一天收盘价，所以再问一次别的来源，两边收盘价一致才用它的涨跌
        if used == '上海证券交易所':
            for sname, fn in (('同花顺iFinD', from_ifind), ('东方财富', from_em)):
                try: other = {r[0]: r for r in check(fn(code, mk, beg))}
                except Exception as x: print(name, '和', sname, '核对没做成', repr(x)[:120]); time.sleep(PAUSE); continue
                same = 0
                for i, r in enumerate(new):
                    e = other.get(r[0])
                    if e and abs(e[4] - r[4]) < 0.011: new[i] = r + e[7:9]; same += 1
                print(name, '和', sname, '核对', same, '天收盘价一致，', len([r for r in new if r[0] in other]) - same, '天不一致')
                time.sleep(PAUSE); break
        for r in new:
            if r[0] < START or r[0] > NOW.date().isoformat() or (r[0] == NOW.date().isoformat() and not done): continue
            o = rows.get(r[0]); r = r + [None] * (9 - len(r))
            if o and r[6] is None and o[4] == r[4]: r[6] = o[6]
            rows[r[0]] = r
        l = [rows[k] for k in sorted(rows)]
        for i, r in enumerate(l): # 有的来源不给涨跌，用前一天收盘价算
            if r[7] is None and i and r[0] not in cur.get('除权', {}): r[7] = round(r[4] - l[i - 1][4], 4); r[8] = round((r[4] / l[i - 1][4] - 1) * 100, 2)
        out[mk + code] = {'名称': name, '来源': used, '日线': l}
        print(name, used, len(new), '行，最新', l[-1])
    # 除权除息日的涨跌要按除权参考价算，来源里给的是直接相减的数，所以这一天不显示涨跌
    ex = have.get('sh' + SCODE, {}).get('除权', {})
    try:
        for r in get(f'https://www.cninfo.com.cn/data20/companyOverview/getCompanyHisDividend?scode={SCODE}', ref='https://www.cninfo.com.cn/')['data']['records'] or []:
            if r.get('F020D') and r['F020D'] >= START: ex[r['F020D']] = r['F007V']
    except Exception as e: print('分红', repr(e)[:120])
    if out.get('sh' + SCODE):
        out['sh' + SCODE]['除权'] = ex
        for r in out['sh' + SCODE]['日线']:
            if r[0] in ex: r[7] = r[8] = None
    if any(out.values()): write('quotes.json', {'更新时间': NOW.strftime('%Y-%m-%d %H:%M'), '行情': out})
    return ok

# ---------- 新公告 ----------
def norm(t): return re.sub(r'[\s　:：()（）\-—－“”"《》、，,。.]', '', t).removeprefix('洪田股份')
def announcements(log):
    known = read('announcements.json', []); mine = read('new.json', []); meta = read('meta.json', {}); rules = meta.get('分类规则', [])
    link = {a['原文链接'] for a in known}; key = {norm(a['标题']) + a['公告披露日'] for a in known}
    mine = [a for a in mine if a['原文链接'] not in link and norm(a['标题']) + a['公告披露日'] not in key]
    seen = {a['原文链接'] for a in mine}; live = [m for m in read('matters.json', []) if m['状态'] not in ('已完成', '已终止')]
    last = max([a['公告披露日'] for a in known + mine] or [START]); frm = (dt.date.fromisoformat(last) - dt.timedelta(days=10)).isoformat(); to = (NOW.date() + dt.timedelta(days=5)).isoformat()
    page, got = 1, []
    try:
        while page <= 10:
            j = get('https://www.cninfo.com.cn/new/hisAnnouncement/query', {'pageNum': page, 'pageSize': 30, 'column': 'sse', 'tabName': 'fulltext', 'plate': '', 'stock': f'{SCODE},{ORGID}', 'searchkey': '', 'secid': '', 'category': '', 'trade': '', 'seDate': f'{frm}~{to}', 'sortName': '', 'sortType': '', 'isHLtitle': 'true'})
            got += j['announcements'] or []
            if len(got) >= j['totalAnnouncement'] or not j['announcements']: break
            page += 1; time.sleep(PAUSE)
    except Exception as e:
        print('公告', repr(e)[:200]); log.append(f'公告没有更新（巨潮资讯网：{why(e)}）'); return False
    n = 0
    for a in got:
        u = 'https://static.cninfo.com.cn/' + a['adjunctUrl'].lstrip('/'); t = html.unescape(re.sub(r'<[^>]*>', '', a['announcementTitle'])).strip(); d = dt.datetime.fromtimestamp(a['announcementTime'] / 1000, CST).strftime('%Y-%m-%d')
        if u in link or u in seen or norm(t) + d in key: continue
        kind, group = next(((r['类别'], r['事项分组']) for r in rules for w in re.split('[、，, ]', r['关键词']) if w and w in t), ('其他', ''))
        m = [x['唯一编号'] for x in live if group and x['分组'] == group]
        mine.append({'唯一编号': f"A-{a['announcementId']}", '标题': t, '公告披露日': d, '公告编号': '', '类别': kind, '所属事项': m if len(m) == 1 else [], '状态': '有效', '状态说明': '', '前序公告': [], '原文链接': u, '来源': '巨潮资讯网', '核验程度': '待核实', '最后核验日': '', '收录状态': '已确认', '自动收录': NOW.strftime('%Y-%m-%d %H:%M')}); n += 1
    mine.sort(key=lambda a: a['公告披露日'], reverse=True); write('new.json', mine, True); print('公告：查到', len(got), '份，新增', n, '份')
    return True

# ---------- 股份质押登记信息（巨潮资讯网的公开资料页） ----------
def pledge(log):
    try:
        l = None
        for i in range(3): # 有时会返回空的，等一下再试
            l = get(f'https://www.cninfo.com.cn/data20/stockholderCapital/getEquityPledge?scode={SCODE}', ref=f'https://www.cninfo.com.cn/new/disclosure/stock?stockCode={SCODE}&orgId={ORGID}')['data']['records']
            if l: break
            time.sleep(5)
        cut = (NOW.date() - dt.timedelta(days=180)).isoformat()
        o = [{'公告日': r['DECLAREDATE'], '股东': r['F001V'], '内容': r['F008V']} for r in l if r['DECLAREDATE'] >= cut]
        print('质押：近 180 天', len(o), '条'); return o
    except Exception as e:
        print('质押', repr(e)[:200]); log.append(f'质押登记信息没有更新（巨潮资讯网：{why(e)}）'); return None

# ---------- 分红记录 ----------
def dividends(log):
    try:
        l = get(f'https://www.cninfo.com.cn/data20/companyOverview/getCompanyHisDividend?scode={SCODE}', ref='https://www.cninfo.com.cn/')['data']['records'] or []
        o = [{'报告期': r['F001V'], '方案': r['F007V'], '股权登记日': r.get('F018D', ''), '除权除息日': r.get('F020D', ''), '派息日': r.get('F023D', '')} for r in l]
        o.sort(key=lambda x: x['除权除息日'] or '', reverse=True)
        write('dividends.json', o, True); print('分红：', len(o), '期'); return True
    except Exception as e:
        print('分红', repr(e)[:200]); log.append(f'分红记录没有更新（巨潮资讯网：{why(e)}）'); return False

if __name__ == '__main__':
    if '--ifind问句' in sys.argv:  # 打印要问 iFinD 的问句，配合连接器取数后写回缓存
        have = read('quotes.json', {}).get('行情', {})
        for code, mk, name in CODES:
            rows = have.get(mk + code, {}).get('日线', [])
            a = dt.date.fromisoformat(max(r[0] for r in rows)) - dt.timedelta(days=15) if rows and '--全部' not in sys.argv else dt.date.fromisoformat(START)
            print(f"{'A股' if code == SCODE else '指数'}\t{ifind_query(code, mk, a, NOW.date())}")
        sys.exit()
    if '--ifind缓存' in sys.argv:  # 把连接器取回的表格（markdown 表格或接口返回的 JSON）写进缓存
        n = 0
        for f in sys.argv[sys.argv.index('--ifind缓存') + 1:]:
            with open(f, encoding='utf-8') as fh: txt = fh.read()
            if txt.lstrip().startswith('{'):
                try: txt = json.loads(txt).get('data', {}).get('answer', txt)
                except ValueError: pass
            for k, rows in parse_ifind(txt).items(): ifind_save(k, rows); n += len(rows); print(f, k, len(rows), '行')
        print('iFinD 缓存已更新', n, '行'); sys.exit()
    log = []; w = read('watch.json', {}); t = NOW.strftime('%Y-%m-%d %H:%M')
    if quotes(log): w['行情'] = t
    if announcements(log): w['公告'] = t
    p = pledge(log)
    if p is not None: w['质押'] = t; w['质押登记'] = p
    if dividends(log): w['分红'] = t
    w['本次运行'] = t; w['没有成功'] = log
    write('watch.json', w); print('\n'.join(log) or '全部成功')
