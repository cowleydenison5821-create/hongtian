'use strict';
// home.js：首页。先看股价和四个数字，再看接下来的日子、在途事项和新公告。

// 时间轴：左起两个月前，右到五个月后
function axis() {
  const t = new Date(now()), M = k => Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + k, 1), a = M(-2), b = M(5) + 6 * DAY;
  const pos = x => (x - a) / (b - a) * 100, tp = pos(now()), inR = d => isDate(d) && utc(d) >= a && utc(d) < b;
  const months = Array.from({ length: 7 }, (_, i) => new Date(M(i - 2)));
  const grid = months.slice(1).map(m => `<i class="grid" style="left:${pos(+m)}%"></i>`).join('') + `<i class="today" style="left:${tp}%"></i>`;
  const head = `<div class="lane scale"><span></span><div class="track">${months.map((m, i) => `<span${tp - pos(+m) > 0 && tp - pos(+m) < 15 ? ' class="near"' : ''} style="left:${pos(+m)}%">${i === 0 || m.getUTCMonth() === 0 ? m.getUTCFullYear() + ' 年 ' : ''}${m.getUTCMonth() + 1} 月</span>`).join('')}<span class="today-l" style="left:${tp}%">今天</span></div></div>`;
  const nodes = kind => {
    let last = -99;
    return D.日历节点.filter(c => (c.分类 || '其他') === kind && ['未开始', '进行中'].includes(c.状态) && inR(c.节点日期) && utc(c.节点日期) >= now()).map(c => {
      const p = pos(utc(c.节点日期)), show = p - last > 3.8; if (show) last = p;
      return `<a class="nd ${c.日期性质 === '法定截止' ? 'law' : ''}" href="#${c.唯一编号}" data-open="日历节点" data-id="${c.唯一编号}" style="left:${p}%" aria-label="${esc(c.节点日期 + ' ' + c.标题)}" ${tipAttr(`${md(c.节点日期)} ${c.日期性质}`, c.标题)}></a>${show ? `<span class="dl num" style="left:${p}%">${+c.节点日期.slice(5, 7)}/${+c.节点日期.slice(8, 10)}</span>` : ''}`;
    }).join('');
  };
  const groups = uniq(D.重大事项.filter(live).map(m => m.分组 || '其他'));
  const drawn = new Set();
  const rows = groups.flatMap(g => D.重大事项.filter(m => (m.分组 || '其他') === g && live(m))).map(m => {
    const s = isDate(m.开始日) ? Math.max(pos(utc(m.开始日)), 0) : tp - 4, stop = m.状态 === '中止', first = !drawn.has(m.分组); drawn.add(m.分组);
    const evs = D.时间线.filter(e => e.所属事项 === m.唯一编号 && inR(e.日期));
    const wait = first && D.日历节点.find(c => c.分类 === m.分组 && !isDate(c.节点日期) && c.状态 === '进行中');
    return `<div class="lane"><a href="#${m.唯一编号}"><b>${esc(m.简称)}</b>${state(m.状态)}</a><div class="track">${grid}<i class="run ${stop ? 'stop' : ''}" style="left:${s}%;width:${Math.max(tp - s, 0)}%"></i>${evs.map(e => `<a class="ev ${stop && /中止/.test(e.内容) ? 'stop' : ''}" href="#${m.唯一编号}" style="left:${pos(utc(e.日期))}%" aria-label="${esc(e.日期 + ' ' + e.内容)}" ${tipAttr(md(e.日期), e.内容)}></a>`).join('')}${first ? nodes(m.分组) : ''}${wait && tp < 60 ? `<a class="open note" href="#${wait.唯一编号}" data-open="日历节点" data-id="${wait.唯一编号}" style="left:${tp + 1.5}%">${esc(wait.标题.replace(/^[^：]*：/, '').split('，')[0].slice(0, 30))}</a>` : ''}</div></div>`;
  }).join('') + ['定期报告', '债券', '授权与协议', '其他'].filter(k => !drawn.has(k)).map(k => { const n = nodes(k); return n ? `<div class="lane"><a href="#calendar?kind=${encodeURIComponent(k)}"><b>${k}</b></a><div class="track">${grid}${n}</div></div>` : ''; }).join('');
  if (!rows) return '<p class="quiet">这几个月没有在途事项和节点。</p>';
  return `<div class="axis">${head}${rows}</div><div class="legend"><span><i class="run"></i>在途事项</span><span><i></i>已披露的进展</span><span><i class="hollow"></i>还没到的节点</span><span><i class="hollow law"></i>法定截止</span><span><i class="today"></i>今天</span></div>`;
}

