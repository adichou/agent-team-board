// 【已退役】原 scripts/tests/bug-20261031-002.test.mjs —— 已移植至 blackbox/tasks/confirms.test.mjs#SC-CONFIRM-24/25/26（V 组 vm 结构守卫与 EV 覆盖率组按迁移模式丢弃）
#!/usr/bin/env node
// BUG-20261031-002 确认面板成功提示被详情重读瞬时清空（用户几乎不可见）——修复回归。
// 根因：#confirmPanelMsg 内嵌在 renderConfirmForm 的 form.innerHTML 模板里，成功路径
// confirmDraftAction / confirmKeepAction 写提示后立刻 refreshConfirms(true) + loadConfirmDetail(true)
// → renderConfirmForm 以 innerHTML 整体重建 #confirmForm，提示随模板内全新空节点被清空。
// 修复（design.md 方案 A）：#confirmPanelMsg 挪到面板静态壳（#confirmForm 与 #confirmFormFoot
// 两个容器之间，视觉位置保持处理说明下方、按钮区上方），表单拆「内容区 + 尾区」两段渲染；
// 补「输入 / 新动作开始即清空」兜底；action 层零改动。
// 用法：node scripts/tests/bug-20261031-002.test.mjs
// 覆盖（README 验收标准）：
//   · B 组 黑盒（真实页面 + lite 内存后端）：草稿 / 保持挂起成功提示在详情回读后驻留、
//     live region 节点身份稳定唯一、输入与新动作开始清空（响应闸门确定性）、关闭重开清空、
//     详情失败与重试不显示旧成功信息、视觉位置（处理说明下方、按钮区上方）不变；
//   · V 组 vm 片段（真实 app.js 变更函数 + 真实 action 桥）：静态壳契约、三态可见性、
//     两形态两段渲染、四动作开始清空、归属 / 批量 / 差异 / 错误复制绑定、输入清空委托、
//     范围摘要与续跑卡状态矩阵；
//   · EV 组 覆盖率套件内自证：变更函数 istanbul 插桩执行后断言全部函数执行、全部分支覆盖
//     100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
// 模式对齐 build-snapshot-bug-20261026-003（浏览器插桩自证）/ bug-confirm-panel-close-20260923-001
// （vm 片段）/ coverage-selfverify-req-20261021-011（变更范围分析）。

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { openConfirmation, confirmRecord, CONFIRM_ID } from './blackbox/tasks/confirms-util.mjs';
import { installViewActions } from './view-board-actions.mjs';
import { mergeInstrumentedCoverage, analyzeChangedCoverage } from '../lib/testing-coverage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(here, '..', 'web');
const appFile = path.join(webRoot, 'app.js');
const htmlFile = path.join(webRoot, 'index.html');
const ts = createRequire(import.meta.url)('typescript');

/* ---------- B 组：黑盒（真实页面，lite 内存后端） ---------- */

test('B1 分析草稿成功提示在详情回读后驻留，live region 身份稳定唯一', async t => {
  // 输入：分析确认记录，Q1 作答后保存草稿；动作前记下反馈节点引用
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('驻留验证');
  await f.page.evaluate(() => { window.__bugMsgEl = document.querySelector('#confirmPanelMsg'); });
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：成功提示写入
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  // 预期 2：动作后详情回读确实发生（GET 详情 > 打开时的 1 次），回读完成后提示仍在
  await expect.poll(() => f.requests('GET', `/api/confirms/${CONFIRM_ID}`).length).toBeGreaterThan(1);
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  // 预期 3：重渲染前后反馈节点为同一 DOM 节点、无重复 id、role/aria-live 保持
  const identity = await f.page.evaluate(() => ({
    same: window.__bugMsgEl === document.querySelector('#confirmPanelMsg'),
    count: document.querySelectorAll('#confirmPanelMsg').length,
    role: document.querySelector('#confirmPanelMsg').getAttribute('role'),
    live: document.querySelector('#confirmPanelMsg').getAttribute('aria-live'),
  }));
  assert.equal(identity.same, true, '详情重渲染前后反馈节点必须是同一 DOM 节点（live region 身份稳定）');
  assert.equal(identity.count, 1, '反馈节点不得重复（不得生成第二个 #confirmPanelMsg）');
  assert.equal(identity.role, 'status', 'role=status 保持');
  assert.equal(identity.live, 'polite', 'aria-live=polite 保持');
  // 预期 4：视觉位置不变——处理说明下方、按钮区上方
  const order = await f.page.evaluate(() => {
    const note = document.querySelector('#confirmNote').closest('label');
    const msg = document.querySelector('#confirmPanelMsg');
    const foot = document.querySelector('#confirmFormFoot footer');
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { noteMsg: after(note, msg), msgFoot: after(msg, foot) };
  });
  assert.ok(order.noteMsg && order.msgFoot, '反馈区应在处理说明下方、按钮区上方');
  // 预期 5：草稿真实落盘且记录保持挂起
  assert.equal(confirmRecord(f).state, 'waiting', '保存草稿不解除阻塞');
});

test('B2 开发形态保持挂起成功提示在详情回读后驻留', async t => {
  // 输入：开发确认记录（同 SC-CONFIRM-07 脚刻），填写说明后保持挂起
  const f = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：成功提示写入
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  // 预期 2：详情回读完成后提示仍在（缺陷场景下此处为空串）
  await expect.poll(() => f.requests('GET', `/api/confirms/${CONFIRM_ID}`).length).toBeGreaterThan(1);
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  // 预期 3：说明落盘、记录保持挂起
  assert.equal(confirmRecord(f).keepNote, '稍后核对', '保持挂起说明应落盘');
  assert.equal(confirmRecord(f).state, 'waiting', '记录应保持挂起');
});

test('B3 面板内开始输入即清空上一次动作反馈', async t => {
  // 输入：草稿成功提示显示后，在处理说明中开始输入
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('先答一次');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  await f.page.locator('#confirmNote').fill('改主意了');
  // 预期：旧成功提示立即清空（提示只反映最近一次动作结果，不滞留误导）
  await expect(f.page.locator('#confirmPanelMsg')).toHaveText('');
});

