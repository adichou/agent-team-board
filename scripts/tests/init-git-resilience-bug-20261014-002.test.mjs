#!/usr/bin/env node
// BUG-20261014-002：git init 环境性失败（Windows 权限/杀软拦截建 .git）不再阻断看板初始化。
// G1：git init 失败降级（真实 git，预置非法 .git 文件阻断，与权限拦截同构为 git 非零退出）
//     → core.initData 完成建板 + onGitWorkflowError 回调上报；
// G2：根目录整体只读 → git 失败先经回调上报，initData 仍以真实 fs 错误抛出（不吞真实失败）；
// G3：正常路径回归：初始化后当前分支 dev、回调不触发（REQ-20260911-009 验收不变）；
// P1：gitReadinessOf 纯规则三态（就绪 / 仓库非 dev / 非 git 含空载荷）；
// P2：gitWorkflowReview 与 initProject 的分支矩阵（fetch 桩，AGENTS 允许以 Mock 覆盖分支）；
// W1：前后端接线源断言（服务端 /api/init 与 handleApi 零改动，遵循 REQ-20261007-001 外置先例）。
// 用法：node scripts/tests/init-git-resilience-bug-20261014-002.test.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../lib/core.mjs';
import * as gitFlow from '../lib/git-flow.mjs';
import { gitReadinessOf, gitWorkflowReview, initProject } from '../web/actions/project.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const mkTmp = (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
const rmTmp = (dir) => fs.rmSync(dir, { recursive: true, force: true });

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 30_000 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
  return r;
}

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

// ---------- G：core.initData 降级（真实临时目录 + 真实 git） ----------

t('G1 git init 失败：initData 降级建板，回调上报 git init 错误', () => {
  const root = mkTmp('atb-resil-degraded-');
  fs.writeFileSync(path.join(root, '.git'), 'not-a-repo\n'); // 阻断 git init（git 非零退出）
  let caught = null;
  try {
    const dir = core.initData(root, { onGitWorkflowError: (e) => { caught = e; } });
    assert.ok(caught, '应回调收到 git 工作流错误');
    assert.match(String(caught.message), /git init失败/);
    for (const rel of [['data', 'requirements'], ['data', 'bugs'], ['runtime', 'status'], ['runtime', '.locks']]) {
      assert.ok(fs.existsSync(path.join(dir, ...rel)), `应有 ${rel.join('/')}`);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'runtime', 'config.json'), 'utf8')).version, 1);
    assert.ok(fs.existsSync(path.join(root, '.gitignore')), '应有根 .gitignore');
  } finally {
    rmTmp(root);
  }
});

t('G2 根目录整体只读：git 失败先经回调上报，initData 仍以真实 fs 错误抛出', () => {
  if (isRoot) {
    console.log('  (skip: root 不受目录权限限制，无法模拟真实 fs 失败)');
    return;
  }
  const root = mkTmp('atb-resil-readonly-');
  fs.chmodSync(root, 0o555);
  let caught = null;
  try {
    assert.throws(
      () => core.initData(root, { onGitWorkflowError: (e) => { caught = e; } }),
      /EACCES|EPERM/,
    );
    assert.ok(caught, 'git 失败应先经回调上报');
    assert.match(String(caught.message), /git init失败/);
  } finally {
    fs.chmodSync(root, 0o755);
    rmTmp(root);
  }
});

t('G3 正常路径回归：初始化后当前分支 dev，回调不触发', () => {
  const root = mkTmp('atb-resil-ok-');
  try {
    let caught = null;
    const dir = core.initData(root, { onGitWorkflowError: (e) => { caught = e; } });
    assert.equal(caught, null);
    assert.equal(gitFlow.gitBranchState(root).branch, 'dev');
    assert.ok(fs.existsSync(path.join(dir, 'data', 'requirements')));
  } finally {
    rmTmp(root);
  }
});

t('G4 幂等与缺省回调：已初始化目录仍抛错；降级未传回调不抛错', () => {
  const root = mkTmp('atb-resil-idem-');
  fs.writeFileSync(path.join(root, '.git'), 'not-a-repo\n');
  try {
    core.initData(root); // 未传 onGitWorkflowError：降级静默完成（兼容既有调用方）
    assert.throws(() => core.initData(root), /已初始化/, '重复初始化必须抛错（回调不改变幂等口径）');
    for (const rel of [['data', 'requirements'], ['runtime', 'status']]) {
      assert.ok(fs.existsSync(path.join(root, 'agent-team-board', ...rel)));
    }
  } finally {
    rmTmp(root);
  }
});

