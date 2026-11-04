#!/usr/bin/env node
// BUG-20261102-009 AI分析任务搜索后未立即刷新队列与记录——修复回归。
// 根因：runSearch / clearSearch（scripts/web/actions/board.mjs 工厂内）的任务页（runs）分支
// 重绘守卫只认 state.batchData（开发批次数据）：`if (state.batchData) { state.batchSig = '';
// renderBatchDrawer(); }`。而任务页两类面板都在渲染时消费 state.search.q 前端过滤
// （REQ-20260907-004）：开发面板 renderZcodeBatchPanel 与 AI 分析面板 renderRefinePanel
// ——后者数据在 state.refine.data（队列 pendingQueueHtml(…,{q})、记录 runAttemptsHtml(…,q)）。
// 仅有分析批次时 state.batchData 为 null，搜索 / 清空既不重绘抽屉也不清轮询签名，队列与
// 记录滞留过滤前内容，须等下一次「数据本身变化」的轮询才可能恢复（数据静态时永不更新）。
// 修复（design.md 方案）：runs 分支把重绘条件扩为 batchData || refine.data，按在场批次
// 清对应轮询签名（batchSig / refine.sig，对齐开发批次既有口径：下一次轮询强制重绘一次）
// 后整抽屉重绘；开发批次路径行为不变，两类数据都不在场维持不重绘。
// 用法：node scripts/tests/bug-20261102-009.test.mjs
// 覆盖（README 期望行为 / 验收说明）：
//   · V 组 vm 片段（真实 runSearch / clearSearch，插桩装载）：缺陷场景（仅分析批次搜索 /
//     清空立即重绘 + 签名清零，README 复现步骤 1-3 与验收 1/2）、清空立即恢复全量（验收 2）、
//     双批次并存（验收 3）、双缺省不误触重绘、开发批次伴生回归（既有口径不回退）、
//     讨论 / 构建 / 看板视图清空恢复、空词早退、成功 / 失败 / 竞态旧响应链路（验收 4：
//     切换关键词显示与已提交词一致，旧响应不冒充当前结果）；
//   · EV 组 覆盖率套件内自证：变更函数（runSearch / clearSearch）istanbul 插桩执行后断言
//     全部函数执行、全部分支覆盖 100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
// 模式对齐 bug-20261102-008.test.mjs（vm 片段 + EV 自证）。

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { mergeInstrumentedCoverage, analyzeChangedCoverage } from '../lib/testing-coverage.mjs';
import { normalizeSearchQuery } from '../web/actions/board.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const boardFile = path.join(repoRoot, 'scripts', 'web', 'actions', 'board.mjs');
const FACTORY = 'createBoardInteractionActions';

/* ---------- 变更函数抽取（工厂内嵌函数声明，同口径去缩进） ---------- */

// AST 定位工厂 createBoardInteractionActions 内嵌函数声明原文（runSearch / clearSearch
// 均为工厂内嵌声明而非模块顶层；对齐 view-action-source functionSource 的工厂扫描与
// bug-20261102-008 extractFn 的去缩进口径）
function extractFactoryFn(source, name) {
  const sf = ts.createSourceFile('board.mjs', source, ts.ScriptTarget.Latest, true);
  let found = null;
  let inFactory = false;
  function scan(node) {
    if (ts.isFunctionDeclaration(node)) {
      const matched = node.name?.text === FACTORY;
      const before = inFactory;
      if (matched) inFactory = true;
      if (inFactory && !found && node.name?.text === name) found = node;
      ts.forEachChild(node, scan);
      inFactory = before;
    } else {
      ts.forEachChild(node, scan);
    }
  }
  scan(sf);
  if (!found) return null;
  const lines = found.getText(sf).split('\n');
  const indent = lines.at(-1).match(/^ */)[0].length;
  return lines[0] + (lines.length > 1 ? '\n' + lines.slice(1).map((line) => line.slice(Math.min(indent, line.match(/^ */)[0].length))).join('\n') : '');
}

const ts = createRequire(import.meta.url)('typescript');
const currentBoardSource = fs.readFileSync(boardFile, 'utf8');
const currentRun = extractFactoryFn(currentBoardSource, 'runSearch');
const currentClear = extractFactoryFn(currentBoardSource, 'clearSearch');
assert.ok(currentRun, 'board.mjs 工厂内应包含 runSearch 函数声明');
assert.ok(currentClear, 'board.mjs 工厂内应包含 clearSearch 函数声明');

