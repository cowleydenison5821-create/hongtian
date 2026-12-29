# 采集财务数据、股东、股东户数和公司概况，写成 data/*.json。
# 只用 Python 自带的功能。东财和巨潮都是公开接口，不需要密钥。
# 用法：python tools/finance.py        （只补没有的报告期）
#       python tools/finance.py --全部  （重采全部）
import datetime as dt, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
CST = dt.timezone(dt.timedelta(hours=8)); NOW = dt.datetime.now(CST); PAUSE = 1
SEC = '603800.SH'; SCODE = '603800'; ORGID = '9900024532'
EM = 'https://datacenter.eastmoney.com/securities/api/data/v1/get'
REF = 'https://emweb.securities.eastmoney.com/'
FIRST_YEAR = 2021  # 财务表从哪一年开始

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
def em(rpt, sort='REPORT_DATE', size=100, flt=None):
    f = flt or f'(SECUCODE%3D%22{SEC}%22)'
    j = get(f'{EM}?reportName={rpt}&columns=ALL&filter={f}&pageNumber=1&pageSize={size}&sortColumns={sort}&sortTypes=-1&source=HSF10&client=PC', ref=REF)
    return (j.get('result') or {}).get('data') or []

# 报告期写法：2021年度、2026年1—6月、2026年1—9月、2026年1—3月
def period(d):
    y, m = d[:4], d[5:7]
    return {'12': f'{y}年度', '06': f'{y}年1—6月', '09': f'{y}年1—9月', '03': f'{y}年1—3月'}.get(m)

# 要采集的指标：东财字段 → (中文名, 分类, 单位)
INCOME = [('TOTAL_OPERATE_INCOME', '营业总收入', '利润表', '元'), ('OPERATE_INCOME', '营业收入', '利润表', '元'),
          ('TOTAL_OPERATE_COST', '营业总成本', '利润表', '元'), ('OPERATE_COST', '营业成本', '利润表', '元'),
          ('OPERATE_TAX_ADD', '税金及附加', '利润表', '元'), ('SALE_EXPENSE', '销售费用', '利润表', '元'),
          ('MANAGE_EXPENSE', '管理费用', '利润表', '元'), ('RESEARCH_EXPENSE', '研发费用', '利润表', '元'),
          ('FINANCE_EXPENSE', '财务费用', '利润表', '元'), ('INVEST_INCOME', '投资收益', '利润表', '元'),
          ('CREDIT_IMPAIRMENT_INCOME', '信用减值损失', '利润表', '元'), ('ASSET_IMPAIRMENT_INCOME', '资产减值损失', '利润表', '元'),
          ('OPERATE_PROFIT', '营业利润', '利润表', '元'), ('TOTAL_PROFIT', '利润总额', '利润表', '元'),
          ('INCOME_TAX', '所得税费用', '利润表', '元'), ('NETPROFIT', '净利润', '利润表', '元'),
          ('PARENT_NETPROFIT', '归属于母公司股东的净利润', '利润表', '元'), ('MINORITY_INTEREST', '少数股东损益', '利润表', '元')]
BALANCE = [('MONETARYFUNDS', '货币资金', '资产负债表', '元'), ('NOTE_ACCOUNTS_RECE', '应收票据及应收账款', '资产负债表', '元'),
           ('INVENTORY', '存货', '资产负债表', '元'), ('TOTAL_CURRENT_ASSETS', '流动资产合计', '资产负债表', '元'),
           ('FIXED_ASSET', '固定资产', '资产负债表', '元'), ('CIP', '在建工程', '资产负债表', '元'),
           ('GOODWILL', '商誉', '资产负债表', '元'), ('INTANGIBLE_ASSET', '无形资产', '资产负债表', '元'),
           ('TOTAL_ASSETS', '资产总计', '资产负债表', '元'), ('SHORT_LOAN', '短期借款', '资产负债表', '元'),
           ('NOTE_ACCOUNTS_PAYABLE', '应付票据及应付账款', '资产负债表', '元'), ('CONTRACT_LIAB', '合同负债', '资产负债表', '元'),
           ('TOTAL_CURRENT_LIAB', '流动负债合计', '资产负债表', '元'), ('LONG_LOAN', '长期借款', '资产负债表', '元'),
           ('TOTAL_LIABILITIES', '负债合计', '资产负债表', '元'), ('TOTAL_EQUITY', '所有者权益合计', '资产负债表', '元'),
           ('TOTAL_PARENT_EQUITY', '归属于母公司股东权益合计', '资产负债表', '元'), ('MINORITY_EQUITY', '少数股东权益', '资产负债表', '元')]
