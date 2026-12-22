// 覆盖面：调度执行构建一致性校验的端口探测去硬编码与探测顺序（REQ-20261222-005）——探测端口
// 只取自 launch-mode 的模式缺省端口（i_modeDefaultPort），build-consistency.mjs 不再保留自己的
// 8888 / 7777 字面量（SC-01 静态结构守卫，修订依据：README SPEC-01 的规格对象就是源码文本本身，
// 行为用例无法区分「再次硬编码」与「经 launch-mode 取得」）；探测顺序为 ATB_PORT（合法端口时
// 最优先）→ beta 缺省 → default 缺省：双模式服务并存且都登记本项目时先比对 beta 端口上的服务
// （SC-02）；执行环境 ATB_PORT 为合法端口（1–65535 的整数）时先探它（SC-03）；取值不合法或未
// 设置时忽略、不报错、顺序与未设一致（SC-04）。
// 实现前红灯：SC-01 红在源码仍有 f_BOARD_PORTS = [8888, 7777] 字面量且未导入 i_modeDefaultPort；
// SC-02 红在「先探 default：8888 上的同源服务先命中，合回照常成功」；SC-03 红在 ATB_PORT 被忽略
// （探测不到 51966 上的异构服务，7777 同源服务命中后合回照常成功）；SC-04 红在顺序仍先 default
// （8888 同源服务先命中）。其余判定口径不变（异构拒绝 / 同源放行 / 无服务放行）由既有
// BUG-20261218-013 用例回归承接（本条目 test-cases.md SPEC-04 引用），本文件不重复建用例。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实上报与合回；健康探测经 lite-http 内存
// 世界（全文件 t_mock），假看板服务经 lite-server 挂在目标端口——不触真实 8888 / 7777，也不触
// 开发机在用的真实看板服务；ATB_PORT 经 mock agent 的宿主环境注入（执行侧环境，与
// BUG-20261217-026 注入 ATB_DIR 同款）。不 Mock 业务函数、不预置业务结果。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_BUILD_CONSISTENCY_REL = 'scripts/lib/build-consistency.mjs';
const f_TAP_PASS = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：装配 npm 命令边界——合回前验证会真实执行 npm run lint 与 npm test，退出码可配置；
// 红灯阶段「放行」必须是完整成功的合回（退出码 0），npm 替身缺失会让合回因命令缺失而失败、
// 让「预期拒绝」的断言因错误原因转绿，所以每个世界都装配。每次调用记进共享账本 calls。
function f_installNpm(calls, { testStatus = 0, testStdout = f_TAP_PASS, lintStatus = 0 } = {}) {
  const state = { testStatus, testStdout, lintStatus };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: state.lintStatus, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: state.testStatus, stdout: state.testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
  return state;
}

// 私有：装配独立受管项目（Git 世界 dev 基线 + 1 条已计划条目）。devConcurrency 传 2 写入派发
// 设置（并发缺省：上报只登记待合回，loop mergeback 才执行合回——构建一致性校验的触发入口）。
// env 经 mock agent 的宿主环境注入——被测 atb CLI 的 process.env 因此带这些变量（执行侧环境，
// 与 BUG-20261217-026 注入 ATB_DIR 同款：宿主工具 spawn 的 env 即 adapter env，不继承测试进程
// 环境）。lite-http / lite-server 全文件 t_mock：健康探测只落内存世界，不触真实端口。
function f_world(t, { devConcurrency = 2, npm = { testStatus: 0 }, env = {} } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-port-probe-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  liteHttp.t_mock();
  liteServer.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  const calls = [];
  const npmState = npm ? f_installNpm(calls, npm) : null;
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  if (devConcurrency !== null) fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency } }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单 + test / lint 脚本：npm 边界由命令账本观测（与 BUG-20261218-013 夹具同口径）。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test', lint: 'node -e "0"' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  const id = 'REQ-20261218-901';
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: '端口探测条目', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${id} 端口探测条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261222-005']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT, env }), git, f_ROOT, f_BOARD, calls, npmState };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report、receipt（回执
// 必须交齐，否则运行停在在途，loop mergeback 会被「在途未清」挡住而到不了构建一致性校验）。
// 并发模式下上报与回执只登记待合回，返回 claim 供合回断言。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const worktreePath = worktree && worktree.path ? worktree.path : null;
  fs.mkdirSync(path.join(worktreePath, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktreePath, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器，统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 300);
}

