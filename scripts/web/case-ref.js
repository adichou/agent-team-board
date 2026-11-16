'use strict';
// REQ-20261107-001 测试用例引用块增强层（模式对齐 md-rich.js）：条目详情「测试用例」页签渲染后
// 把 code-ref-js / code-ref-java / code-ref-swift 围栏替换为方法源码引用卡片。
// - 解析：围栏内 JSON（path/method 必填且为非空字符串）；JSON 无效或字段缺失 → 块级错误卡，
//   其余块与整页不受影响。语言由围栏后缀决定（js/java/swift），JSON 内不填 language 与行号。
// - 源码：GET /api/testing/case-source（服务端按看板当前所选项目根解析唯一方法，返回紧邻
//   方法级注释 + 方法原文）；文件不存在/路径越界/方法缺失或不唯一/解析失败 → 块级错误卡。
//   每次页签激活重新渲染重新读取，不使用文档缓存（代码移位后仍定位当前源码）。
// - 运行（仅 runnable 的 JS 块）：POST /api/testing/case-run → 状态机 空闲→运行中（按钮禁用
//   防重复）→ 通过（绿色 ✓，可再次运行）/ 失败（「错误详情」tips）。再次运行先清除上次结果；
//   运行状态挂在各自卡片元素上，不同块/条目/项目互不串联；结果不改变条目状态。
// - 运行全部（页签内存在可运行 JS 卡时，工具栏挂在条目详情头部需求标题行右侧宿主，靠右
//   对齐；页签切换由 app.js 清空宿主）：按文档顺序逐卡复用同一
//   case-run 接口真实运行（Java/Swift 卡不参与），运行中工具栏与全部运行按钮禁用、进度
//   逐卡推进；结果逐卡归属（与单跑同态）。完成后存在失败时显示 ↑/↓ 失败导航：按当前失败
//   集循环跳转（wrap-around）、scrollIntoView 滚动定位并短暂高亮（cr-flash）；失败集按
//   data-runall-result 标记实时求值（单跑复跑后导航随之自愈），全部通过时导航隐藏。页签
//   重渲染（容器摘除）即中止未完成的批量循环。
// - 测试覆盖率页签（enhanceCoverage，独立于用例页签）：展示条目 coverage-report.md 全文
//   （纯文本 pre）或空态指引；头部宿主挂「生成覆盖率报告」工具栏——POST /api/testing/
//   case-coverage（运行范围由服务端按条目 test-cases.md 的 code-ref-js 引用解析，Node 内置
//   --experimental-test-coverage 整体运行），报告（头部元信息 + 完整输出）写入条目目录并经
//   系统内部通道自动提交（仅该文件、不 push）；多次生成覆盖原文件再次提交，内容无差异跳过；
//   完成后重读最新报告重渲染。
// - 提示文案插入时经 ATBI18N.t() 现算（同 md-rich 先例）；同时作为普通脚本 / Node ESM 导入
//   （globalThis.ATBCaseRef 供测试直测纯函数）。

function f_t99(s) {
  try { const I = globalThis.ATBI18N; return I && typeof I.t === 'function' ? I.t(s) : s; } catch { return s; }
}

// 围栏 class → 语言（language-code-ref-<lang>）；不支持的围栏后缀返回 null（不处理）。
function f_langOf(code) {
  const cls = (typeof code.getAttribute === 'function' && code.getAttribute('class')) || '';
  const m = /(?:^|\s)language-code-ref-(js|java|swift)\b/i.exec(cls);
  return m ? m[1].toLowerCase() : null;
}

// 围栏内文本 → { path, method }；JSON 无效或字段缺失返回 null。
function f_parseRef(text) {
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (typeof parsed.path !== 'string' || !parsed.path.trim()) return null;
  if (typeof parsed.method !== 'string' || !parsed.method.trim()) return null;
  return { path: parsed.path, method: parsed.method };
}

