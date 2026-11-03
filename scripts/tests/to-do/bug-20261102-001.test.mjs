// 【已退役】原 scripts/tests/bug-20261102-001.test.mjs —— 已由 blackbox/project/project.test.mjs#SC-PROJECT-14 承接（浏览快照项目隔离，来源已标注）
#!/usr/bin/env node
// BUG-20261102-001 切项目后需求档位跨项目串档并写入新项目快照——修复回归。
// 根因：switchProject（scripts/web/actions/project.mjs）按项目隔离重置清单遗漏
// state.reqFilter，旧项目档位原样带入新项目内存态；切换收口 saveViewSnapshot
// （REQ-20261007-001 5aba7d2 引入「重置后的默认态覆盖新项目快照」）把携带的旧档位
// 写进新项目浏览快照键，刷新后 applyViewSnapshot 恢复被污染档位（A/B 串档）。
// 修复（design.md 方案）：board.mjs 导出 REQ_FILTER_DEFAULT（= LANES[0]，默认档单一
// 真源），switchProject 隔离重置块新增 state.reqFilter = REQ_FILTER_DEFAULT——旧档位
// 不入新项目内存态，收口快照随写默认档，A/B 快照互不串扰。
// 用法：node scripts/tests/bug-20261102-001.test.mjs
// 覆盖（README 期望行为）：
//   · V 组 vm 片段（真实 switchProject，插桩装载）：脏档位切换重置、README 复现链路
//     （A→B→A 不携带 done）、同名/空目标早退零写入、裸组件（无回调/无工厂）与全回调
//     非空搜索词矩阵、既有隔离语义伴生回归；
//   · EV 组 覆盖率套件内自证：变更函数（switchProject）istanbul 插桩执行后断言全部
//     函数执行、全部分支覆盖 100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
// 模式对齐 bug-20261101-001.test.mjs（vm 片段 + EV 自证）。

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
import * as boardModule from '../web/actions/board.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const projectFile = path.join(repoRoot, 'scripts', 'web', 'actions', 'project.mjs');
const ts = createRequire(import.meta.url)('typescript');
const PROJECT_A = '/mock/alpha';
const PROJECT_B = '/mock/beta';
// vm 领域对象 → Node 可比 plain 结构（跨 realm 原型差异不影响 deepEqual）
const plain = (value) => JSON.parse(JSON.stringify(value));

/* ---------- 默认档真源（修复后 board.mjs 导出；与五档定义首档一致） ---------- */

const DEFAULT_LANE = boardModule.REQ_FILTER_DEFAULT ?? boardModule.REQ_FILTERS[0].key;
if (boardModule.REQ_FILTER_DEFAULT) {
  if (boardModule.REQ_FILTER_DEFAULT !== boardModule.REQ_FILTERS[0].key)
    throw new Error('REQ_FILTER_DEFAULT 必须与 REQ_FILTERS 首档同源');
}
if (DEFAULT_LANE !== 'submitted')
  throw new Error(`默认档应为 submitted（待接受），实际 ${DEFAULT_LANE}`);

/* ---------- 变更函数抽取（project.mjs 顶层函数声明，同口径去缩进） ---------- */

// AST 定位函数声明原文（顶层：factory 传 null，匹配首个同名声明）
function extractFn(source, name) {
  const sf = ts.createSourceFile('project.mjs', source, ts.ScriptTarget.Latest, true);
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

const currentProjectSource = fs.readFileSync(projectFile, 'utf8');
const currentSwitch = extractFn(currentProjectSource, 'switchProject');
assert.ok(currentSwitch, 'project.mjs 应包含顶层 switchProject 函数声明');

/* ---------- 覆盖插桩共享世界：变更函数一次性插桩装载，矩阵用例在同一上下文内驱动 ---------- */

const FRAG_KEY = 'project-switch-reqfilter-bug-20261102-001';
const COV_VAR = 'ATB_BUG_20261102_001_COV';
const COV_SHA_VAR = 'ATB_BUG_20261102_001_SHA';
const fragmentSources = { [FRAG_KEY]: currentSwitch };
const fragmentSha = createHash('sha256').update(currentSwitch).digest('hex');
const instrumentedFragment = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR }).instrumentSync(currentSwitch, FRAG_KEY);

