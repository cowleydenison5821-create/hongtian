// 渲染自检：不开浏览器，直接在 Node 里跑各个页面函数，看有没有抛错、输出是否为空。
// 用法：node tools/check.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.dirname(__dirname);
const J = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f + '.json'), 'utf8'));

const meta = J('meta'), schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema.json'), 'utf8'));
const 表 = {};
for (const t of Object.keys(schema.表)) 表[t] = meta.文件[t] ? (fs.existsSync(path.join(ROOT, 'data', meta.文件[t] + '.json')) ? J(meta.文件[t]) : []) : [];

// 极简 DOM 替身
const el = () => ({ innerHTML: '', textContent: '', hidden: false, className: '', title: '', value: '', dataset: {}, style: {}, classList: { toggle() {}, add() {} },
  addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, scrollIntoView() {}, focus() {}, setSelectionRange() {}, close() {}, showModal() {}, open: false, clientWidth: 1000, offsetWidth: 0, offsetLeft: 0 });
const store = {};
const ctx = {
  console, Date, Math, JSON, Object, Array, String, Number, RegExp, Promise, Set, Map, isFinite, parseInt, parseFloat, decodeURIComponent, encodeURIComponent, URLSearchParams, Error,
  document: { getElementById: id => store[id] || (store[id] = el()), querySelectorAll: () => [], querySelector: () => null, body: el(), title: '', activeElement: null },
  location: { hash: '', href: 'http://localhost/' }, innerWidth: 1280, scrollTo() {}, addEventListener() {}, matchMedia: () => ({ matches: false }), fetch: async () => ({ ok: true, json: async () => ({}) })
};
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);

const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx, { filename: f });
// 按页面加载顺序跑，和 index.html 里一样
for (const f of ['core.js', 'quote.js', 'home.js', 'pages.js', 'view.js', 'readonly.js', 'start.js']) {
  try { run(f); } catch (e) { console.log(`✗ 加载 ${f} 失败：${e.message}`); process.exit(1); }
}
// 填数据，模拟 load()
vm.runInContext(`
  SCHEMA = ${JSON.stringify(schema)};
  D = ${JSON.stringify(表)};
  SET = ${JSON.stringify(meta.设置)};
  INFO = { 表: D, 设置: SET, 监测: ${JSON.stringify(J('watch'))}, 数据截至: ${JSON.stringify(meta.数据截至)} };
  QT = ${JSON.stringify(J('quotes'))};
  D.公告.sort((a, b) => b.公告披露日.localeCompare(a.公告披露日) || b.唯一编号.localeCompare(a.唯一编号));
  D.日历节点.sort((a, b) => dated(a.节点日期).localeCompare(dated(b.节点日期)));
  D.时间线.sort((a, b) => a.日期.localeCompare(b.日期));
  D.历史沿革.sort((a, b) => a.日期.localeCompare(b.日期));
  D.文档.sort((a, b) => (a.排序 || '').localeCompare(b.排序 || ''));
  D.合规指引.sort((a, b) => (a.排序 || '').localeCompare(b.排序 || ''));
`, ctx);