// ---------- DOM 构造 ----------

function f_el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function f_errorCard(message) {
  const card = f_el('div', 'coderef');
  const head = f_el('div', 'cr-head');
  head.appendChild(f_el('span', 'cr-lang', f_t99('引用块')));
  card.appendChild(head);
  const err = f_el('div', 'cr-error');
  err.appendChild(f_el('span', 'ico', '⚠'));
  err.appendChild(f_el('span', '', message));
  card.appendChild(err);
  return card;
}

// 高亮源码块：hljs 缺失或语言不支持时静默降级为纯文本，不阻断展示。
function f_codeBlock(source, lang) {
  const pre = f_el('pre', 'cr-code');
  const code = f_el('code', `language-${lang}`);
  code.setAttribute('data-lang', lang);
  code.textContent = source;
  pre.appendChild(code);
  try {
    if (globalThis.hljs && globalThis.hljs.getLanguage(lang)) globalThis.hljs.highlightElement(code);
  } catch (error) { console.warn('coderef 源码高亮失败（保留纯文本展示，不阻断渲染）', error); }
  return pre;
}

// ---------- 引用卡片 ----------

function f_buildCard(pre, lang, ref, opts, entries, onSettle) {
  const project = opts.project || '';
  const q = new URLSearchParams({ project, path: ref.path, method: ref.method, lang });
  const card = f_el('div', 'coderef');
  card.setAttribute('data-path', ref.path);
  card.setAttribute('data-method', ref.method);
  const head = f_el('div', 'cr-head');
  const title = f_el('span', 'cr-title');
  title.appendChild(f_el('span', 'cr-path', ref.path));
  title.appendChild(f_el('span', 'cr-sep', '·'));
  title.appendChild(f_el('span', 'cr-method', ref.method));
  head.appendChild(title);
  head.appendChild(f_el('span', 'cr-lang', { js: 'JS', java: 'Java', swift: 'Swift' }[lang] || lang));
  const acts = f_el('span', 'cr-acts');
  const state = f_el('span', 'cr-state');
  acts.appendChild(state);
  head.appendChild(acts);
  card.appendChild(head);
  pre.replaceWith(card);
  const entry = { card, runBtn: null, state, ref };
  entries.push(entry);
  fetch(`/api/testing/case-source?${q}`).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `${r.status}`);
    if (!card.isConnected) return;
    card.appendChild(f_codeBlock(body.code || '', lang));
    if (body.runnable === true && lang === 'js') {
      const runBtn = f_el('button', 'btn small cr-run');
      runBtn.type = 'button';
      runBtn.textContent = f_t99('运行');
      runBtn.addEventListener('click', () => f_startRun(entry, opts));
      acts.insertBefore(runBtn, state);
      entry.runBtn = runBtn;
    }
  }).catch((e) => {
    if (!card.isConnected) return;
    card.classList.add('cr-broken');
    card.appendChild(f_errorCardInner(f_t99(`引用错误：无法解析方法源码（${e.message || ''}）。`)));
  }).finally(() => { if (onSettle) onSettle(); });
  return card;
}

function f_errorCardInner(message) {
  const err = f_el('div', 'cr-error');
  err.appendChild(f_el('span', 'ico', '⚠'));
  err.appendChild(f_el('span', '', message));
  return err;
}

// ---------- JS 单用例运行（单跑与运行全部共用） ----------