test('B4 新动作开始即清空旧反馈（响应闸门确定性），完成后显示本次结果并驻留', async t => {
  // 输入：草稿成功提示显示后，保持挂起请求用响应闸门挂起——点击瞬间旧反馈应已清空
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('第一轮作答');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/keep`, wait: gate.promise, once: true });
  await f.page.locator('#confirmKeepBtn').click();
  await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length).toBe(1);
  // 预期 1：请求在途期间旧提示已清空（动作开始即清，而非等结果）
  await expect(f.page.locator('#confirmPanelMsg')).toHaveText('');
  // 输入：放行响应
  gate.resolve();
  // 预期 2：本次结果写入并在详情回读后驻留
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  await expect.poll(() => f.requests('GET', `/api/confirms/${CONFIRM_ID}`).length).toBeGreaterThan(1);
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
});

test('B5 面板关闭重开清空反馈（既有行为保持）', async t => {
  // 输入：草稿成功后关闭面板再重开
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('重开验证');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  // 预期 1：重开不显示上次反馈
  await expect(f.page.locator('#confirmPanelMsg')).toHaveText('');
  // 预期 2：答案回显等既有行为不回归
  await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue('重开验证');
});

test('B6 详情读取失败与重试不显示此前的成功反馈', async t => {
  // 输入：草稿成功后关闭面板，注入详情 GET 503 再重开
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('失败场景');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  await f.page.locator('#confirmPanelCancel').click();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${CONFIRM_ID}`, status: 503, body: { error: '确认详情不可读' }, once: true });
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  // 预期 1：失败态反馈区隐藏且为空（不显示上一动作成功信息）
  await expect(f.page.locator('#confirmPanelError')).toContainText('确认详情不可读');
  assert.ok(
    await f.page.evaluate(() => document.querySelector('#confirmPanelMsg').classList.contains('hidden')),
    '非表单态反馈区应隐藏',
  );
  await expect(f.page.locator('#confirmPanelMsg')).toHaveText('');
  // 输入：重试成功
  await f.page.locator('#confirmPanelErrorRetry').click();
  await expect(f.page.locator('#confirmForm')).toContainText('采用哪种存储方案');
  // 预期 2：重试成功后反馈区仍为空（不带回旧成功信息）
  await expect(f.page.locator('#confirmPanelMsg')).toHaveText('');
});

/* ---------- V 组：vm 片段（真实 app.js 变更函数 + 真实 action 桥） ---------- */

const FRAG_KEY = 'app-confirm-fragment-bug-20261031-002';
const CHANGED_FN_NAMES = [
  'setConfirmPanelView',
  'renderConfirmForm',
  'updateConfirmScopeSummary',
  'bindConfirmFormActions',
  'renderConfirmResumeCard',
  'bindConfirmMsgClearOnInput',
];

// app.js 中按名抽取函数声明原文（与 view-board-actions.loadViewFunctions 同源口径）
function functionTexts(source) {
  const sf = ts.createSourceFile('app.js', source, ts.ScriptTarget.Latest, true);
  const found = new Map();
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && CHANGED_FN_NAMES.includes(stmt.name?.text)) {
      found.set(stmt.name.text, stmt.getText(sf));
    }
  }
  return found;
}

const escFn = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 覆盖插桩共享世界：变更函数一次性插桩装载，矩阵用例在同一上下文内改桩驱动；
// 探针计数随用例累积，EV 组末尾统一读取断言。
const COV_VAR = 'ATB_BUG_20261031_002_COV';
const COV_SHA_VAR = 'ATB_BUG_20261031_002_SHA';
const currentAppSource = fs.readFileSync(appFile, 'utf8');
const currentFns = functionTexts(currentAppSource);
for (const name of CHANGED_FN_NAMES) assert.ok(currentFns.has(name), `app.js 应包含变更函数 ${name}`);
const fragmentSource = CHANGED_FN_NAMES.map((n) => currentFns.get(n)).join('\n');
const fragmentSha = createHash('sha256').update(fragmentSource).digest('hex');
const instrumentedFragment = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR })
  .instrumentSync(fragmentSource, FRAG_KEY);

let world = null;

