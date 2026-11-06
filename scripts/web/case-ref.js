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
// - tips 弹层：文件、方法、实际用例名、运行命令、退出结果、断言失败说明、错误堆栈与标准
//   输出/错误输出，可滚动、可关闭重开；重新运行后展示最新错误详情。
// - 提示文案插入时经 ATBI18N.t() 现算（同 md-rich 先例）；同时作为普通脚本 / Node ESM 导入
//   （globalThis.ATBCaseRef 供测试直测纯函数）。

function t99(s) {
  try { const I = globalThis.ATBI18N; return I && typeof I.t === 'function' ? I.t(s) : s; } catch { return s; }
}

// 围栏 class → 语言（language-code-ref-<lang>）；不支持的围栏后缀返回 null（不处理）。
function langOf(code) {
  const cls = (typeof code.getAttribute === 'function' && code.getAttribute('class')) || '';
  const m = /(?:^|\s)language-code-ref-(js|java|swift)\b/i.exec(cls);
  return m ? m[1].toLowerCase() : null;
}

// 围栏内文本 → { path, method }；JSON 无效或字段缺失返回 null。
function parseRef(text) {
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (typeof parsed.path !== 'string' || !parsed.path.trim()) return null;
  if (typeof parsed.method !== 'string' || !parsed.method.trim()) return null;
  return { path: parsed.path, method: parsed.method };
}

// ---------- DOM 构造 ----------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function errorCard(message) {
  const card = el('div', 'coderef');
  const head = el('div', 'cr-head');
  head.appendChild(el('span', 'cr-lang', t99('引用块')));
  card.appendChild(head);
  const err = el('div', 'cr-error');
  err.appendChild(el('span', 'ico', '⚠'));
  err.appendChild(el('span', '', message));
  card.appendChild(err);
  return card;
}

// 高亮源码块：hljs 缺失或语言不支持时静默降级为纯文本，不阻断展示。
function codeBlock(source, lang) {
  const pre = el('pre', 'cr-code');
  const code = el('code', `language-${lang}`);
  code.setAttribute('data-lang', lang);
  code.textContent = source;
  pre.appendChild(code);
  try {
    if (globalThis.hljs && globalThis.hljs.getLanguage(lang)) globalThis.hljs.highlightElement(code);
  } catch { /* 高亮失败保留纯文本 */ }
  return pre;
}

// ---------- 引用卡片 ----------

function buildCard(pre, lang, ref, opts) {
  const project = opts.project || '';
  const q = new URLSearchParams({ project, path: ref.path, method: ref.method, lang });
  const card = el('div', 'coderef');
  card.setAttribute('data-path', ref.path);
  card.setAttribute('data-method', ref.method);
  const head = el('div', 'cr-head');
  const title = el('span', 'cr-title');
  title.appendChild(el('span', 'cr-path', ref.path));
  title.appendChild(el('span', 'cr-sep', '·'));
  title.appendChild(el('span', 'cr-method', ref.method));
  head.appendChild(title);
  head.appendChild(el('span', 'cr-lang', { js: 'JS', java: 'Java', swift: 'Swift' }[lang] || lang));
  const acts = el('span', 'cr-acts');
  const state = el('span', 'cr-state');
  acts.appendChild(state);
  head.appendChild(acts);
  card.appendChild(head);
  pre.replaceWith(card);
  let runBtn = null;
  fetch(`/api/testing/case-source?${q}`).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `${r.status}`);
    if (!card.isConnected) return;
    card.appendChild(codeBlock(body.code || '', lang));
    if (body.runnable === true && lang === 'js') {
      runBtn = el('button', 'cr-run');
      runBtn.type = 'button';
      runBtn.textContent = t99('运行');
      runBtn.addEventListener('click', () => startRun(card, runBtn, state, ref, opts));
      acts.insertBefore(runBtn, state);
    }
  }).catch((e) => {
    if (!card.isConnected) return;
    card.classList.add('cr-broken');
    card.appendChild(errorCardInner(t99(`引用错误：无法解析方法源码（${e.message || ''}）。`)));
  });
  return card;
}

function errorCardInner(message) {
  const err = el('div', 'cr-error');
  err.appendChild(el('span', 'ico', '⚠'));
  err.appendChild(el('span', '', message));
  return err;
}

// ---------- JS 单用例运行 ----------

