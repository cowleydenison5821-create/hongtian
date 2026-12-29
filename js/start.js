'use strict';
// start.js：导航、切换页面和点击处理。

// 左侧导航：[分组名, [[地址, 名称], …]]
const NAV = [
  ['', [['home', '工作台'], ['quote', '股价行情']]],
  ['日常', [['announcements', '公告'], ['matters', '重大事项'], ['calendar', '节点日历'], ['duties', '存量义务'], ['todos', '待办']]],
  ['公司', [['company', '一页速览'], ['doc-历史沿革', '历史沿革'], ['doc-股权治理', '股权治理'], ['finance', '财务与监管'], ['bonds', '债券'], ['doc-核心问题', '核心问题'], ['entities', '关联主体']]],
  ['参考', [['guides', '合规指引'], ['learn', '学习与自测'], ['upkeep', '数据维护']]]
];
// 地址 → [页面函数, 左侧亮哪一项, 标题]
const VIEW = {
  home: [home, 'home', '工作台'], quote: [quotePage, 'quote', '股价行情'],
  announcements: [announcements, 'announcements', '公告'],
  matters: [matters, 'matters', '重大事项'], calendar: [calendar, 'calendar', '节点日历'],
  duties: [duties, 'duties', '存量义务'], todos: [todos, 'todos', '待办'], stale: [stalePage, 'home', '该核验的记录'],
  company: [company, 'company', '一页速览'], finance: [finance, 'finance', '财务与监管'], bonds: [bonds, 'bonds', '债券'], entities: [entities, 'entities', '关联主体'],
  guides: [guides, 'guides', '合规指引'], amounts: [amounts, 'guides', '合规指引'], rules: [rulesPage, 'guides', '合规指引'],
  learn: [learn, 'learn', '学习与自测'], quiz: [quiz, 'learn', '学习与自测'], unknown: [unknown, 'learn', '学习与自测'], upkeep: [upkeep, 'upkeep', '数据维护'],
  search: [search, '', '搜索']
};
for (const g of ['历史沿革', '股权治理', '核心问题']) VIEW['doc-' + g] = [g === '历史沿革' ? pastPage : id => docs(g, id), 'doc-' + g, g];
// 记录本身属于哪一页：点链接时跳到它所在的页面
const HOME_OF = { 重大事项: 'matters', 时间线: 'matters', 公告: 'announcements', 日历节点: 'calendar', 存量义务: 'duties', 待办: 'todos', 主体: 'entities', 债券: 'bonds', 公司概况: 'company', 历史沿革: 'doc-历史沿革', 财务数据: 'finance', 规则条文: 'rules', 合规指引: 'guides', 参考基数: 'amounts', 参考标准: 'amounts', 自测题: 'quiz', 待核实: 'unknown', 分类规则: 'upkeep' };
// 这些记录本身就有整页内容，点链接不用再弹右侧面板
const FULL = ['重大事项', '时间线', '历史沿革', '文档', '合规指引', '规则条文', '自测题'];
// 地址里带条件时的写法：#duties?state=履行中
const FILTER_OF = { duties: 'duty', announcements: 'ann', calendar: 'cal', matters: 'mat', todos: 'todo' };