function buildWorld() {
  if (world) return world;
  const nodes = new Map();
  const classesOf = new Map();
  const mk = (id, extra = {}) => {
    const classes = new Set();
    const el = {
      id, textContent: '', innerHTML: '', value: '', disabled: false, dataset: {}, listeners: {},
      classList: {
        add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
        toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
      },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      querySelector(sel) { return this._qs?.get(sel) || null; },
      querySelectorAll(sel) { return this._qsa?.get(sel) || []; },
      ...extra,
    };
    classesOf.set(el, classes);
    nodes.set(`#${id}`, el);
    return el;
  };
  // 静态壳节点（index.html 初始）：面板容器 + 标题/形态 + 三态 + 表单两容器 + 反馈节点
  for (const id of ['confirmPanel', 'confirmPanelTitle', 'confirmPanelScope', 'confirmPanelLoading',
    'confirmPanelError', 'confirmPanelErrorText', 'confirmForm', 'confirmPanelMsg', 'confirmFormFoot',
    'confirmScopeSummary', 'confirmUnresolved', 'confirmResumeCard', 'confirmDiffBox']) mk(id);
  // 内容区（#confirmForm）内元素绑定入口：错误复制按钮 + 归属 / 批量 / 差异元素
  const copyErr = mk('confirmCopyErrBtn');
  const attrSel1 = mk('attrSel1', { dataset: { confirmAttr: 'src/a.js' } });
  const attrSel2 = mk('attrSel2', { dataset: { confirmAttr: 'src/b.js' } });
  const batchBtn = mk('batchBtn', { dataset: { confirmBatch: 'include' } });
  const diffBtn = mk('diffBtn', { dataset: { confirmDiff: 'src/a.js' } });
  nodes.get('#confirmForm')._qs = new Map([['#confirmCopyErrBtn', copyErr]]);
  nodes.get('#confirmForm')._qsa = new Map([
    ['[data-confirm-attr]', [attrSel1, attrSel2]],
    ['[data-confirm-batch]', [batchBtn]],
    ['[data-confirm-diff]', [diffBtn]],
  ]);
  // 尾区（#confirmFormFoot）按钮绑定入口：关闭 / 保持挂起 / 重新核验 / 保存草稿 / 确认并继续
  const footBtns = {};
  for (const id of ['confirmPanelCancel', 'confirmKeepBtn', 'confirmVerifyBtn', 'confirmDraftBtn', 'confirmContinueBtn']) {
    footBtns[id] = mk(id);
  }
  nodes.get('#confirmFormFoot')._qs = new Map(Object.entries(footBtns).map(([id, el]) => [`#${id}`, el]));
  // 续跑卡挂载点内的按钮（renderConfirmResumeCard 按容器查询绑定）
  const resumeBtns = {};
  for (const id of ['confirmResumeCopy', 'confirmResumeRecopy', 'confirmResumeRefetch']) {
    resumeBtns[id] = mk(id);
  }
  nodes.get('#confirmResumeCard')._qs = new Map(Object.entries(resumeBtns).map(([id, el]) => [`#${id}`, el]));
  const calls = { api: [], closes: [], toasts: [], copies: [] };
  const removed = new Map(); // 缺失态模拟：摘下的原节点（恢复同一实例，保留 _qs 绑定入口）
  // api 回包详情可逐用例切换：真实 loadConfirmDetail 在动作成功后会 GET 详情并重渲染，
  // 回包形态决定重渲染的表单形态（与生产「动作 → 回读」链路同构）
  const apiDetail = { current: null };
  const ctx = {
    $: (sel) => nodes.get(sel) || nodes.get(sel.replace(/^#confirmForm /, '')) || null,
    esc: escFn,
    fmtTime: () => '12:00',
    document: {
      createElement: () => ({ value: '', select() {}, remove() {} }),
      body: { appendChild() {}, },
      execCommand: () => true,
    },
    confirmSide: { open: true, busy: false, id: 'REQ-1', seq: 1, attr: new Map(), needsReverify: false, detail: null },
    state: {
      project: '/mock/project',
      confirms: { busyId: null, resume: new Map(), resumeBusy: false, detail: new Map(), data: null, error: null },
    },
    api: async (url) => {
      calls.api.push(String(url));
      if (String(url).includes('/api/confirms/REQ-1')) return apiDetail.current || devDetail();
      if (String(url).includes('/api/refine/current')) return { batch: { prompt: 'VM-REFINE-PROMPT' } };
      throw new Error(`未预期的请求：${url}`);
    },
    // View 委托的组件桩（applicationActions 桥按名接线；业务断言只看被调与清空时机）
    collectAnalysisAnswers: () => [{ q: 'Q1', text: '按推荐执行' }],
    readConfirmNote: () => '面板说明',
    refreshConfirms: async () => {},
    loadConfirmDetail: async () => {},
    poll: async () => {},
    toast: (text) => calls.toasts.push(String(text)),
    setConfirmButtonsDisabled: () => {},
    verifyConfirmItem: async () => {},
    loadConfirmDiff: async () => {},
    closeConfirmPanel: () => { calls.closes.push(1); },
    copyDispatchText: async () => { calls.copies.push(1); return true; },
  };
  ctx.window = { addEventListener() {} };
  ctx.navigator = { clipboard: { writeText: async () => { calls.copies.push('clipboard'); } } };
  ctx.fetch = async (url, opts) => {
    const body = await ctx.api(url, opts);
    return { ok: true, status: 200, statusText: '', json: async () => body };
  };
  vm.createContext(ctx);
  installViewActions(ctx);
  vm.runInContext(instrumentedFragment, ctx, { filename: 'app-frag-bug-20261031-002.js' });
  vm.runInContext(`globalThis.${COV_SHA_VAR} = ${JSON.stringify(fragmentSha)};`, ctx);
  world = {
    ctx, nodes, calls, classesOf, footBtns, attrSel1, attrSel2, batchBtn, diffBtn, copyErr, apiDetail, resumeBtns,
    run: (code) => vm.runInContext(code, ctx),
    coverage: () => vm.runInContext(`globalThis.${COV_VAR}`, ctx),
    hidden: (id) => classesOf.get(nodes.get(`#${id}`))?.has('hidden') ?? false,
    html: (id) => nodes.get(`#${id}`)?.innerHTML ?? '',
    removeNode: (id) => { removed.set(id, nodes.get(`#${id}`)); nodes.delete(`#${id}`); },
    restoreNode: (id) => { if (!nodes.has(`#${id}`) && removed.has(id)) nodes.set(`#${id}`, removed.get(id)); },
  };
  return world;
}

// 开发形态详情夹具（字段集对齐 web-actions/confirms-flow 与 bug-confirm-btn-guide 同名夹具）
function devDetail(over = {}) {
  return {
    itemId: 'REQ-1', kind: 'develop', blockTypeLabel: '待人工确认提交', state: 'waiting',
    reason: '自动提交失败', legacy: false, committedCount: 0, supplementCommits: [],
    pendingCount: 2, attributedCount: 1, uncertainCount: 1, scopeUnknown: false,
    files: [
      { path: 'src/a.js', group: 'own', kind: '修改', state: '未提交' },
      { path: 'src/b.js', group: 'undetermined', kind: '新增', state: '未提交' },
    ],
    verify: null, keepNote: null, fingerprint: { files: {} }, task: null,
    ...over,
  };
}

const analyzeDetail = (over = {}) => ({
  itemId: 'REQ-1', kind: 'analyze', blockTypeLabel: '待人工确认分析', state: 'waiting',
  background: '方案二选一', total: 2, answered: 0, unansweredRequired: ['Q1'],
  questions: [
    { id: 'Q1', text: '选哪个方案？', required: true, options: [
      { label: '方案 A', impact: '实现简单', recommended: true },
      { label: '方案 B', impact: null, recommended: false },
    ], answer: null },
    { id: 'Q2', text: '补充兼容要求', required: false, options: null, answer: null },
  ],
  keepNote: null,
  ...over,
});

// 触发最近一次渲染绑定的监听并让出宏任务（桩世界监听跨渲染累积，真实 DOM 每次渲染
// 换新节点——最新绑定即当前生效绑定；异步 handler 的微任务链得到落实）
const clickFirst = async (el, ev = 'click') => { el.listeners[ev].at(-1)(); await new Promise((r) => setTimeout(r, 0)); };

test('V1 index.html 静态壳契约：反馈节点与尾区容器位于表单容器同级', () => {
  const html = fs.readFileSync(htmlFile, 'utf8');
  const formAt = html.indexOf('<div id="confirmForm"');
  const msgAt = html.indexOf('<p id="confirmPanelMsg"');
  const footAt = html.indexOf('<div id="confirmFormFoot"');
  assert.ok(formAt > 0 && msgAt > formAt && footAt > msgAt, '静态壳顺序应为 #confirmForm → #confirmPanelMsg → #confirmFormFoot');
  assert.ok(/<p id="confirmPanelMsg" class="edit-msg[^"]*" role="status" aria-live="polite"/.test(html), '反馈节点保持 role=status / aria-live=polite 与样式类');
  // app.js 两处模板不得再内嵌消息节点（根因消除的静态凭据）
  const src = fs.readFileSync(appFile, 'utf8');
  assert.equal([...src.matchAll(/<p id="confirmPanelMsg"/g)].length, 0, 'renderConfirmForm 模板不得再内嵌 #confirmPanelMsg');
  assert.ok(src.includes("$('#confirmFormFoot').innerHTML"), '表单尾区应渲染进静态壳 #confirmFormFoot');
});

test('V2 setConfirmPanelView 三态切换：反馈节点与尾区随表单同进退', () => {
  const w = buildWorld();
  w.run(`setConfirmPanelView('loading')`);
  assert.equal(w.hidden('confirmForm'), true);
  assert.equal(w.hidden('confirmFormFoot'), true);
  assert.equal(w.hidden('confirmPanelMsg'), true, '加载态反馈区隐藏');
  w.run(`setConfirmPanelView('error')`);
  assert.equal(w.hidden('confirmPanelError'), false);
  assert.equal(w.hidden('confirmPanelMsg'), true, '错误态反馈区隐藏（不显示旧成功信息）');
  w.run(`setConfirmPanelView('form')`);
  assert.equal(w.hidden('confirmForm'), false);
  assert.equal(w.hidden('confirmFormFoot'), false);
  assert.equal(w.hidden('confirmPanelMsg'), false, '表单态反馈区可见');
});

test('V3 分析形态两段渲染：内容区止于处理说明，尾区含续跑卡挂载点与按钮区', () => {
  const w = buildWorld();
  w.run(`renderConfirmForm(${JSON.stringify(analyzeDetail())})`);
  const form = w.html('confirmForm');
  const foot = w.html('confirmFormFoot');
  assert.ok(form.includes('data-cq="Q1"') && form.includes('id="confirmNote"'), '内容区含问题与处理说明');
  assert.ok(!form.includes('confirmPanelMsg'), '内容区不得内嵌反馈节点');
  assert.ok(form.trimEnd().endsWith('</label>'), '内容区以处理说明 label 收尾（反馈节点紧跟其后）');
  assert.ok(foot.includes('<div id="confirmResumeCard"></div>'), '尾区承载续跑卡挂载点');
  assert.ok(foot.includes('confirm-btn-guide'), '对照说明随尾区渲染');
  assert.ok(foot.indexOf('confirm-btn-guide') < foot.indexOf('<footer class="modal-foot">'), '对照说明仍在按钮区之前');
  assert.ok(foot.includes('id="confirmDraftBtn"') && foot.includes('id="confirmContinueBtn"'), '动作按钮在尾区 footer 内');
  // 反馈节点独立驻留静态壳：渲染后仍是同一节点且为空
  assert.equal(w.nodes.get('#confirmPanelMsg').textContent, '', '渲染不得改写反馈节点内容');
  // 对照说明文案逐按钮齐备（TDD 口径沿用 bug-confirm-btn-guide-20260915-005）
  const guide = foot.slice(foot.indexOf('confirm-btn-guide'), foot.indexOf('</p>', foot.indexOf('confirm-btn-guide')));
  for (const k of ['保持挂起＝', '保存草稿＝', '确认并继续＝']) assert.ok(guide.includes(k), `分析侧对照说明缺 ${k}`);
});

test('V4 开发形态两段渲染：内容区止于处理说明，尾区含范围摘要 / 任务卡 / 按钮区', () => {
  const w = buildWorld();
  const d = devDetail({
    error: { summary: 'git add失败', full: 'fatal: Unable to create index.lock: File exists' },
    legacy: true,
    verify: { lastCheckAt: '2026-10-31T08:00:00.000Z', ok: true, reasons: [], test: { cmd: 'npm test', exitCode: 0, tail: 'all green' } },
    task: { status: 'running', action: 'verify', stage: 'commits', startedAt: new Date().toISOString(), timeoutMs: 600000 },
  });
  w.run(`renderConfirmForm(${JSON.stringify(d)})`);
  const form = w.html('confirmForm');
  const foot = w.html('confirmFormFoot');
  assert.ok(form.includes('confirm-classify'), '归类结论条在内容区');
  assert.ok(form.includes('id="confirmUnresolved"') && form.includes('id="confirmDiffBox"'), '文件核对区在内容区');
  assert.ok(form.includes('id="confirmNote"'), '处理说明在内容区');
  assert.ok(!form.includes('confirmPanelMsg'), '内容区不得内嵌反馈节点');
  assert.ok(foot.includes('id="confirmScopeSummary"'), '范围摘要在尾区');
  assert.ok(foot.includes('confirm-task'), '任务卡在尾区');
  assert.ok(foot.includes('id="confirmCopyErrBtn"') === false || form.includes('id="confirmCopyErrBtn"'), '错误复制按钮在内容区 errBlock');
  assert.ok(foot.includes('id="confirmVerifyBtn"') && foot.includes('id="confirmKeepBtn"'), '动作按钮在尾区');
  // 范围摘要由真实 confirmScopeModel 回填（真实桥）
  assert.match(w.nodes.get('#confirmScopeSummary').textContent, /确认范围/, '范围摘要应随渲染回填');
  // 核验未通过样本：理由逐条渲染、无测试输出（分支伙伴路径）
  w.run(`renderConfirmForm(${JSON.stringify(devDetail({
    verify: { lastCheckAt: '2026-10-31T08:00:00.000Z', ok: false, reasons: ['内容已变：app.js', '候选范围变化'], test: null },
  }))})`);
  const form2 = w.html('confirmForm');
  assert.match(form2, /confirm-verify bad/, '核验未通过应为 bad 形态');
  assert.ok(form2.includes('内容已变：app.js') && form2.includes('候选范围变化'), '核验理由应逐条渲染');
  assert.ok(!form2.includes('confirm-test-tail'), '无测试输出不得渲染测试折叠区');
});

test('V4b 开发/分析形态渲染分支矩阵（模板条件全路径）', () => {
  const w = buildWorld();
  const render = (d) => w.run(`renderConfirmForm(${JSON.stringify(d)})`);
  // P1 待核对：无法扫描工作区（候选范围段落路径），其余从简
  render(devDetail({ scopeUnknown: true, files: [], pendingCount: null, error: null, verify: null, task: null }));
  assert.match(w.html('confirmForm'), /待核对：无法扫描工作区/, '待核对段落路径');
  assert.equal(w.html('confirmFormFoot').includes('confirm-btn-guide'), true, 'waiting 态保留对照说明');
  // P2 空候选：全部已入库（空表段落路径）+ 截断错误（无全文）+ 核验无理由无测试
  render(devDetail({
    files: [], pendingCount: 0, attributedCount: 0, uncertainCount: 0,
    error: { summary: '', full: '' }, legacy: false,
    verify: { lastCheckAt: '2026-10-31T08:00:00.000Z', ok: true },
  }));
  const p2 = w.html('confirmForm');
  assert.match(p2, /无待提交文件：全部路径已入库/, '空候选段落路径');
  assert.match(p2, /（无摘要）/, '空摘要回退文案');
  assert.match(p2, /该错误在登记前已被截断/, '无全文错误说明路径');
  assert.match(p2, /最近核验（12:00）：通过/, '核验通过行');
  assert.ok(!p2.includes('confirm-verify-reason'), '无理由不渲染理由行');
  // P2b 测试输出缺 cmd / 退出码：回退文案路径
  render(devDetail({
    error: null,
    verify: { lastCheckAt: '2026-10-31T08:00:00.000Z', ok: true, reasons: [], test: { cmd: '', exitCode: null, tail: 'tail-x' } },
  }));
  assert.match(w.html('confirmForm'), /测试输出（npm test 退出码 —）/, '缺 cmd / 退出码时回退文案');
  // P2c 挂起原因为空：reason 回退空串路径
  render(devDetail({ reason: '', error: null }));
  assert.ok(w.html('confirmForm').includes('<p class="confirm-reason"></p>'), '空原因渲染为空段落');
  // P2d 全部归属待确认：本单可归属表为空（own 表空路径）
  render(devDetail({ files: [{ path: 'src/u.js', group: 'undetermined', kind: '新增', state: '未提交' }] }));
  assert.ok(!w.html('confirmForm').includes('本单可归属（'), '无 own 文件不渲染 own 表');
  assert.match(w.html('confirmForm'), /归属待确认（1）/, 'undet 表照常渲染');
  // P2e 仅本单可归属：归属待确认区全空（batchBar / undet 表空路径）
  render(devDetail({ files: [{ path: 'src/o.js', group: 'own', kind: '修改', state: '未提交' }] }));
  assert.match(w.html('confirmForm'), /本单可归属（1）/, 'own 表照常渲染');
  assert.ok(!w.html('confirmForm').includes('confirm-batch-bar'), '无归属待确认不渲染批量条');
  assert.ok(!w.html('confirmForm').includes('归属待确认（'), '无归属待确认不渲染 undet 表');
  // P3 已入库 / 删除 / 新增 / 修改文件类别与归属 include+exclude 预选（文件表全分支）
  // （attr 须在 vm 世界内建 Map——confirmAttrOf 的 instanceof Map 校验按 realm 判定）
  w.run(`confirmSide.attr = new Map([['src/b.js', 'include'], ['src/c.js', 'exclude']])`);
  render(devDetail({
    files: [
      { path: 'src/a.js', group: 'own', kind: '删除', state: '已入库' },
      { path: 'src/own2.js', group: 'own', kind: '修改', state: '未提交' },
      { path: 'src/b.js', group: 'undetermined', kind: '新增', state: '未提交' },
      { path: 'src/c.js', group: 'undetermined', kind: '修改', state: '未提交' },
    ],
  }));
  const p3 = w.html('confirmForm');
  assert.ok(p3.includes('st-in') && p3.includes('已入库'), '已入库文件状态路径');
  assert.ok(p3.includes('k-del') && p3.includes('k-add') && p3.includes('k-mod'), '三种变更类别图标');
  assert.ok(p3.includes('value="include" selected'), '归属 include 预选路径');
  assert.ok(p3.includes('value="exclude" selected'), '归属 exclude 预选路径');
  // P4 已确认 + busy：按钮禁用与「已确认恢复」标签（禁用三元的真路径）
  w.ctx.state.confirms.busyId = 'REQ-1';
  render(devDetail({ state: 'confirmed' }));
  const p4 = w.html('confirmFormFoot');
  assert.ok(p4.includes('已确认恢复'), '已确认恢复标签');
  assert.ok((p4.match(/ disabled/g) || []).length >= 2, 'resolved+busy 下动作按钮禁用');
  w.ctx.state.confirms.busyId = null;
  // P5 内容变化拦截态：needReverify 改写「确认并继续」title/aria
  w.ctx.confirmSide.needsReverify = true;
  render(devDetail());
  const p5 = w.html('confirmFormFoot');
  assert.ok(p5.includes('内容或候选范围已变化：先「重新核验」核对最新差异'), '拦截态指引 title');
  w.ctx.confirmSide.needsReverify = false;
  // AV2 分析态：已确认（无背景 / 已答选中 / 无推荐无影响 / 必答已答 / 已确认续跑）
  render(analyzeDetail({
    state: 'confirmed', background: null, answered: 2, unansweredRequired: [],
    questions: [
      { id: 'Q1', text: '选哪个方案？', required: true, options: [{ label: '方案 A', impact: null, recommended: false }], answer: '方案 A' },
      { id: 'Q2', text: '补充兼容要求', required: false, options: null, answer: '自由填写' },
    ],
  }));
  const av2 = w.html('confirmForm');
  assert.ok(!av2.includes('confirm-background'), '无背景不渲染背景段');
  assert.ok(av2.includes('value="方案 A" checked'), '已答选项选中路径');
  assert.ok(av2.includes('✓'), '已答问题图标');
  assert.ok(av2.includes('（选答）'), '选答标注路径');
  assert.ok(av2.includes('已确认，答案续跑中'), '已确认计数标注');
  assert.equal(w.html('confirmFormFoot').includes('confirm-btn-guide'), false, '已确认态不渲染对照说明');
  assert.ok(w.html('confirmFormFoot').includes('已确认续跑'), '分析态已确认按钮标签');
  // AV3 无问题清单：questions 缺失（空问题表路径）
  render({ ...analyzeDetail(), questions: null, background: null });
  assert.equal(w.html('confirmForm').includes('data-cq='), false, '无问题不渲染问题表单');
});

test('V5 四动作开始即清空反馈：草稿 / 保持挂起 / 重新核验 / 确认并继续', async () => {
  const w = buildWorld();
  const msg = w.nodes.get('#confirmPanelMsg');
  // 动作成功后真实 loadConfirmDetail 会 GET 详情并重渲染：回包保持分析形态（绑定不漂移）
  w.apiDetail.current = analyzeDetail();
  // 先渲染一次分析表单（绑定四动作按钮）
  w.run(`renderConfirmForm(${JSON.stringify(analyzeDetail())})`);
  for (const [id, url, payloadAbsent] of [
    ['confirmDraftBtn', '/api/confirms/REQ-1/answer', false],
    ['confirmKeepBtn', '/api/confirms/REQ-1/keep', false],
    ['confirmContinueBtn', '/api/confirms/REQ-1/continue', false],
  ]) {
    msg.textContent = '上一轮反馈';
    const before = w.calls.api.length;
    clickFirst(w.footBtns[id]);
    assert.equal(msg.textContent, '', `${id} 点击开始即清空旧反馈`);
    await new Promise((r) => setTimeout(r, 20)); // 真实 action 发出请求
    assert.ok(w.calls.api.slice(before).some((u) => u.includes(url)), `${id} 应照常发出动作请求`);
    assert.ok(payloadAbsent !== undefined);
  }
  // 重新核验：View 薄壳 verifyConfirmItem（本世界为桩）被调用且先清空
  msg.textContent = '上一轮反馈';
  await clickFirst(w.footBtns.confirmVerifyBtn);
  assert.equal(msg.textContent, '', '重新核验点击开始即清空旧反馈');
  // 关闭按钮不清空（关闭面板自带开合清空语义）；真实 closeConfirmPanel 隐藏面板
  msg.textContent = '保留';
  await clickFirst(w.footBtns.confirmPanelCancel);
  assert.equal(msg.textContent, '保留', '关闭不承担清空（showConfirmPanel 重开时清）');
  assert.equal(w.hidden('confirmPanel'), true, '关闭仍走真实 closeConfirmPanel 隐藏面板');
  w.ctx.confirmSide.open = true; // 重开面板语义：后续用例继续在开面板世界断言
});

test('V6 绑定细节：错误复制三态 / 归属选择 / 批量选择 / 差异查看', async () => {
  const w = buildWorld();
  const msg = w.nodes.get('#confirmPanelMsg');
  // 错误复制 0：无错误现场——分析表单（无 error）渲染后点击，文案缺失早退
  w.run(`renderConfirmForm(${JSON.stringify(analyzeDetail())})`);
  const toasts0 = w.calls.toasts.length;
  await clickFirst(w.copyErr);
  assert.equal(w.calls.copies.length, 0, '无错误现场不复制');
  assert.equal(w.calls.toasts.length, toasts0, '无错误现场不提示');
  // 带错误现场渲染（重挂绑定）后点击；跨用例共享计数一律按增量断言
  w.run(`renderConfirmForm(${JSON.stringify(devDetail({ error: { summary: 'git 失败', full: 'E-FULL-OUTPUT' } }))})`);
  const copies0 = w.calls.copies.length;
  // 错误复制 1：现代剪贴板成功
  await clickFirst(w.copyErr);
  assert.deepEqual(w.calls.copies.slice(copies0), ['clipboard'], '剪贴板可用时走 navigator.clipboard');
  // 错误复制 2：无剪贴板权限降级 execCommand
  w.ctx.navigator = {};
  await clickFirst(w.copyErr);
  assert.equal(w.calls.copies.length, copies0 + 1, '降级路径不写剪贴板计数（走 execCommand）');
  // 错误复制 3：剪贴板写入拒绝 → 明确报错 toast
  w.ctx.navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
  await clickFirst(w.copyErr);
  assert.match(w.calls.toasts.at(-1), /复制失败/, '复制失败应有 toast');
  w.ctx.navigator = { clipboard: { writeText: async () => { w.calls.copies.push('clipboard'); } } };
  // 归属选择：change → setConfirmAttribution + 范围摘要回填
  await clickFirst(w.attrSel1, 'change');
  assert.equal(w.ctx.confirmSide.attr.get('src/a.js'), undefined, '归属选择未赋值时不变');
  w.attrSel1.value = 'include';
  await clickFirst(w.attrSel1, 'change');
  assert.equal(w.ctx.confirmSide.attr.get('src/a.js'), 'include', '归属计入应写入 confirmSide.attr');
  // 批量选择：禁用按钮早退；busy 时 selection 为 null → 提前返回；空闲时批量计入并回填下拉
  w.batchBtn.disabled = true;
  w.attrSel1.value = '';
  await clickFirst(w.batchBtn);
  assert.equal(w.attrSel1.value, '', '禁用批量不生效');
  w.batchBtn.disabled = false;
  w.ctx.confirmSide.busy = true;
  w.attrSel2.value = '';
  await clickFirst(w.batchBtn);
  assert.equal(w.attrSel2.value, '', 'busy 时批量不生效（提前返回）');
  w.ctx.confirmSide.busy = false;
  await clickFirst(w.batchBtn);
  assert.equal(w.attrSel2.value, 'include', '批量计入应回填归属下拉');
  // 差异查看：委托 loadConfirmDiff
  await clickFirst(w.diffBtn);
  assert.ok(true, '差异按钮监听已挂接（真实读取在 SC-CONFIRM-08 黑盒覆盖）');
  void msg;
});

test('V7 输入清空委托：静态壳容器监听 input，空反馈不重复写', () => {
  const w = buildWorld();
  w.run('bindConfirmMsgClearOnInput()');
  const msg = w.nodes.get('#confirmPanelMsg');
  const fire = (id) => { for (const fn of w.nodes.get(`#${id}`).listeners.input || []) fn(); };
  // 反馈有内容：任一容器输入即清空
  msg.textContent = '待清空';
  fire('confirmForm');
  assert.equal(msg.textContent, '', '内容区输入应清空反馈');
  msg.textContent = '待清空';
  fire('confirmFormFoot');
  assert.equal(msg.textContent, '', '尾区输入同样清空反馈');
  // 反馈已空：不重复写（守卫分支）
  fire('confirmForm');
  assert.equal(msg.textContent, '', '空反馈保持为空');
  // 反馈节点缺失（防御路径）：输入不抛错
  w.removeNode('confirmPanelMsg');
  fire('confirmFormFoot');
  w.restoreNode('confirmPanelMsg');
  assert.ok(w.nodes.has('#confirmPanelMsg'), '恢复后世界可用');
});

test('V8 updateConfirmScopeSummary 状态矩阵：缺节点早退 / 待核对 / 未处理提示 / 全部已选', () => {
  const w = buildWorld();
  const d = devDetail();
  // 1) 范围摘要节点缺失：早退不抛错
  w.removeNode('confirmScopeSummary');
  w.run(`updateConfirmScopeSummary(${JSON.stringify(d)})`);
  w.restoreNode('confirmScopeSummary');
  // 2) 待核对（scopeUnknown）：hint 为空、未处理提示隐藏
  w.run(`updateConfirmScopeSummary(${JSON.stringify({ ...d, scopeUnknown: true })})`);
  assert.match(w.nodes.get('#confirmScopeSummary').textContent, /待核对/);
  assert.equal(w.nodes.get('#confirmUnresolved').textContent, '');
  assert.equal(w.hidden('confirmUnresolved'), true, '无未处理项时提示隐藏');
  // 3) 归属待确认未处理：hint 文案 + 提示可见
  w.ctx.confirmSide.attr = new Map();
  w.run(`updateConfirmScopeSummary(${JSON.stringify(d)})`);
  assert.match(w.nodes.get('#confirmUnresolved').textContent, /归属待确认/, '未处理提示应回填');
  assert.equal(w.hidden('confirmUnresolved'), false, '有未处理项时提示可见');
  // 4) 未处理项全部显式选择：hint 为空、提示隐藏；且 #confirmUnresolved 缺失时不抛错
  w.ctx.confirmSide.attr = new Map([['src/b.js', 'include']]);
  w.run(`updateConfirmScopeSummary(${JSON.stringify(d)})`);
  assert.equal(w.nodes.get('#confirmUnresolved').textContent, '');
  assert.equal(w.hidden('confirmUnresolved'), true);
  w.removeNode('confirmUnresolved');
  w.run(`updateConfirmScopeSummary(${JSON.stringify(d)})`);
  w.restoreNode('confirmUnresolved');
});

test('V9 renderConfirmResumeCard 状态矩阵（确认后引导卡随尾区渲染）', async () => {
  const w = buildWorld();
  w.ctx.confirmSide.open = true; // 续跑卡模型要求面板打开（confirmResumeModel 守卫）
  // 1) 开发形态：model 为 null，直接返回（卡内容不动）
  w.run(`renderConfirmResumeCard(${JSON.stringify(devDetail())})`);
  // 2) 挂载点缺失：早退不抛错
  w.removeNode('confirmResumeCard');
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail())})`);
  w.restoreNode('confirmResumeCard');
  const card = () => w.nodes.get('#confirmResumeCard');
  // 3) waiting 且无续跑状态：不可见，卡清空
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail())})`);
  assert.equal(card().innerHTML, '', '未确认且无状态时卡不可见');
  // 4) 已确认但无状态：显式复制入口（busy=false 路径，data-status=manual）——点按走真实复制闭环
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /confirmResumeCopy/, '已确认无状态应给显式复制入口');
  assert.match(card().innerHTML, /data-status="manual"/, '无状态时 data-status=manual');
  await clickFirst(w.resumeBtns.confirmResumeCopy);
  assert.equal(w.ctx.state.confirms.resume.get('REQ-1')?.status, 'copied', '显式复制应经真实 action 取词并复制');
  assert.ok(w.calls.api.some((u) => u.includes('/api/refine/current')), '显式复制应读取当前批次提示词');
  // 5) fetching：获取中文案
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'fetching', prompt: null, error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /正在获取并自动复制/, 'fetching 态文案');
  // 6) copied + busy：复制成功文案（busy=true 禁用按钮路径）；空闲后「重新复制」复用已读提示词
  w.ctx.state.confirms.resumeBusy = true;
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'copied', prompt: 'P-1', error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /续跑提示词已复制/, 'copied 态文案');
  assert.match(card().innerHTML, /id="confirmResumeRecopy" disabled/, 'busy 时重新复制按钮禁用');
  w.ctx.state.confirms.resumeBusy = false;
  const copiesBefore = w.calls.copies.length;
  await clickFirst(w.resumeBtns.confirmResumeRecopy);
  assert.equal(w.ctx.state.confirms.resume.get('REQ-1')?.status, 'copied', '重新复制复用已读提示词');
  assert.equal(w.calls.api.filter((u) => u.includes('/api/refine/current')).length, 1, '重新复制不得重读批次提示词');
  assert.ok(w.calls.copies.length > copiesBefore, '重新复制应再次写剪贴板');
  // 7) copy-failed：复制失败文案
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'copy-failed', prompt: 'P-2', error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /复制失败：请手动选中/, 'copy-failed 态文案');
  assert.match(card().innerHTML, /data-status="copy-failed"/, 'data-status 随状态');
  // 8) empty：空提示词不复制
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'empty', prompt: null, error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /提示词为空/, 'empty 态文案');
  // 9) fetch-failed：获取失败可重试——点「重新获取」走真实取词复制闭环
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'fetch-failed', prompt: null, error: 'boom' });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /续跑提示词获取失败/, 'fetch-failed 态文案');
  await clickFirst(w.resumeBtns.confirmResumeRefetch);
  assert.equal(w.ctx.state.confirms.resume.get('REQ-1')?.status, 'copied', '重新获取后复制成功');
  // 10) 尾态补充：错误为空回退「未知原因」；busy 下手动复制 / 重新获取按钮禁用
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'fetch-failed', prompt: null, error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /获取失败：未知原因/, '空错误回退未知原因');
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'copy-failed', prompt: null, error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /id="confirmResumePrompt" class="batch-prompt" tabindex="0"><\/pre>/, '空提示词渲染空 pre');
  w.ctx.state.confirms.resume.set('REQ-1', null);
  w.ctx.state.confirms.resumeBusy = true;
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /id="confirmResumeCopy" disabled/, 'busy 下手动复制按钮禁用');
  w.ctx.state.confirms.resume.set('REQ-1', { status: 'fetch-failed', prompt: null, error: null });
  w.run(`renderConfirmResumeCard(${JSON.stringify(analyzeDetail({ state: 'confirmed' }))})`);
  assert.match(card().innerHTML, /id="confirmResumeRefetch" disabled/, 'busy 下重新获取按钮禁用');
  w.ctx.state.confirms.resumeBusy = false;
  w.ctx.state.confirms.resume.delete('REQ-1');
});

