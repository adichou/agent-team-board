// 【已退役】原 scripts/tests/bug-20261101-001.test.mjs —— 已由 blackbox/tasks/dispatch.test.mjs#SC-DISPATCH-10 承接（预期 4 状态守卫复现，来源已标注）
#!/usr/bin/env node
// BUG-20261101-001 SC-DISPATCH-10 脆弱：Playwright dispatchEvent 在 busy 禁用按钮上仍触发
// 监听器致计数竞态——修复回归。
// 根因：retryCodex 的 busy 门控只靠 btn.disabled（View 回调），无 action 层状态守卫；本机
// Chromium 对 disabled 按钮的程序化 dispatchEvent 仍执行监听器，轮询重渲染也会重建按钮丢
// busy 态，在途期间的重复触发会发出第二个 retry-item 请求（对照 probeModel 的 codex.probing
// 守卫，重试链路自始缺失同款守卫）。
// 修复（design.md 方案）：retryCodex 增加 codex.retrying 在途守卫（进入即置位、收尾 finally
// 复位，成功路径保持占位直至 refreshCodex 完成），createState 补 retrying: false 初始值；
// 黑盒 SC-DISPATCH-10 预期 4 改回 dispatchEvent 复现——验证守卫本身而非「disabled 吞事件」。
// 用法：node scripts/tests/bug-20261101-001.test.mjs
// 覆盖（README 期望行为）：
//   · V 组 vm 片段（真实 app.mjs retryCodex / createState + 真实 normalizeModelSelection）：
//     在途重复触发零新请求、busy 只置位一次、成功/失败/异常/视图切换（项目换 / codex 换）
//     矩阵、失败无 error 回退文案、守卫复位后可再次重试；
//   · EV 组 覆盖率套件内自证：变更函数（retryCodex / createState）istanbul 插桩执行后断言
//     全部函数执行、全部分支覆盖 100%（含与 HEAD 基线的变更范围比对与源码 SHA-256 一致性校验）。
// 模式对齐 bug-20261031-002.test.mjs（vm 片段 + EV 自证）/ view-action-source.mjs（工厂内
// 函数抽取口径）。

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
const appFile = path.join(repoRoot, 'scripts', 'web', 'actions', 'app.mjs');
const ts = createRequire(import.meta.url)('typescript');
const RUN_ID = 'run-20261101-090000-r1';
// vm 领域对象 → Node 可比plain 结构（跨 realm 原型差异不影响 deepEqual）
const plain = (value) => JSON.parse(JSON.stringify(value));

/* ---------- 变更函数抽取（app.mjs 工厂内嵌函数 + 顶层 createState，同口径去缩进） ---------- */

// AST 定位函数声明原文：factory 非空时只认工厂函数体内嵌套声明，与 view-action-source 口径一致
function extractFactoryFn(source, factory, name) {
  const sf = ts.createSourceFile('app.mjs', source, ts.ScriptTarget.Latest, true);
  let found = null;
  let inFactory = !factory;
  function scan(node) {
    if (ts.isFunctionDeclaration(node)) {
      const matched = factory && node.name?.text === factory;
      const before = inFactory;
      if (matched) inFactory = true;
      if (!found && inFactory && node.name?.text === name) found = node;
      ts.forEachChild(node, scan);
      inFactory = before;
    }
    else ts.forEachChild(node, scan);
  }
  scan(sf);
  if (!found) return null;
  const lines = found.getText(sf).replace(/^export /, '').split('\n');
  const indent = lines.at(-1).match(/^ */)[0].length;
  return lines[0] + (lines.length > 1 ? '\n' + lines.slice(1).map((line) => line.slice(Math.min(indent, line.match(/^ */)[0].length))).join('\n') : '');
}

const currentAppSource = fs.readFileSync(appFile, 'utf8');
const currentRetry = extractFactoryFn(currentAppSource, 'createAppActions', 'retryCodex');
const currentNormalize = extractFactoryFn(currentAppSource, 'createAppActions', 'normalizeModelSelection');
const currentCreateState = extractFactoryFn(currentAppSource, null, 'createState');
assert.ok(currentRetry, 'app.mjs 应包含 createAppActions.retryCodex');
assert.ok(currentNormalize, 'app.mjs 应包含 createAppActions.normalizeModelSelection');
assert.ok(currentCreateState, 'app.mjs 应包含 createState');

/* ---------- 覆盖插桩共享世界：变更函数一次性插桩装载，矩阵用例在同一上下文内改桩驱动 ---------- */

