'use strict';
// quote.js：股价和指数。只有每天收盘后的数据，没有盘中价格。图都用 SVG 画，不依赖别的库。

let QT = { 行情: {} };
const QS = { code: 'sh603800', span: '6 个月', mode: '走势', page: 0 };
const SPAN = { '1 个月': 22, '3 个月': 63, '6 个月': 125, '1 年': 245, '3 年': 735, '全部': 9999 };
const bars = c => QT.行情[c]?.日线 || [];
// 每行的顺序：日期、开盘、最高、最低、收盘、成交量（股）、成交额（元）、涨跌额、涨跌幅
const [DT, O, H, L, C, V, A, CH, PC] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const loadQuotes = async () => { QT = await api('quotes').catch(() => QT); };
const px = n => n == null ? '—' : (+n).toFixed(2);
const sign = n => n == null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2);
const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
const ex = d => QT.行情.sh603800?.除权?.[d];
const move = r => r[CH] == null ? (ex(r[DT]) ? '除息日' : '—') : `${sign(r[CH])}（${sign(r[PC])}%）`;
const bigNum = n => n == null ? '—' : n >= 1e12 ? (n / 1e12).toFixed(2) + ' 万亿' : n >= 1e8 ? (n / 1e8).toFixed(2) + ' 亿' : (n / 1e4).toFixed(0) + ' 万';

// 首页的小走势图：近 30 个交易日的收盘价，颜色跟当天涨跌走
function spark(l, id) {
  const p = l.slice(-30).map(r => r[C]); if (p.length < 2) return '';
  const w = 92, h = 62, lo = Math.min(...p), hi = Math.max(...p), k = (hi - lo) || 1, t = tone(l.at(-1)[CH]);
  const pt = p.map((v, i) => `${(i * w / (p.length - 1)).toFixed(1)},${(4 + (hi - v) / k * 38).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" class="${t}" aria-hidden="true"><defs><linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><polygon points="0,56 ${pt} ${w},56" fill="url(#g-${id})"/><polyline points="${pt}" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M0 60.500H${w}" stroke="#e0e0e0" stroke-dasharray="4 3"/></svg>`;
}

function drawChart() {
  const box = $('chart'); if (!box) return;
  const all = bars(QS.code), l = all.slice(-SPAN[QS.span]), W = box.clientWidth || 1000, small = W < 560, R = 52, HP = small ? 220 : 300, HV = small ? 44 : 64, T = 12, gap = 34, w = W - R;
  const cmp = QS.mode === '对比上证', m = cmp ? Object.fromEntries(bars('sh000001').map(r => [r[DT], r[C]])) : {};
  const n = l.length, x = i => n < 2 ? w / 2 : 4 + i * (w - 8) / (n - 1);
  const base = m[l[0]?.[DT]], a = l.map(r => cmp ? (r[C] / l[0][C] - 1) * 100 : r[C]), b = cmp ? l.map(r => m[r[DT]] ? (m[r[DT]] / base - 1) * 100 : null) : [];
  if (!n) { box.innerHTML = '<p class="quiet" style="padding:20px">还没有行情数据。</p>'; return; }
  const vals = QS.mode === 'K 线' ? l.flatMap(r => [r[H], r[L]]) : [...a, ...b.filter(v => v != null)];
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || 1) * .06; lo -= pad; hi += pad;
  const y = v => T + (hi - v) / (hi - lo) * HP;
  const raw = (hi - lo) / 6, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw) || 1, ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const lab = v => cmp ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(step < 1 ? 1 : 0)}%` : v.toFixed(step < .1 ? 2 : step < 1 ? 1 : 0);
  let g = ticks.map(v => `<path d="M0 ${y(v).toFixed(1)}H${w}" stroke="${cmp && Math.abs(v) < 1e-9 ? '#bdbdbd' : '#eee'}"/><text x="${w + 8}" y="${(y(v) + 4).toFixed(1)}">${lab(v)}</text>`).join('');
  const maxLab = small ? 4 : 8; let at = -99, ml = '', prev = l[0][DT].slice(0, 7);
  const months = l.map((r, i) => [r[DT].slice(0, 7), i]).filter(([k]) => k !== prev && (prev = k)), every = Math.max(1, Math.ceil(months.length / maxLab));
  if (months.length < 2) for (let i = 0; i < n; i += Math.max(1, Math.ceil(n / (small ? 4 : 6)))) { if (x(i) < w - 24) ml += `<text x="${x(i).toFixed(1)}" y="${T + HP + 20}"${i ? ' text-anchor="middle"' : ''}>${+l[i][DT].slice(5, 7)}/${+l[i][DT].slice(8)}</text>`; }
  else months.forEach(([k, i], j) => { if (j % every || x(i) - at < 44 || x(i) > w - 30) return; at = x(i); ml += `<path d="M${at.toFixed(1)} ${T + HP}v4" stroke="#bdbdbd"/><text x="${at.toFixed(1)}" y="${T + HP + 20}" text-anchor="middle">${k.slice(5) === '01' || !ml ? `${k.slice(0, 4)}/${+k.slice(5)}` : +k.slice(5) + ' 月'}</text>`; });
  const path = s => s.map((v, i) => v == null ? '' : `${x(i).toFixed(1)},${y(v).toFixed(1)}`).filter(Boolean).join(' '), bw = Math.max(1, Math.min(9, (w - 8) / n * .68));
  let body = '';
  if (QS.mode === 'K 线') body = l.map((r, i) => { const up = r[C] >= r[O], t = y(Math.max(r[O], r[C])), h = Math.max(1, Math.abs(y(r[O]) - y(r[C]))), c = up ? 'var(--up)' : 'var(--down)'; return `<path d="M${x(i).toFixed(1)} ${y(r[H]).toFixed(1)}V${y(r[L]).toFixed(1)}" stroke="${c}"/><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${up && bw > 3 ? '#fff' : c}" stroke="${c}"/>`; }).join('');
  else body = (cmp ? `<polyline points="${path(b)}" stroke="#b09673" stroke-width="2" fill="none"/>` : `<polygon points="${x(0).toFixed(1)},${T + HP} ${path(a)} ${x(n - 1).toFixed(1)},${T + HP}" fill="#a0622d" fill-opacity=".13"/>`) + `<polyline points="${path(a)}" stroke="${cmp ? '#101010' : '#7a4a1f'}" stroke-width="2" fill="none"/>`;
  if (cmp && n > 1) { let ya = y(a.at(-1)), yb = y(b.at(-1) ?? 0); if (Math.abs(ya - yb) < 16) ya < yb ? ya = yb - 16 : ya = yb + 16; body += `<text x="${w - 6}" y="${(ya - 7).toFixed(1)}" text-anchor="end" class="halo" style="fill:#101010;font-weight:700">洪田股份 ${sign(a.at(-1))}%</text><text x="${w - 6}" y="${(yb + 14).toFixed(1)}" text-anchor="end" class="halo" style="fill:#b09673;font-weight:700">上证指数 ${sign(b.at(-1))}%</text>`; }
  // 成交量
  const vmax = Math.max(...l.map(r => r[V])) || 1, vy = v => T + HP + gap + HV - (v / vmax) * HV;
  const vol = l.map((r, i) => `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${vy(r[V]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(T + HP + gap + HV - vy(r[V])).toFixed(1)}" fill="${r[C] >= r[O] ? 'var(--up)' : 'var(--down)'}" opacity=".55"/>`).join('');
  const vlab = `<text x="${w + 8}" y="${T + HP + gap + 10}">${bigNum(vmax)}</text><text x="${w + 8}" y="${T + HP + gap + HV}">成交量</text>`;
  const last = l.at(-1);
  box.innerHTML = `<svg viewBox="0 0 ${W} ${T + HP + gap + HV + 28}" role="img" aria-label="${esc(QT.行情[QS.code]?.名称 || '')} ${esc(QS.span)} ${esc(QS.mode)}图"><title>${esc(QT.行情[QS.code]?.名称 || '')} ${esc(QS.span)}${esc(QS.mode)}</title><desc>${esc(l[0][DT])} 至 ${esc(last[DT])}，收盘 ${px(last[C])}，${move(last)}</desc>${g}${ml}${body}${vol}${vlab}</svg>`;
}