// ---------- P1：gitReadinessOf 纯规则 ----------

t('P1 gitReadinessOf：dev 仓库就绪；非 dev 分支与非 git 给对应指引', () => {
  assert.deepEqual(gitReadinessOf({ isRepo: true, branch: 'dev' }), { gitReady: true, gitDetail: null });
  const wrong = gitReadinessOf({ isRepo: true, branch: 'main' });
  assert.equal(wrong.gitReady, false);
  assert.match(wrong.gitDetail, /当前分支 main/);
  assert.match(wrong.gitDetail, /应为 dev/);
  assert.match(wrong.gitDetail, /设置页/);
  const nonRepo = gitReadinessOf({ isRepo: false, branch: null });
  assert.equal(nonRepo.gitReady, false);
  assert.match(nonRepo.gitDetail, /项目根不是 git 仓库/);
  assert.match(nonRepo.gitDetail, /杀毒\/勒索防护/);
  const detached = gitReadinessOf({ isRepo: true, branch: null });
  assert.match(detached.gitDetail, /当前分支 未知/);
});

t('P1 gitReadinessOf：空载荷安全降级为非 git 指引', () => {
  for (const gs of [null, undefined]) {
    const r = gitReadinessOf(gs);
    assert.equal(r.gitReady, false);
    assert.match(r.gitDetail, /项目根不是 git 仓库/);
  }
});

// ---------- P2：gitWorkflowReview / initProject 分支矩阵（fetch 桩） ----------

const json = (body) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body });
function stubFetch(routes, served = []) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const key = String(url).split('?')[0];
    served.push(key);
    if (!(key in routes)) throw new Error(`P2 意外请求：${url}`);
    const v = routes[key];
    if (v instanceof Error) throw v; // 传输/非 2xx 统一以拒绝表达（fetchApi 与复核壳同归 catch）
    return json(v);
  };
  return () => { globalThis.fetch = real; };
}
const minimalComponents = (project0 = null) => ({
  state: {
    projects: [], project: project0, knownIds: null, projectsState: 'idle',
    view: 'status', reqFilter: 'submitted',
    search: { q: '', res: null, resQ: '', error: null, timer: null, loading: false, seq: 0 },
    drawer: { id: null, tab: 'info' }, batch: { mode: 'refine', pane: 'overview' }, refine: { pane: 'overview' },
    global: { statusFilter: 'all', kindFilter: 'all', q: '' }, banner: { layers: [], activeFile: null },
  },
  polls: [],
  poll() { this.polls.push(1); },
  async resetModulesForProject() {},
  newBannerState: () => ({ layers: [], activeFile: null }), // switchProject 重置横幅层栈
});
const RESTORE_WINDOW = () => {
  const real = globalThis.window;
  globalThis.window = { ATBActions: { board: { saveViewSnapshot() {} } } };
  return () => { globalThis.window = real; };
};

t('P2 gitWorkflowReview：就绪 / 未就绪 / 通道失败三态', async () => {
  const restoreWindow = RESTORE_WINDOW();
  try {
    const components = minimalComponents('/v');
    let restore = stubFetch({ '/api/git/branch-state': { isRepo: true, branch: 'dev' } });
    try {
      assert.deepEqual(await gitWorkflowReview(components), { gitReady: true, gitDetail: null });
    } finally { restore(); }
    restore = stubFetch({ '/api/git/branch-state': { isRepo: true, branch: 'main' } });
    try {
      const wrong = await gitWorkflowReview(components);
      assert.equal(wrong.gitReady, false);
      assert.match(wrong.gitDetail, /当前分支 main/);
    } finally { restore(); }
    restore = stubFetch({ '/api/git/branch-state': new Error('branch-state 通道失败') });
    try {
      assert.deepEqual(await gitWorkflowReview(components), { gitReady: null, gitDetail: null }, '复核通道失败不阻断呈现');
    } finally { restore(); }
  } finally {
    restoreWindow();
  }
});