CASHFLOW = [('TOTAL_OPERATE_INFLOW', '经营活动现金流入小计', '现金流量表', '元'), ('TOTAL_OPERATE_OUTFLOW', '经营活动现金流出小计', '现金流量表', '元'),
            ('NETCASH_OPERATE', '经营活动产生的现金流量净额', '现金流量表', '元'), ('TOTAL_INVEST_INFLOW', '投资活动现金流入小计', '现金流量表', '元'),
            ('TOTAL_INVEST_OUTFLOW', '投资活动现金流出小计', '现金流量表', '元'), ('NETCASH_INVEST', '投资活动产生的现金流量净额', '现金流量表', '元'),
            ('TOTAL_FINANCE_INFLOW', '筹资活动现金流入小计', '现金流量表', '元'), ('TOTAL_FINANCE_OUTFLOW', '筹资活动现金流出小计', '现金流量表', '元'),
            ('NETCASH_FINANCE', '筹资活动产生的现金流量净额', '现金流量表', '元'), ('CCE_ADD', '现金及现金等价物净增加额', '现金流量表', '元'),
            ('SALES_SERVICES', '销售商品、提供劳务收到的现金', '现金流量表', '元')]
MAIN = [('EPSJB', '基本每股收益', '每股与收益率', '元'), ('BPS', '每股净资产', '每股与收益率', '元'),
        ('MGJYXJJE', '每股经营活动现金流量净额', '每股与收益率', '元'), ('MGWFPLR', '每股未分配利润', '每股与收益率', '元'),
        ('ROEJQ', '加权净资产收益率', '每股与收益率', '%'), ('XSMLL', '销售毛利率', '计算指标', '%'),
        ('XSJLL', '销售净利率', '计算指标', '%'), ('ZCFZL', '资产负债率', '计算指标', '%'),
        ('LD', '流动比率', '计算指标', '倍'), ('SD', '速动比率', '计算指标', '倍'),
        ('YSZKYYSR', '应收账款占营业收入比', '计算指标', '%'), ('TOTALOPERATEREVETZ', '营业总收入同比', '计算指标', '%'),
        ('PARENTNETPROFITTZ', '归母净利润同比', '计算指标', '%')]

# ---------- 定期报告的原文链接 ----------
def report_links():
    """从巨潮拉全部公告，把定期报告的披露日和链接记下来，财务数据按报告期挂原文。"""
    out, page = {}, 1
    while page <= 40:
        try:
            j = get('https://www.cninfo.com.cn/new/hisAnnouncement/query', {'pageNum': page, 'pageSize': 30, 'column': 'sse', 'tabName': 'fulltext', 'plate': '', 'stock': f'{SCODE},{ORGID}', 'searchkey': '', 'secid': '', 'category': '', 'trade': '', 'seDate': '2015-01-01~2026-12-31', 'sortName': '', 'sortType': '', 'isHLtitle': 'true'})
        except Exception as e:
            print('拉公告出错', repr(e)[:120]); break
        anns = j.get('announcements') or []
        for a in anns:
            t = re.sub(r'<[^>]*>', '', a['announcementTitle'])
            if not re.search(r'(年度报告|半年度报告|第一季度报告|第三季度报告)', t) or re.search(r'摘要|英文|更正|取消|说明会|问询|备考|审计报告|内控|募集资金|可持续发展|ESG', t): continue
            d = dt.datetime.fromtimestamp(a['announcementTime'] / 1000, CST).strftime('%Y-%m-%d')
            m = re.search(r'(\d{4})\s*年', t)
            if not m: continue
            y = m.group(1)
            k = f'{y}年度' if '年度报告' in t and '半年度' not in t else f'{y}年1—6月' if '半年度' in t else f'{y}年1—3月' if '第一季度' in t else f'{y}年1—9月'
            u = 'https://static.cninfo.com.cn/' + a['adjunctUrl'].lstrip('/')
            if k not in out or d > out[k][0]: out[k] = (d, u, t.strip())
        if len(anns) < 30: break
        page += 1; time.sleep(PAUSE)
    return out