let world = null;

function buildWorld() {
  if (world) return world;
  // saveViewSnapshot 桩捕获收口落盘时刻的 project / reqFilter（真实写键路径由
  // contract-project-manage 与黑盒 SC-PROJECT-14 覆盖，本套件钉「落盘时携带的档位」）
  const snapshotWrites = [];
  const registryReloads = [];
  const ctx = {
    REQ_FILTER_DEFAULT: DEFAULT_LANE, // 修复引用的默认档常量（真源注入）
    refreshProjectRegistry: async (components) => {
      registryReloads.push(components.state.project);
      components.state.projectsState = 'ok';
    },
    saveViewSnapshot: (components) => {
      snapshotWrites.push({ project: components.state.project, reqFilter: components.state.reqFilter });
    },
  };
  vm.createContext(ctx);
  vm.runInContext(instrumentedFragment, ctx, { filename: `project-frag-${FRAG_KEY}.js` });
  vm.runInContext(`globalThis.${COV_SHA_VAR} = ${JSON.stringify(fragmentSha)};`, ctx);
  world = {
    ctx, snapshotWrites, registryReloads,
    coverage: () => vm.runInContext(`globalThis.${COV_VAR}`, ctx),
    // 组件替身在宿主域构造（含预置脏值，验证切换隔离重置）；full=false 时仅剩 state——
    // 覆盖可选回调缺省路径与 newBannerState 三元 else 支
    makeComponents({ project = PROJECT_A, reqFilter = DEFAULT_LANE, q = '', full = true } = {}) {
      const state = {
        project,
        projects: [PROJECT_A, PROJECT_B],
        projectsState: 'ok',
        view: 'status',
        reqFilter,
        acceptance: { selected: new Set(['a']), pending: true, message: 'm', failures: ['f'] },
        impl: { selected: new Set(['b']), pending: true, message: 'm', failures: ['f'] },
        plan: { selected: new Set(['c']), pending: true, message: 'm', failures: ['f'] },
        reject: { pending: true, message: 'm', failures: ['f'] },
        refine: { mode: 'zcode', data: { stale: 1 }, sig: 's' },
        summary: { data: { stale: 1 }, sig: 's' },
        translate: { data: { stale: 1 }, sig: 's' },
        commitStatus: { map: { a: ['h'] }, sig: 's', loading: false, error: 'e' },
        tasks: { loading: false, error: 'e', settings: { stale: 1 } },
        board: { items: [{ id: 'old' }] },
        boardJson: 'stale',
        listSig: 'stale',
        knownIds: new Set(['REQ-1']),
        batchData: { stale: 1 },
        batchSig: 'stale',
        search: { q, res: { hits: [1] }, resQ: 'old', error: 'e' },
        drawer: {},
        batch: {},
        global: { q: '' },
      };
      const calls = { runSearch: 0, poll: 0, bannerFactory: 0 };
      const components = { state, calls };
      if (full) {
        Object.assign(components, {
          newBannerState: () => { calls.bannerFactory += 1; return { layers: [], fresh: true }; },
          renderNewProjBanner() {}, hideBoard() {}, rememberProject() {}, syncProjectUrl() {},
          closeDrawer() {}, closeBatchDrawer() {}, renderSearchHits() {},
          runSearch() { calls.runSearch += 1; },
          resetModulesForProject() {},
          poll: async () => { calls.poll += 1; },
        });
      }
      return components;
    },
    // 经 ctx 全局传参（函数不可序列化），返回 vm 领域 Promise（宿主 await 采用 thenable）
    switchTo(components, next) {
      ctx.__components = components;
      return vm.runInContext(`switchProject(globalThis.__components, ${JSON.stringify(next)})`, ctx);
    },
  };
  return world;
}

/* ---------- V 组：vm 片段（真实 switchProject） ---------- */