// 单用例运行请求：返回解析后的运行结果体；非 2xx 或网络异常按错误抛出。
async function f_requestRun(ref, opts) {
  const q = new URLSearchParams({ project: opts.project || '' });
  const r = await fetch(`/api/testing/case-run?${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: ref.path, method: ref.method }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `${r.status}`);
  return body;
}

// 当前卡运行按钮的运行中态切换（on：禁用 + 「运行中…」；off：恢复「运行」可再次运行）。
function f_setCardRunning(entry, on) {
  const runBtn = entry.runBtn;
  if (!runBtn) return;
  runBtn.disabled = on;
  runBtn.classList.toggle('running', on);
  runBtn.textContent = f_t99(on ? '运行中…' : '运行');
}

// 运行结果应用到当前卡（单跑 / 运行全部同态）：通过绿勾；失败（含请求异常）写 data-last-run
// 供 tips 弹层读取并挂「错误详情」按钮。data-runall-result 标记本次通过/失败，供失败导航实时取集。
function f_applyResult(entry, body, err) {
  const { card, state } = entry;
  if (!card.isConnected) return;
  state.textContent = '';
  if (err) {
    card.setAttribute('data-last-run', JSON.stringify({ ok: false, error: err.message || String(err), caseName: '', command: '', stdout: '', stderr: '' }));
    card.setAttribute('data-runall-result', 'failed');
  } else if (body.passed === true) {
    card.removeAttribute('data-last-run');
    card.setAttribute('data-runall-result', 'passed');
    const ok = f_el('span', 'badge-ok', '✓');
    ok.title = f_t99('当前用例已实际执行且通过');
    state.appendChild(ok);
    return;
  } else {
    card.setAttribute('data-last-run', JSON.stringify(body));
    card.setAttribute('data-runall-result', 'failed');
  }
  const tips = f_el('button', 'tips-btn');
  tips.type = 'button';
  tips.textContent = f_t99('错误详情');
  tips.addEventListener('click', () => f_openTips(card));
  state.appendChild(tips);
}

function f_startRun(entry, opts) {
  const { card, runBtn, state, ref } = entry;
  if (!runBtn || runBtn.disabled) return; // 运行中禁用重复触发
  state.textContent = ''; // 再次运行清除上次成功标记或错误反馈
  f_setCardRunning(entry, true);
  f_requestRun(ref, opts).then((body) => {
    f_setCardRunning(entry, false);
    f_applyResult(entry, body, null);
  }).catch((e) => {
    f_setCardRunning(entry, false);
    f_applyResult(entry, null, e);
  });
}

// ---------- 运行全部工具栏与失败导航 ----------

// 全部引用块解析落定后构建工具栏（存在可运行 JS 卡才显示），挂载到条目详情头部需求标题行
// 右侧的宿主（.cr-toolbar-host，app.js 渲染、页签切换时清空）；宿主缺失时不显示工具栏，
// 不影响卡片与单跑。返回工具栏元素。
function f_buildToolbar(container, runnableEntries, opts) {
  if (!container.isConnected || !runnableEntries.length) return null;
  const host = typeof container.closest === 'function'
    ? container.closest('#drawer')?.querySelector('[data-cr-toolbar-host]')
    : null;
  if (!host) return null;
  const bar = f_el('div', 'cr-toolbar');
  bar.setAttribute('data-cr-toolbar', '1');
  const runAll = f_el('button', 'btn accent cr-runall');
  runAll.type = 'button';
  runAll.textContent = f_t99('运行全部');
  const status = f_el('span', 'cr-runall-status');
  const nav = f_el('span', 'cr-nav');
  nav.setAttribute('hidden', '');
  const prev = f_el('button', 'btn small cr-nav-btn cr-nav-prev');
  prev.type = 'button';
  prev.title = f_t99('上一个失败用例');
  prev.textContent = '↑';
  const navStatus = f_el('span', 'cr-nav-status');
  const next = f_el('button', 'btn small cr-nav-btn cr-nav-next');
  next.type = 'button';
  next.title = f_t99('下一个失败用例');
  next.textContent = '↓';
  nav.appendChild(prev);
  nav.appendChild(navStatus);
  nav.appendChild(next);
  bar.appendChild(runAll);
  bar.appendChild(status);
  bar.appendChild(nav);
  host.replaceChildren(bar);
  const ctx = { container, btn: runAll, status, nav, navStatus, running: false, currentCard: null, flashTimer: null };
  runAll.addEventListener('click', () => { f_startRunAll(ctx, runnableEntries, opts); });
  prev.addEventListener('click', () => f_navigateFailure(ctx, -1));
  next.addEventListener('click', () => f_navigateFailure(ctx, 1));
  return bar;
}

// 运行全部：按文档顺序逐卡串行复用单用例运行接口；重置旧结果与失败标记后执行，进度逐卡
// 推进。页签重渲染（工具栏被摘除）即中止剩余循环，不再请求也不回写界面。
async function f_startRunAll(ctx, entries, opts) {
  if (ctx.running) return;
  const live = entries.filter((e) => e.card.isConnected && e.runBtn);
  if (!live.length) return;
  ctx.running = true;
  for (const e of live) {
    e.state.textContent = '';
    e.card.removeAttribute('data-last-run');
    e.card.removeAttribute('data-runall-result');
    e.runBtn.disabled = true; // 批量期间禁用各卡单跑，防并发交错
  }
  ctx.nav.setAttribute('hidden', '');
  ctx.navStatus.textContent = '';
  ctx.currentCard = null;
  ctx.btn.disabled = true;
  ctx.btn.classList.add('running');
  ctx.btn.textContent = f_t99('运行中…');
  let done = 0;
  ctx.status.textContent = f_t99(`运行全部进行中：${done}/${live.length}`);
  for (const e of live) {
    if (!ctx.btn.isConnected) return; // 容器已重渲染：静默中止
    f_setCardRunning(e, true);
    let body = null;
    let err = null;
    try {
      body = await f_requestRun(e.ref, opts);
    } catch (e2) {
      err = e2;
    }
    if (!ctx.btn.isConnected) return;
    f_setCardRunning(e, false);
    f_applyResult(e, body, err);
    done += 1;
    ctx.status.textContent = f_t99(`运行全部进行中：${done}/${live.length}`);
  }
  ctx.running = false;
  ctx.btn.disabled = false;
  ctx.btn.classList.remove('running');
  ctx.btn.textContent = f_t99('运行全部');
  const failed = ctx.container.querySelectorAll('.coderef[data-runall-result="failed"]').length;
  if (failed > 0) {
    ctx.status.textContent = f_t99(`失败 ${failed}`);
    ctx.navStatus.textContent = f_t99(`失败 ${failed}`);
    ctx.nav.removeAttribute('hidden');
  } else {
    ctx.status.textContent = f_t99(`全部通过（${live.length} 个用例）`);
  }
}

// ---------- 测试覆盖率页签：报告展示与生成（工具栏挂头部宿主，同运行全部口径） ----------

// 覆盖率会话（按条目单号，跨页签重装载共享）：生成耗时可达分钟级，期间页签可能被切换或随
// 抽屉重建（提交状态轮询等）重新装载——完成后回写「当前」页签与工具栏（可能是重装载后的
// 新实例）；重装载出的新工具栏从会话恢复「生成中」态并禁用，防重复触发同一生成。
const coverageSessions = new Map(); // itemId → { inFlight, ui: {bar,btn,status}|null, pane, opts }

function f_f_coverageSession(item) {
  let s = coverageSessions.get(item);
  if (!s) {
    s = { inFlight: false, ui: null, pane: null, opts: null };
    coverageSessions.set(item, s);
  }
  return s;
}

// 会话当前工具栏的生成中态切换（仅当前挂载的工具栏；页签不在覆盖率时不产生界面副作用）。
// 生成状态切换（人工反馈：状态并入按钮文案，无侧边提示条）：生成中禁用并显示「生成中…」；
// 结束恢复可点击并显示最近回执（会话持有——重建恢复同源），无回执回落「生成覆盖率报告」。
function f_f_setCoverageRunning(session, on) {
  const ui = session.ui;
  if (!ui || !ui.bar.isConnected) return;
  ui.btn.disabled = on;
  ui.btn.textContent = on
    ? f_t99('生成中…')
    : (session.lastReceipt || f_t99('生成覆盖率报告'));
}

// 渲染覆盖率报告（Markdown 预览——opts.renderMarkdown 由 View 注入站点渲染管线；未注入时
// 降级为纯文本 pre）或空态指引到容器。restoreScroll：抽屉重建前的滚动位置（数字时在内容
// 渲染后恢复——报告异步渲染，重建保位须待内容落定；未传时保持当前滚动位置不动）。
function f_renderCoverageReport(container, text, opts = {}, restoreScroll = null) {
  if (!container || !container.isConnected) return;
  const scroller = typeof container.closest === 'function' ? container.closest('.drawer-body') : null;
  const prevTop = scroller ? scroller.scrollTop : 0;
  container.replaceChildren();
  if (text == null) {
    const empty = f_el('p', 'muted');
    empty.setAttribute('data-coverage-empty', '1');
    empty.textContent = f_t99('尚未生成覆盖率报告');
    container.appendChild(empty);
    const hint = f_el('p', 'muted');
    hint.textContent = f_t99('点击右上「生成覆盖率报告」按钮，运行测试用例页签引用的测试文件并生成报告');
    container.appendChild(hint);
  } else if (typeof opts.renderMarkdown === 'function') {
    const wrap = f_el('div', 'md coverage-report');
    opts.renderMarkdown(wrap, text);
    container.appendChild(wrap);
  } else {
    const pre = f_el('pre', 'coverage-report');
    pre.textContent = text;
    container.appendChild(pre);
  }
  const target = restoreScroll == null ? prevTop : restoreScroll;
  if (scroller && target) scroller.scrollTop = target;
}

// 读取条目 coverage-report.md（经既有文档端点；no-store 防中间缓存，未生成 / 不可读按空态返回 null）。
async function f_fetchCoverageReport(opts) {
  const q = new URLSearchParams({ project: opts.project || '' });
  const r = await fetch(`/api/item/${encodeURIComponent(opts.item)}/doc/coverage-report.md?${q}`, { cache: 'no-store' });
  if (!r.ok) return null;
  const body = await r.json().catch(() => ({}));
  return typeof body.content === 'string' ? body.content : null;
}

// 发起生成并回写会话当前页签/工具栏：POST case-coverage（运行范围由服务端按条目
// test-cases.md 引用解析）；完成后重读最新报告渲染到「当前」页签，完成回执并入按钮文案。
async function f_f_runCoverage(session) {
  if (session.inFlight || !session.opts) return;
  const opts = session.opts;
  session.inFlight = true;
  f_f_setCoverageRunning(session, true);
  let body = null;
  let err = null;
  try {
    const q = new URLSearchParams({ project: opts.project || '' });
    const r = await fetch(`/api/testing/case-coverage?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item: opts.item }),
    });
    body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `${r.status}`);
  } catch (e) {
    err = e;
  }
  session.inFlight = false;
  // 完成回执进会话并并入按钮文案：重建（enhanceCoverage 建工具栏前的取报告间隙）可能落在
  // 完成窗口内——回执写当前在屏按钮，并持久到会话，任何后续重装载立即恢复，不因重建窗口丢失
  let receipt;
  if (err) receipt = f_t99(`生成失败：${err.message || String(err)}`);
  else if (body.commit && body.commit.status === 'committed') receipt = f_t99(`已生成并提交${body.commit.shortHash}`);
  else if (body.commit && body.commit.status === 'skipped') receipt = f_t99('已生成（内容无差异，未重复提交）');
  else receipt = f_t99(`已生成；提交失败：${(body.commit && body.commit.reason) || '未知原因'}`);
  session.lastReceipt = receipt;
  f_f_setCoverageRunning(session, false);
  if (session.pane && session.pane.isConnected) {
    f_renderCoverageReport(session.pane, await f_fetchCoverageReport(session.opts), session.opts);
  }
}