// 最新报告期的四个数字
function kpis() {
  const l = D.财务数据; if (!l.length) return '';
  const ps = uniq(l.map(x => x.报告期)).sort(), p = ps.at(-1);
  const get = (name, cat) => l.find(x => x.指标 === name && x.报告期 === p && (!cat || x.分类 === cat));
  const items = [['营业总收入', '利润表', v => money(v)], ['归属于母公司股东的净利润', '利润表', v => money(v)], ['加权净资产收益率', '每股与收益率', v => (+v).toFixed(2) + '%'], ['资产负债率', '计算指标', v => (+v).toFixed(2) + '%']];
  return items.map(([n, c, f]) => { const x = get(n, c); return `<div><span title="${esc(n)}">${esc(n.replace('归属于母公司股东的', '归母'))}</span><b class="${x && /净利润|收益率/.test(n) && +x.数值 < 0 ? 'down' : ''}">${x ? f(x.数值) : '—'}</b><span>${esc(p)}</span></div>`; }).join('');
}

function home() {
  const l = bars('sh603800'), r = l.at(-1);
  const quote = r ? `<a class="quote" href="#quote"><div class="now"><b class="${tone(r[CH])}">${px(r[C])}</b><span class="${tone(r[CH])}">${move(r)}</span><span class="sub">${r[DT]} 收盘</span></div><div class="spark">${spark(l, 'home')}</div></a>` : '<div class="quote"><p class="quiet">还没有行情数据。</p></div>';
  const soon = D.日历节点.filter(c => ['未开始', '进行中'].includes(c.状态) && isDate(c.节点日期) && daysTo(c.节点日期) >= 0 && daysTo(c.节点日期) <= (+SET.提醒提前天数 || 14)).sort((a, b) => a.节点日期.localeCompare(b.节点日期));
  const going = D.重大事项.filter(live);
  const news = kept().slice(0, 12);
  const st = stale();
  return `${st.length ? `<div class="warn"><a href="#stale">有 ${st.length} 条在途记录超过 ${SET.核验过期天数 || 30} 天没有核验，去看看</a></div>` : ''}
  <div class="hero">${quote}<div class="kpis">${kpis()}</div></div>
  <section><div class="sec"><h2>接下来的日子</h2><a class="more" href="#calendar">全部节点</a></div>${axis()}</section>
  <section><div class="sec"><h2>在途事项</h2><a class="more" href="#matters">全部 ${D.重大事项.length} 项</a></div>
  ${going.length ? `<div class="wide"><table class="cards"><tbody>${going.map(m => `<tr><td>${open('重大事项', m.唯一编号, `<b>${esc(m.简称)}</b>`)}<span class="sub">${esc(m.标题)}</span></td><td class="m">${state(m.状态)}</td><td class="m num">${esc(m.开始日 || '')}</td><td>${esc(m.概述 || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="quiet">没有在途事项。</p>'}</section>
  ${soon.length ? `<section><div class="sec"><h2>两周内</h2></div><div class="wide"><table><tbody>${soon.map(c => `<tr><td class="m num">${c.节点日期}</td><td class="m"><span class="tag">${esc(c.日期性质)}</span></td><td>${open('日历节点', c.唯一编号, esc(c.标题))}</td><td class="m num quiet">${left(c.节点日期)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  <section><div class="sec"><h2>最新公告</h2><a class="more" href="#announcements">全部 ${kept().length} 份</a></div>
  <div class="wide"><table><tbody>${news.map(a => `<tr><td class="m num">${a.公告披露日}</td><td class="m"><span class="tag">${esc(a.类别)}</span></td><td>${out(a.原文链接, hl(short(a.标题), []), 'open')}${trust(a)}${a.自动收录 ? '<span class="sub">自动收录，未核对</span>' : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
}
