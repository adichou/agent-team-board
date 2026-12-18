'use strict';
// REQ-20261107-001 测试用例引用块增强层（模式对齐 md-rich.js）：条目详情「测试用例」页签渲染后
// 把 code-ref-<语言> 围栏替换为方法源码引用卡片（语言清单取自栈目录 + 本地 java 豁免，
// REQ-20261218-004 SPEC-02）。
// - 解析：围栏内 JSON（path/method 必填且为非空字符串）；JSON 无效或字段缺失 → 块级错误卡，
//   其余块与整页不受影响。语言由围栏后缀决定（js/java/swift），JSON 内不填 language 与行号。
// - 源码：GET /api/testing/case-source（服务端按看板当前所选项目根解析唯一方法，返回紧邻
//   方法级注释 + 方法原文）；文件不存在/路径越界/方法缺失或不唯一/解析失败 → 块级错误卡。
//   每次页签激活重新渲染重新读取，不使用文档缓存（代码移位后仍定位当前源码）。
// - 运行（runnable 的 JS 块；解析成功的 Swift 块——BUG-20261215-018，服务端 Swift 解析只做
//   展示切片、恒 runnable:false，单跑可运行性由本入口按语言判定；Java 块仍仅展示源码）：
//   POST /api/testing/case-run → 状态机 空闲→运行中（按钮禁用防重复）→ 通过（绿色 ✓，可再次
//   运行）/ 失败（「错误详情」tips）。再次运行先清除上次结果；运行状态挂在各自卡片元素上，
//   不同块/条目/项目互不串联；结果不改变条目状态。
// - 运行全部（页签内存在可运行 JS 卡时，工具栏挂在条目详情头部需求标题行右侧宿主，靠右
//   对齐；页签切换由 app.js 清空宿主）：按文档顺序逐卡复用同一
//   case-run 接口真实运行（显式限定 JS 卡——Swift 卡有单跑按钮但不参与批量运行，BUG-20261215-018；
//   Java 卡不参与），运行中工具栏与全部运行按钮禁用、进度
//   逐卡推进；结果逐卡归属（与单跑同态）。完成后存在失败时显示 ↑/↓ 失败导航：按当前失败
//   集循环跳转（wrap-around）、scrollIntoView 滚动定位并短暂高亮（cr-flash）；失败集按
//   data-runall-result 标记实时求值（单跑复跑后导航随之自愈），全部通过时导航隐藏。页签
//   重渲染（容器摘除）即中止未完成的批量循环。
// - 测试报告页签第一块（enhanceCoverage，独立于用例页签）：展示条目 coverage-report.md 全文
//   （纯文本 pre）或空态指引；生成统一由基本信息「代码检视」按钮触发（POST /api/testing/
//   case-report，服务端运行用例引用的测试文件——Node 内置 --experimental-test-coverage
//   整体运行——并把报告写入条目目录、经系统内部通道自动提交），本层只读渲染，不挂生成按钮。
// - 提示文案插入时经 ATBI18N.t() 现算（同 md-rich 先例）；同时作为普通脚本 / Node ESM 导入
//   （globalThis.ATBCaseRef 供测试直测纯函数）。

function f_t99(s) {
  try { const I = globalThis.ATBI18N; return I && typeof I.t === 'function' ? I.t(s) : s; } catch { return s; }
}

// 本地豁免语言（人工作答 q1）：栈目录语言清单暂无 Java parser 时，已有 code-ref-java 围栏保留
// 现有展示卡片与反馈，不退回普通 Markdown 代码块（豁免项留待后续 Java parser 条目消除）。
const f_LANG_EXEMPT = ['java'];
// 栈语言清单拉取失败时的兜底（与服务端栈目录一致的缺省；正常路径以服务端返回为准）。
const f_DEFAULT_LANGS = ['js', 'ts', 'swift'];

// 栈语言清单（REQ-20261218-004 SPEC-02）：围栏白名单不再各写一份，向服务端取栈目录语言清单
// 拼接（GET /api/testing/case-languages），本地只保留 java 豁免。会话内缓存一份。
let f_languagesPromise = null;
function f_loadLanguages() {
  if (!f_languagesPromise) {
    f_languagesPromise = fetch('/api/testing/case-languages')
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => (Array.isArray(body && body.languages) && body.languages.length
        ? { languages: body.languages.map((s) => String(s).toLowerCase()), exemptions: f_LANG_EXEMPT }
        : { languages: f_DEFAULT_LANGS, exemptions: f_LANG_EXEMPT }))
      .catch(() => ({ languages: f_DEFAULT_LANGS, exemptions: f_LANG_EXEMPT }));
  }
  return f_languagesPromise;
}