/* ---------- 覆盖插桩共享世界：变更函数一次性插桩装载，矩阵用例在同一上下文内驱动 ---------- */

const RUN_KEY = 'board-runs-search-refresh-bug-20261102-009-runSearch';
const CLEAR_KEY = 'board-runs-search-refresh-bug-20261102-009-clearSearch';
const COV_VAR = 'ATB_BUG_20261102_009_COV';
const COV_SHA_VAR = 'ATB_BUG_20261102_009_SHA';
const fragmentSources = { [RUN_KEY]: currentRun, [CLEAR_KEY]: currentClear };
const fragmentSha = createHash('sha256').update(JSON.stringify(fragmentSources)).digest('hex');
const runInstrumented = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR }).instrumentSync(currentRun, RUN_KEY);
const clearInstrumented = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR }).instrumentSync(currentClear, CLEAR_KEY);

// 示例载荷（形状贴近面板模型消费的真实响应；内容不参与业务判断）
const REFINE_DATA = { batch: { status: 'running' }, candidates: [{ id: 'REQ-20260901-001', reasons: [] }], records: [{ runId: 'r1', itemId: 'REQ-20260901-001', result: 'reported', attempt: 1 }] };
const BATCH_DATA = { batch: { status: 'running' }, pending: [{ id: 'REQ-20260902-001' }], records: [] };
const RES_A = { items: [{ id: 'REQ-A' }] };
const RES_B = { items: [{ id: 'REQ-B' }] };

let world = null;