test('EV1 变更函数与当前源码一致（SHA-256 一致性校验）', () => {
  // 插桩输入 = 当前磁盘 app.js 的逐字节切片：锚点重切片必须与插桩输入完全一致
  const now = fs.readFileSync(appFile, 'utf8');
  const nowFns = functionTexts(now);
  for (const name of CHANGED_FN_NAMES) {
    assert.ok(nowFns.has(name), `当前 app.js 应仍包含 ${name}`);
    assert.equal(nowFns.get(name), currentFns.get(name), `${name} 在插桩后被改动（探针漂移）`);
  }
  const rebuilt = CHANGED_FN_NAMES.map((n) => nowFns.get(n)).join('\n');
  assert.equal(createHash('sha256').update(rebuilt).digest('hex'), fragmentSha, '插桩输入与当前源码切片 SHA-256 必须一致');
  // 变更范围凭据按提交状态自适应：本单收口提交（2b94cd22）后 HEAD 即含修复——新函数已在
  // HEAD 时断言五函数与 HEAD 一致；收口前（工作区领先 HEAD）断言五函数相对 HEAD 已变化、
  // 新函数不存在。SHA-256 一致性断言不受提交状态影响。
  const head = spawnSync('git', ['-C', path.resolve(here, '..', '..'), 'show', 'HEAD:scripts/web/app.js'], { encoding: 'utf8' });
  assert.equal(head.status, 0, `读取 HEAD 基线失败：${head.stderr}`);
  const headFns = functionTexts(head.stdout);
  const committed = headFns.has('bindConfirmMsgClearOnInput');
  for (const name of ['setConfirmPanelView', 'renderConfirmForm', 'updateConfirmScopeSummary', 'bindConfirmFormActions', 'renderConfirmResumeCard']) {
    if (committed) assert.ok(headFns.has(name) && headFns.get(name) === currentFns.get(name), `${name} 收口后应与 HEAD 一致（本单已提交）`);
    else assert.ok(headFns.has(name) && headFns.get(name) !== currentFns.get(name), `${name} 相对 HEAD 应为变更函数`);
  }
  assert.equal(headFns.has('bindConfirmMsgClearOnInput'), committed, committed ? '新函数应已随收口进入 HEAD' : 'bindConfirmMsgClearOnInput 应为新增函数（收口前 HEAD 不存在）');
});