const RETRY_KEY = 'app-retry-codex-bug-20261101-001';
const STATE_KEY = 'app-create-state-bug-20261101-001';
const COV_VAR = 'ATB_BUG_20261101_001_COV';
const COV_SHA_VAR = 'ATB_BUG_20261101_001_SHA';
const fragmentSources = { [RETRY_KEY]: currentRetry, [STATE_KEY]: currentCreateState };
const fragmentSha = createHash('sha256').update(currentRetry).digest('hex');
const instrumenter = new createInstrumenter({ esModules: true, coverageVariable: COV_VAR });
const instrumentedFragments = {
  [RETRY_KEY]: instrumenter.instrumentSync(currentRetry, RETRY_KEY),
  [STATE_KEY]: instrumenter.instrumentSync(currentCreateState, STATE_KEY),
};

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

let world = null;

function buildWorld() {
  if (world) return world;
  const dispatchLog = [];
  const deferreds = [];
  const busyLog = [];
  const toastLog = [];
  let refreshCount = 0;
  const ctx = {
    state: null, // 逐用例经 freshState() 重建
    toast: (text, isErr) => toastLog.push([String(text), !!isErr]),
    refreshCodex: async () => { refreshCount++; },
    __busy: (busy) => busyLog.push(!!busy),
    window: {
      ATBActions: {
        dispatch: {
          retryDispatchItem: async (...args) => {
            dispatchLog.push(args);
            const d = deferred();
            deferreds.push(d);
            return d.promise;
          },
        },
      },
    },
  };
  vm.createContext(ctx);
  // 真实 normalizeModelSelection（未修改函数，不进插桩范围）+ 插桩后的变更函数
  vm.runInContext(currentNormalize, ctx, { filename: 'app-frag-normalize-bug-20261101-001.js' });
  for (const [key, code] of Object.entries(instrumentedFragments))
    vm.runInContext(code, ctx, { filename: `app-frag-${key}.js` });
  vm.runInContext(`globalThis.${COV_SHA_VAR} = ${JSON.stringify(fragmentSha)};`, ctx);
  world = {
    ctx, dispatchLog, deferreds, busyLog, toastLog,
    get refreshCount() { return refreshCount; },
    run: (code) => vm.runInContext(code, ctx),
    coverage: () => vm.runInContext(`globalThis.${COV_VAR}`, ctx),
    // 新鲜状态：插桩后的真实 createState + 项目路径 + 打开的执行详情（守卫语义要求 detail 容器在场）
    freshState({ project = '/p' } = {}) {
      const state = world.run('createState()');
      state.project = project;
      state.codex.detail = { runId: RUN_ID, run: { runId: RUN_ID, itemId: 'REQ-20261101-001' }, logName: 'summary' };
      ctx.state = state;
      return state;
    },
    // 触发一次 retryCodex（显式模型带空白，走真实 normalize 后入参）
    trigger() {
      return world.run(`retryCodex(${JSON.stringify(RUN_ID)}, { mode: 'explicit', modelId: ' test-model ', reasoningEffort: ' high ' }, __busy)`);
    },
    settle() { return new Promise((r) => setTimeout(r, 0)); },
    // 共享世界日志按用例切片：各用例只断言自己窗口内的增量
    mark: () => ({ busy: world.busyLog.length, toast: world.toastLog.length, dispatch: world.dispatchLog.length, refresh: world.refreshCount }),
    busySince: (m) => world.busyLog.slice(m.busy),
    toastSince: (m) => world.toastLog.slice(m.toast),
    dispatchSince: (m) => world.dispatchLog.slice(m.dispatch),
  };
  return world;
}

/* ---------- V 组：vm 片段（真实 retryCodex / createState + 真实 normalizeModelSelection） ---------- */

test('V0 createState 初始 retrying=false，busy 门控有状态位可用', () => {
  const w = buildWorld();
  const s = w.run('createState()');
  assert.equal(s.codex.retrying, false, 'codex.retrying 必须有显式初始值 false（与 probing 同口径）');
});