// 覆盖率页签装载：展示当前报告（或空态），并在头部宿主挂「生成覆盖率报告」工具栏；工具栏与
// 页签登记进会话——重装载（页签切换往返 / 抽屉重建）后新实例接管会话，生成完成后回写当前实例。
async function f_enhanceCoverage(container, opts = {}) {
  if (!container || typeof document === 'undefined' || !document.createElement || !opts.item) return;
  const session = f_f_coverageSession(opts.item);
  session.pane = container;
  session.opts = opts;
  // 重建保位：初始渲染恢复传入的重建前滚动位置（一次性——生成完成后的重渲染保持当前位置）
  const initialRestore = Number(opts.restoreScroll) || null;
  f_renderCoverageReport(container, await f_fetchCoverageReport(opts), opts, initialRestore);
  const host = typeof container.closest === 'function'
    ? container.closest('#drawer')?.querySelector('[data-cr-toolbar-host]')
    : null;
  if (!host) return;
  const bar = f_el('div', 'cr-toolbar');
  bar.setAttribute('data-cr-toolbar', '1');
  const btn = f_el('button', 'btn accent cr-coverage');
  btn.type = 'button';
  btn.title = f_t99('运行涉及的测试文件并按 Node 内置覆盖率机制生成报告');
  btn.textContent = f_t99('生成覆盖率报告');
  bar.appendChild(btn);
  host.replaceChildren(bar);
  session.ui = { bar, btn };
  if (session.inFlight) f_f_setCoverageRunning(session, true); // 生成中重装载：恢复禁用与生成中文案
  else if (session.lastReceipt) btn.textContent = session.lastReceipt; // 完成回执跨重建保留
  btn.addEventListener('click', () => { f_f_runCoverage(session); });
}

