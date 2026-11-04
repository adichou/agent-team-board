#!/usr/bin/env node
// BUG-20261102-008 切项目后续跑提示词卡复用旧项目获取态——修复回归。
// 根因：state.confirms 是跨项目共享的单一容器：resume（itemId → { status, prompt, error }）
// 只按 itemId 作键、不区分项目，resumeBusy 是容器级忙标志；switchProject
// （scripts/web/actions/project.mjs）按项目隔离重置清单遗漏二者。项目 A 点复制后
// resume 写入 fetching 且 resumeBusy=true；切到项目 B（存在同单号条目）后
// confirmResumeModel 仍读到 A 的 fetching 态并因残留忙标志禁用复制按钮（无复制入口）；
// A 在途回包虽被 mine()（容器身份 + project 双凭据）拦截，但脏值已随切换带入 B。
// 修复（design.md 方案）：switchProject 隔离重置块新增
// state.confirms = { ...state.confirms, resume: new Map(), resumeBusy: false }
// ——换新容器对象（对齐 BUG-20261026-002 tasks 口径）：新项目拿到空 resume 与非忙标志；
// 旧项目在途回包双凭据失效，其状态写入与 finally 忙标志释放只落在被遗弃旧容器上，
// 不再波及新项目（含「B 已在途复制时旧回包迟到释放不得提前解锁」的竞态）。
// 用法：node scripts/tests/bug-20261102-008.test.mjs
// 覆盖（README 期望行为）：
//   · V 组 vm 片段（真实 switchProject，插桩装载）：脏续跑态切换重置、README 复现链路
//     （A 挂起复制 → 切 B → B 拥有独立可操作状态、A 迟到回包释放不影响 B）、同名/空目标
//     早退不动续跑态、裸组件（无回调/无工厂）与全回调非空搜索词矩阵、既有隔离语义伴生回归；
//   · EV 组 覆盖率套件内自证：变更函数（switchProject）istanbul 插桩执行后断言全部
//     函数执行、全部分支覆盖 100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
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
const projectFile = path.join(repoRoot, 'scripts', 'web', 'actions', 'project.mjs');
const ts = createRequire(import.meta.url)('typescript');
const PROJECT_A = '/mock/alpha';
const PROJECT_B = '/mock/beta';
const SHARED_ITEM = 'REQ-20260901-001'; // README 复现：两项目存在同单号条目
// vm 领域对象 → Node 可比 plain 结构（跨 realm 原型差异不影响 deepEqual）
const plain = (value) => JSON.parse(JSON.stringify(value));

/* ---------- 默认档真源（switchProject 既有重置引用；片段独立装载需注入） ---------- */

const boardModule = await import('../web/actions/board.mjs');
const DEFAULT_LANE = boardModule.REQ_FILTER_DEFAULT ?? boardModule.REQ_FILTERS[0].key;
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

const FRAG_KEY = 'project-switch-confirms-resume-bug-20261102-008';
const COV_VAR = 'ATB_BUG_20261102_008_COV';
const COV_SHA_VAR = 'ATB_BUG_20261102_008_SHA';
const fragmentSources = { [FRAG_KEY]: currentSwitch };
const fragmentSha = createHash('sha256').update(currentSwitch).digest('hex');
const instrumentedFragment = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR }).instrumentSync(currentSwitch, FRAG_KEY);

let world = null;