const pages = {
  '首页': 'home', '行情': 'quotePage', '公告': 'announcements', '重大事项': 'matters', '节点日历': 'calendar',
  '存量义务': 'duties', '待办': 'todos', '一页速览': 'company', '历史沿革': 'pastPage', '财务与监管': 'finance',
  '债券': 'bonds', '关联主体': 'entities', '合规指引': 'guides', '参考金额': 'amounts', '规则条文': 'rulesPage',
  '学习笔记': 'learn', '自测题': 'quiz', '待核实': 'unknown', '数据维护': 'upkeep', '该核验的记录': 'stalePage', '搜索': 'search'
};
let bad = 0;
console.log('页面渲染自检\n' + '='.repeat(46));
// 搜索页要先给关键词
vm.runInContext(`document.getElementById('q').value = '质押'`, ctx);
for (const [name, fn] of Object.entries(pages)) {
  try {
    const out = vm.runInContext(`${fn}('')`, ctx);
    const len = (out || '').length;
    const undef = /undefined|NaN|\[object Object\]/.test(out || '');
    // 短输出只有一种情况是正常的：这一页确实没有数据，页面给了明确提示
    const emptyOk = len <= 80 && /还没有|没有存续|没有符合|没有需要|没有待核实/.test(out || '');
    const tag = (len > 80 || emptyOk) && !undef ? '✓' : '✗';
    if (tag === '✗') bad++;
    console.log(`${tag} ${name.padEnd(10, '　')} ${String(len).padStart(7)} 字符${undef ? '  含 undefined/NaN' : ''}${emptyOk ? '  （无数据，提示正常）' : len <= 80 ? '  输出过短' : ''}`);
  } catch (e) { bad++; console.log(`✗ ${name.padEnd(10, '　')} 抛错：${e.message}`); }
}
vm.runInContext(`document.getElementById('q').value = ''`, ctx);
// 详情抽屉
console.log('\n详情抽屉\n' + '='.repeat(46));
for (const [t, id] of [['公告', 表.公告[0]?.唯一编号], ['重大事项', 表.重大事项[0]?.唯一编号], ['财务数据', 表.财务数据[0]?.唯一编号], ['历史沿革', 表.历史沿革[0]?.唯一编号], ['主体', 表.主体[0]?.唯一编号], ['存量义务', 表.存量义务[0]?.唯一编号], ['日历节点', 表.日历节点[0]?.唯一编号], ['文档', 表.文档[0]?.唯一编号], ['参考基数', 表.参考基数[0]?.唯一编号], ['自测题', 表.自测题[0]?.唯一编号], ['待核实', 表.待核实[0]?.唯一编号]]) {
  if (!id) { console.log(`- ${t.padEnd(8, '　')} 没有数据，跳过`); continue; }
  try {
    const out = vm.runInContext(`viewHTML(${JSON.stringify(t)}, ${JSON.stringify(id)})`, ctx);
    const undef = /undefined|NaN|\[object Object\]/.test(out || '');
    console.log(`${out && out.length > 50 && !undef ? '✓' : '✗'} ${t.padEnd(8, '　')} ${id.padEnd(14)} ${String((out || '').length).padStart(6)} 字符${undef ? '  含 undefined/NaN' : ''}`);
    if (!out || out.length <= 50 || undef) bad++;
  } catch (e) { bad++; console.log(`✗ ${t.padEnd(8, '　')} 抛错：${e.message}`); }
}
// 图表
console.log('\n图表\n' + '='.repeat(46));
try {
  const svg = vm.runInContext(`(() => { const box = document.getElementById('chart'); box.clientWidth = 1000; drawChart(); return box.innerHTML; })()`, ctx);
  console.log(`${svg && svg.includes('<svg') ? '✓' : '✗'} 行情主图 ${String((svg || '').length).padStart(6)} 字符`);
  if (!svg || !svg.includes('<svg')) bad++;
} catch (e) { bad++; console.log('✗ 行情主图抛错：' + e.message); }
try {
  const sp = vm.runInContext(`spark(bars('sh603800'), 't')`, ctx);
  console.log(`${sp && sp.includes('<svg') ? '✓' : '✗'} 首页小走势图 ${String((sp || '').length).padStart(6)} 字符`);
  if (!sp || !sp.includes('<svg')) bad++;
} catch (e) { bad++; console.log('✗ 小走势图抛错：' + e.message); }
// 数据体检
console.log('\n数据体检\n' + '='.repeat(46));
const all = Object.entries(表);
let orphan = 0;
for (const [t, rows] of all) {
  const S = schema.表[t], ids = new Set(rows.map(r => r.唯一编号));
  for (const r of rows) for (const [k, f] of Object.entries(S.字段)) {
    if (f.型 !== '关联' || !Array.isArray(r[k])) continue;
    for (const i of r[k]) if (!表[f.表]?.some(x => x.唯一编号 === i)) { orphan++; if (orphan < 6) console.log(`  ✗ ${t} ${r.唯一编号} 的 ${k} 指向不存在的 ${f.表} ${i}`); }
  }
}
console.log(`${orphan ? '✗' : '✓'} 关联引用：${orphan ? orphan + ' 处指向不存在的记录' : '全部有效'}`);
if (orphan) bad++;
const dup = all.filter(([t, rows]) => new Set(rows.map(r => r.唯一编号)).size !== rows.length);
console.log(`${dup.length ? '✗' : '✓'} 唯一编号：${dup.length ? dup.map(([t]) => t).join('、') + ' 有重复' : '无重复'}`);
if (dup.length) bad++;
const badId = all.filter(([t, rows]) => rows.some(r => !String(r.唯一编号 || '').startsWith(schema.表[t].前缀 + '-')));
console.log(`${badId.length ? '✗' : '✓'} 编号前缀：${badId.length ? badId.map(([t]) => t).join('、') + ' 不符' : '全部符合 schema'}`);
if (badId.length) bad++;
const noLink = 表.财务数据.filter(r => !r.原文链接).length;
console.log(`- 财务数据 ${表.财务数据.length} 条，其中 ${noLink} 条没有原文链接（多为计算指标）`);
console.log(`- 公告 ${表.公告.length} 份，重大事项 ${表.重大事项.length} 项，时间线 ${表.时间线.length} 条，历史沿革 ${表.历史沿革.length} 个节点`);
console.log('\n' + (bad ? `共 ${bad} 处问题` : '全部通过'));
process.exit(bad ? 1 : 0);