function startRun(card, runBtn, state, ref, opts) {
  if (runBtn.disabled) return; // 运行中禁用重复触发
  state.textContent = ''; // 再次运行清除上次成功标记或错误反馈
  runBtn.disabled = true;
  runBtn.classList.add('running');
  runBtn.textContent = t99('运行中…');
  const q = new URLSearchParams({ project: opts.project || '' });
  fetch(`/api/testing/case-run?${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: ref.path, method: ref.method }),
  }).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `${r.status}`);
    if (!card.isConnected) return;
    runBtn.disabled = false;
    runBtn.classList.remove('running');
    runBtn.textContent = t99('运行');
    if (body.passed === true) {
      const ok = el('span', 'badge-ok', '✓');
      ok.title = t99('当前用例已实际执行且通过');
      state.appendChild(ok);
      return;
    }
    card.setAttribute('data-last-run', JSON.stringify(body));
    const tips = el('button', 'tips-btn');
    tips.type = 'button';
    tips.textContent = t99('错误详情');
    tips.addEventListener('click', () => openTips(card));
    state.appendChild(tips);
  }).catch((e) => {
    if (!card.isConnected) return;
    runBtn.disabled = false;
    runBtn.classList.remove('running');
    runBtn.textContent = t99('运行');
    card.setAttribute('data-last-run', JSON.stringify({ ok: false, error: e.message || String(e), caseName: '', command: '', stdout: '', stderr: '' }));
    const tips = el('button', 'tips-btn');
    tips.type = 'button';
    tips.textContent = t99('错误详情');
    tips.addEventListener('click', () => openTips(card));
    state.appendChild(tips);
  });
}

// ---------- tips 弹层（单例） ----------

let tipsOverlay = null;

function closeTips() {
  if (tipsOverlay) tipsOverlay.remove();
  tipsOverlay = null;
}

function kvRow(dt, dd, mono) {
  const row = el('div', 'cr-kv');
  row.appendChild(el('span', 'cr-kv-key', dt));
  const value = el('span', mono ? 'cr-kv-val mono' : 'cr-kv-val', dd);
  value.textContent = dd;
  row.appendChild(value);
  return row;
}

function openTips(card) {
  closeTips();
  let run = {};
  try { run = JSON.parse(card.getAttribute('data-last-run') || '{}') || {}; } catch { run = {}; }
  tipsOverlay = el('div', 'modal-wrap confirm-wrap case-tips-overlay');
  const box = el('div', 'modal case-tips');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const headEl = el('div', 'confirm-title case-tips-head');
  headEl.appendChild(el('span', '', t99('当前用例运行错误')));
  const close = el('button', 'close');
  close.type = 'button';
  close.textContent = t99('关闭');
  close.addEventListener('click', closeTips);
  headEl.appendChild(close);
  box.appendChild(headEl);
  const bodyEl = el('div', 'modal-body case-tips-body');
  bodyEl.appendChild(kvRow(t99('文件路径'), card.getAttribute('data-path') || '', true));
  bodyEl.appendChild(kvRow(t99('方法'), card.getAttribute('data-method') || '', true));
  bodyEl.appendChild(kvRow(t99('实际用例名'), run.caseName || t99('（未知用例）'), false));
  bodyEl.appendChild(kvRow(t99('运行命令'), run.command || '—', true));
  const exitText = run.timedOut
    ? t99(`超时被强制结束（${run.durationMs || 0}ms）。`)
    : (run.spawnError ? t99(`命令启动失败：${run.spawnError}`) : (run.exitCode == null ? '—' : t99(`退出码 ${run.exitCode}`)));
  bodyEl.appendChild(kvRow(t99('退出结果'), exitText, false));
  const sec = (label, text) => {
    bodyEl.appendChild(el('div', 'case-tips-sec', label));
    const pre = el('pre', 'case-tips-pre');
    pre.textContent = text || t99('（无）');
    bodyEl.appendChild(pre);
  };
  sec(t99('断言失败说明'), run.error);
  sec(t99('错误堆栈'), run.stderr);
  sec(t99('标准输出 / 错误输出'), run.stdout);
  box.appendChild(bodyEl);
  tipsOverlay.appendChild(box);
  tipsOverlay.addEventListener('click', (e) => { if (e.target === tipsOverlay) closeTips(); });
  document.body.appendChild(tipsOverlay);
}

// ---------- 对外入口 ----------

function enhance(container, opts = {}) {
  if (!container || typeof container.querySelectorAll !== 'function' || typeof document === 'undefined' || !document.createElement) return;
  for (const code of Array.from(container.querySelectorAll('pre > code'))) {
    const lang = langOf(code);
    if (!lang) continue;
    const pre = code.parentElement;
    if (!pre || (typeof pre.getAttribute === 'function' && pre.getAttribute('data-case-ref') != null)) continue;
    pre.setAttribute('data-case-ref', '1');
    const ref = parseRef(code.textContent || '');
    if (!ref) {
      pre.replaceWith(errorCard(t99('引用块错误：围栏内需为 JSON，path 与 method 必填且为非空字符串。')));
      continue;
    }
    buildCard(pre, lang, ref, opts);
  }
}

const ATBCaseRef = { enhance, parseRef, langOf };

if (typeof window !== 'undefined') window.ATBCaseRef = ATBCaseRef;
globalThis.ATBCaseRef = ATBCaseRef;