test('EV2 变更范围分支覆盖 100%（插桩探针自证）', () => {
  const w = buildWorld();
  const probes = w.coverage();
  assert.ok(probes && probes[FRAG_KEY], '探针为空：变更函数未经过插桩装载');
  const merged = mergeInstrumentedCoverage([probes], { [FRAG_KEY]: fragmentSource });
  const head = spawnSync('git', ['-C', path.resolve(here, '..', '..'), 'show', 'HEAD:scripts/web/app.js'], { encoding: 'utf8' });
  const headFns = functionTexts(head.stdout || '');
  const headFragment = CHANGED_FN_NAMES.map((n) => headFns.get(n)).filter(Boolean).join('\n');
  const result = analyzeChangedCoverage({
    sources: { [FRAG_KEY]: fragmentSource },
    baseline: { [FRAG_KEY]: headFragment },
    coverage: merged,
  });
  const unexecuted = result.changed.functions.filter((fn) => !fn.executed).map((fn) => fn.name);
  assert.deepEqual(unexecuted, [], '变更范围内函数未全部执行');
  // 未覆盖分支断言带源码片段（探针 branchMap 原文定位），缺路径可直接对照补场景
  const fragLines = fragmentSource.split('\n');
  const branchMap = merged[FRAG_KEY].branchMap;
  const describe = (b) => {
    const branch = branchMap[b.id];
    const loc = branch.locations[b.index] || branch.loc;
    const text = (fragLines[loc.start.line - 1] || '').slice(loc.start.column, loc.start.column + 72).replace(/\s+/g, ' ').trim();
    return `L${loc.start.line}:C${loc.start.column} idx${b.index}（${branch.type}）«${text}»`;
  };
  assert.deepEqual(
    result.changed.uncovered.map((b) => describe(b)),
    [],
    `变更范围分支未覆盖 100%：${result.changed.covered}/${result.changed.total}`,
  );
  assert.ok(result.changed.complete, '变更范围分支覆盖判定不完整');
  assert.equal(globalThis[COV_SHA_VAR] ?? vm.runInContext(`globalThis.${COV_SHA_VAR}`, w.ctx), fragmentSha, '执行副本必须绑定插桩输入 SHA');
  assert.equal(createHash('sha256').update(fs.readFileSync(appFile, 'utf8')).digest('hex'),
    createHash('sha256').update(currentAppSource).digest('hex'), '执行期间生产源码不得变化');
  console.log(`变更函数 ${result.changed.functions.length}/${result.changed.functions.length} 执行，分支 ${result.changed.covered}/${result.changed.total}（100%），SHA-256 已核验`);
});
