// 【已退役】原 scripts/tests/bug-20261102-002.test.mjs —— 已移植至 blackbox/build/build-snapshot.test.mjs#构建子页签切换写浏览快照（V/EV 组按迁移模式丢弃）
#!/usr/bin/env node
// BUG-20261102-002 构建页子页签切换未写浏览快照，刷新不回离开前子页签——修复回归。
// 根因：浏览快照为事件驱动单一写者链路（交互挂点派发 atb:build-state → app.js:4269
// 统一监听 → board.mjs saveViewSnapshot 采集 ATBBuild.snapshot() 落盘），构建页子页签
// 点击（build.js bindCommon data-bld-tab）仅调 setTab，actions/build.mjs setTab 只设
// state.tab + render 不通知——snapshot.tab 仅在其它动作偶发触发时被顺带采集，刷新回
// 默认「版本计划」页签。引入来源 REQ-20260913-001（4b7d8a2，git -S "data-bld-tab"
// 唯一命中；模块自始漏接，非后续回归）。
// 修复（design.md 方案，对照 actions/marketing.mjs setTab 同口径）：build.js 工厂注入
// notifyState（惰性转发既有 notify → 派发 atb:build-state），setTab 尾部
// components.notifyState?.() ——子页签切换（合法值与归一回落值 alike）即时落快照，
// View 未注入时静默跳过。
// 用法：node scripts/tests/bug-20261102-002.test.mjs
// 覆盖（README 期望行为）：
//   · V 组 vm 片段（真实 setTab，插桩装载）：缺陷场景回归（切页签即派发）、非法页签归一
//     仍落快照、已加载不重拉、data 缺失 / 非 repo 不拉取、未注入 notifyState 静默；
//   · S 组 接线静态守卫：build.js 注入 notifyState 转发、notify 事件名与 app.js 监听在位；
//   · EV 组 覆盖率套件内自证：变更函数（setTab）istanbul 插桩执行后断言全部函数执行、
//     全部分支覆盖 100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
// 模式对齐 bug-20261102-001.test.mjs（vm 片段 + EV 自证）。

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

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const actionsFile = path.join(repoRoot, 'scripts', 'web', 'actions', 'build.mjs');
const viewFile = path.join(repoRoot, 'scripts', 'web', 'build.js');
const appFile = path.join(repoRoot, 'scripts', 'web', 'app.js');
const ts = createRequire(import.meta.url)('typescript');

/* ---------- 变更函数抽取（actions/build.mjs 工厂内函数声明，同口径去缩进） ---------- */

// AST 定位函数声明原文（scan 递归命中工厂体内嵌套声明，取首个同名）
function extractFn(source, name) {
  const sf = ts.createSourceFile('build-actions.mjs', source, ts.ScriptTarget.Latest, true);
  let found = null;
  function scan(node) {
    if (ts.isFunctionDeclaration(node)) {
      if (!found && node.name?.text === name) found = node;
    }
    ts.forEachChild(node, scan);
  }
  scan(sf);
  if (!found) return null;
  const lines = found.getText(sf).replace(/^export /, '').split('\n');
  const indent = lines.at(-1).match(/^ */)[0].length;
  return lines[0] + (lines.length > 1 ? '\n' + lines.slice(1).map((line) => line.slice(Math.min(indent, line.match(/^ */)[0].length))).join('\n') : '');
}

const currentActionsSource = fs.readFileSync(actionsFile, 'utf8');
const currentSetTab = extractFn(currentActionsSource, 'setTab');
assert.ok(currentSetTab, 'actions/build.mjs 应包含 setTab 函数声明');

/* ---------- 覆盖插桩共享世界：setTab 一次性插桩装载，矩阵用例在同一上下文内驱动 ---------- */

const FRAG_KEY = 'build-settab-bug-20261102-002';
const COV_VAR = 'ATB_BUG_20261102_002_COV';
const COV_SHA_VAR = 'ATB_BUG_20261102_002_SHA';
const fragmentSources = { [FRAG_KEY]: currentSetTab };
const fragmentSha = createHash('sha256').update(currentSetTab).digest('hex');
const instrumentedFragment = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR }).instrumentSync(currentSetTab, FRAG_KEY);

let world = null;