let view = 'home', arg = '', NAME = '洪田股份公开资料工作台';
function route() {
  const [h, qs] = decodeURIComponent(location.hash.slice(1)).split('?'), ps = Object.fromEntries(new URLSearchParams(qs || ''));
  if (Object.hasOwn(VIEW, h || 'home')) {
    const v = h || 'home';
    if (qs && FILTER_OF[v]) filter[FILTER_OF[v]] = { page: 0, ...ps };
    if (v === 'quote' && QT.行情[ps.code]) { if (QS.code !== ps.code) QS.page = 0; QS.code = ps.code; if (QS.mode === '对比上证' && ps.code !== 'sh603800') QS.mode = '走势'; } else if (v === 'quote' && !qs) QS.code = 'sh603800';
    return [v, ''];
  }
  const t = tableOf(h);
  if (t === '文档') { const g = rec(t, h)?.分组; return [{ 一页速览: 'company', 财务与监管: 'finance', 债券: 'bonds', 学习: 'learn' }[g] || 'doc-' + g, h]; }
  return t ? [HOME_OF[t] || 'home', h] : ['home', ''];
}
function side(on) {
  const cur = h => h === on ? ' aria-current="page"' : '';
  $('nav').innerHTML = NAV.map(([g, l]) => `${g ? `<h2>${g}</h2>` : ''}${l.map(([h, t]) => `<a href="#${h}"${cur(h)}>${t}</a>`).join('')}`).join('');
  document.querySelectorAll('.dock a').forEach(a => a.getAttribute('href') === '#' + on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const r = bars('sh603800').at(-1), p = $('px'); p.hidden = !r;
  if (r) { p.className = 'px ' + tone(r[CH]); p.innerHTML = `<b>${px(r[C])}</b>${r[CH] == null ? move(r) : sign(r[PC]) + '%'}`; p.title = `${r[DT]} 收盘`; }
  const W = INFO.监测 || {}, t = s => s ? esc(s.slice(5, 16)) : '还没有';
  $('asof').innerHTML = `<div><dt>行情</dt><dd>${r ? r[DT].slice(5) + ' 收盘' : '还没有'}</dd></div><div><dt>公告更新</dt><dd>${t(W.公告)}</dd></div><div><dt>资料核验</dt><dd>${esc((INFO.数据截至 || '').slice(5) || '—')}</dd></div>`;
}
function draw() {
  const [fn, on, title] = VIEW[view] || VIEW.home;
  main.innerHTML = fn(arg);
  $('title').textContent = title; const d = iso(now()); $('sub').textContent = view === 'home' ? `${+d.slice(0, 4)} 年 ${md(d)} ${week(d)}` : '';
  document.title = title === '工作台' ? NAME : `${title} - ${NAME}`;
  side(on); tip.hidden = true;
  if (view === 'quote') drawChart();
  const tab = main.querySelector('.tabs [aria-current]'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft + tab.offsetWidth - tab.parentElement.clientWidth + 60; // 标签多时，让当前这个露出来
}
const menu = on => { $('side').classList.toggle('on', on); $('more').setAttribute('aria-expanded', on); };
function show(typing) {
  menu(false);
  const same = view; [view, arg] = route();
  if (view !== 'search' && !typing) q.value = '';
  draw();
  const t = tableOf(arg), el = arg && !['matters', 'guides'].includes(view) && $(arg);
  // 用链接直接打开某一条时，把它的内容也展开
  if (arg && t && !FULL.includes(t) && rec(t, arg)) setTimeout(() => openDrawer(t, arg), 0);
  if (t === '历史沿革' && el) return el.scrollIntoView({ block: 'start' });
  if (t === '文档' && !typing && view !== 'doc-历史沿革') { if (view === 'bonds') main.querySelector('.tabs')?.scrollIntoView(); else scrollTo(0, 0); return; }
  if (el) el.scrollIntoView({ block: t === '文档' ? 'start' : 'center' }); else if (!typing && !(same === view && view === 'quote')) scrollTo(0, 0);
}

const toSearch = () => { if (!D.公告) return; if (location.hash === '#search') { view = 'search'; draw(); } else if (q.value.trim()) location.hash = 'search'; };
$('form').addEventListener('submit', e => { e.preventDefault(); toSearch(); });
q.addEventListener('input', e => { if (!e.isComposing) toSearch(); });
q.addEventListener('compositionend', toSearch);
$('more').addEventListener('click', () => menu(!$('side').classList.contains('on')));

function onFilter(e) {
  const { p, f } = e.target.dataset; if (!p || !f) return;
  F(p)[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; F(p).page = 0;
  const at = e.target.selectionStart; draw();
  const again = main.querySelector(`[data-p="${p}"][data-f="${f}"]`); if (!again) return;
  again.focus(); if (f === 'kw' && at != null) again.setSelectionRange(at, at);
}
main.addEventListener('input', e => { if (e.target.type === 'search' && !e.isComposing) onFilter(e); });
main.addEventListener('compositionend', onFilter);
main.addEventListener('change', e => {
  const d = e.target.dataset;
  if ('jump' in d) { location.hash = e.target.value; return; }
  if (d.q === 'code') { QS.code = e.target.value; QS.page = 0; draw(); return; }
  if (e.target.type !== 'search') onFilter(e);
});
main.addEventListener('click', async e => {
  const era = e.target.closest('[data-era]'); if (era) { e.preventDefault(); return $('era-' + era.dataset.era).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  const b = e.target.closest('button,[data-open]'); if (!b) return; const d = b.dataset;
  if (d.fold) { F(d.fold).fold = !F(d.fold).fold; return draw(); }
  if (d.open) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); openDrawer(d.open, d.id); }
  else if (d.page) { const p = Object.keys(filter).find(k => filter[k].page !== undefined) || 'ann'; filter[p].page = Math.max(0, (filter[p].page || 0) + +d.page); draw(); scrollTo(0, 0); }
  else if (d.clear) { filter[d.clear] = { page: 0 }; draw(); }
  else if (d.answer) { const a = $(d.answer).querySelector('.ans'); a.hidden = !a.hidden; b.textContent = a.hidden ? '看答案' : '收起答案'; }
  else if (d.q) { QS[d.q] = d.v; QS.page = 0; draw(); }
  else if (d.qpage) { QS.page = Math.max(0, QS.page + +d.qpage); draw(); }
  else if (d.fin) { F('fin')[d.fin] = d.v; draw(); }
});
const showTip = e => {
  const t = e.target.closest?.('[data-tip]'); if (!t) { tip.hidden = true; return; }
  tip.innerHTML = `<b>${esc(t.dataset.tip)}</b>${esc(t.dataset.tip2)}`; tip.hidden = false;
  const r = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), innerWidth - w - 8) + 'px';
  tip.style.top = (r.top - h - 10 > 8 ? r.top - h - 10 : r.bottom + 10) + 'px';
};
main.addEventListener('mouseover', showTip); main.addEventListener('focusin', showTip); main.addEventListener('mouseleave', () => { tip.hidden = true; });
addEventListener('hashchange', () => { if (!D.公告) return; if (drawer.open) shut(); show(location.hash === '#search'); });
addEventListener('resize', () => { if (view === 'quote') drawChart(); });

load().then(() => { show(false); }).catch(e => { main.innerHTML = `<p class="bad">${esc(e.message)}</p>`; });