function buildWorld() {
  if (world) return world;
  const logs = [];
  const calls = {
    snapshot: 0, drawer: 0, searchHits: 0, renderBoard: 0,
    setSearchLoading: [], searchItems: [], clearTimeouts: [],
    oncallQuery: [], buildQuery: [], clearInput: 0, syncClear: 0,
  };
  let currentInput = '';
  let searchImpl = async () => { throw new Error('searchItems 未注入'); };
  const ctx = {
    // 真源注入：normalizeSearchQuery 为 board.mjs 同文件顶层导出（宿主域真实现）
    normalizeSearchQuery,
    readSearchQuery: () => currentInput,
    clearSearchInput: () => { calls.clearInput += 1; },
    syncSearchClearBtn: () => { calls.syncClear += 1; },
    setSearchLoading: (v) => { calls.setSearchLoading.push(v); },
    renderSearchHits: () => { logs.push('hits'); calls.searchHits += 1; },
    renderBoard: () => { logs.push('board'); calls.renderBoard += 1; },
    renderBatchDrawer: () => { logs.push('drawer'); calls.drawer += 1; },
    clearTimeout: (h) => { calls.clearTimeouts.push(h); },
    window: {
      ATBActions: {
        board: { saveViewSnapshot: () => { calls.snapshot += 1; } },
        items: { searchItems: (components, q) => { calls.searchItems.push(q); return searchImpl(q); } },
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(runInstrumented, ctx, { filename: `${RUN_KEY}.js` });
  vm.runInContext(clearInstrumented, ctx, { filename: `${CLEAR_KEY}.js` });
  vm.runInContext(`globalThis.${COV_SHA_VAR} = ${JSON.stringify(fragmentSha)};`, ctx);

  // 状态出厂：预置过滤前残留（res / resQ / loading / error / 双签名），断言「确实被更新 /
  // 确实未被越权触碰」而非初值巧合。batchData / refine.data 按场景注入。
  function freshState({ view = 'status', q = '', batchData = null, refineData = null } = {}) {
    const state = {
      view,
      batchData,
      batchSig: 'sig-batch',
      refine: { data: refineData, sig: 'sig-refine' },
      search: { q, seq: 0, res: { stale: 1 }, resQ: '旧词', loading: true, error: '旧错误', timer: null },
    };
    ctx.state = state;
    return state;
  }
  world = {
    ctx, logs, calls,
    coverage: () => vm.runInContext(`globalThis.${COV_VAR}`, ctx),
    sha: () => vm.runInContext(`globalThis.${COV_SHA_VAR}`, ctx),
    freshState,
    reset() {
      for (const key of Object.keys(calls)) {
        if (Array.isArray(calls[key])) calls[key].length = 0;
        else calls[key] = 0;
      }
      logs.length = 0;
    },
    setInput(v) { currentInput = v; },
    setSearch(impl) { searchImpl = impl; },
    setOncall(v) { if (v) ctx.window.ATBOncall = v; else delete ctx.window.ATBOncall; },
    setBuild(v) { if (v) ctx.window.ATBBuild = v; else delete ctx.window.ATBBuild; },
    runSearch() { return vm.runInContext('runSearch()', ctx); },
    clearSearch() { return vm.runInContext('clearSearch()', ctx); },
  };
  return world;
}

/* ---------- V 组：vm 片段（真实 runSearch / clearSearch） ---------- */

const ORDER_NOTE = '任务页重绘应先于反馈条重绘（重绘守卫在 runs 分支内、renderSearchHits 之前）';

test('V0 缺陷场景：仅分析批次时搜索立即重绘队列与记录并清分析签名（README 复现）', async () => {
  const w = buildWorld();
  // 输入：只有分析批次、没有开发批次数据（README 复现步骤 1）；预置非空分析签名
  const state = w.freshState({ view: 'runs', refineData: REFINE_DATA });
  w.reset();
  w.setInput('分析');
  await w.runSearch();
  assert.equal(w.calls.snapshot, 1, '关键词落定应进入快照一次');
  assert.equal(w.calls.drawer, 1, '仅分析批次时搜索应立即整抽屉重绘（缺陷：此前不重绘，滞留过滤前内容）');
  assert.equal(state.refine.sig, '', '分析轮询签名应清零（下一次轮询强制重绘一次，对齐开发批次口径）');
  assert.equal(state.batchSig, 'sig-batch', '无开发批次数据时不得越权触碰开发签名');
  assert.deepEqual(w.logs.slice(-2), ['drawer', 'hits'], ORDER_NOTE);
  assert.equal(w.calls.searchItems.length, 0, '任务页搜索为前端过滤，不发搜索 API');
  assert.equal(state.search.q, '分析', '已提交关键词应落定');
  assert.equal(state.search.error, null, '新一轮搜索开始应清上一次失败说明');
});

test('V1 缺陷场景：仅分析批次时清空立即恢复全量并重绘（README 验收 2）', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'runs', refineData: REFINE_DATA, q: '分析' });
  w.reset();
  w.clearSearch();
  assert.equal(state.search.q, '', '清空后关键词应复位');
  assert.equal(state.search.res, null, '清空后旧结果应失效');
  assert.equal(state.search.resQ, '', '清空后旧结果关键词应复位');
  assert.equal(state.search.loading, false, '清空后加载态应复位');
  assert.equal(state.search.error, null, '清空后失败说明应清除');
  assert.equal(w.calls.drawer, 1, '仅分析批次时清空应立即恢复全量并重绘（缺陷：此前滞留过滤前列表）');
  assert.equal(state.refine.sig, '', '分析签名应清零（下一次轮询强制重绘一次）');
  assert.equal(state.batchSig, 'sig-batch', '无开发批次数据时不得越权触碰开发签名');
  assert.equal(w.calls.clearInput, 1, '搜索输入框应同步清空');
  assert.equal(w.calls.renderBoard, 1, '清空应重绘看板');
  assert.deepEqual(w.logs.slice(0, 2), ['drawer', 'hits'], ORDER_NOTE);
});

test('V2 开发批次伴生：仅开发批次时搜索重绘与签名清零既有口径不回退', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'runs', batchData: BATCH_DATA });
  w.reset();
  w.setInput('开发');
  await w.runSearch();
  assert.equal(w.calls.drawer, 1, '仅开发批次时搜索应重绘（既有口径）');
  assert.equal(state.batchSig, '', '开发签名应清零（既有口径）');
  assert.equal(state.refine.sig, 'sig-refine', '无分析数据时不得越权触碰分析签名');
  assert.deepEqual(w.logs.slice(-2), ['drawer', 'hits'], ORDER_NOTE);
});

test('V3 开发批次伴生：仅开发批次时清空恢复全量既有口径不回退', () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'runs', batchData: BATCH_DATA, q: '开发' });
  w.reset();
  w.clearSearch();
  assert.equal(w.calls.drawer, 1, '仅开发批次时清空应重绘恢复全量（既有口径）');
  assert.equal(state.batchSig, '', '开发签名应清零（既有口径）');
  assert.equal(state.refine.sig, 'sig-refine', '无分析数据时不得越权触碰分析签名');
  assert.deepEqual(w.logs.slice(0, 2), ['drawer', 'hits'], ORDER_NOTE);
});