t('P2 initProject 成功（切换路径）：重拉注册表并由 switchProject 首轮 poll', async () => {
  const restoreWindow = RESTORE_WINDOW();
  try {
    const components = minimalComponents(null);
    const served = [];
    const restore = stubFetch({
      '/api/init': { ok: true, root: '/v', dataDir: '/v/agent-team-board', projects: ['/v'] },
      '/api/health': { projects: ['/v'] },
      '/api/git/branch-state': { isRepo: true, branch: 'dev' },
    }, served);
    try {
      const r = await initProject(components, '/v');
      assert.deepEqual({ ok: r.ok, root: r.root, dataDir: r.dataDir }, { ok: true, root: '/v', dataDir: '/v/agent-team-board' });
      assert.ok(served.includes('/api/health'), '切换路径应重拉注册表');
      assert.equal(components.polls.length, 1, '首轮 poll 由 switchProject 收口触发');
      assert.deepEqual(components.state.projects, ['/v']);
    } finally { restore(); }
  } finally {
    restoreWindow();
  }
});

t('P2 initProject 成功（同名早退路径）：主动 poll 兜底刷新，projects 缺省收敛空数组', async () => {
  const restoreWindow = RESTORE_WINDOW();
  try {
    const components = minimalComponents('/v'); // 初始化的就是当前项目：switchProject 早退
    const served = [];
    const restore = stubFetch({
      '/api/init': { ok: true, root: '/v', dataDir: '/v/agent-team-board' }, // 无 projects 字段
      '/api/git/branch-state': { isRepo: false, branch: null },
    }, served);
    try {
      const r = await initProject(components, '/v');
      assert.equal(r.ok, true);
      assert.ok(!served.includes('/api/health'), '早退路径不应重拉注册表');
      assert.equal(components.polls.length, 1, '切换早退应主动 poll（首轮刷新兜底）');
      assert.deepEqual(components.state.projects, []);
    } finally { restore(); }
  } finally {
    restoreWindow();
  }
});

t('P2 initProject 失败：透传服务端错误文案', async () => {
  const restoreWindow = RESTORE_WINDOW();
  try {
    const components = minimalComponents(null);
    const restore = stubFetch({ '/api/init': new Error('项目目录不存在：/gone') });
    try {
      const r = await initProject(components, '/gone');
      assert.deepEqual({ ok: r.ok, error: r.error }, { ok: false, error: '项目目录不存在：/gone' });
    } finally { restore(); }
  } finally {
    restoreWindow();
  }
});

// ---------- W1：接线源断言 ----------

t('W1 接线：前端经既有 branch-state 复核并警示；服务端 /api/init 保持零改动', () => {
  const serverMjs = fs.readFileSync(path.join(pluginRoot, 'scripts', 'server.mjs'), 'utf8');
  const projectMjs = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'actions', 'project.mjs'), 'utf8');
  const appMjs = fs.readFileSync(path.join(pluginRoot, 'scripts', 'web', 'actions', 'app.mjs'), 'utf8');
  const coreMjs = fs.readFileSync(path.join(pluginRoot, 'scripts', 'lib', 'core.mjs'), 'utf8');
  assert.match(coreMjs, /onGitWorkflowError/, 'initData 应支持 git 失败回调上报');
  assert.match(projectMjs, /export function gitReadinessOf/, '就绪判定应为导出纯函数');
  assert.match(projectMjs, /api\/git\/branch-state/, '复核应复用既有只读端点');
  assert.match(appMjs, /gitWorkflowReview\(/, 'runProjInit 应经 gitWorkflowReview 复核');
  assert.match(appMjs, /Git 工作流未就绪/, '降级应显式警示');
  // 服务端 /api/init 路由保持原状（REQ-20261007-001 先例：不改动 handleApi 巨函数）
  assert.match(serverMjs, /const dir = core\.initData\(abs\); \/\/ 已有数据（含向上解析到仓库根\/上级）→ AtbError，不覆盖/);
  assert.doesNotMatch(serverMjs, /gitWorkflow/, '服务端不应新增 gitWorkflow 载荷');
});

for (const [name, fn] of cases) {
  await fn();
  console.log(`✓ ${name}`);
}
console.log(`\n全部 ${cases.length} 项通过（BUG-20261014-002）`);
