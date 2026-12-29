'use strict';
// pages.js：除首页和行情以外的各个页面。每个函数返回一段网页。

const filter = {}; // 每个页面各自记住筛选条件
const F = p => filter[p] ||= { page: 0 };
const PAGE = 20;
const tabs = (list, on) => `<div class="tabs">${list.map(([h, t]) => `<a href="#${h}"${h === on ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</div>`;
const bar = (p, kw, more, n) => `<div class="filters${F(p).fold ? ' on' : ''}">${kw}<button class="fold" data-fold="${p}" aria-expanded="${!!F(p).fold}">筛选</button><div class="more">${more}${Object.entries(F(p)).some(([k, v]) => v && !['page', 'fold'].includes(k)) ? `<button data-clear="${p}">清除筛选</button>` : ''}</div>${n == null ? '' : `<span class="cnt" id="n">${n} 条</span>`}</div>`;
const jump = (home, name, list, on) => `<div class="crumb"><a href="#${home}">返回${name}</a><select data-jump aria-label="切换${name}">${list.map(([v, x]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
const sel = (p, k, all, opts) => `<select data-p="${p}" data-f="${k}" aria-label="${all}"><option value="">${all}</option>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${F(p)[k] === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const kwBox = (p, hint) => `<input type="search" data-p="${p}" data-f="kw" value="${esc(F(p).kw || '')}" placeholder="${hint}" aria-label="${hint}">`;
const has = (r, ws, keys) => { const t = keys.map(k => r[k]).join(' ').toLowerCase(); return ws.every(w => t.includes(w)); };
const pager = (p, n, per = PAGE) => { const pages = Math.ceil(n / per), cur = F(p).page || 0; return pages > 1 ? `<div class="pager"><button data-page="-1"${cur ? '' : ' disabled'}>上一页</button><span>第 ${cur + 1} / ${pages} 页，共 ${n} 条</span><button data-page="1"${cur + 1 < pages ? '' : ' disabled'}>下一页</button></div>` : ''; };

/* ---------- 公告 ---------- */
const KINDS = () => uniq(D.公告.map(a => a.类别));
function annRow(a, ws) {
  return `<tr id="${a.唯一编号}"><td class="m num">${a.公告披露日}</td><td class="m"><span class="tag">${esc(a.类别)}</span></td><td>${out(a.原文链接, hl(short(a.标题), ws), 'open')}${a.公告编号 ? `<span class="sub">${esc(a.公告编号)}</span>` : ''}${trust(a)}${a.自动收录 ? '<span class="sub">自动收录，未核对</span>' : ''}</td></tr>`;
}
function announcements(id) {
  if (id && !rec('公告', id)) id = '';
  const f = F('ann'), ws = split(f.kw || '');
  const all = kept().filter(a => (!f.kind || a.类别 === f.kind) && (!f.year || a.公告披露日.startsWith(f.year)) && (!ws.length || has(a, ws, ['标题', '公告编号', '类别'])));
  const list = all.slice((f.page || 0) * PAGE, (f.page || 0) * PAGE + PAGE);
  const years = uniq(D.公告.map(a => a.公告披露日.slice(0, 4))).sort().reverse();
  return `<div class="warn">这里有 ${D.公告.filter(a => a.自动收录).length} 份公告是脚本自动收录的，标题和类别没有对照原文核对过。点和公告标题可以打开巨潮资讯网的原文。</div>
  ${bar('ann', kwBox('ann', '搜索标题、编号、类别'), sel('ann', 'kind', '全部类别', KINDS()) + sel('ann', 'year', '全部年份', years), all.length)}
  <div class="wide"><table><thead><tr><th style="width:96px">披露日</th><th style="width:110px">类别</th><th>标题</th></tr></thead><tbody>${list.map(a => annRow(a, ws)).join('') || '<tr><td colspan="3" class="quiet">没有符合条件的公告。</td></tr>'}</tbody></table></div>${pager('ann', all.length)}`;
}

/* ---------- 重大事项 ---------- */
function matters(id) {
  const t = rec('时间线', id); if (t) id = t.所属事项;
  const m = rec('重大事项', id);
  const evs = m => D.时间线.filter(e => e.所属事项 === m.唯一编号);
  const anns = m => D.公告.filter(a => (a.所属事项 || []).includes(m.唯一编号) || evs(m).some(e => (e.关联公告 || []).includes(a.唯一编号)));
  if (!m) {
    const f = F('mat'), ws = split(f.kw || '');
    const all = D.重大事项.filter(x => (!f.group || x.分组 === f.group) && (!f.state || x.状态 === f.state) && (!ws.length || has(x, ws, ['简称', '标题', '概述'])));
    const groups = uniq(D.重大事项.map(x => x.分组));
    return `${bar('mat', kwBox('mat', '搜索事项'), sel('mat', 'group', '全部分组', groups) + sel('mat', 'state', '全部状态', uniq(D.重大事项.map(x => x.状态))), all.length)}
    <div class="wide"><table class="cards"><thead><tr><th style="width:26%">事项</th><th style="width:86px">状态</th><th style="width:96px">开始</th><th>概述</th><th style="width:60px">进展</th></tr></thead><tbody>${all.map(x => `<tr><td>${open('重大事项', x.唯一编号, `<b>${esc(x.简称)}</b>`)}<span class="sub">${esc(x.标题)}</span>${trust(x)}</td><td class="m">${state(x.状态)}</td><td class="m num">${esc(x.开始日 || '')}</td><td>${esc(x.概述 || '')}</td><td class="m num quiet">${evs(x).length} 条</td></tr>`).join('') || '<tr><td colspan="5" class="quiet">还没有事项。</td></tr>'}</tbody></table></div>`;
  }
  const e = evs(m), a = anns(m);
  return `${jump('matters', '事项', D.重大事项.map(x => [x.唯一编号, x.简称]), m.唯一编号)}
  <article class="detail"><div class="dochead"><h2>${esc(m.标题)}</h2></div>
  <div class="meta"><span>${state(m.状态)}</span>${m.分组 ? `<span>${esc(m.分组)}</span>` : ''}${m.开始日 ? `<span class="num">${esc(m.开始日)} 起</span>` : ''}${m.结束日 ? `<span class="num">${esc(m.结束日)} 止</span>` : ''}${src(m, '原文')}</div>
  <dl class="facts guide">${m.概述 ? `<div><dt>概述</dt><dd>${br(m.概述)}</dd></div>` : ''}${m.关键金额 ? `<div><dt>关键金额</dt><dd>${esc(m.关键金额)}</dd></div>` : ''}${m.对公司的影响 ? `<div><dt>对公司的影响</dt><dd>${br(m.对公司的影响)}</dd></div>` : ''}</dl>
  ${e.length ? `<h3 style="margin:22px 0 12px;font-size:14px">进展（${e.length}）</h3><ol class="past">${e.map(x => `<li id="${x.唯一编号}"><div class="node"><div class="when"><b class="num">${esc(x.日期)}</b></div><div><h4>${esc(x.内容)}</h4>${x.说明 ? `<p>${br(x.说明)}</p>` : ''}<p class="from">${x.核验程度 && x.核验程度 !== '已看原文' ? `<span class="bad">${esc(x.核验程度)}</span>　` : ''}${src(x)}</p></div></div></li>`).join('')}</ol>` : '<p class="quiet" style="margin-top:18px">还没有记进展。</p>'}
  ${a.length ? `<h3 style="margin:22px 0 10px;font-size:14px">相关公告（${a.length}）</h3><div class="wide"><table><tbody>${a.map(x => annRow(x, [])).join('')}</tbody></table></div>` : ''}</article>`;
}

/* ---------- 节点日历 ---------- */
function calendar(id) {
  const f = F('cal'), ws = split(f.kw || '');
  const all = D.日历节点.filter(c => (!f.kind || c.分类 === f.kind) && (!f.state || c.状态 === f.state) && (!f.done || !['未开始', '进行中'].includes(c.状态)) && (!ws.length || has(c, ws, ['标题', '说明'])));
  const kinds = uniq(D.日历节点.map(c => c.分类).filter(Boolean));
  const list = all.slice((f.page || 0) * PAGE, (f.page || 0) * PAGE + PAGE);
  return `${bar('cal', kwBox('cal', '搜索节点'), sel('cal', 'kind', '全部分类', kinds) + sel('cal', 'state', '全部状态', ['未开始', '进行中', '已完成', '已取消']) + `<label class="quiet" style="font-size:13px;display:flex;align-items:center;gap:4px"><input type="checkbox" data-p="cal" data-f="done"${f.done ? ' checked' : ''}>看已结束</label>`, all.length)}
  <div class="wide"><table class="cards"><thead><tr><th style="width:100px">日期</th><th style="width:96px">性质</th><th>节点</th><th style="width:86px">状态</th><th style="width:80px">还有</th></tr></thead><tbody>${list.map(c => `<tr id="${c.唯一编号}"><td class="m num">${esc(c.节点日期)}</td><td class="m"><span class="tag">${esc(c.日期性质 || '')}</span></td><td>${open('日历节点', c.唯一编号, esc(c.标题))}${c.说明 ? `<span class="sub">${esc(c.说明.slice(0, 90))}</span>` : ''}${trust(c)}</td><td class="m">${state(c.状态)}</td><td class="m num quiet">${isDate(c.节点日期) ? left(c.节点日期) : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="quiet">还没有节点。</td></tr>'}</tbody></table></div>${pager('cal', all.length)}`;
}

/* ---------- 存量义务 ---------- */
function duties(id) {
  const f = F('duty'), ws = split(f.kw || '');
  const all = D.存量义务.filter(o => (!f.type || o.义务类型 === f.type) && (!f.state || o.状态 === f.state) && (!ws.length || has(o, ws, ['标题', '说明'])));
  const types = uniq(D.存量义务.map(o => o.义务类型).filter(Boolean));
  return `${bar('duty', kwBox('duty', '搜索义务'), sel('duty', 'type', '全部类型', types) + sel('duty', 'state', '全部状态', ['履行中', '待核实', '已履行', '已解除', '已违约']), all.length)}
  <div class="wide"><table class="cards"><thead><tr><th style="width:24%">义务</th><th style="width:96px">类型</th><th style="width:86px">状态</th><th style="width:96px">到期</th><th>说明</th></tr></thead><tbody>${all.map(o => `<tr id="${o.唯一编号}"><td>${open('存量义务', o.唯一编号, `<b>${esc(o.标题)}</b>`)}${o.金额 ? `<span class="sub">${esc(o.金额)}</span>` : ''}${trust(o)}</td><td class="m"><span class="tag">${esc(o.义务类型 || '')}</span></td><td class="m">${state(o.状态)}</td><td class="m num">${esc(o.到期日 || '')}</td><td>${esc(o.说明 || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="quiet">还没有存量义务。</td></tr>'}</tbody></table></div>`;
}

/* ---------- 待办 ---------- */
function todos() {
  const f = F('todo'), ws = split(f.kw || '');
  const all = D.待办.filter(w => (!f.state || w.状态 === f.state) && (!ws.length || has(w, ws, ['标题', '说明'])));
  return `${bar('todo', kwBox('todo', '搜索待办'), sel('todo', 'state', '全部状态', ['未开始', '进行中', '已完成']), all.length)}
  <div class="wide"><table class="cards"><thead><tr><th style="width:96px">截止</th><th>待办</th><th style="width:86px">状态</th></tr></thead><tbody>${all.map(w => `<tr><td class="m num">${esc(w.截止日 || '')}</td><td>${open('待办', w.唯一编号, esc(w.标题))}${w.说明 ? `<span class="sub">${esc(w.说明)}</span>` : ''}</td><td class="m">${state(w.状态)}</td></tr>`).join('') || '<tr><td colspan="3" class="quiet">还没有待办。</td></tr>'}</tbody></table></div>`;
}

/* ---------- 一页速览 ---------- */
function company(id) {
  const groups = [['公司概况', 'company'], ['财务与监管', 'finance'], ['债券', 'bonds'], ['学习', 'learn']];
  const lead = `<section><div class="sec"><h2>公司概况</h2></div><div class="wide"><table><tbody>${D.公司概况.map(p => `<tr id="${p.唯一编号}"><td style="width:150px" class="quiet">${esc(p.项目)}</td><td>${esc(p.内容)}${trust(p)}</td></tr>`).join('')}</tbody></table></div></section>`;
  return docs('一页速览', id, { title: '一页速览', hash: 'company', html: lead });
}

/* ---------- 文档页 ---------- */
const brief = d => d.标题.replace(/^[一二三四五六七八九十]+、/, '').slice(0, 14);
function docBody(d) {
  return `<div class="dochead"><h2>${esc(d.标题)}</h2></div><div class="meta">${d.来源 ? `<span>${esc(d.来源)}</span>` : ''}${d.原文链接 ? out(d.原文链接, '原文') : ''}${d.最后核验日 ? `<span class="num">核验于 ${esc(d.最后核验日)}</span>` : ''}</div><div class="doc">${markdown(d.正文)}</div>`;
}
function docs(g, id, lead) {
  const l = D.文档.filter(d => d.分组 === g), d = l.find(x => x.唯一编号 === id) || (lead ? null : l[0]);
  if (!l.length && !lead) return '<p class="quiet">这一部分还没有资料。</p>';
  if (l.length + (lead ? 1 : 0) === 1) return d ? docBody(d) : lead.html;
  return tabs([...(lead ? [[lead.hash, lead.title]] : []), ...l.map(x => [x.唯一编号, brief(x)])], d ? d.唯一编号 : lead.hash) + `<article>${d ? docBody(d) : lead.html}</article>`;
}
// 历史沿革：上面一条按阶段跳转，下面是时间线。每个节点说清楚发生了什么、为什么、留下什么
function pastPage(id) {
  const h = D.历史沿革, st = uniq(h.map(x => x.阶段)), l = D.文档.filter(d => d.分组 === '历史沿革'), first = l[0];
  const yr = s => { const a = h.filter(x => x.阶段 === s).map(x => x.日期.slice(0, 4)); return a[0] === a.at(-1) ? a[0] : `${a[0]}—${a.at(-1)}`; };
  const name = s => s.replace(/^[一二三四五六七八九十]+、/, ''), row = (k, v, n) => v ? `<div><dt>${k}</dt><dd>${br(v)}${n ? `<span class="tag">${esc(n)}</span>` : ''}</dd></div>` : '';
  const node = x => `<li id="${x.唯一编号}"><div class="node"><div class="when"><b class="num">${esc(x.日期)}</b><span>${esc(x.日期性质 || '')}</span></div><div><h4>${open('历史沿革', x.唯一编号, esc(x.事件))}</h4><p>${br(x.事件说明)}</p><dl class="facts">${row('原因', x.公司解释的原因)}${row('影响', x.对今天的影响, x.影响性质)}</dl><p class="from">${x.核验程度 !== '已看原文' ? `<span class="bad">${esc(x.核验程度)}</span>　` : ''}${src(x, [x.公告编号, x.来源].filter(Boolean).join('　'))}${lines(x.补充来源).map((u, i) => `　${out(u, `补充来源${lines(x.补充来源).length > 1 ? ` ${i + 1}` : ''}`)}`).join('')}</p></div></div></li>`;
  return (first ? `<section id="${first.唯一编号}"><div class="sec"><h2>${esc(first.标题)}</h2></div><div class="doc lead">${markdown(first.正文)}</div></section>` : '')
    + (h.length ? `<section><div class="eras">${st.map((s, i) => `<a href="#era-${i}" data-era="${i}"><span>${yr(s)}</span>${esc(name(s))}</a>`).join('')}</div>${st.map((s, i) => `<div class="era"><h3 id="era-${i}">${esc(name(s))}<span class="num">${yr(s)}</span></h3><ol class="past">${h.filter(x => x.阶段 === s).map(node).join('')}</ol></div>`).join('')}</section>` : '<p class="quiet">还没有整理历史沿革。</p>')
    + l.slice(1).map(d => `<section id="${d.唯一编号}"><div class="sec"><h2>${esc(d.标题)}</h2></div><div class="doc">${markdown(d.正文)}</div></section>`).join('');
}

/* ---------- 财务与监管 ---------- */
const FIN_SPAN = ['年度', '近三年', '全部'];
function finance(id) {
  const l = D.财务数据, f = F('fin');
  const mode = f.span || '年度';
  const allp = uniq(l.map(x => x.报告期)).sort();
  const ps = mode === '年度' ? allp.filter(p => p.endsWith('年度')) : mode === '近三年' ? allp.filter(p => +p.slice(0, 4) >= +allp.at(-1).slice(0, 4) - 2) : allp;
  const cats = ['利润表', '资产负债表', '现金流量表', '每股与收益率', '计算指标'].filter(c => l.some(x => x.分类 === c));
  const head = p => p.replace(/年1—/, ' 年 1—').replace('年度', '');
  const html = cats.map(c => {
    const r = l.filter(x => x.分类 === c && ps.includes(x.报告期));
    if (!r.length) return '';
    const rows = uniq(r.map(x => x.指标 + '|' + x.单位));
    return `<section><div class="sec"><h2>${esc(c)}</h2></div><div class="wide"><table><thead><tr><th>指标</th><th style="width:64px">单位</th>${ps.map(p => `<th class="r">${esc(head(p))}</th>`).join('')}</tr></thead><tbody>${rows.map(k => { const [n, u] = k.split('|'); return `<tr><td>${esc(n)}</td><td class="num dim">${u === '元' ? '亿元' : esc(u)}</td>${ps.map(p => { const x = r.find(y => y.指标 === n && y.单位 === u && y.报告期 === p); return `<td class="r num">${x ? `<a class="open num" href="#${x.唯一编号}" data-open="财务数据" data-id="${x.唯一编号}" ${tipAttr(`${shown(x)} ${x.单位 === '元' ? '亿元' : x.单位}`, [x.口径, x.是否追溯调整, x.说明].filter(Boolean).join('。'))}>${esc(shown(x))}</a>` : ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div></section>`;
  }).join('');
  const lead = `<div class="qbar"><span class="quiet">报告期</span>${FIN_SPAN.map(k => `<button data-fin="span" data-v="${k}" aria-pressed="${mode === k}">${k}</button>`).join('')}<span class="cnt">${l.length} 条数据，${allp.length} 个报告期</span></div>
  <p class="quiet" style="font-size:12px;margin-bottom:18px">金额单位是元，表格里换算成亿元。点任何一个数字可以看它的口径、是否追溯调整和对应的定期报告原文。</p>${html}`;
  return docs('财务与监管', id, { title: '财务数据', hash: 'finance', html: lead });
}

/* ---------- 债券 ---------- */
function bonds(id) {
  if (!D.债券.length) return docs('债券', id, { title: '债券', hash: 'bonds', html: '<p class="quiet">公司目前没有存续的债券。</p>' });
  const html = `<div class="wide"><table class="cards"><thead><tr><th style="width:20%">债券</th><th style="width:16%">金额</th><th style="width:11%">票面利率</th><th style="width:12%">到期日</th><th>付息兑付</th><th style="width:17%">原文</th></tr></thead><tbody>${uniq(D.债券.map(b => b.归属)).map(g => `<tr class="month"><td colspan="6">${esc(g)}发行</td></tr>` + D.债券.filter(b => b.归属 === g).map(b => `<tr id="${b.唯一编号}"><td>${open('债券', b.唯一编号, esc(b.债券简称))}<span class="sub">${esc([b.代码, (b.类型 || '').replace(/（.*/, '')].filter(Boolean).join('，'))}</span>${trust(b)}</td><td class="m">${esc(b.余额或发行额)}</td><td class="num m">${esc(b.票面利率) || '<span class="dim">待补</span>'}</td><td class="num m">${esc(b.到期日)}</td><td>${esc(b.付息兑付节点)}<span class="sub">${esc(b.说明)}</span></td><td class="m">${src(b)}</td></tr>`).join('')).join('')}</tbody></table></div>`;
  return docs('债券', id, { title: '债券', hash: 'bonds', html });
}

/* ---------- 关联主体 ---------- */
const CHAIN = { 上市公司: '控制链', 控股股东: '控制链', 实际控制人: '控制链' };
function entities() {
  const g = e => CHAIN[e.类别] || e.类别;
  return `<div class="wide"><table class="cards"><thead><tr><th style="width:27%">主体</th><th style="width:25%">法律关系</th><th style="width:21%">与上市公司的关系</th><th>说明</th><th style="width:80px">原文</th></tr></thead><tbody>${uniq(D.主体.map(g)).map(k => `<tr class="month"><td colspan="5">${esc(k)}</td></tr>` + D.主体.filter(e => g(e) === k).map(e => `<tr id="${e.唯一编号}"><td>${open('主体', e.唯一编号, esc(e.主体名称))}<span class="sub">${esc([CHAIN[e.类别] ? e.类别 : '', e.代码或识别号].filter(Boolean).join('，'))}</span>${trust(e)}</td><td>${esc(e.法律关系)}</td><td>${esc(e.与上市公司的关系)}</td><td>${esc(e.说明)}</td><td class="m">${[{ 名称: e.来源, 链接: e.原文链接 }, ...(e.其他来源 || []).map(u => ({ 名称: '', 链接: u }))].filter(o => o.链接).map((o, i, a) => `<a class="src num" href="${esc(o.链接)}" target="_blank" rel="noopener noreferrer" ${tipAttr('来源', o.名称)}>原文${a.length > 1 ? ' ' + (i + 1) : ''}</a>`).join('<br>')}</td></tr>`).join('')).join('')}</tbody></table></div>`;
}

/* ---------- 合规指引 ---------- */
const gTabs = on => tabs([['guides', '按场景'], ['amounts', '参考金额'], ['rules', '规则条文']], on);
const REVIEW = '<p class="quiet" style="margin-top:20px">这里只帮助判断，不代替结论。条件不足或规则有解释空间的，需人工复核。</p>';
function guides(id) {
  const g = rec('合规指引', id);
  if (!g) return gTabs('guides') + (D.合规指引.length ? `<div class="wide"><table class="cards"><thead><tr><th style="width:24%">场景</th><th style="width:30%">现行规则</th><th>公司章程</th></tr></thead><tbody>${D.合规指引.map(x => `<tr><td><a class="open" href="#${x.唯一编号}"><b>${esc(x.场景)}</b></a></td><td class="m">${esc(x.现行规则)}</td><td>${esc(lines(x.公司章程权限).map(s => s.replace(/[；。]$/, '')).join('；').slice(0, 110))}${(x.公司章程权限 || '').length > 110 ? '…' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="quiet">还没有指引。</p>') + REVIEW;
  const row = (k, v, ol) => v ? `<div><dt>${k}</dt><dd>${lines(v).length > 1 ? `<${ol ? 'ol' : 'ul'}>${lines(v).map(x => `<li>${esc(x)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>` : esc(v)}</dd></div>` : '';
  return jump('guides', '按场景', D.合规指引.map(x => [x.唯一编号, x.场景]), g.唯一编号) + `<article class="detail"><div class="dochead"><h2>${esc(g.场景)}</h2></div><div class="meta"><span>${esc(g.版本)}</span>${g.生效日期 ? `<span>${esc(g.生效日期)} 起施行</span>` : ''}${src(g, '规则原文')}</div>
  <dl class="facts guide">${row('现行规则', g.现行规则)}${row('判断步骤', g.判断步骤, true)}${row('所需数据', g.所需数据项)}${row('累计计算', g.累计计算)}${row('关联关系', g.关联关系识别)}${row('豁免要点', g.豁免要点)}${row('公司章程', g.公司章程权限)}</dl><p style="margin-top:18px"><a class="src" href="#amounts">对照参考金额</a></p>${REVIEW}</article>`;
}
function amounts() {
  const bad = baseExpired(), base = id => rec('参考基数', id), period = uniq(D.参考基数.map(b => b.报告期));
  const val = k => { const b = base(k.基数), a = b && k.比例 ? +b.金额 * +k.比例 / 100 : null; return a; };
  return gTabs('amounts') + (bad ? '<div class="bad-box">基数已过期，勿使用。请按新年报更新下面的基数。</div>' : baseDue() ? `<div class="warn">年报的预约披露日已到，下面还是 ${esc(period.join('、'))}的基数，可能已经过期，请先看新年报披露没有。</div>` : '') + `<section><div class="sec"><h2>基数（${esc(period.join('、'))}）</h2></div><div class="fig" style="grid-template-columns:repeat(${Math.max(D.参考基数.length, 1)},minmax(0,1fr))">${D.参考基数.map(b => `<div><span class="quiet">${esc(b.指标)}</span><b class="num">${money(b.金额)}</b>${src(b, '原文')}</div>`).join('')}</div>${period.length > 1 ? '<p class="bad" style="margin-top:12px">基数的报告期不一致，请先统一更新。</p>' : ''}</section>
  ${uniq(D.参考标准.map(k => k.场景)).map(s => `<section><div class="sec"><h2>${esc(s)}</h2></div><div class="wide"><table class="${bad ? 'void' : ''}"><thead><tr><th style="width:80px">层级</th><th>要做什么</th><th style="width:88px">比例标准</th><th class="r" style="width:110px">折算金额</th><th class="r" style="width:120px">绝对金额标准</th><th style="width:64px">关系</th><th style="width:80px">条文</th></tr></thead><tbody>${D.参考标准.filter(k => k.场景 === s).map((k, i, all) => { const a = val(k), l = k.条文 && rec('规则条文', k.条文); return `<tr id="${k.唯一编号}"><td>${esc(k.层级)}</td><td>${open('参考标准', k.唯一编号, esc(k.情形))}${k.说明 && k.说明 !== all[i - 1]?.说明 ? `<span class="sub">${esc(k.说明)}</span>` : ''}</td><td class="num">${k.比例 ? esc(k.比例) + '%' : ''}</td><td class="r num">${a == null ? '' : money(a)}</td><td class="r num">${esc(k.绝对金额标准 || '')}</td><td>${esc(k.关系 || '')}</td><td>${l ? out(l.原文链接, esc(l.条文号 || '条文')) : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`).join('')}${REVIEW}`;
}
function rulesPage(id) {
  const r = rec('规则条文', id);
  if (!r) return gTabs('rules') + `<div class="wide"><table class="cards"><thead><tr><th style="width:28%">名称</th><th style="width:96px">层级</th><th style="width:110px">条文号</th><th>内容</th></tr></thead><tbody>${D.规则条文.map(x => `<tr><td>${open('规则条文', x.唯一编号, `<b>${esc(x.名称)}</b>`)}${trust(x)}</td><td class="m"><span class="tag">${esc(x.层级)}</span></td><td class="m num">${esc(x.条文号 || '')}</td><td>${esc((x.内容 || '').slice(0, 150))}${(x.内容 || '').length > 150 ? '…' : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="quiet">还没有条文。</td></tr>'}</tbody></table></div>`;
  return jump('rules', '条文', D.规则条文.map(x => [x.唯一编号, x.名称]), r.唯一编号) + `<article class="detail"><div class="dochead"><h2>${esc(r.名称)}</h2></div><div class="meta"><span>${esc(r.层级)}</span>${r.条文号 ? `<span class="num">${esc(r.条文号)}</span>` : ''}${r.生效日期 ? `<span class="num">${esc(r.生效日期)} 起施行</span>` : ''}${src(r, '原文')}</div>
  <dl class="facts guide"><div><dt>内容</dt><dd>${br(r.内容)}</dd></div>${r.适用说明 ? `<div><dt>适用说明</dt><dd>${br(r.适用说明)}</dd></div>` : ''}</dl></article>`;
}

/* ---------- 学习与自测 ---------- */
const lTabs = on => tabs([['learn', '学习笔记'], ['quiz', '自测题'], ['unknown', '待核实']], on);
function learn(id) {
  const l = D.文档.filter(d => d.分组 === '学习'), d = l.find(x => x.唯一编号 === id) || l[0];
  return lTabs('learn') + (d ? `<article>${docBody(d)}</article>` : '<p class="quiet">还没有学习笔记。</p>');
}
function quiz() {
  return lTabs('quiz') + (D.自测题.length ? D.自测题.map(x => `<div class="quiz" id="${x.唯一编号}"><h3>${esc(x.题目)}</h3><div class="ans" hidden><p>${br(x.答案)}</p>${x.依据 ? `<p class="quiet" style="font-size:12px">依据：${esc(x.依据)}</p>` : ''}</div><div class="acts"><button data-answer="${x.唯一编号}">看答案</button>${['未学', '模糊', '掌握'].map(v => `<button data-quiz="${x.唯一编号}" data-v="${v}" aria-pressed="${x.掌握情况 === v}">${v}</button>`).join('')}</div></div>`).join('') : '<p class="quiet">还没有自测题。</p>');
}
function unknown() {
  return lTabs('unknown') + `<div class="wide"><table class="cards"><thead><tr><th style="width:24%">事项</th><th>问题</th><th style="width:22%">已检索渠道</th><th style="width:86px">状态</th></tr></thead><tbody>${D.待核实.map(x => `<tr id="${x.唯一编号}"><td>${open('待核实', x.唯一编号, `<b>${esc(x.事项)}</b>`)}</td><td>${esc(x.问题 || '')}</td><td class="quiet" style="font-size:12px">${esc(x.已检索渠道 || '')}</td><td class="m">${state(x.状态)}</td></tr>`).join('') || '<tr><td colspan="4" class="quiet">没有待核实的事项。</td></tr>'}</tbody></table></div>`;
}

/* ---------- 数据维护 ---------- */
function upkeep() {
  const W = INFO.监测 || {}, t = s => s || '还没有';
  const row = (k, v, ok) => `<tr><td style="width:150px" class="quiet">${k}</td><td class="num">${esc(t(v))}</td><td class="m">${v ? '<span class="state go">已更新</span>' : '<span class="state">未记录</span>'}</td></tr>`;
  const fail = (W.没有成功 || []);
  const div = D.财务数据.length ? `<section><div class="sec"><h2>数据来源</h2></div><div class="wide"><table class="cards"><tbody>
  <tr><td style="width:150px" class="quiet">行情</td><td>上海证券交易所日线接口，同花顺 iFinD 和东方财富做备用。三个来源依次尝试，第一个通过价格逻辑校验的采用；上交所没有深圳指数，深证成指和创业板指从 iFinD 开始取。</td></tr>
  <tr><td class="quiet">公告</td><td>巨潮资讯网公告查询接口，共 ${D.公告.length} 份。抓到的公告标题和类别是脚本按关键词规则自动分的，没有对照原文核对。</td></tr>
  <tr><td class="quiet">财务数据</td><td>东方财富财务数据接口，共 ${D.财务数据.length} 条，按报告期挂定期报告原文链接。</td></tr>
  <tr><td class="quiet">质押登记</td><td>巨潮资讯网公开资料页，近 180 天 ${(W.质押登记 || []).length} 条。</td></tr>
  <tr><td class="quiet">分红</td><td>巨潮资讯网历史分红接口，用于标记除权除息日。</td></tr>
  </tbody></table></div></section>` : '';
  return `<section><div class="sec"><h2>自动更新</h2></div>
  <div class="wide"><table><thead><tr><th>项目</th><th style="width:180px">最近成功</th><th style="width:100px">状态</th></tr></thead><tbody>${row('行情', W.行情)}${row('公告', W.公告)}${row('质押登记', W.质押)}${row('分红', W.分红)}<tr><td class="quiet">本次运行</td><td class="num">${esc(t(W.本次运行))}</td><td class="m"><span class="state">—</span></td></tr></tbody></table></div>
  ${fail.length ? `<div class="bad-box" style="margin-top:14px"><b>这次没有更新成功：</b><br>${fail.map(esc).join('<br>')}</div>` : '<p class="quiet" style="margin-top:12px">最近一次运行全部成功。</p>'}
  <p class="quiet" style="margin-top:12px;font-size:12px">定时任务在每个交易日 16:41 和每天 21:47 运行，取不到数据时保留原来的数据，并把原因写在这里。</p></section>
  ${div}
  <section><div class="sec"><h2>核验程度</h2></div><div class="wide"><table class="cards"><tbody>
  <tr><td style="width:110px"><span class="state go">已看原文</span></td><td>看过公告或报告原文，可以当作事实使用。</td></tr>
  <tr><td><span class="state">仅见转载</span></td><td>只在二手渠道见过，没有对照原文。</td></tr>
  <tr><td><span class="state">待核实</span></td><td>还没有核对过，脚本自动抓来的数据默认是这一档。</td></tr>
  <tr><td><span class="state">未查到</span></td><td>在已检索的公开渠道里没有找到，不等于不存在。</td></tr>
  <tr><td><span class="state">自行计算</span></td><td>整理者自己算出来的，不是公司披露的数。</td></tr>
  </tbody></table></div></section>
  <section><div class="sec"><h2>数据截至</h2></div><p>${esc(INFO.数据截至 || '—')}</p></section>`;
}

/* ---------- 该核验的记录 ---------- */
function stalePage() {
  const s = stale();
  return `<div class="sec"><h2>该核验的记录</h2><span class="more">超过 ${SET.核验过期天数 || 30} 天没有核验，或已经过了核查日</span></div>
  <div class="wide"><table class="cards"><thead><tr><th style="width:100px">表</th><th>记录</th><th style="width:110px">最后核验</th><th style="width:100px">状态</th></tr></thead><tbody>${s.map(([t, r]) => `<tr><td class="quiet">${esc(t)}</td><td>${open(t, r.唯一编号, esc(nameOf(t, r)))}</td><td class="m num">${esc(r.最后核验日 || '—')}</td><td class="m">${state(r.状态 || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="quiet">没有需要核验的记录。</td></tr>'}</tbody></table></div>`;
}

/* ---------- 搜索 ---------- */
function search() {
  const kw = (q.value || '').trim(), ws = split(kw);
  if (!ws.length) return '<p class="quiet">输入关键词搜索公告、事项、义务和资料。多个词用空格隔开，要全部命中。</p>';
  const T = [['公告', ['标题', '公告编号', '类别']], ['重大事项', ['简称', '标题', '概述', '对公司的影响']], ['时间线', ['内容', '说明']], ['日历节点', ['标题', '说明']], ['存量义务', ['标题', '说明', '金额']], ['待办', ['标题', '说明']], ['主体', ['主体名称', '与上市公司的关系', '说明']], ['公司概况', ['项目', '内容']], ['历史沿革', ['事件', '事件说明', '公司解释的原因', '对今天的影响']], ['文档', ['标题', '正文']], ['财务数据', ['指标', '报告期', '说明']], ['规则条文', ['名称', '内容']], ['合规指引', ['场景', '现行规则']], ['参考标准', ['情形', '说明']], ['待核实', ['事项', '问题']]];
  const hits = T.map(([t, keys]) => [t, (D[t] || []).filter(r => has(r, ws, keys))]).filter(([, l]) => l.length);
  if (!hits.length) return `<p class="quiet">没有找到含“${esc(kw)}”的记录。</p>`;
  return hits.map(([t, l]) => `<section><div class="sec"><h2>${esc(t)}</h2><span class="more">${l.length} 条</span></div><div class="wide"><table class="cards"><tbody>${l.slice(0, 30).map(r => `<tr><td>${open(t, r.唯一编号, hl(nameOf(t, r), ws))}<span class="sub">${hl(Object.entries(r).filter(([k, v]) => typeof v === 'string' && v.length > 2 && !['唯一编号', '原文链接', '来源', '核验程度', '最后核验日', '收录状态', '自动收录'].includes(k)).map(([, v]) => v).join('　').slice(0, 150), ws)}</span></td></tr>`).join('')}</tbody></table></div>${l.length > 30 ? `<p class="quiet" style="margin-top:8px">只显示前 30 条，共 ${l.length} 条。</p>` : ''}</section>`).join('');
}