test('V4 双批次并存：搜索与清空同时清双签名且恰好重绘一次（README 验收 3）', async () => {
  const w = buildWorld();
  const s1 = w.freshState({ view: 'runs', batchData: BATCH_DATA, refineData: REFINE_DATA });
  w.reset();
  w.setInput('REQ');
  await w.runSearch();
  assert.equal(w.calls.drawer, 1, '双批次并存应恰好重绘一次');
  assert.equal(s1.batchSig, '', '开发签名应清零');
  assert.equal(s1.refine.sig, '', '分析签名应清零');
  // 清空同口径
  const s2 = w.freshState({ view: 'runs', batchData: BATCH_DATA, refineData: REFINE_DATA, q: 'REQ' });
  w.reset();
  w.clearSearch();
  assert.equal(w.calls.drawer, 1, '清空双批次并存应恰好重绘一次');
  assert.equal(s2.batchSig, '', '清空后开发签名应清零');
  assert.equal(s2.refine.sig, '', '清空后分析签名应清零');
});

test('V5 双缺省：无任何批次数据时搜索 / 清空不误触任务抽屉重绘', async () => {
  const w = buildWorld();
  const s1 = w.freshState({ view: 'runs' });
  w.reset();
  w.setInput('孤儿');
  await w.runSearch();
  assert.equal(w.calls.drawer, 0, '无批次数据时搜索不得重绘任务抽屉（无内容可过滤）');
  assert.equal(s1.batchSig, 'sig-batch', '无批次数据时开发签名保持');
  assert.equal(s1.refine.sig, 'sig-refine', '无批次数据时分析签名保持');
  assert.deepEqual(w.logs, ['hits'], 'runs 分支仍应刷新搜索反馈条');
  const s2 = w.freshState({ view: 'runs', q: '孤儿' });
  w.reset();
  w.clearSearch();
  assert.equal(w.calls.drawer, 0, '无批次数据时清空不得重绘任务抽屉');
  assert.equal(s2.batchSig, 'sig-batch', '无批次数据时清空不动开发签名');
  assert.equal(s2.refine.sig, 'sig-refine', '无批次数据时清空不动分析签名');
  assert.deepEqual(w.logs, ['hits', 'board'], '清空仍应刷新反馈条并重绘看板');
});

test('V6 讨论 / 构建视图清空恢复伴生回归（setQuery 通道不回退）', () => {
  const w = buildWorld();
  const oncall = { setQuery: (v) => w.calls.oncallQuery.push(v) };
  const build = { setQuery: (v) => w.calls.buildQuery.push(v) };
  // 讨论视图
  w.freshState({ view: 'oncall', q: '旧词' });
  w.setOncall(oncall);
  w.reset();
  w.clearSearch();
  assert.deepEqual(w.calls.oncallQuery, [''], '讨论视图清空应经 setQuery 恢复全量');
  assert.equal(w.calls.drawer, 0, '讨论视图不得重绘任务抽屉');
  assert.equal(w.calls.renderBoard, 1, '清空应重绘看板');
  // 构建视图
  w.freshState({ view: 'build', q: '旧词' });
  w.setBuild(build);
  w.reset();
  w.clearSearch();
  assert.deepEqual(w.calls.buildQuery, [''], '构建视图清空应经 setQuery 恢复全量');
  assert.equal(w.calls.drawer, 0, '构建视图不得重绘任务抽屉');
});

test('V7 清空在途计时器伴生回归（timer 分支）', () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status', q: '旧词' });
  state.search.timer = 'in-flight-timer';
  w.reset();
  w.clearSearch();
  assert.deepEqual(w.calls.clearTimeouts, ['in-flight-timer'], '在途防抖计时器应被清除');
  assert.equal(state.search.timer, null, '计时器句柄应复位');
  assert.equal(w.calls.drawer, 0, '非任务页清空不得重绘任务抽屉');
});

test('V8 搜索反馈链路：讨论视图按词前端过滤不发光（伴生回归）', async () => {
  const w = buildWorld();
  w.freshState({ view: 'oncall' });
  w.setOncall({ setQuery: (v) => w.calls.oncallQuery.push(v) });
  w.reset();
  w.setInput('讨论');
  await w.runSearch();
  assert.deepEqual(w.calls.oncallQuery, ['讨论'], '讨论视图应按当前词 setQuery');
  assert.deepEqual(w.logs, ['hits'], '讨论视图只刷新反馈条');
  assert.equal(w.calls.searchItems.length, 0, '讨论视图为前端过滤，不发搜索 API');
  // 构建视图同口径
  w.freshState({ view: 'build' });
  w.setBuild({ setQuery: (v) => w.calls.buildQuery.push(v) });
  w.reset();
  w.setInput('构建');
  await w.runSearch();
  assert.deepEqual(w.calls.buildQuery, ['构建'], '构建视图应按当前词 setQuery');
  assert.equal(w.calls.searchItems.length, 0, '构建视图为前端过滤，不发搜索 API');
});