function buildWorld() {
  if (world) return world;
  const notified = [];
  const loaded = [];
  const rendered = [];
  const ctx = {
    // setTab 闭包依赖（工厂内同名绑定）：TABS 与 build.js 视图口径一致（versions/branches）
    TABS: [['versions', '版本计划'], ['branches', '分支浏览']],
    state: { tab: 'versions', branches: null, data: null },
    loadBranches: () => { loaded.push(ctx.state.tab); },
    render: () => { rendered.push(ctx.state.tab); },
    components: { notifyState: () => { notified.push(ctx.state.tab); } },
  };
  vm.createContext(ctx);
  vm.runInContext(instrumentedFragment, ctx, { filename: `build-frag-${FRAG_KEY}.js` });
  vm.runInContext(`globalThis.${COV_SHA_VAR} = ${JSON.stringify(fragmentSha)};`, ctx);
  world = {
    ctx, notified, loaded, rendered,
    coverage: () => vm.runInContext(`globalThis.${COV_VAR}`, ctx),
    setTab: (t) => vm.runInContext(`setTab(${JSON.stringify(t)})`, ctx),
  };
  return world;
}

/* ---------- V 组：vm 片段（真实 setTab） ---------- */

test('V0 缺陷场景回归：切页签即时派发浏览态通知（repo 页首次进分支页顺带拉取）', () => {
  const w = buildWorld();
  w.ctx.state.tab = 'versions';
  w.ctx.state.branches = null;
  w.ctx.state.data = { isRepo: true };
  // 输入：版本计划页（默认态）点击「分支浏览」子页签
  w.setTab('branches');
  assert.equal(w.ctx.state.tab, 'branches', '子页签应切换到分支浏览');
  assert.deepEqual(w.loaded, ['branches'], '首次进入分支页应顺带拉取分支');
  assert.deepEqual(w.rendered, ['branches'], '切换应触发渲染');
  assert.deepEqual(w.notified, ['branches'], '切页签必须即时派发浏览态通知（落快照的 app.js 监听由通知驱动）');
  // 输入：切回「版本计划」
  w.setTab('versions');
  assert.equal(w.ctx.state.tab, 'versions', '切回版本计划页');
  assert.deepEqual(w.notified, ['branches', 'versions'], '每次页签切换都派发通知，离开前页签即时进快照');
  assert.equal(w.loaded.length, 1, '已拉取过的分支数据不重复拉取');
});

test('V1 非法页签参数：归一回落版本计划页，归一态同样落快照', () => {
  const w = buildWorld();
  w.ctx.state.tab = 'branches';
  w.ctx.state.branches = null;
  w.ctx.state.data = { isRepo: true };
  const notifiedBefore = w.notified.length;
  // 输入：程序化传入未知页签键
  w.setTab('bogus');
  assert.equal(w.ctx.state.tab, 'versions', '非法页签应归一回版本计划');
  assert.equal(w.notified.length - notifiedBefore, 1, '归一后的真实浏览态同样即时落快照');
  assert.deepEqual(w.notified.at(-1), 'versions', '通知携带归一后的页签');
});

test('V2 分支数据已加载：切分支页不重拉', () => {
  const w = buildWorld();
  w.ctx.state.branches = [{ name: 'dev' }];
  w.ctx.state.data = { isRepo: true };
  const loadedBefore = w.loaded.length;
  w.setTab('branches');
  assert.equal(w.ctx.state.tab, 'branches', '已加载状态切分支页正常');
  assert.equal(w.loaded.length, loadedBefore, '已有分支数据不得重复拉取');
  assert.ok(w.notified.length > 0, '切页签通知不因数据在缓存而缺席');
});

test('V3 数据未就绪（data 为 null）：切分支页不拉取不抛错，通知照常', () => {
  const w = buildWorld();
  w.ctx.state.branches = null;
  w.ctx.state.data = null;
  const loadedBefore = w.loaded.length;
  const notifiedBefore = w.notified.length;
  assert.doesNotThrow(() => w.setTab('branches'), 'data 缺失时切页签不得抛错');
  assert.equal(w.loaded.length, loadedBefore, '无数据不应触发分支拉取');
  assert.equal(w.notified.length - notifiedBefore, 1, '浏览态通知不依赖数据就绪');
});

test('V4 非 git 仓库项目（isRepo=false）：切分支页不拉取', () => {
  const w = buildWorld();
  w.ctx.state.branches = null;
  w.ctx.state.data = { isRepo: false };
  const loadedBefore = w.loaded.length;
  w.setTab('branches');
  assert.equal(w.loaded.length, loadedBefore, '非 repo 项目不拉取分支');
  assert.deepEqual(w.notified.at(-1), 'branches', '页签浏览态照常落快照');
});