// 失败导航：按当前失败集（data-runall-result=failed，实时求值——单跑复跑后自愈）循环跳转，
// scrollIntoView 滚动定位并短暂高亮目标卡；dir=1 下一个（尾部回绕），dir=-1 上一个（首部回绕）。
function f_navigateFailure(ctx, dir) {
  const failedCards = Array.from(ctx.container.querySelectorAll('.coderef[data-runall-result="failed"]')).filter((c) => c.isConnected);
  if (!failedCards.length) {
    ctx.nav.setAttribute('hidden', '');
    ctx.navStatus.textContent = '';
    ctx.currentCard = null;
    return;
  }
  const current = ctx.currentCard && failedCards.includes(ctx.currentCard) ? failedCards.indexOf(ctx.currentCard) : -1;
  const target = current === -1 ? (dir > 0 ? 0 : failedCards.length - 1) : (current + dir + failedCards.length) % failedCards.length;
  ctx.currentCard = failedCards[target];
  for (const c of ctx.container.querySelectorAll('.coderef.cr-flash')) c.classList.remove('cr-flash');
  if (ctx.flashTimer) clearTimeout(ctx.flashTimer);
  ctx.currentCard.classList.add('cr-flash');
  ctx.currentCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  ctx.flashTimer = setTimeout(() => { ctx.currentCard?.classList.remove('cr-flash'); }, 1600);
  ctx.navStatus.textContent = f_t99(`失败 ${failedCards.length} · ${target + 1}/${failedCards.length}`);
}