function quotePage() {
  const codes = Object.keys(QT.行情), l = bars(QS.code), r = l.at(-1), all = l.slice().reverse(), per = 20, pg = all.slice(QS.page * per, QS.page * per + per);
  if (!r) return '<p class="quiet">还没有行情数据。</p>';
  const name = QT.行情[QS.code]?.名称 || QS.code, chg = r[CH], pc = r[PC];
  const span = Object.keys(SPAN).map(k => `<button data-q="span" data-v="${k}" aria-pressed="${QS.span === k}">${k}</button>`).join('');
  const mode = ['走势', 'K 线', '对比上证'].map(k => `<button data-q="mode" data-v="${k}" aria-pressed="${QS.mode === k}">${k}</button>`).join('');
  const sel = codes.length > 1 ? `<select data-q="code" aria-label="切换标的">${codes.map(c => `<option value="${c}"${QS.code === c ? ' selected' : ''}>${esc(QT.行情[c].名称)}</option>`).join('')}</select>` : '';
  const rows = pg.map(d => `<tr><td class="num">${d[DT]}</td><td class="r num">${px(d[O])}</td><td class="r num">${px(d[H])}</td><td class="r num">${px(d[L])}</td><td class="r num">${px(d[C])}</td><td class="r num ${tone(d[CH])}">${d[CH] == null ? (ex(d[DT]) ? '除息日' : '—') : sign(d[CH])}</td><td class="r num ${tone(d[PC])}">${d[PC] == null ? '—' : sign(d[PC]) + '%'}</td><td class="r num">${bigNum(d[V])}</td><td class="r num">${bigNum(d[A])}</td></tr>`).join('');
  const pages = Math.ceil(all.length / per);
  return `<div class="sec"><h2>${esc(name)}</h2><span class="quiet">${esc(QT.行情[QS.code].来源)} · ${esc(r[DT])} 收盘</span></div>
  <div class="qbar">${sel}<span class="quiet">区间</span>${span}<span class="quiet">画法</span>${mode}</div>
  <div id="chart"></div>
  <section style="margin-top:26px"><div class="sec"><h2>每日行情</h2><span class="more">共 ${all.length} 个交易日</span></div>
  <div class="wide"><table id="qtable"><thead><tr><th>日期</th><th class="r">开盘</th><th class="r">最高</th><th class="r">最低</th><th class="r">收盘</th><th class="r">涨跌额</th><th class="r">涨跌幅</th><th class="r">成交量</th><th class="r">成交额</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="pager"><button data-qpage="-1"${QS.page ? '' : ' disabled'}>上一页</button><span>第 ${QS.page + 1} / ${pages} 页</span><button data-qpage="1"${QS.page + 1 < pages ? '' : ' disabled'}>下一页</button></div>
  <p class="quiet" style="margin-top:12px;font-size:12px">只有收盘后的数据，没有盘中价格。除权除息日不显示涨跌，因为直接用前一日收盘价相减会算错。</p></section>`;
}