test('V5 View 未注入 notifyState（测试环境 / 旧视图）：静默跳过不抛错', () => {
  const w = buildWorld();
  const saved = w.ctx.components;
  w.ctx.components = {};
  try {
    assert.doesNotThrow(() => w.setTab('versions'), '未注入通知回调不得抛错');
    assert.equal(w.ctx.state.tab, 'versions', '页签功能不受注入缺席影响');
  } finally {
    w.ctx.components = saved;
  }
});

/* ---------- S 组：接线静态守卫（视图注入与监听链在位） ---------- */

test('S1 视图注入与监听链在位：build.js 注入 notifyState 且事件名与 app.js 监听一致', () => {
  const view = fs.readFileSync(viewFile, 'utf8');
  const app = fs.readFileSync(appFile, 'utf8');
  // build.js 工厂注入对象提供 notifyState（惰性转发既有 notify，规避 TDZ）
  assert.match(view, /notifyState:\s*\(\.\.\.args\)\s*=>\s*notify\(\.\.\.args\)/,
    'build.js 应向 createBuildActions 注入 notifyState（setTab 落快照接线）');
  // notify 派发的事件名与 app.js 统一监听一致（落快照链路闭合）
  assert.match(view, /const notify = \(\) => window\.dispatchEvent\?\.\(new CustomEvent\('atb:build-state'\)\)/,
    'build.js notify 应派发 atb:build-state');
  assert.ok(app.includes("window.addEventListener('atb:build-state', () => window.ATBActions.board.saveViewSnapshot({ state }))"),
    'app.js 应监听 atb:build-state 统一落盘快照');
});

/* ---------- EV 组：覆盖率套件内自证（变更函数范围与 HEAD 基线比对） ---------- */

const headActions = spawnSync('git', ['-C', repoRoot, 'show', 'HEAD:scripts/web/actions/build.mjs'], { encoding: 'utf8' });
assert.equal(headActions.status, 0, `读取 HEAD 基线失败：${headActions.stderr}`);
const headSetTab = extractFn(headActions.stdout, 'setTab');
assert.ok(headSetTab, 'HEAD 应包含 setTab（本单为修改而非新增）');

test('EV1 变更函数与当前源码一致（SHA-256 一致性校验 + 提交状态自适应）', () => {
  // 插桩输入 = 当前磁盘 actions/build.mjs 的逐字节切片：锚点重切片必须与插桩输入完全一致
  const now = fs.readFileSync(actionsFile, 'utf8');
  assert.equal(extractFn(now, 'setTab'), currentSetTab, 'setTab 在插桩后被改动（探针漂移）');
  assert.equal(createHash('sha256').update(currentSetTab).digest('hex'), fragmentSha, '插桩输入与当前源码切片 SHA-256 必须一致');
  // 变更范围凭据按提交状态自适应：收口提交前（工作区领先 HEAD）setTab 相对 HEAD 已含
  // notifyState 接线；收口后 HEAD 即含修复，两者一致。
  if (headSetTab === currentSetTab) {
    assert.ok(currentSetTab.includes('components.notifyState'), 'HEAD 已含修复时应能定位通知接线');
  } else {
    assert.ok(currentSetTab.includes('components.notifyState?.()'), '当前实现应在 setTab 出口即时通知浏览态');
    assert.ok(!headSetTab.includes('notifyState'), 'HEAD 基线不应含修复（红灯凭据）');
  }
});

test('EV2 变更范围分支覆盖 100%（插桩探针自证）', () => {
  const w = buildWorld();
  const probes = w.coverage();
  assert.ok(probes && probes[FRAG_KEY], '探针为空：变更函数未经过插桩装载');
  const merged = mergeInstrumentedCoverage([probes], fragmentSources);
  const result = analyzeChangedCoverage({
    sources: fragmentSources,
    baseline: { [FRAG_KEY]: headSetTab },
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
  assert.equal(vm.runInContext(`globalThis.${COV_SHA_VAR}`, w.ctx), fragmentSha, '执行副本必须绑定插桩输入 SHA');
  assert.equal(createHash('sha256').update(fs.readFileSync(actionsFile, 'utf8')).digest('hex'),
    createHash('sha256').update(currentActionsSource).digest('hex'), '执行期间生产源码不得变化');
  console.log(`变更函数 ${result.changed.functions.length}/${result.changed.functions.length} 执行，分支 ${result.changed.covered}/${result.changed.total}（100%），SHA-256 已核验`);
});