// 围栏 class → 语言（language-code-ref-<lang>）；allowed 为本次允许的围栏语言（栈目录语言清单
// + 本地豁免），不支持的围栏后缀返回 null（不处理）。
function f_langOf(code, allowed) {
  const cls = (typeof code.getAttribute === 'function' && code.getAttribute('class')) || '';
  const m = /(?:^|\s)language-code-ref-([A-Za-z][A-Za-z0-9-]*)\b/i.exec(cls);
  const lang = m ? m[1].toLowerCase() : null;
  return lang && allowed.includes(lang) ? lang : null;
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

// 私有：预览和执行使用同一份来源，切换数据源后由文档区重新装配。
function f_caseQuery(opts) {
  const q = new URLSearchParams({ project: opts.project || '' });
  if (opts.source === 'worktree') {
    q.set('source', 'worktree');
    q.set('item', opts.itemId);
  }
  return q;
}

function f_buildCard(pre, lang, ref, opts, entries, onSettle) {
  const q = f_caseQuery(opts);
  q.set('path', ref.path);
  q.set('method', ref.method);
  q.set('lang', lang);
  const card = f_el('div', 'coderef');
  card.setAttribute('data-path', ref.path);
  card.setAttribute('data-method', ref.method);
  const head = f_el('div', 'cr-head');
  const title = f_el('span', 'cr-title');
  title.appendChild(f_el('span', 'cr-path', ref.path));
  title.appendChild(f_el('span', 'cr-sep', '·'));
  title.appendChild(f_el('span', 'cr-method', ref.method));
  head.appendChild(title);
  head.appendChild(f_el('span', 'cr-lang', { js: 'JS', ts: 'TS', java: 'Java', swift: 'Swift' }[lang] || lang));
  const acts = f_el('span', 'cr-acts');
  const state = f_el('span', 'cr-state');
  acts.appendChild(state);
  head.appendChild(acts);
  card.appendChild(head);
  pre.replaceWith(card);
  const entry = { card, lang, runBtn: null, runFileBtn: null, state, ref };
  // REQ-20261203-001 显式「运行整个文件」操作：不依赖方法源码解析（源码解析失败也可用），
  // 请求带 wholeFile: true 由服务端按文件类型选运行器整文件运行。
  const runFileBtn = f_el('button', 'btn small cr-runfile');
  runFileBtn.type = 'button';
  runFileBtn.textContent = f_t99('运行整个文件');
  runFileBtn.addEventListener('click', () => f_startRunFile(entry, opts));
  acts.insertBefore(runFileBtn, state);
  entry.runFileBtn = runFileBtn;
  entries.push(entry);
  fetch(`/api/testing/case-source?${q}`).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `${r.status}`);
    if (!card.isConnected) return;
    card.appendChild(f_codeBlock(body.code || '', lang));
    // BUG-20261215-018：Swift 卡源码解析成功后同样挂「运行」按钮（服务端 Swift 解析只负责展示
    // 切片、恒 runnable:false，单跑可运行性按语言在此判定）；JS 卡仍要求具名用例（runnable）；Java 卡不挂。
    if ((lang === 'js' && body.runnable === true) || lang === 'swift') {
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
  const q = f_caseQuery(opts);
  const r = await fetch(`/api/testing/case-run?${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: ref.path, method: ref.method }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `${r.status}`);
  return body;
}

// REQ-20261203-001 显式「运行整个文件」请求：wholeFile: true，服务端按文件类型选运行器
// 整文件运行；非 2xx（如「此脚本不支持单用例运行」类拒绝）按错误抛出，结果与单跑同态回填。
async function f_requestRunFile(ref, opts) {
  const q = f_caseQuery(opts);
  const r = await fetch(`/api/testing/case-run?${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: ref.path, method: ref.method, wholeFile: true }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `${r.status}`);
  return body;
}

// 「运行整个文件」运行中态切换（on：禁用 + 「运行中…」；off：恢复可再次运行）。
function f_setCardRunningFile(entry, on) {
  const runFileBtn = entry.runFileBtn;
  if (!runFileBtn) return;
  runFileBtn.disabled = on;
  runFileBtn.classList.toggle('running', on);
  runFileBtn.textContent = f_t99(on ? '运行中…' : '运行整个文件');
}

function f_startRunFile(entry, opts) {
  const { runFileBtn } = entry;
  if (!runFileBtn || runFileBtn.disabled) return;
  entry.state.textContent = '';
  f_setCardRunningFile(entry, true);
  f_requestRunFile(entry.ref, opts).then((body) => {
    f_setCardRunningFile(entry, false);
    f_applyResult(entry, body, null);
  }).catch((e) => {
    f_setCardRunningFile(entry, false);
    f_applyResult(entry, null, e);
  });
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
    ok.title = [f_t99('当前用例已实际执行且通过'), body.executionDir].filter(Boolean).join('\n');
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
  const live = entries.filter((e) => e.card.isConnected && e.runBtn && e.lang === 'js'); // 运行全部显式限定 JS 卡（EXPECT-06，Swift 卡不参与）
  if (!live.length) return;
  ctx.running = true;
  for (const e of live) {
    e.state.textContent = '';
    e.card.removeAttribute('data-last-run');
    e.card.removeAttribute('data-runall-result');
    e.runBtn.disabled = true; // 批量期间禁用各卡单跑，防并发交错
    if (e.runFileBtn) e.runFileBtn.disabled = true;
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
  for (const e of live) if (e.runFileBtn && e.card.isConnected) e.runFileBtn.disabled = false;
  const failed = ctx.container.querySelectorAll('.coderef[data-runall-result="failed"]').length;
  if (failed > 0) {
    ctx.status.textContent = f_t99(`失败 ${failed}`);
    ctx.navStatus.textContent = f_t99(`失败 ${failed}`);
    ctx.nav.removeAttribute('hidden');
  } else {
    ctx.status.textContent = f_t99(`全部通过（${live.length} 个用例）`);
  }
}

// ---------- 测试报告第一块：覆盖率报告只读展示（生成统一由基本信息「代码检视」按钮触发） ----------

// REQ-20261218-006：最近一次覆盖率生成的「本栈不支持覆盖率」结果（条目 id → 原因）——生成接口
//（/api/testing/case-report 回包 coverage.unsupported）经 f_setCoverageUnsupported 记录，覆盖率
// 报告区域渲染空态时据此明确提示（README 界面设计：报告区域提示本栈不支持覆盖率、不显示覆盖率
// 数字）。展示层内存态，不落盘：刷新页面或生成成功后清除，回退既有空态。
const f_coverageUnsupported = new Map();
function f_setCoverageUnsupported(itemId, reason) {
  const key = String(itemId ?? '');
  if (!key) return;
  if (reason) f_coverageUnsupported.set(key, String(reason));
  else f_coverageUnsupported.delete(key);
}

// 渲染覆盖率报告（Markdown 预览——opts.renderMarkdown 由 View 注入站点渲染管线；未注入时
// 降级为纯文本 pre）或空态指引到容器。restoreScroll：抽屉重建前的滚动位置（数字时在内容
// 渲染后恢复——报告异步渲染，重建保位须待内容落定；未传时保持当前滚动位置不动）。
// REQ-20261218-006：最近一次生成返回「本栈不支持覆盖率」且尚无报告文件时，空态改为该提示与
// 原因（f_setCoverageUnsupported 记录，见上）。
function f_renderCoverageReport(container, text, opts = {}, restoreScroll = null) {
  if (!container || !container.isConnected) return;
  const scroller = typeof container.closest === 'function' ? container.closest('.drawer-body') : null;
  const prevTop = scroller ? scroller.scrollTop : 0;
  container.replaceChildren();
  const unsupportedReason = text == null ? f_coverageUnsupported.get(String(opts.item ?? '')) : null;
  if (text == null && unsupportedReason) {
    const empty = f_el('p', 'muted');
    empty.setAttribute('data-coverage-unsupported', '1');
    empty.textContent = f_t99('本栈不支持覆盖率');
    container.appendChild(empty);
    const hint = f_el('p', 'muted');
    hint.textContent = unsupportedReason;
    container.appendChild(hint);
  } else if (text == null) {
    const empty = f_el('p', 'muted');
    empty.setAttribute('data-coverage-empty', '1');
    empty.textContent = f_t99('尚未生成覆盖率报告');
    container.appendChild(empty);
    const hint = f_el('p', 'muted');
    hint.textContent = f_t99('点击基本信息「代码检视」按钮生成：运行测试用例页签引用的测试文件并生成覆盖率报告');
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

// 覆盖率报告块装载（REQ-20261031-001）：只读渲染当前报告或空态指引——生成统一由基本信息
// 「代码检视」按钮触发（/api/testing/case-report），页签重装载（页签切换往返 / 抽屉重建）后
// 重读最新报告。
async function f_enhanceCoverage(container, opts = {}) {
  if (!container || typeof document === 'undefined' || !document.createElement || !opts.item) return;
  // 重建保位：初始渲染恢复传入的重建前滚动位置（一次性——内容渲染落定后恢复）
  const initialRestore = Number(opts.restoreScroll) || null;
  f_renderCoverageReport(container, await f_fetchCoverageReport(opts), opts, initialRestore);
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
  // BUG-20261125-004：关闭按钮沿用看板统一叉号口径（icon-btn close + ✕，title / aria-label
  // 「关闭」，同「变更明细」弹窗），不再落入浏览器默认样式的文字按钮；保留 close 类兼容既有定位。
  const close = f_el('button', 'icon-btn close');
  close.type = 'button';
  close.title = f_t99('关闭');
  close.setAttribute('aria-label', f_t99('关闭'));
  close.textContent = '✕';
  close.addEventListener('click', f_closeTips);
  headEl.appendChild(close);
  box.appendChild(headEl);
  const bodyEl = f_el('div', 'modal-body case-tips-body');
  bodyEl.appendChild(f_kvRow(f_t99('文件路径'), card.getAttribute('data-path') || '', true));
  bodyEl.appendChild(f_kvRow(f_t99('方法'), card.getAttribute('data-method') || '', true));
  bodyEl.appendChild(f_kvRow(f_t99('实际用例名'), run.caseName || f_t99('（未知用例）'), false));
  if (run.executionDir) bodyEl.appendChild(f_kvRow(f_t99('执行目录'), run.executionDir, true));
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
  sec(f_t99('断言失败说明'), f_t99(run.error || '')); // 服务端静态提示（如「文件中未发现测试方法」）经词典现译（BUG-20261215-018）
  sec(f_t99('错误堆栈'), run.stderr);
  sec(f_t99('标准输出 / 错误输出'), run.stdout);
  box.appendChild(bodyEl);
  tipsOverlay.appendChild(box);
  tipsOverlay.addEventListener('click', (e) => { if (e.target === tipsOverlay) f_closeTips(); });
  document.body.appendChild(tipsOverlay);
}

// ---------- 对外入口 ----------

async function f_enhance(container, opts = {}) {
  if (!container || typeof container.querySelectorAll !== 'function' || typeof document === 'undefined' || !document.createElement) return;
  const { languages } = await f_loadLanguages();
  if (!container.isConnected) return; // 等待语言清单期间容器已重渲染：放弃本轮
  const entries = [];
  let pending = 0; // 待落定的引用块（含源码解析失败——失败块同样计数落定）
  let settled = false;
  const onSettle = () => {
    pending -= 1;
    if (pending === 0 && !settled) {
      settled = true;
      f_buildToolbar(container, entries.filter((e) => e.runBtn && e.lang === 'js'), opts); // 存在可运行 JS 卡才显示工具栏（Swift 卡有单跑但不参与批量，BUG-20261215-018）
    }
  };
  const allowed = [...languages, ...f_LANG_EXEMPT];
  for (const code of Array.from(container.querySelectorAll('pre > code'))) {
    const lang = f_langOf(code, allowed);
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

const ATBCaseRef = { enhance: f_enhance, enhanceCoverage: f_enhanceCoverage, parseRef: f_parseRef, langOf: f_langOf, setCoverageUnsupported: f_setCoverageUnsupported };

if (typeof window !== 'undefined') window.ATBCaseRef = ATBCaseRef;
globalThis.ATBCaseRef = ATBCaseRef;