def finance(links):
    have = read('finance.json', []); keys = {(r['指标'], r['报告期']) for r in have}
    rows, n = list(have), 0
    tables = [('RPT_F10_FINANCE_GINCOME', INCOME, '合并报表'), ('RPT_F10_FINANCE_GBALANCE', BALANCE, '合并报表'),
              ('RPT_F10_FINANCE_GCASHFLOW', CASHFLOW, '合并报表'), ('RPT_F10_FINANCE_MAINFINADATA', MAIN, '合并报表')]
    for rpt, items, cal in tables:
        try: data = em(rpt)
        except Exception as e: print(rpt, '出错', repr(e)[:150]); continue
        time.sleep(PAUSE)
        for r in data:
            p = period(r.get('REPORT_DATE', ''))
            if not p or int(p[:4]) < FIRST_YEAR: continue
            for fld, name, cat, unit in items:
                v = r.get(fld)
                if v in (None, ''): continue
                if (name, p) in keys: continue
                d, u, title = links.get(p, ('', '', ''))
                rows.append({'唯一编号': '', '指标': name, '报告期': p, '数值': str(v), '单位': unit, '口径': cal,
                             '是否追溯调整': '否，报告披露数', '分类': cat,
                             '说明': f'取自{p}定期报告；{r.get("REPORT_TYPE", "")}'.strip('；'),
                             '来源': '东方财富财务数据接口，核对自定期报告', '原文链接': u,
                             '核验程度': '待核实' if not u else '仅见转载', '最后核验日': ''})
                keys.add((name, p)); n += 1
    rows.sort(key=lambda x: (x['分类'], x['指标'], x['报告期']))
    for i, r in enumerate(rows, 1): r['唯一编号'] = f'FN-{i:03d}'
    write('finance.json', rows, True)
    print('财务数据：共', len(rows), '条，新增', n, '条')

def holders():
    """十大股东和股东户数。"""
    out = []
    try:
        # 只按报告期倒序排，混排会被接口拒绝
        data = em('RPT_F10_EH_FREEHOLDERS', sort='END_DATE', size=60)
        latest = max((r.get('END_DATE') or '' for r in data), default='')
        for r in sorted([x for x in data if x.get('END_DATE') == latest], key=lambda x: x.get('HOLDER_RANK', 99)):
            out.append({'唯一编号': '', '主体名称': r['HOLDER_NAME'], '类别': '股东', '代码或识别号': '',
                        '法律关系': '持有上市公司股份', '与上市公司的关系': f"持股 {r['HOLD_NUM']:,} 股，占总股本 {r['HOLD_RATIO']}%",
                        '说明': f"{r['END_DATE'][:10]} 报告期第 {r['HOLDER_RANK']} 大股东，变动：{r.get('HOLD_NUM_CHANGE') or '—'}",
                        '来源': '东方财富股东数据，核对自定期报告', '原文链接': '', '其他来源': [],
                        '核验程度': '仅见转载', '最后核验日': ''})
    except Exception as e: print('股东出错', repr(e)[:150])
    # 股东户数，只留最近 8 期
    try:
        for r in em('RPT_F10_EH_HOLDERNUM', sort='END_DATE', size=8):
            if not r.get('END_DATE'): continue
            out.append({'唯一编号': '', '主体名称': f"股东户数 {r['END_DATE'][:10]}", '类别': '股东户数', '代码或识别号': '',
                        '法律关系': '—', '与上市公司的关系': f"{r['HOLDER_TOTAL_NUM']:,} 户",
                        '说明': f"户均持股 {r.get('AVG_FREE_SHARES', 0):,.0f} 股，筹码{r.get('HOLD_FOCUS', '')}，较上期 {r.get('TOTAL_NUM_RATIO', 0)}%",
                        '来源': '东方财富股东户数，核对自定期报告', '原文链接': '', '其他来源': [],
                        '核验程度': '仅见转载', '最后核验日': ''})
    except Exception as e: print('股东户数出错', repr(e)[:150])
    # 手工整理的控制链主体放在 data/chain.json，重跑不会丢；同名时以手工的为准
    chain = read('chain.json', [])
    keep = {x['主体名称'] for x in chain}
    out = [x for x in out if x['主体名称'] not in keep]
    out = chain + out
    order = {'上市公司': 0, '控股股东': 1, '实际控制人': 2, '股东': 3, '子公司': 4, '关联方': 5, '交易对手': 6, '中介机构': 7, '股东户数': 8}
    out.sort(key=lambda x: (order.get(x['类别'], 9), x['主体名称']))
    for i, r in enumerate(out, 1): r['唯一编号'] = f'E-{i:03d}'
    write('entities.json', out, True)
    print('关联主体：', len(out), '条')
    return out