// ---------- tips 弹层（单例） ----------

let tipsOverlay = null;

function f_closeTips() {
  if (tipsOverlay) tipsOverlay.remove();
  tipsOverlay = null;
}

function f_kvRow(dt, dd, mono) {
  const row = f_el('div', 'cr-kv');
  row.appendChild(f_el('span', 'cr-kv-key', dt));
  const value = f_el('span', mono ? 'cr-kv-val mono' : 'cr-kv-val', dd);
  value.textContent = dd;
  row.appendChild(value);
  return row;
}

function f_openTips(card) {
  f_closeTips();
  let run = {};
  try { run = JSON.parse(card.getAttribute('data-last-run') || '{}') || {}; } catch { run = {}; }
  tipsOverlay = f_el('div', 'modal-wrap confirm-wrap case-tips-overlay');
  const box = f_el('div', 'modal case-tips');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const headEl = f_el('div', 'confirm-title case-tips-head');
  headEl.appendChild(f_el('span', '', f_t99('当前用例运行错误')));
  const close = f_el('button', 'close');
  close.type = 'button';
  close.textContent = f_t99('关闭');
  close.addEventListener('click', f_closeTips);
  headEl.appendChild(close);
  box.appendChild(headEl);
  const bodyEl = f_el('div', 'modal-body case-tips-body');
  bodyEl.appendChild(f_kvRow(f_t99('文件路径'), card.getAttribute('data-path') || '', true));
  bodyEl.appendChild(f_kvRow(f_t99('方法'), card.getAttribute('data-method') || '', true));
  bodyEl.appendChild(f_kvRow(f_t99('实际用例名'), run.caseName || f_t99('（未知用例）'), false));
  bodyEl.appendChild(f_kvRow(f_t99('运行命令'), run.command || '—', true));
  const exitText = run.timedOut
    ? f_t99(`超时被强制结束（${run.durationMs || 0}ms）。`)
    : (run.spawnError ? f_t99(`命令启动失败：${run.spawnError}`) : (run.exitCode == null ? '—' : f_t99(`退出码 ${run.exitCode}`)));
  bodyEl.appendChild(f_kvRow(f_t99('退出结果'), exitText, false));
  const sec = (label, text) => {
    bodyEl.appendChild(f_el('div', 'case-tips-sec', label));
    const pre = f_el('pre', 'case-tips-pre');
    pre.textContent = text || f_t99('（无）');
    bodyEl.appendChild(pre);
  };
  sec(f_t99('断言失败说明'), run.error);
  sec(f_t99('错误堆栈'), run.stderr);
  sec(f_t99('标准输出 / 错误输出'), run.stdout);
  box.appendChild(bodyEl);
  tipsOverlay.appendChild(box);
  tipsOverlay.addEventListener('click', (e) => { if (e.target === tipsOverlay) f_closeTips(); });
  document.body.appendChild(tipsOverlay);
}

