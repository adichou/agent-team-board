#!/usr/bin/env node
import { functionSource, viewAndActions } from './view-action-source.mjs';
// REQ-20260908-002 列表排序与已完成档默认截断 —— 需求视图（app.js）与讨论视图（oncall.js）。
// REQ-20261007-001 起排序下沉服务端（/api/board?sort= → core.sortBoardItems）：本文件只测
// View 层残存契约——下沉守卫、保序过滤渲染、已完成档截断、搜索期间不截断、排序控件契约与
// localStorage 记忆、讨论列表排序；五键方向 / 同值回退 / 切键重取重绘经 action 口径覆盖
// （web-actions/board-sort.mjs，从 action 层穿透服务端）。
// 用法：node scripts/tests/list-sort.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { installViewActions, viewDefinitions } from './view-board-actions.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const appSourceView = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'app.js'), 'utf8');
const appSource = viewAndActions(appSourceView, ['app']);
const oncallSource = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'oncall.js'), 'utf8');
const html = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'style.css'), 'utf8');

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

// DOM 接缝：同 accept-ui 的极简元素桩，只记录属性、事件与 children。
function element() {
  const nodes = new Map();
  const classes = new Set();
  return {
    dataset: {}, value: '', innerHTML: '', textContent: '', disabled: false, checked: false,
    children: [], listeners: {},
    classList: { add: (v) => classes.add(v), remove: (v) => classes.delete(v), contains: (v) => classes.has(v), toggle: (v, on) => on ? classes.add(v) : classes.delete(v) },
    addEventListener(event, fn) { this.listeners[event] = fn; },
    querySelector(selector) { if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector); },
    querySelectorAll() { return []; },
    appendChild(child) { this.children.push(child); },
    replaceChildren(...children) { this.children = children; },
    setAttribute() {}, removeAttribute() {},
    fire(event) { const e = { target: this, stopped: false, stopPropagation() { this.stopped = true; } }; return { e, result: this.listeners[event]?.(e) }; },
  };
}

function makeStorage(seed = {}) {
  const store = { ...seed };
  return {
    store,
    getItem: (k) => (k in store ? store[k] : null),
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
  };
}

// 加载 app.js 首段（事件绑定区之前）到沙箱
function setupApp({ storage = makeStorage() } = {}) {
  const document = element();
  document.createElement = element;
  const sandbox = { document, URLSearchParams, console, setTimeout: () => 0, clearTimeout() {},
    location: { pathname: '/', search: '' }, history: { replaceState() {} },
    localStorage: storage,
    window: { addEventListener() {}, confirm: () => true },
    fetch: async () => ({ ok: true, json: async () => ({}) }),
  };
  vm.createContext(sandbox);
  if (sandbox.window) installViewActions(sandbox); // 桥注入：勾选资格薄壳委托 items 域，须全量注入 // 桥注入：View 无条件委托真实 board action
  vm.runInContext(viewDefinitions(appSourceView), sandbox, { filename: 'app.js' });
  const run = (code) => vm.runInContext(code, sandbox);
  const state = run('state');
  state.project = '/project/a';
  return { sandbox, document, state, run, storage };
}

// 时间基线 + 批量造条目工具：done 档按 updatedAt 交错，保证与 created 序不同
const T0 = '2026-01-01T00:00:00.000Z';
const at = (i) => new Date(Date.parse(T0) + i * 3600_000).toISOString();
const mkItem = (i, { status = 'done', updatedShift = 0 } = {}) => ({
  id: `REQ-20990101-${String(i + 1).padStart(3, '0')}`,
  type: 'requirement', status, parent: null,
  title: `条目 ${i + 1}`,
  createdAt: at(i), updatedAt: at(i + updatedShift),
});

// 加载 oncall.js（IIFE，含 init 静态绑定）到沙箱
function setupOncall({ storage = makeStorage(), board } = {}) {
  const document = element();
  document.createElement = element;
  document.addEventListener = () => {};
  const sandbox = { document, console, setTimeout: () => 0, clearTimeout() {},
    localStorage: storage,
    window: { addEventListener() {}, marked: { parse: (md) => md || '' } },
    fetch: async () => ({ ok: true, json: async () => board }),
  };
  vm.createContext(sandbox);
  if (sandbox.window) installViewActions(sandbox); // 桥注入：勾选资格薄壳委托 items 域，须全量注入 // 桥注入：View 无条件委托真实 board action
  vm.runInContext(oncallSource, sandbox, { filename: 'oncall.js' });
  return { sandbox, document, storage };
}