test('V1 首次触发：busy(true) 同步置位、载荷经真实 normalize 去空白、在途守卫保持', async () => {
  const w = buildWorld();
  const state = w.freshState();
  const m = w.mark();
  const p = w.trigger();
  await w.settle();
  // 预期 1：busy(true) 同步生效，请求恰好一次且载荷去空白
  assert.deepEqual(w.busySince(m), [true], '首次触发应同步 busy(true)');
  assert.equal(w.dispatchSince(m).length, 1, '首次触发应恰好发出一次 retry-item');
  assert.equal(w.dispatchSince(m)[0][1], RUN_ID, '请求绑定原 runId');
  assert.deepEqual(plain(w.dispatchSince(m)[0][2]), { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, '载荷应经真实 normalizeModelSelection 去空白');
  // 预期 2：在途期间守卫位保持、busy 不回落、无任何反馈写入
  assert.equal(state.codex.retrying, true, '在途期间 codex.retrying 应为 true');
  assert.equal(w.busySince(m).includes(false), false, '在途期间 busy 不得回落');
  assert.equal(w.toastSince(m).length, 0, '在途期间不得写反馈');
  // 收尾（失败路径具体断言见 V5）：放行以复位守卫
  w.deferreds.at(-1).resolve({ ok: false, error: '重试暂不可用' });
  await p;
});

test('V2 在途重复触发：状态守卫拦截，零新请求且 busy 只置位一次（缺陷场景回归）', async () => {
  const w = buildWorld();
  w.freshState();
  const m = w.mark();
  const first = w.trigger();
  await w.settle();
  // 输入：在途期间重复触发（对应 dispatchEvent 在 disabled 按钮上仍执行监听器）
  const second = w.trigger();
  const third = w.trigger();
  await w.settle();
  // 预期 1：重复触发不产生新请求、busy 序列保持只有首次置位
  assert.equal(w.dispatchSince(m).length, 1, '在途重复触发不得发出第二个 retry-item 请求');
  assert.deepEqual(w.busySince(m), [true], 'busy 只能置位一次（重复触发不得再置 busy）');
  await second; await third;
  // 预期 2：失败收尾后守卫复位，可再次发起新的重试
  w.deferreds.at(-1).resolve({ ok: false, error: '重试暂不可用' });
  await first;
  assert.equal(w.ctx.state.codex.retrying, false, '收尾后守卫应复位');
  const m2 = w.mark();
  const again = w.trigger();
  await w.settle();
  assert.equal(w.dispatchSince(m2).length, 1, '守卫复位后应允许再次重试');
  w.deferreds.at(-1).resolve({ ok: false, error: '重试暂不可用' });
  await again;
});

test('V3 在途切换项目：迟到的成功响应不动新视图（不 toast、不刷新、不关详情）', async () => {
  const w = buildWorld();
  w.freshState();
  const m = w.mark();
  const p = w.trigger();
  await w.settle();
  // 输入：在途期间切换项目（mine() 经 project 失效——&& 左侧短路路径）
  w.ctx.state.project = '/other-project';
  const detailBefore = w.ctx.state.codex.detail;
  w.deferreds.at(-1).resolve({ ok: true, runId: 'run-new', supersedes: RUN_ID });
  await p;
  // 预期：迟到响应静默丢弃
  assert.equal(w.toastSince(m).length, 0, '视图已切换不得写反馈');
  assert.equal(w.refreshCount - m.refresh, 0, '视图已切换不得刷新');
  assert.equal(w.ctx.state.codex.detail, detailBefore, '视图已切换不得关新视图详情');
  assert.equal(w.ctx.state.codex.retrying, false, '守卫随收尾复位');
});

test('V4 成功路径：成功反馈、详情收起、refreshCodex 执行、busy 不回落', async () => {
  const w = buildWorld();
  const state = w.freshState();
  const m = w.mark();
  const p = w.trigger();
  await w.settle();
  w.deferreds.at(-1).resolve({ ok: true, runId: 'run-20261101-093000-r2', supersedes: RUN_ID });
  await p;
  // 预期 1：成功反馈带新 runId 与被替代执行
  assert.deepEqual(w.toastSince(m).at(-1), ['✓ 已以新配置启动 run-20261101-093000-r2（关联原执行 run-20261101-090000-r1）', false], '成功反馈文案');
  // 预期 2：详情收起、签名清空、执行刷新
  assert.equal(state.codex.detail, null, '成功后应收起详情');
  assert.equal(state.codex.statusSig, '', '成功后应清空状态签名触发刷新');
  assert.equal(w.refreshCount - m.refresh, 1, '成功后应执行 refreshCodex');
  // 预期 3：成功路径 busy 不回落（按钮随详情收起消失，不走恢复）
  assert.equal(w.busySince(m).includes(false), false, '成功路径不得 busy(false)');
  assert.equal(state.codex.retrying, false, '守卫随收尾复位');
});

test('V5 失败路径：error 文案透传与缺失回退双分支，busy 恢复且详情保留', async () => {
  const w = buildWorld();
  // 5a：带 error —— 原文案透传
  let state = w.freshState();
  let m = w.mark();
  let p = w.trigger();
  await w.settle();
  w.deferreds.at(-1).resolve({ ok: false, error: '重试暂不可用' });
  await p;
  assert.deepEqual(w.toastSince(m).at(-1), ['重试暂不可用', true], '失败应透传服务端 error');
  assert.deepEqual(w.busySince(m), [true, false], '失败应恢复按钮');
  assert.ok(state.codex.detail, '失败不得关闭详情');
  // 5b：无 error —— 回退文案（|| 右侧路径）
  state = w.freshState();
  m = w.mark();
  p = w.trigger();
  await w.settle();
  w.deferreds.at(-1).resolve({ ok: false });
  await p;
  assert.deepEqual(w.toastSince(m).at(-1), ['无法重试', true], '缺失 error 应回退通用文案');
  assert.deepEqual(w.busySince(m), [true, false], '回退文案路径同样恢复按钮');
  assert.ok(state.codex.detail, '回退路径同样保留详情');
});

test('V6 传输异常：mine 成立时异常文案可见并恢复按钮', async () => {
  const w = buildWorld();
  w.freshState();
  const m = w.mark();
  const p = w.trigger();
  await w.settle();
  w.deferreds.at(-1).reject(new Error('网络连接中断'));
  await p;
  assert.deepEqual(w.toastSince(m).at(-1), ['网络连接中断', true], '异常应写错误反馈');
  assert.deepEqual(w.busySince(m), [true, false], '异常应恢复按钮');
  assert.equal(w.ctx.state.codex.retrying, false, '守卫随收尾复位');
});

test('V7 传输异常且 codex 已被替换：静默丢弃（不 toast、不恢复旧按钮）', async () => {
  const w = buildWorld();
  w.freshState();
  const p = w.trigger();
  await w.settle();
  const toastBefore = w.toastLog.length;
  const busyBefore = w.busyLog.length;
  // 输入：在途期间 state.codex 整体被替换（mine() 经 codex 失效——&& 左真右假路径）
  w.ctx.state.codex = w.run('createState()').codex;
  w.deferreds.at(-1).reject(new Error('迟到异常'));
  await p;
  assert.equal(w.toastLog.length, toastBefore, '视图已切换不得写反馈');
  assert.equal(w.busyLog.length, busyBefore, '视图已切换不得恢复旧按钮');
});

/* ---------- EV 组：覆盖率套件内自证（变更函数范围与 HEAD 基线比对） ---------- */

const headApp = spawnSync('git', ['-C', repoRoot, 'show', 'HEAD:scripts/web/actions/app.mjs'], { encoding: 'utf8' });
assert.equal(headApp.status, 0, `读取 HEAD 基线失败：${headApp.stderr}`);
const headRetry = extractFactoryFn(headApp.stdout, 'createAppActions', 'retryCodex');
const headCreateState = extractFactoryFn(headApp.stdout || '', null, 'createState');
assert.ok(headRetry, 'HEAD 应包含 retryCodex（本单为修改而非新增）');
assert.ok(headCreateState, 'HEAD 应包含 createState');

test('EV1 变更函数与当前源码一致（SHA-256 一致性校验 + 提交状态自适应）', () => {
  // 插桩输入 = 当前磁盘 app.mjs 的逐字节切片：锚点重切片必须与插桩输入完全一致
  const now = fs.readFileSync(appFile, 'utf8');
  assert.equal(extractFactoryFn(now, 'createAppActions', 'retryCodex'), currentRetry, 'retryCodex 在插桩后被改动（探针漂移）');
  assert.equal(extractFactoryFn(now, null, 'createState'), currentCreateState, 'createState 在插桩后被改动（探针漂移）');
  assert.equal(createHash('sha256').update(currentRetry).digest('hex'), fragmentSha, '插桩输入与当前源码切片 SHA-256 必须一致');
  // 变更范围凭据按提交状态自适应：收口提交前（工作区领先 HEAD）retryCodex / createState 相对
  // HEAD 已变化（含守卫 / 初始值）；收口后 HEAD 即含修复，两者一致。
  if (headRetry === currentRetry) {
    assert.equal(headCreateState, currentCreateState, '收口后 createState 应与 HEAD 一致');
  }
  else {
    assert.notEqual(headCreateState, currentCreateState, '收口前 createState 相对 HEAD 应为变更函数');
    assert.ok(currentRetry.includes('codex.retrying'), '当前实现应含 retrying 状态守卫');
    assert.ok(!headRetry.includes('codex.retrying'), 'HEAD 基线不应含守卫（红灯凭据）');
    assert.ok(currentCreateState.includes('retrying: false'), '当前 createState 应含 retrying 初始值');
  }
});

test('EV2 变更范围分支覆盖 100%（插桩探针自证）', () => {
  const w = buildWorld();
  const probes = w.coverage();
  assert.ok(probes && probes[RETRY_KEY] && probes[STATE_KEY], '探针为空：变更函数未经过插桩装载');
  const merged = mergeInstrumentedCoverage([probes], fragmentSources);
  const result = analyzeChangedCoverage({
    sources: fragmentSources,
    baseline: { [RETRY_KEY]: headRetry, [STATE_KEY]: headCreateState },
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
  assert.equal(createHash('sha256').update(fs.readFileSync(appFile, 'utf8')).digest('hex'),
    createHash('sha256').update(currentAppSource).digest('hex'), '执行期间生产源码不得变化');
  console.log(`变更函数 ${result.changed.functions.length}/${result.changed.functions.length} 执行，分支 ${result.changed.covered}/${result.changed.total}（100%），SHA-256 已核验`);
});