// 私有：命令输出合并文本（stderr 优先拼接 stdout），供拒绝文案断言。
function f_outputOf(run) {
  return `${run.err || ''}\n${run.out || ''}`;
}

// 私有：在指定端口挂一个假看板服务（内存世界虚拟服务，不绑真实 socket——开发机 8888 / 7777 上
// 可能有真实看板服务在用，真实绑定会撞口并外溢），/api/health 返回 getHealth() 的 JSON 快照，
// 其余路径 404。虚拟服务经 lite-http 内存传输按 (127.0.0.1, port) 精确匹配可达，测试结束关停。
function f_fakeBoard(t, port, getHealth) {
  const socket = liteServer.createServer((req, res) => {
    if (String(req.url || '').split('?')[0] === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(getHealth()));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: '样例服务只提供 /api/health' }));
  });
  t.after(() => new Promise((resolve) => socket.close(resolve)));
  return new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen({ virtual: true, host: '127.0.0.1', port }, () => resolve(socket));
  });
}

// 私有：AST 通用子节点枚举（跳过 ESLint 风格的父引用与位置元数据），供静态结构守卫遍历。
function f_children(node) {
  return Object.entries(node).flatMap(([key, value]) => ['parent', 'loc', 'range', 'tokens', 'comments'].includes(key) ? [] : Array.isArray(value) ? value.filter((item) => item && item.type) : value && value.type ? [value] : []);
}

/**
 * 场景：SC-01 build-consistency.mjs 端口探测去硬编码——源码不再保留 8888 / 7777 端口字面量，
 *       探测端口经 launch-mode 的模式缺省端口取得，且 CLI 照常可用（静态结构守卫 + 真实入口
 *       冒烟；README SPEC-01「不再保留自己的端口字面量」的规格对象就是源码文本本身，行为用例
 *       无法区分「再次硬编码」与「经 launch-mode 取得」，故以 AST 字面量扫描守护；本模块是
 *       不导入 core / batch 的叶子模块，新增 launch-mode 导入有依赖环风险，真实命令冒烟守护
 *       命令面不破）。
 * 实现前红灯：源码仍有 f_BOARD_PORTS = [8888, 7777] 字面量，且未从 launch-mode 导入 i_modeDefaultPort。
 * 输入：【命令】真实 atb CLI 的 loop check（经 mock agent 宿主终端发起）；【文件】本仓工作区
 *       scripts/lib/build-consistency.mjs 原文（lite-fs 门面读仓库工作区，仓库根在 exclude 清单
 *       透传真实盘），espree 静态解析，不 import 生产 i_ 导出。
 * 预期 1：loop check 退出码 0（改动后的模块图下命令照常可用，无依赖环）；
 * 预期 2：全文件数字字面量中不含 8888 与 7777（缺省端口只在 launch-mode 定义一处）；
 * 预期 3：恰好一条来自 './launch-mode.mjs' 的导入声明，且具名导入包含 i_modeDefaultPort。
 * 单号：REQ-20261222-005（SPEC-01）。
 */
test('SC-01 端口去硬编码且 CLI 照常可用', async function testBuildConsistencyPortsComeFromLaunchMode(t) {
  const { agent } = f_world(t);
  // 输入：真实 atb CLI 执行 loop check（加载本单改动后的模块图）
  const check = await agent.run(['loop', 'check', '--json']);
  // 预期 1：命令照常可用（退出码 0）
  assert.equal(check.code, 0, `去硬编码后 CLI 应照常可用（loop check 实际退出码 ${check.code}）：${f_tail(f_outputOf(check))}`);
  // 输入：工作区 build-consistency.mjs 原文（仓库根在 fs mock exclude 清单，透传真实盘）
  const source = fs.readFileSync(path.join(f_REPOSITORY, f_BUILD_CONSISTENCY_REL), 'utf8');
  const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const portLiterals = [];
  const importsFromLaunchMode = [];
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration' && node.source.value === './launch-mode.mjs') importsFromLaunchMode.push(node);
  }
  (function f_walk(node) {
    for (const next of f_children(node)) {
      if (next.type === 'Literal' && (next.value === 8888 || next.value === 7777)) portLiterals.push(next.value);
      f_walk(next);
    }
  })(ast);
  // 预期 2：8888 / 7777 端口字面量为零
  assert.deepEqual(portLiterals, [], `build-consistency.mjs 不应再保留端口字面量 8888/7777（实际：${JSON.stringify(portLiterals)}）`);
  // 预期 3：从 launch-mode 导入 i_modeDefaultPort
  assert.equal(importsFromLaunchMode.length, 1, `应恰好有一条来自 './launch-mode.mjs' 的导入（实际 ${importsFromLaunchMode.length} 条）`);
  assert.ok(importsFromLaunchMode[0].specifiers.some((s) => s.imported && s.imported.name === 'i_modeDefaultPort'), `导入应包含 i_modeDefaultPort（实际：${importsFromLaunchMode[0].specifiers.map((s) => s.imported && s.imported.name).join(', ')}）`);
});