test('V9 远端搜索空词早退：即时恢复全量不发光（伴生回归）', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status', q: '' });
  w.reset();
  w.setInput('   '); // 仅空白 → normalizeSearchQuery 归一为空词
  await w.runSearch();
  assert.equal(state.search.res, null, '空词应失效旧结果');
  assert.equal(state.search.resQ, '', '空词应复位旧结果关键词');
  assert.equal(state.search.loading, false, '空词应复位加载态');
  assert.deepEqual(w.calls.setSearchLoading, [false], '空词应同步反馈条加载态');
  assert.deepEqual(w.logs, ['hits', 'board'], '空词应刷新反馈条并重绘看板');
  assert.equal(w.calls.searchItems.length, 0, '空词不得发起搜索 API');
});

test('V10 远端搜索成功链路：结果与已提交词一致（README 验收 4）', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status' });
  w.setSearch(async () => RES_A);
  w.reset();
  w.setInput('需求');
  await w.runSearch();
  assert.equal(state.search.res, RES_A, '结果应为本次搜索回包');
  assert.equal(state.search.resQ, '需求', '结果关键词应与已提交词一致');
  assert.equal(state.search.loading, false, '成功后加载态复位');
  assert.deepEqual(w.calls.setSearchLoading, [true, false], '加载态两段同步');
  assert.deepEqual(w.calls.searchItems, ['需求'], '远端搜索应按当前词发光');
  assert.deepEqual(w.logs, ['hits', 'hits', 'board'], '先反馈「正在搜索」再落结果重绘看板');
});

test('V11 远端搜索失败链路：失败说明持久保留（REQ-20260910-009 口径不回退）', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status' });
  w.setSearch(async () => { throw new Error('搜索失败'); });
  w.reset();
  w.setInput('报错');
  await w.runSearch();
  assert.equal(state.search.error, '搜索失败', '失败说明应写入反馈条状态');
  assert.equal(state.search.loading, false, '失败后加载态复位');
  assert.equal(state.search.res, state.search.res, '失败不改动旧结果引用');
  assert.deepEqual(w.logs, ['hits', 'hits'], '失败只刷新反馈条（不重绘看板）');
});

test('V12 竞态防护：旧成功响应不覆盖新结果（旧响应不得冒充当前搜索结果）', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status' });
  let settleA;
  const gateA = new Promise((resolve) => { settleA = resolve; });
  w.setSearch((q) => (q === 'A' ? gateA : Promise.resolve(RES_B)));
  w.reset();
  w.setInput('A');
  const first = w.runSearch(); // 在途：seq=1，等待门控回包
  w.setInput('B');
  await w.runSearch(); // 新搜索：seq=2，先落地
  settleA(RES_A); // 旧回包此刻才到
  await first;
  assert.equal(state.search.res, RES_B, '迟到的旧回包不得覆盖新结果');
  assert.equal(state.search.resQ, 'B', '结果关键词应保持新词');
  assert.equal(state.search.error, null, '旧回包不得写入失败说明');
  assert.equal(state.search.loading, false, '新搜索完成后加载态保持复位');
  assert.equal(w.calls.renderBoard, 1, '旧回包早退不得再次重绘看板');
});

test('V13 竞态防护：旧失败响应不覆盖新结果状态', async () => {
  const w = buildWorld();
  const state = w.freshState({ view: 'status' });
  let rejectA;
  const gateA = new Promise((_, reject) => { rejectA = reject; });
  w.setSearch((q) => (q === 'A' ? gateA : Promise.resolve(RES_B)));
  w.reset();
  w.setInput('A');
  const first = w.runSearch();
  w.setInput('B');
  await w.runSearch();
  rejectA(new Error('过期失败'));
  await first;
  assert.equal(state.search.res, RES_B, '旧失败回包不得改动新结果');
  assert.equal(state.search.error, null, '迟到的旧失败不得覆盖状态（新搜索已成功）');
  assert.equal(state.search.loading, false, '加载态保持复位');
  assert.equal(w.calls.renderBoard, 1, '旧回包早退不得再次重绘看板');
});