def company():
    r = em('RPT_F10_BASIC_ORGINFO', sort='SECURITY_CODE', size=1)
    if not r: print('公司概况为空'); return
    r = r[0]
    items = [('公司全称', r.get('ORG_NAME')), ('英文名称', r.get('ORG_NAME_EN')), ('证券简称', r.get('STR_NAMEA')),
             ('曾用简称', r.get('FORMERNAME')), ('证券代码', r.get('STR_CODEA')), ('上市板块', r.get('SECURITY_TYPE')),
             ('上市日期', (r.get('LISTING_DATE') or '')[:10]), ('成立日期', (r.get('FOUND_DATE') or '')[:10]),
             ('注册资本', f"{r.get('REG_CAPITAL')} 万元"), ('统一社会信用代码', r.get('REG_NUM')),
             ('法定代表人', r.get('LEGAL_PERSON')), ('董事长', r.get('CHAIRMAN')), ('总经理', r.get('PRESIDENT')),
             ('董事会秘书', r.get('SECRETARY')), ('证券事务代表', r.get('SECPRESENT')),
             ('独立董事', r.get('INDEDIRECTORS')), ('实际控制人', r.get('ACTUAL_HOLDER')),
             ('证监会行业', r.get('INDUSTRYCSRC1')), ('员工人数', r.get('EMP_NUM')),
             ('注册地址', r.get('REG_ADDRESS')), ('办公地址', r.get('ADDRESS')), ('邮编', r.get('ADDRESS_POSTCODE')),
             ('联系电话', r.get('ORG_TEL')), ('传真', r.get('ORG_FAX')), ('电子邮箱', r.get('ORG_EMAIL')),
             ('公司网站', r.get('ORG_WEB')), ('律师事务所', r.get('LAW_FIRM')), ('会计师事务所', r.get('ACCOUNTFIRM_NAME')),
             ('主营业务', (r.get('MAIN_BUSINESS') or '').strip()), ('经营范围', (r.get('BUSINESS_SCOPE') or '').strip()),
             ('公司简介', (r.get('ORG_PROFILE') or '').strip())]
    out = []
    for i, (k, v) in enumerate(items, 1):
        if v in (None, ''): continue
        out.append({'唯一编号': f'P-{i:03d}', '项目': k, '内容': str(v), '说明': '', '来源': '东方财富公司概况，核对自定期报告与工商登记',
                    '原文链接': '', '核验程度': '仅见转载', '最后核验日': ''})
    write('company.json', out, True)
    print('公司概况：', len(out), '项')

if __name__ == '__main__':
    print('拉取定期报告链接…')
    links = report_links()
    print('找到定期报告', len(links), '份')
    if '--只公告' not in sys.argv:
        finance(links); holders(); company()
    # 把找到的定期报告链接存下来，供人工核对
    write('report_links.json', [{'报告期': k, '披露日': v[0], '原文链接': v[1], '标题': v[2]} for k, v in sorted(links.items())], True)