/**
 * 场景：SC-02 双模式服务并存且都登记本项目时，先比对 beta 模式缺省端口上的服务。
 * 实现前红灯：探测顺序仍先 default——8888 上的同源服务先命中即放行，合回照常成功（退出码 0）。
 * 输入：【文件】普通受管项目（清单名 demo），1 条经完整上报成为待合回的条目（并发缺省，上报
 *       只登记待合回）；【服务】beta 缺省端口 7777 挂承载本项目且构建根不同的服务，default 缺省
 *       端口 8888 挂承载本项目且构建根同源的服务（内存世界虚拟服务）；【命令】loop mergeback。
 * 预期 1：mergeback 非 0 退出，拒绝文案点名 beta 端口 7777 与该端口服务的构建根（证明先探
 *         beta——若先探 default，8888 同源服务会先命中放行）、点名执行构建根；
 * 预期 2：不产生合回（dev HEAD 不变）。
 * 单号：REQ-20261222-005（SPEC-02）。
 */
test('SC-02 双模式服务并存时先比对 beta 端口上的服务', async function testBetaPortProbedBeforeDefault(t) {
  const { agent, git, f_ROOT } = f_world(t);
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（上报只登记待合回）');
  // 输入：beta 端口 7777 异构服务、default 端口 8888 同源服务，都登记本项目
  await f_fakeBoard(t, 8888, () => ({ ok: true, port: 8888, projects: [f_ROOT], build: { root: f_REPOSITORY, commit: null, dirty: null } }));
  await f_fakeBoard(t, 7777, () => ({ ok: true, port: 7777, projects: [f_ROOT], build: { root: '/mock/other-atb-build', commit: null, dirty: null } }));
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：先命中的 beta 端口服务被比对，拒绝并点名 7777 与服务构建根
  assert.notEqual(merge.code, 0, `双模式并存时应先比对 beta 端口上的异构服务并拒绝（实际退出码 ${merge.code}）：${f_tail(f_outputOf(merge))}`);
  const text = f_outputOf(merge);
  assert.ok(text.includes('7777'), `拒绝文案应点名 beta 端口 7777（先探 beta 才会命中它）：${f_tail(text)}`);
  assert.ok(text.includes('/mock/other-atb-build'), `拒绝文案应点名 beta 端口服务的构建根：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  // 预期 2：不产生合回
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
});

/**
 * 场景：SC-03 执行环境 ATB_PORT 为合法端口（1–65535 的整数）时最优先探测，命中承载本项目的
 *       异构服务时拒绝并点名该端口。
 * 实现前红灯：ATB_PORT 被完全忽略——51966 上的异构服务探不到，7777 上的同源服务命中即放行，
 *             合回照常成功（退出码 0）。
 * 输入：【文件】普通受管项目，1 条待合回条目（并发缺省）；【环境】执行侧环境（mock agent 宿主
 *       环境）带 ATB_PORT=51966；【服务】51966 挂承载本项目且构建根不同的服务，beta 缺省端口
 *       7777 挂承载本项目且构建根同源的服务；【命令】loop mergeback。
 * 预期 1：mergeback 非 0 退出，拒绝文案点名 ATB_PORT 端口 51966 与该端口服务的构建根（证明
 *         ATB_PORT 先于模式缺省端口被探测）、点名执行构建根；
 * 预期 2：不产生合回（dev HEAD 不变）。
 * 单号：REQ-20261222-005（SPEC-03）。
 */
test('SC-03 合法 ATB_PORT 最优先探测', async function testEnvPortProbedFirst(t) {
  const { agent, git, f_ROOT } = f_world(t, { env: { ATB_PORT: '51966' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（上报只登记待合回）');
  // 输入：执行侧环境带 ATB_PORT=51966；51966 异构服务、beta 端口 7777 同源服务，都登记本项目
  await f_fakeBoard(t, 7777, () => ({ ok: true, port: 7777, projects: [f_ROOT], build: { root: f_REPOSITORY, commit: null, dirty: null } }));
  await f_fakeBoard(t, 51966, () => ({ ok: true, port: 51966, projects: [f_ROOT], build: { root: '/mock/env-port-build', commit: null, dirty: null } }));
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：ATB_PORT 端口先被探测，拒绝并点名 51966 与服务构建根
  assert.notEqual(merge.code, 0, `ATB_PORT 指向的异构服务承载本项目时应拒绝（实际退出码 ${merge.code}）：${f_tail(f_outputOf(merge))}`);
  const text = f_outputOf(merge);
  assert.ok(text.includes('51966'), `拒绝文案应点名 ATB_PORT 端口 51966（先探 ATB_PORT 才会命中它）：${f_tail(text)}`);
  assert.ok(text.includes('/mock/env-port-build'), `拒绝文案应点名 ATB_PORT 端口服务的构建根：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  // 预期 2：不产生合回
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
});

/**
 * 场景：SC-04 ATB_PORT 取值不合法时被忽略（不报错），探测顺序与未设置完全一致（beta 缺省端口
 *       先于 default 缺省端口）。
 * 实现前红灯：探测顺序仍先 default——8888 上的同源服务先命中即放行，合回照常成功（退出码 0）。
 * 输入：【文件】普通受管项目，1 条待合回条目（并发缺省）；【环境】逐个以不同执行侧环境（各自
 *       独立的 mock agent 宿主环境——适配器创建后 env 固定，每个不合法取值一个独立执行者）携带
 *       不合法的 ATB_PORT 取值（'abc' 非数字、'70000' 超出端口上界）执行 loop mergeback；
 *       【服务】beta 缺省端口 7777 挂承载本项目且构建根不同的服务，default 缺省端口 8888 挂承载
 *       本项目且构建根同源的服务。
 * 预期 1：每个不合法取值下 mergeback 都非 0 退出，拒绝文案点名 beta 端口 7777 与该端口服务的
 *         构建根（ATB_PORT 被忽略、顺序与未设一致），不因取值不合法报错；
 * 预期 2：不产生合回（dev HEAD 不变）。
 * 单号：REQ-20261222-005（SPEC-03）。
 */
test('SC-04 不合法 ATB_PORT 被忽略且探测顺序不变', async function testInvalidEnvPortIgnored(t) {
  const world = f_world(t);
  const { git, f_ROOT } = world;
  const { claim } = await f_reportCycle(world.agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（上报只登记待合回）');
  // 输入：beta 端口 7777 异构服务、default 端口 8888 同源服务，都登记本项目
  await f_fakeBoard(t, 8888, () => ({ ok: true, port: 8888, projects: [f_ROOT], build: { root: f_REPOSITORY, commit: null, dirty: null } }));
  await f_fakeBoard(t, 7777, () => ({ ok: true, port: 7777, projects: [f_ROOT], build: { root: '/mock/other-atb-build', commit: null, dirty: null } }));
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  for (const invalid of ['abc', '70000']) {
    // 输入：每个不合法取值一个独立执行侧环境（拒绝不合回，待合回运行保持 pending 供下一个取值复用）
    const agent = i_createMockAgent({ projectRoot: f_ROOT, env: { ATB_PORT: invalid } });
    const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
    // 预期 1：不合法取值被忽略，仍按 beta 先探拒绝，不因取值报错
    assert.notEqual(merge.code, 0, `ATB_PORT=${invalid} 应被忽略并仍按 beta 先探拒绝异构服务（实际退出码 ${merge.code}）：${f_tail(f_outputOf(merge))}`);
    const text = f_outputOf(merge);
    assert.ok(text.includes('7777'), `ATB_PORT=${invalid} 时拒绝文案应点名 beta 端口 7777（顺序与未设一致）：${f_tail(text)}`);
    assert.ok(text.includes('/mock/other-atb-build'), `ATB_PORT=${invalid} 时拒绝文案应点名 beta 端口服务的构建根：${f_tail(text)}`);
    // 预期 2：不产生合回
    assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, `ATB_PORT=${invalid} 拒绝后 dev HEAD 应保持不变（无合回提交）`);
  }
});