function buildWorld() {
  if (world) return world;
  // saveViewSnapshot 桩捕获收口落盘时刻的 project（真实写键路径由黑盒 SC-PROJECT-14 与
  // contract-project-manage 覆盖，本套件钉「切换收口时刻的状态携带物」）
  const snapshotWrites = [];
  const registryReloads = [];
  const ctx = {
    REQ_FILTER_DEFAULT: DEFAULT_LANE, // 既有重置引用的默认档常量（真源注入）
    refreshProjectRegistry: async (components) => {
      registryReloads.push(components.state.project);
      components.state.projectsState = 'ok';
    },
    saveViewSnapshot: (components) => {
      snapshotWrites.push({ project: components.state.project, resumeSize: components.state.confirms.resume.size, resumeBusy: components.state.confirms.resumeBusy });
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
    makeComponents({ project = PROJECT_A, q = '', full = true, resumeEntry = null, resumeBusy = false } = {}) {
      const resume = new Map();
      if (resumeEntry) resume.set(resumeEntry.itemId, resumeEntry);
      const state = {
        project,
        projects: [PROJECT_A, PROJECT_B],
        projectsState: 'ok',
        view: 'status',
        reqFilter: 'done', // 既有脏档位（BUG-20261102-001 语义伴生回归）
        acceptance: { selected: new Set(['a']), pending: true, message: 'm', failures: ['f'] },
        impl: { selected: new Set(['b']), pending: true, message: 'm', failures: ['f'] },
        plan: { selected: new Set(['c']), pending: true, message: 'm', failures: ['f'] },
        reject: { pending: true, message: 'm', failures: ['f'] },
        refine: { mode: 'zcode', data: { stale: 1 }, sig: 's' },
        summary: { data: { stale: 1 }, sig: 's' },
        translate: { data: { stale: 1 }, sig: 's' },
        commitStatus: { map: { a: ['h'] }, sig: 's', loading: false, error: 'e' },
        tasks: { loading: false, error: 'e', settings: { stale: 1 } },
        // 缺陷场景脏值：旧项目在途复制留下的续跑缓存与忙标志（resumeBusy=true 即「无复制入口」）
        confirms: {
          data: { count: 1, items: [{ itemId: SHARED_ITEM }] },
          sig: 's',
          error: null,
          busyId: null,
          detail: new Map([[SHARED_ITEM, { stale: true }]]),
          resume,
          resumeBusy,
        },
        board: { items: [{ id: 'old' }] },
        boardJson: 'stale',
        listSig: 'stale',
        knownIds: new Set([SHARED_ITEM]),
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

// 模拟 app.mjs confirmResumeModel 的读模口径（真实函数属模块闭包，此处按原文语义复刻：
// st 按 itemId 取当前容器；visible = 有状态或条目已确认；busy 取当前容器忙标志）
function resumeCardModel(state, d) {
  const st = state.confirms.resume.get(d.itemId) || null;
  return {
    visible: !!st || d.state === 'confirmed',
    st,
    fetching: st?.status === 'fetching',
    copyResult: st?.status === 'copied' || st?.status === 'copy-failed',
    copied: st?.status === 'copied',
    busy: !!state.confirms.resumeBusy,
  };
}

// 模拟 confirms.mjs fetchAndCopyResumePrompt / recopyResumePrompt 的守卫与迟到收尾
//（mine() = 容器身份 + project 双凭据；finally 无条件释放忙标志）
function simulateLateRelease(state, captured, project, itemId) {
  const mine = () => state.confirms === captured.container && state.project === project;
  if (mine()) captured.container.resume.set(itemId, { status: 'copied', prompt: 'p', error: null });
  captured.container.resumeBusy = false; // finally 无条件释放——修复后必须只落在被遗弃旧容器
  return mine();
}

/* ---------- V 组：vm 片段（真实 switchProject） ---------- */

test('V0 脏续跑态切换：旧项目 fetching 缓存与忙标志不带入新项目（缺陷场景回归）', async () => {
  const w = buildWorld();
  // 输入：A 项目点击复制后在途（resume 有 fetching 脏值、resumeBusy=true），全回调组件
  const c = w.makeComponents({
    project: PROJECT_A,
    resumeEntry: { itemId: SHARED_ITEM, status: 'fetching', prompt: null, error: null },
    resumeBusy: true,
  });
  const oldContainer = c.state.confirms;
  const writesBefore = w.snapshotWrites.length;
  const r = await w.switchTo(c, PROJECT_B);
  assert.equal(plain(r).switched, true, '切换应返回 switched 标记');
  assert.equal(c.state.project, PROJECT_B, '当前项目应更新为新项目');
  assert.notEqual(c.state.confirms, oldContainer, 'confirms 容器应换新（旧项目在途回写凭据失效）');
  assert.equal(c.state.confirms.resume.size, 0, '新项目续跑缓存应为空（旧 fetching 态不得复用）');
  assert.equal(c.state.confirms.resumeBusy, false, '新项目忙标志应为 false（复制入口不再被旧项目占用）');
  assert.equal(oldContainer.resumeBusy, true, '旧容器脏值保留在原容器（不回写新容器）');
  // B 项目同单号已确认条目：卡可见、无 fetching 残留、复制入口可用（README 期望行为）
  const model = resumeCardModel(c.state, { itemId: SHARED_ITEM, state: 'confirmed' });
  assert.deepEqual(model, { visible: true, st: null, fetching: false, copyResult: false, copied: false, busy: false },
    'B 应渲染自己的显式复制卡（st 空、非忙），而不是 A 的「正在获取」');
  // 其余 confirms 字段沿用既有切换行为（本单不扩大重置范围）
  assert.equal(c.state.confirms.data, oldContainer.data, '清单数据沿用既有行为（不随本单重置）');
  assert.equal(w.snapshotWrites.length - writesBefore, 1, '切换收口应恰好写一次快照');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, resumeSize: 0, resumeBusy: false },
    '收口快照时刻新项目续跑态应为空且非忙');
  assert.deepEqual(w.registryReloads.at(-1), PROJECT_B, '注册表重拉应绑定新项目');
  assert.equal(c.calls.poll, 1, '主轮询应驱动一次');
});

test('V1 README 复现链路：A 挂起复制 → 切 B → B 独立复制 → A 迟到回包释放不影响 B', async () => {
  const w = buildWorld();
  // A：复制在途（挂起 current 响应）
  const c = w.makeComponents({
    project: PROJECT_A,
    resumeEntry: { itemId: SHARED_ITEM, status: 'fetching', prompt: null, error: null },
    resumeBusy: true,
  });
  const captured = { container: c.state.confirms };
  // 切到 B：续跑态隔离重置，B 的确认条目拿到可用复制入口
  await w.switchTo(c, PROJECT_B);
  assert.equal(c.state.confirms.resumeBusy, false, 'B 不继承 A 的忙标志');
  // B：人工点击「复制续跑提示词」→ 新容器在途（fetching + busy）
  c.state.confirms.resumeBusy = true;
  c.state.confirms.resume.set(SHARED_ITEM, { status: 'fetching', prompt: null, error: null });
  // A 的旧响应此刻才释放（迟到回包）：mine() 双凭据失效——不写 B 状态、忙标志只落在旧容器
  const wroteOld = simulateLateRelease(c.state, captured, PROJECT_A, SHARED_ITEM);
  assert.equal(wroteOld, false, '旧回包守卫应判定非当前项目写入');
  assert.equal(c.state.confirms.resumeBusy, true, 'A 迟到释放不得解锁 B 在途复制（竞态不提前解锁）');
  assert.deepEqual(c.state.confirms.resume.get(SHARED_ITEM), { status: 'fetching', prompt: null, error: null },
    'A 迟到回包不得改写 B 的续跑态');
  assert.equal(captured.container.resume.get(SHARED_ITEM).status, 'fetching',
    '旧回包被守卫拦截：旧容器条目保持原状（不冒充复制成功）');
  assert.equal(captured.container.resumeBusy, false, '旧容器忙标志由旧回包 finally 释放');
  // B 自己的回包到达（mine() 成立）：正常写入 copied，卡呈现复制成功
  const newMine = () => c.state.confirms !== captured.container && c.state.project === PROJECT_B;
  assert.equal(newMine(), true, 'B 在途复制凭据应成立');
  c.state.confirms.resume.set(SHARED_ITEM, { status: 'copied', prompt: 'B-prompt', error: null });
  c.state.confirms.resumeBusy = false;
  const model = resumeCardModel(c.state, { itemId: SHARED_ITEM, state: 'confirmed' });
  assert.equal(model.copied, true, 'B 应显示自己的复制成功卡');
  assert.equal(model.busy, false, 'B 复制完成后忙标志释放');
});

test('V2 早退路径：同名与空目标返回 skipped，不动续跑态', async () => {
  const w = buildWorld();
  const c = w.makeComponents({
    project: PROJECT_A,
    resumeEntry: { itemId: SHARED_ITEM, status: 'copied', prompt: 'A-prompt', error: null },
    resumeBusy: true,
  });
  const resumeRef = c.state.confirms.resume;
  const writesBefore = w.snapshotWrites.length;
  const reloadsBefore = w.registryReloads.length;
  const same = await w.switchTo(c, PROJECT_A);
  assert.deepEqual(plain(same), { skipped: true }, '同名切换应早退');
  assert.equal(c.state.confirms.resume, resumeRef, '同名早退不得动续跑缓存（同一 Map 引用）');
  const empty = await w.switchTo(c, '');
  assert.deepEqual(plain(empty), { skipped: true }, '空目标应早退');
  assert.equal(c.state.project, PROJECT_A, '空目标不得改当前项目');
  assert.equal(c.state.confirms.resume, resumeRef, '空目标早退不得动续跑缓存');
  assert.equal(c.state.confirms.resumeBusy, true, '早退路径不得复位忙标志');
  assert.equal(c.state.confirms.resume.get(SHARED_ITEM).status, 'copied', '早退路径不得清条目状态');
  assert.equal(w.snapshotWrites.length, writesBefore, '早退路径零快照写入');
  assert.equal(w.registryReloads.length, reloadsBefore, '早退路径零注册表重拉');
  assert.equal(c.calls.poll, 0, '早退路径不驱动轮询');
});

test('V3 裸组件（无回调/无工厂）：切换成立，续跑态隔离重置不依赖回调，既有隔离语义不回退', async () => {
  const w = buildWorld();
  const bare = w.makeComponents({
    project: PROJECT_A,
    full: false,
    resumeEntry: { itemId: SHARED_ITEM, status: 'copy-failed', prompt: null, error: 'denied' },
    resumeBusy: true,
  });
  const r = await w.switchTo(bare, PROJECT_B);
  assert.equal(plain(r).switched, true, '无回调组件切换应成立');
  assert.equal(bare.state.banner, null, '无 newBannerState 工厂时 banner 应置 null');
  assert.equal(bare.state.confirms.resume.size, 0, '续跑缓存隔离重置不依赖回调在场');
  assert.equal(bare.state.confirms.resumeBusy, false, '忙标志重置不依赖回调在场');
  // 既有隔离语义伴生回归（REQ-20261007-001 契约不回退）
  assert.equal(bare.state.acceptance.selected.size, 0, '批量接受勾选应按项目清空');
  assert.equal(bare.state.commitStatus.map.a, undefined, '提交状态索引应清空');
  assert.equal(bare.state.tasks.settings, null, '任务设置缓存应按项目清空');
  assert.equal(bare.state.search.res, null, '旧项目搜索结果应失效');
  assert.equal(bare.state.search.error, null, '搜索错误态应清空');
  assert.equal(bare.state.knownIds, null, '新单基线应随项目重置');
  assert.equal(bare.state.board, null, '旧看板数据应置空');
  assert.equal(bare.state.reqFilter, 'submitted', '需求档位应回默认档（BUG-20261102-001 语义伴生）');
  assert.equal(bare.calls.poll, 0, 'poll 缺省时静默跳过');
});

test('V4 全回调 + 非空搜索词：banner 取自工厂、搜索按新项目重发、续跑态重置并存', async () => {
  const w = buildWorld();
  const c = w.makeComponents({
    project: PROJECT_A,
    q: '续跑',
    resumeEntry: { itemId: SHARED_ITEM, status: 'empty', prompt: null, error: null },
    resumeBusy: true,
  });
  const r = await w.switchTo(c, PROJECT_B);
  assert.equal(plain(r).switched, true, '全回调组件切换应成立');
  assert.equal(c.calls.bannerFactory, 1, 'banner 应取自 newBannerState 工厂');
  assert.equal(c.state.banner.fresh, true, 'banner 应为工厂初值');
  assert.equal(c.calls.runSearch, 1, '非空搜索词应按新项目重发一次');
  assert.equal(c.state.confirms.resume.size, 0, '续跑态重置与搜索重发并存');
  assert.equal(c.state.confirms.resumeBusy, false, '忙标志重置与搜索重发并存');
  // 全量隔离重置清单伴生回归
  assert.equal(c.state.impl.selected.size, 0, '批量实施勾选应清空');
  assert.equal(c.state.plan.selected.size, 0, '批量计划勾选应清空');
  assert.equal(c.state.reject.pending, false, '移入计划进行中应清空');
  assert.deepEqual(plain(c.state.refine), { mode: 'zcode', data: null, sig: '' }, '完善态应重置');
  assert.deepEqual(plain(c.state.summary), { data: null, sig: '' }, '文档摘要态应重置');
  assert.deepEqual(plain(c.state.translate), { data: null, sig: '' }, '文档翻译态应重置');
  assert.deepEqual(plain(c.state.commitStatus), { map: {}, sig: '', loading: false, error: null }, '提交状态态应重置');
  assert.deepEqual(plain(c.state.tasks), { loading: false, error: null, settings: null }, '任务设置缓存应重置');
  assert.equal(c.state.board, null, '旧看板数据应置空');
  assert.equal(c.state.boardJson, '', '看板渲染签名应强制重渲染');
  assert.equal(c.state.listSig, '', '清单签名应重置');
  assert.equal(c.state.batchData, null, '任务面板数据应清空');
  assert.equal(c.state.batchSig, '', '任务面板签名应重置');
  assert.deepEqual(w.snapshotWrites.at(-1), { project: PROJECT_B, resumeSize: 0, resumeBusy: false });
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
  // 已含续跑态隔离重置；收口后 HEAD 即含修复，两者一致。
  if (headSwitch === currentSwitch) {
    assert.ok(currentSwitch.includes('BUG-20261102-008'), 'HEAD 已含修复时应能定位续跑态隔离重置');
  } else {
    assert.ok(currentSwitch.includes('resume: new Map()'), '当前实现应含续跑缓存隔离重置');
    assert.ok(!headSwitch.includes('resume: new Map()'), 'HEAD 基线不应含修复（红灯凭据）');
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