/* ---------- 需求视图 ---------- */

t('T1 排序下沉守卫：app.js 不再有前端排序器，五键由 /api/board?sort= 经 core.sortBoardItems 承接', () => {
  const coreSource = fs.readFileSync(path.join(pluginRoot, 'scripts', 'lib', 'core.mjs'), 'utf8');
  const serverSource = fs.readFileSync(path.join(pluginRoot, 'scripts', 'server.mjs'), 'utf8');
  assert.doesNotMatch(appSource, /sortReqItems/, 'View 层不得保留前端排序器（组装与排序都在 API 层完成）');
  assert.match(appSource, /\/api\/board\?sort=/, '看板拉取应携带排序键（state.reqSort 透传）');
  for (const key of ['updated-desc', 'updated-asc', 'created-desc', 'created-asc', 'id-asc']) {
    assert.ok(coreSource.includes(`'${key}'`), `服务端排序枚举应含 ${key}`);
  }
  assert.match(serverSource, /core\.sortBoardItems\(data\.items, sort\)/, '服务端应按 ?sort= 排序看板条目');
  assert.match(coreSource, /return \[\.\.\.items\]\.sort\(/, '服务端排序不得改入参');
});

t('T2 需求列表保序渲染：visibleItems 只过滤档位不排序，按服务端给定顺序呈现', () => {
  const h = setupApp();
  // 服务端已按默认键（updated-desc）排好：updatedAt 与 id 序刻意相反
  const items = [mkItem(2, { updatedShift: 4 }), mkItem(1, { updatedShift: 2 }), mkItem(0, { updatedShift: 0 })];
  h.state.board = { initialized: true, dataDir: '/x', items };
  h.state.reqFilter = 'done';
  const ids = [...h.run('visibleItems().map((x) => x.id)')];
  assert.deepEqual(ids, ['REQ-20990101-003', 'REQ-20990101-002', 'REQ-20990101-001'], '按服务端给定顺序呈现（最新更新在前）');
  // 前端切键不改本地顺序：重排只发生在服务端（action 重取后才随新序重绘）
  h.state.reqSort = 'created-asc';
  assert.deepEqual([...h.run('visibleItems().map((x) => x.id)')], ['REQ-20990101-003', 'REQ-20990101-002', 'REQ-20990101-001'], '前端不再排序，切键不改本地顺序');
});

t('T3 已完成档默认截断 100：150 条渲染 100 行、计数 100 / 150 且带搜索引导；其他档不截断', () => {
  const h = setupApp();
  // 服务端序：updatedAt 降序 = id 降序（mkItem 的 updatedAt 随 i 递增），倒序铺入
  const done = Array.from({ length: 150 }, (_, i) => mkItem(149 - i));
  const submitted = Array.from({ length: 130 }, (_, i) => mkItem(i, { status: 'submitted' }));
  h.state.board = { initialized: true, dataDir: '/x', items: [...done, ...submitted] };
  h.state.reqFilter = 'done';
  h.run('renderBoard()');
  const list = h.document.querySelector('#reqList');
  assert.equal(list.children.length, 100, '已完成档默认只渲染 100 行');
  assert.equal(list.children[0].dataset.id, 'REQ-20990101-150', '截断后首行为服务端序首条（最新更新）');
  assert.match(h.document.querySelector('#reqCount').textContent, /100 \/ 150/, '计数展示 100 / 150');
  assert.match(h.document.querySelector('#reqCount').textContent, /搜索/, '计数行提示可用搜索获取更早条目');
  // 其他档不截断（130 条待接受全量渲染，计数无截断提示）
  h.state.reqFilter = 'submitted';
  h.run('renderBoard()');
  assert.equal(h.document.querySelector('#reqList').children.length, 130, '非已完成档不截断');
  assert.doesNotMatch(h.document.querySelector('#reqCount').textContent, /\//, '非截断计数不带 x / y');
});

t('T4 搜索期间不截断：关键词非空（含结果未到）时已完成档全量参与，老条目可被命中', () => {
  const h = setupApp();
  const done = Array.from({ length: 150 }, (_, i) => mkItem(i));
  h.state.board = { initialized: true, dataDir: '/x', items: done };
  h.state.reqFilter = 'done';
  // 搜索词已输入、结果未到：不截断（150 全量在池）
  h.run('state.search.q = "REQ-20990101"; state.search.res = null;');
  assert.equal(h.run('visibleItems().length'), 150, '搜索词非空即不截断');
  // 结果到达：命中集合含第 101 位老条目（按默认更新降序排位 101），应可显示
  h.run('state.search.res = { items: [{ id: "REQ-20990101-001" }] };');
  const ids = [...h.run('visibleItems().map((x) => x.id)')];
  assert.deepEqual(ids, ['REQ-20990101-001'], '搜索命中作用于已完成档全量（老条目可获取）');
});

t('T5 排序控件契约：#reqSort 五选项默认最新更新；change 绑定与记忆；非法存储值回退默认', () => {
  // 静态契约：控件存在、五选项、默认值
  assert.match(html, /id="reqSort"/, 'index.html 应有排序下拉 #reqSort');
  for (const [key, label] of [
    ['updated-desc', '最新更新'], ['updated-asc', '最早更新'],
    ['created-desc', '最新创建'], ['created-asc', '最早创建'], ['id-asc', '单号'],
  ]) assert.ok(html.includes(`value="${key}"`) && html.includes(`>${label}<`), `应有选项 ${label}`);
  assert.match(appSource, /\$\('#reqSort'\)[\s\S]{0,300}?addEventListener\('change'/, '应绑定 change 重排');
  // 记忆落点随 View–Action 迁移收敛于 action（View 切换经 setReqSort 委托）
  const boardActionSource = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'actions', 'board.mjs'), 'utf8');
  assert.match(boardActionSource, /localStorage\.setItem\(REQ_SORT_STORAGE_KEY/, '切换排序应记忆 localStorage（action 直连）');
  assert.match(boardActionSource, /atb\.req\.sort/, '排序存储键为 atb.req.sort');
  // 功能：非法存储值回退默认（恢复发生在 boot 首行，沙箱显式走同一恢复口）
  const bad = setupApp({ storage: makeStorage({ 'atb.req.sort': 'bogus' }) });
  bad.run('state.reqSort = window.ATBActions.board.loadReqSort({ state })'); // 与 boot() 首行同口径
  assert.equal(bad.state.reqSort, 'updated-desc', '非法存储值回退默认档');
  // 功能：合法存储值生效于状态容器（记忆键随请求下发的契约由 action 口径覆盖：web-actions/board-sort.mjs）
  const h = setupApp({ storage: makeStorage({ 'atb.req.sort': 'id-asc' }) });
  h.run('state.reqSort = window.ATBActions.board.loadReqSort({ state })');
  assert.equal(h.state.reqSort, 'id-asc', '存储值合法时生效');
});

/* ---------- 讨论视图（REQ-20260909-004：开放式讨论，列表固定按最近更新排序，排序控件已移除） ---------- */

const ocBoard = () => ({
  initialized: true,
  discussions: [
    { id: 'ASK-20990101-001', title: '最晚更新', status: 'discussing', phase: 'none', createdAt: at(0), updatedAt: at(30), draftCount: 0, createdCount: 0 },
    { id: 'ASK-20990101-002', title: '居中', status: 'discussing', phase: 'none', createdAt: at(10), updatedAt: at(20), draftCount: 0, createdCount: 0 },
    { id: 'ASK-20990101-003', title: '最早更新', status: 'discussing', phase: 'none', createdAt: at(20), updatedAt: at(10), draftCount: 0, createdCount: 0 },
  ],
});

t('T7 讨论列表排序：固定按最近更新在前（REQ-20260909-004 移除排序控件与多键切换）', async () => {
  const h = setupOncall({ board: ocBoard() });
  await h.sandbox.window.ATBOncall.poll('/project/a', true);
  // 卡片 HTML 中单号出现多次（cid），每卡只取首个 id
  const listIds = () => h.document.querySelector('#ocList').children.map((el) => (el.innerHTML.match(/ASK-20990101-\d{3}/) || ['?'])[0]);
  assert.deepEqual(listIds(), ['ASK-20990101-001', 'ASK-20990101-002', 'ASK-20990101-003'], '讨论中档默认最新更新在前');
});

t('T8 讨论排序控件契约：讨论列表不再提供排序下拉（需求列表五键排序不受影响）', () => {
  assert.doesNotMatch(oncallSource, /oc-sort/, '讨论筛选条不再有排序下拉');
  assert.doesNotMatch(oncallSource, /atb\.oncall\.sort/, '不再记忆讨论排序键');
  assert.match(css, /\.sort-select/, '需求列表排序下拉样式保留');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n  ${e.message}`);
  }
}
console.log(`\n${cases.length} 个用例，失败 ${failed}`);
process.exit(failed ? 1 : 0);