test('V0 脏档位切换：旧项目档位不带入新项目内存态与收口快照（缺陷场景回归）', async () => {
  const w = buildWorld();
  // 输入：A 项目当前停在「已完成」档（脏值），全回调组件、空搜索词
  const c = w.makeComponents({ project: PROJECT_A, reqFilter: 'done' });
  const writesBefore = w.snapshotWrites.length;
  const r = await w.switchTo(c, PROJECT_B);
  assert.equal(plain(r).switched, true, '切换应返回 switched 标记');
  assert.equal(c.state.project, PROJECT_B, '当前项目应更新为新项目');
  assert.equal(c.state.reqFilter, 'submitted', '切项目时需求档位应随隔离重置回默认档');
  assert.equal(w.snapshotWrites.length - writesBefore, 1, '切换收口应恰好写一次快照');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, reqFilter: 'submitted' },
    '收口快照必须携带默认档，不得把 A 的 done 写进 B 的浏览快照');
  assert.deepEqual(w.registryReloads.at(-1), PROJECT_B, '注册表重拉应绑定新项目');
  assert.equal(c.calls.poll, 1, '主轮询应驱动一次');
});

test('V1 README 复现链路：A(accepted)→B 点 done→切回 A，A 不携带 B 的档位', async () => {
  const w = buildWorld();
  // A 停在「已接受」档（A 自己的浏览态）
  const c = w.makeComponents({ project: PROJECT_A, reqFilter: 'accepted' });
  await w.switchTo(c, PROJECT_B);
  assert.equal(c.state.reqFilter, 'submitted', '切到 B 即回默认档（不带 A 的 accepted）');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, reqFilter: 'submitted' });
  // B 内用户点「已完成」档（setReqFilter 语义：写状态；真实链路另落 B 键快照）
  c.state.reqFilter = 'done';
  await w.switchTo(c, PROJECT_A);
  assert.equal(c.state.reqFilter, 'submitted', '切回 A 不得携带 B 的 done');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_A, reqFilter: 'submitted' },
    'A 键收口值应为默认档——A/B 浏览快照互不串扰');
});

test('V2 早退路径：同名与空目标返回 skipped，零快照写入、不动档位', async () => {
  const w = buildWorld();
  const c = w.makeComponents({ project: PROJECT_A, reqFilter: 'accepted' });
  const writesBefore = w.snapshotWrites.length;
  const reloadsBefore = w.registryReloads.length;
  const same = await w.switchTo(c, PROJECT_A);
  assert.deepEqual(plain(same), { skipped: true }, '同名切换应早退');
  assert.equal(c.state.reqFilter, 'accepted', '同名早退不得动档位');
  const empty = await w.switchTo(c, '');
  assert.deepEqual(plain(empty), { skipped: true }, '空目标应早退');
  assert.equal(c.state.project, PROJECT_A, '空目标不得改当前项目');
  assert.equal(w.snapshotWrites.length, writesBefore, '早退路径零快照写入');
  assert.equal(w.registryReloads.length, reloadsBefore, '早退路径零注册表重拉');
  assert.equal(c.calls.poll, 0, '早退路径不驱动轮询');
});

test('V3 裸组件（无回调/无工厂）：切换成立，banner 置空、可选回调缺省不抛、隔离不回退', async () => {
  const w = buildWorld();
  const bare = w.makeComponents({ project: PROJECT_A, reqFilter: 'confirming', full: false });
  const r = await w.switchTo(bare, PROJECT_B);
  assert.equal(plain(r).switched, true, '无回调组件切换应成立');
  assert.equal(bare.state.banner, null, '无 newBannerState 工厂时 banner 应置 null');
  assert.equal(bare.state.reqFilter, 'submitted', '档位隔离重置不依赖回调在场');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, reqFilter: 'submitted' });
  // 既有隔离语义伴生回归（REQ-20261007-001 契约不回退）
  assert.equal(bare.state.acceptance.selected.size, 0, '批量接受勾选应按项目清空');
  assert.equal(bare.state.commitStatus.map.a, undefined, '提交状态索引应清空');
  assert.equal(bare.state.tasks.settings, null, '任务设置缓存应按项目清空');
  assert.equal(bare.state.search.res, null, '旧项目搜索结果应失效');
  assert.equal(bare.state.search.error, null, '搜索错误态应清空');
  assert.equal(bare.state.knownIds, null, '新单基线应随项目重置');
  assert.equal(bare.state.board, null, '旧看板数据应置空');
  assert.equal(bare.calls.poll, 0, 'poll 缺省时静默跳过');
});