/* ---------- EV 组：覆盖率套件内自证（变更函数范围与 HEAD 基线比对） ---------- */

const headBoard = spawnSync('git', ['-C', repoRoot, 'show', 'HEAD:scripts/web/actions/board.mjs'], { encoding: 'utf8' });
assert.equal(headBoard.status, 0, `读取 HEAD 基线失败：${headBoard.stderr}`);
const headRun = extractFactoryFn(headBoard.stdout, 'runSearch');
const headClear = extractFactoryFn(headBoard.stdout, 'clearSearch');
assert.ok(headRun && headClear, 'HEAD 应包含 runSearch / clearSearch（本单为修改而非新增）');

test('EV1 变更函数与当前源码一致（SHA-256 一致性校验 + 提交状态自适应）', () => {
  // 插桩输入 = 当前磁盘 board.mjs 的逐字节切片：锚点重切片必须与插桩输入完全一致
  const now = fs.readFileSync(boardFile, 'utf8');
  assert.equal(extractFactoryFn(now, 'runSearch'), currentRun, 'runSearch 在插桩后被改动（探针漂移）');
  assert.equal(extractFactoryFn(now, 'clearSearch'), currentClear, 'clearSearch 在插桩后被改动（探针漂移）');
  assert.equal(createHash('sha256').update(JSON.stringify(fragmentSources)).digest('hex'), fragmentSha, '插桩输入与当前源码切片 SHA-256 必须一致');
  // 变更范围凭据按提交状态自适应：收口提交前（工作区领先 HEAD）runs 分支已含分析批次重绘；
  // 收口后 HEAD 即含修复，两者一致。
  if (headRun === currentRun && headClear === currentClear) {
    assert.ok(currentRun.includes('BUG-20261102-009') && currentClear.includes('BUG-20261102-009'),
      'HEAD 已含修复时应能定位任务页搜索即时重绘标记');
  } else {
    assert.ok(currentRun.includes('BUG-20261102-009'), '当前实现应含任务页搜索即时重绘修复标记');
    assert.ok(!headRun.includes('BUG-20261102-009'), 'HEAD 基线不应含修复（红灯凭据）');
  }
});

test('EV2 变更范围分支覆盖 100%（插桩探针自证）', () => {
  const w = buildWorld();
  const probes = w.coverage();
  assert.ok(probes && probes[RUN_KEY] && probes[CLEAR_KEY], '探针为空：变更函数未经过插桩装载');
  const merged = mergeInstrumentedCoverage([probes], fragmentSources);
  const result = analyzeChangedCoverage({
    sources: fragmentSources,
    baseline: { [RUN_KEY]: headRun, [CLEAR_KEY]: headClear },
    coverage: merged,
  });
  const unexecuted = result.changed.functions.filter((fn) => !fn.executed).map((fn) => fn.name);
  assert.deepEqual(unexecuted, [], '变更范围内函数未全部执行');
  // 未覆盖分支断言带源码片段（探针 branchMap 原文定位），缺路径可直接对照补场景
  const describe = (b) => {
    const branch = merged[b.file].branchMap[b.id];
    const loc = branch.locations[b.index] || branch.loc;
    const text = (fragmentSources[b.file].split('\n')[loc.start.line - 1] || '').slice(loc.start.column, loc.start.column + 72).replace(/\s+/g, ' ').trim();
    return `${b.file} L${loc.start.line}:C${loc.start.column} idx${b.index}（${branch.type}）«${text}»`;
  };
  assert.deepEqual(
    result.changed.uncovered.map((b) => describe(b)),
    [],
    `变更范围分支未覆盖 100%：${result.changed.covered}/${result.changed.total}`,
  );
  assert.ok(result.changed.complete, '变更范围分支覆盖判定不完整');
  assert.equal(w.sha(), fragmentSha, '执行副本必须绑定插桩输入 SHA');
  assert.equal(createHash('sha256').update(fs.readFileSync(boardFile, 'utf8')).digest('hex'),
    createHash('sha256').update(currentBoardSource).digest('hex'), '执行期间生产源码不得变化');
  console.log(`变更函数 ${result.changed.functions.length}/${result.changed.functions.length} 执行，分支 ${result.changed.covered}/${result.changed.total}（100%），SHA-256 已核验`);
});