// ---------- 对外入口 ----------

function f_enhance(container, opts = {}) {
  if (!container || typeof container.querySelectorAll !== 'function' || typeof document === 'undefined' || !document.createElement) return;
  const entries = [];
  let pending = 0; // 待落定的引用块（含源码解析失败——失败块同样计数落定）
  let settled = false;
  const onSettle = () => {
    pending -= 1;
    if (pending === 0 && !settled) {
      settled = true;
      f_buildToolbar(container, entries.filter((e) => e.runBtn), opts); // 存在可运行 JS 卡才显示工具栏
    }
  };
  for (const code of Array.from(container.querySelectorAll('pre > code'))) {
    const lang = f_langOf(code);
    if (!lang) continue;
    const pre = code.parentElement;
    if (!pre || (typeof pre.getAttribute === 'function' && pre.getAttribute('data-case-ref') != null)) continue;
    pre.setAttribute('data-case-ref', '1');
    const ref = f_parseRef(code.textContent || '');
    if (!ref) {
      pre.replaceWith(f_errorCard(f_t99('引用块错误：围栏内需为 JSON，path 与 method 必填且为非空字符串。')));
      continue;
    }
    pending += 1;
    f_buildCard(pre, lang, ref, opts, entries, onSettle);
  }
}

const ATBCaseRef = { enhance: f_enhance, enhanceCoverage: f_enhanceCoverage, parseRef: f_parseRef, langOf: f_langOf };

if (typeof window !== 'undefined') window.ATBCaseRef = ATBCaseRef;
globalThis.ATBCaseRef = ATBCaseRef;