test('V4 全回调 + 非空搜索词：banner 取自工厂、搜索按新项目重发、档位重置', async () => {
  const w = buildWorld();
  const c = w.makeComponents({ project: PROJECT_A, reqFilter: 'planned', q: '档位' });
  const r = await w.switchTo(c, PROJECT_B);
  assert.equal(plain(r).switched, true, '全回调组件切换应成立');
  assert.equal(c.calls.bannerFactory, 1, 'banner 应取自 newBannerState 工厂');
  assert.equal(c.state.banner.fresh, true, 'banner 应为工厂初值');
  assert.equal(c.calls.runSearch, 1, '非空搜索词应按新项目重发一次');
  assert.equal(c.state.reqFilter, 'submitted', '档位隔离重置与搜索重发并存');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, reqFilter: 'submitted' });
});

/* ---------- EV 组：覆盖率套件内自证（变更函数范围与 HEAD 基线比对） ---------- */

const headProject = spawnSync('git', ['-C', repoRoot, 'show', 'HEAD:scripts/web/actions/project.mjs'], { encoding: 'utf8' });
assert.equal(headProject.status, 0, `读取 HEAD 基线失败：${headProject.stderr}`);
const headSwitch = extractFn(headProject.stdout, 'switchProject');
assert.ok(headSwitch, 'HEAD 应包含 switchProject（本单为修改而非新增）');

test('EV1 变更函数与当前源码一致（SHA-256 一致性校验 + 提交状态自适应）', () => {
  // 插桩输入 = 当前磁盘 project.mjs 的逐字节切片：锚点重切片必须与插桩输入完全一致
  const now = fs.readFileSync(projectFile, 'utf8');
  assert.equal(extractFn(now, 'switchProject'), currentSwitch, 'switchProject 在插桩后被改动（探针漂移）');
  assert.equal(createHash('sha256').update(currentSwitch).digest('hex'), fragmentSha, '插桩输入与当前源码切片 SHA-256 必须一致');
  // 变更范围凭据按提交状态自适应：收口提交前（工作区领先 HEAD）switchProject 相对 HEAD
  // 已含档位隔离重置；收口后 HEAD 即含修复，两者一致。
  if (headSwitch === currentSwitch) {
    assert.ok(currentSwitch.includes('REQ_FILTER_DEFAULT'), 'HEAD 已含修复时应能定位默认档重置');
  } else {
    assert.ok(currentSwitch.includes('state.reqFilter = REQ_FILTER_DEFAULT'), '当前实现应含档位隔离重置');
    assert.ok(!headSwitch.includes('REQ_FILTER_DEFAULT'), 'HEAD 基线不应含修复（红灯凭据）');
  }
});

test('EV2 变更范围分支覆盖 100%（插桩探针自证）', () => {
  const w = buildWorld();
  const probes = w.coverage();
  assert.ok(probes && probes[FRAG_KEY], '探针为空：变更函数未经过插桩装载');
  const merged = mergeInstrumentedCoverage([probes], fragmentSources);
  const result = analyzeChangedCoverage({
    sources: fragmentSources,
    baseline: { [FRAG_KEY]: headSwitch },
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
  assert.equal(createHash('sha256').update(fs.readFileSync(projectFile, 'utf8')).digest('hex'),
    createHash('sha256').update(currentProjectSource).digest('hex'), '执行期间生产源码不得变化');
  console.log(`变更函数 ${result.changed.functions.length}/${result.changed.functions.length} 执行，分支 ${result.changed.covered}/${result.changed.total}（100%），SHA-256 已核验`);
});
