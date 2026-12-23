// 覆盖面：调度执行链路的构建一致性校验（BUG-20261218-013）——项目根是另一份 ATB 构建（本体项目）
// 时，loop mergeback / run autocommit / 串行上报即合回的回执 / loop fulltest --rerun 四个调度执行
// 入口必须拒绝执行并点名两侧构建根（SC-01 ~ SC-03、SC-07）；受管项目由缺省端口上的异构看板服务
// 承载时同样拒绝并点名服务端口（SC-04）；调度提示词的合回 / 全量测试指令不再用裸 atb 入口（SC-06）。
// 放行边界（EXPECT-05）随两条护栏守护：非本体项目且无服务时行为与现状完全一致（护栏 G1）、
// 服务构建根与执行构建同源时放行（护栏 G2）——护栏按「护栏用例不登记」口径不列入条目登记。
// 实现前红灯：四个执行入口与提示词均无任何构建校验 / 同源形态——SC-01 ~ SC-04、SC-07 红在
// 「预期拒绝却照常执行」（退出码 0、合回发生、测试进程发起），SC-06 红在裸 atb 指令仍在。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 留痕；环境边界走
// litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），npm 边界装配可配置
// 的 lint / test 结果，命令账本（次数 / argv / 工作目录）作外部命令观测面；健康探测经 lite-http
// 内存世界（全文件 t_mock），假看板服务经 lite-server 挂在缺省端口——不触真实 8888 / 7777，
// 不 Mock 业务函数、不预置业务结果。构建身份的「异构」用真实仓库根（黑名单排除、走真实盘）与
// 内存卷里的样例项目根天然形成两份不同构建，无需复制任何源码。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_TAP_PASS = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：装配 npm 命令边界——npm run lint 与 npm test 的退出码与输出可配置（用例中途改 state，
// 如 SC-02 修复 lint 后重试合回），每次调用都记进共享账本 calls（argv、cwd）供外部命令边界断言。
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

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// atbRoot = true 时项目根按「另一份 ATB 构建」装配：package.json name = agent-team-board 且
// scripts/atb.mjs 与 scripts/lib、skills/ 在位（本体项目识别标记，EXPECTED-02 的触发前提）——
// 它是内存卷里的样例构建，与执行 CLI 的真实仓库根（黑名单排除走真实盘）构成两份不同构建。
// devConcurrency 传 1 写入派发设置（串行上报即合回）；不传为并发缺省（上报只登记待合回）。
// lite-http / lite-server 全文件 t_mock：健康探测只落内存世界，不触真实 8888 / 7777。
function f_world(t, { items = 1, devConcurrency = null, npm = null, atbRoot = false } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-build-consistency-')));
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
  if (atbRoot) {
    // 本体项目标记：清单名 + scripts/atb.mjs + scripts/lib + skills/（技能刷新的来源目录）
    fs.mkdirSync(`${f_ROOT}/scripts/lib`, { recursive: true });
    fs.writeFileSync(`${f_ROOT}/scripts/lib/marker.js`, '// 样例构建标记文件：仅证明 scripts/lib 在位\n');
    fs.mkdirSync(`${f_ROOT}/skills`, { recursive: true });
    fs.writeFileSync(`${f_ROOT}/skills/README.md`, '# 样例技能目录\n');
  }
  // 被测项目用最小清单 + test / lint 脚本：npm 边界由命令账本观测；lint 脚本在位使合回前验证
  // 真实执行 npm run lint（与 dev-loop-fulltest-autocommit 夹具同口径），不把 litenvi 专属门槛混进来。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: atbRoot ? 'agent-team-board' : 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test', lint: 'node -e "0"' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261218-90${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `构建一致性条目 ${i}`, createdAt: `2026-12-18T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 构建一致性条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts', 'skills', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261218-013']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls, npmState };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、
// receipt。返回 { claim, receipt, worktreePath }：receipt 为解析后的回执 JSON（失败时 null），
// worktreePath 为认领时创建的工作区路径（断言「拒绝后工作区保留」用）。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null, worktreePath: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null, worktreePath: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim, receipt: null, worktreePath: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const worktreePath = worktree && worktree.path ? worktree.path : null;
  fs.mkdirSync(path.join(worktreePath, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktreePath, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null, worktreePath };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt, worktreePath };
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

// 私有：在缺省端口挂一个假看板服务（内存世界虚拟服务，不绑真实 socket——开发机 8888 可能被
// 真实看板占用，真实绑定会撞口并外溢），/api/health 返回 getHealth() 的 JSON 快照，其余路径 404。
// 虚拟服务经 lite-http 内存传输按 (127.0.0.1, port) 精确匹配可达，测试结束时真实关停。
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

// 私有：npm test 的调用账本（外部命令边界观测面）。
function f_testCalls(calls) {
  return calls.filter((call) => call.argv[0] === 'test');
}

/**
 * 场景：SC-01 项目根是另一份 ATB 构建（本体项目）时，loop mergeback 拒绝执行。
 * 实现前红灯：合回与全量测试照常执行（退出码 0、工作区被合回、npm test 发起）。
 * 输入：【文件】本体项目标记的样例世界（清单名 agent-team-board + scripts/atb.mjs），1 条经完整
 *       上报成为待合回的条目（并发缺省，上报只登记待合回）；npm test 装配为退出码 0；
 *       【命令】loop mergeback（执行 CLI 来自真实仓库构建，与项目根两份不同构建）。
 * 预期：mergeback 非 0 退出，报错点名项目构建根（项目根路径）与执行构建根（真实仓库根）；
 * 预期 2：不产生任何合回（合回清单保持待处理、dev HEAD 不变）且不发起 npm test（命令账本 0 次）。
 * 单号：BUG-20261218-013（EXPECT-02）。
 */
test('SC-01 本体项目上异构构建执行 mergeback 被拒绝', async function testMergebackRefusedForForeignBuildOnAtbRepo(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { devConcurrency: 2, npm: { testStatus: 0 }, atbRoot: true });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（上报只登记待合回）');
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：合回子代理用异构构建执行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：拒绝并点名两侧构建根
  assert.notEqual(merge.code, 0, `异构构建执行合回应被拒绝（实际退出码 ${merge.code}）：${f_tail(f_outputOf(merge))}`);
  const text = f_outputOf(merge);
  assert.ok(text.includes(f_ROOT), `拒绝文案应点名项目构建根（${f_ROOT}）：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  assert.match(text, /构建/, `拒绝文案应说明构建不一致：${f_tail(text)}`);
  // 预期 2：不产生合回、不发起全量测试（Git 与命令账本独立观测）
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
  assert.equal(f_testCalls(calls).length, 0, `拒绝后不应发起 npm test（实际账本：${JSON.stringify(f_testCalls(calls))}）`);
  const check = await agent.json(['loop', 'check', '--json']);
  assert.equal(check.nextAction, 'mergeback', `合回清单应保持待处理（nextAction 实际 ${check.nextAction}）：${JSON.stringify(check.counts)}`);
  assert.equal(claim.runId ? (check.mergeQueue || []).some((e) => e.runId === claim.runId && e.state === 'pending') : false, true, `待合回运行应保持 pending：${JSON.stringify(check.mergeQueue)}`);
});

/**
 * 场景：SC-02 本体项目上异构构建执行 run autocommit 重试合回被拒绝。
 * 实现前红灯：lint 修复后重试合回照常成功（退出码 0、工作区被合回删除、dev HEAD 前进）。
 * 输入：【文件】本体项目标记的串行世界（并发度 1），lint 装配为失败使首轮回执的合回失败、
 *       工作区保留；【命令】lint 改为通过后 run autocommit <RUN-ID>。
 * 预期：重试非 0 退出，报错点名两侧构建根并说明构建不一致（lint 不再被调用）；
 * 预期 2：合回不发生（dev HEAD 不变、工作区保留），运行保持可重试。
 * 单号：BUG-20261218-013（EXPECT-02）。
 */
test('SC-02 本体项目上异构构建执行 autocommit 重试被拒绝', async function testRunAutocommitRefusedForForeignBuildOnAtbRepo(t) {
  const { agent, git, f_ROOT, calls, npmState } = f_world(t, { devConcurrency: 1, npm: { lintStatus: 1, testStatus: 0 }, atbRoot: true });
  const { claim, worktreePath } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（lint 失败使首回合回失败、回执仍通过）');
  assert.ok(worktreePath && fs.existsSync(worktreePath), `装配：合回失败后工作区应保留（实际 ${worktreePath}）`);
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：lint 修复后，用异构构建重试合回
  npmState.lintStatus = 0;
  const retry = await agent.run(['run', 'autocommit', claim.runId, '--json']);
  // 预期 1：拒绝并点名两侧构建根（校验先于合回前验证，lint 不被调用）
  assert.notEqual(retry.code, 0, `异构构建重试合回应被拒绝（实际退出码 ${retry.code}）：${f_tail(f_outputOf(retry))}`);
  const text = f_outputOf(retry);
  assert.ok(text.includes(f_ROOT), `拒绝文案应点名项目构建根（${f_ROOT}）：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  assert.match(text, /构建/, `拒绝文案应说明构建不一致：${f_tail(text)}`);
  assert.equal(calls.filter((call) => call.argv[0] === 'run' && call.argv[1] === 'lint').length, 1, `拒绝应发生在合回前验证之前（lint 仅首回合回调用过 1 次，实际 ${JSON.stringify(calls)}）`);
  // 预期 2：合回不发生、运行保持可重试
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
  assert.ok(fs.existsSync(worktreePath), '拒绝后工作区应保留（不被合回删除）');
});

/**
 * 场景：SC-03 本体项目上异构构建的串行上报即合回：回执在合回前被拒绝。
 * 实现前红灯：回执照常通过且合回成功（退出码 0、dev HEAD 前进、工作区被删除）。
 * 输入：【文件】本体项目标记的串行世界（并发度 1），lint / npm test 均装配为通过；
 *       【命令】report → run receipt --result reported。
 * 预期：回执非 0 退出，报错点名两侧构建根并说明构建不一致；
 * 预期 2：合回不发生（dev HEAD 不变、工作区保留），用正确构建重试同一回执是修正路径
 *         （本用例只断言拒绝与不发生，重试成功属实现后的行为，不在红灯阶段断言）。
 * 单号：BUG-20261218-013（EXPECT-02）。
 */
test('SC-03 本体项目上异构构建的串行合回回执被拒绝', async function testSerialReceiptMergeRefusedForForeignBuildOnAtbRepo(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { devConcurrency: 1, npm: { lintStatus: 0, testStatus: 0 }, atbRoot: true });
  const claimed = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(claimed.code, 0, `装配：领取应成功：${f_tail(f_outputOf(claimed))}`);
  const claim = JSON.parse(claimed.out.trim());
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
  assert.equal(claimedNow.code, 0, `装配：认领应成功：${f_tail(f_outputOf(claimedNow))}`);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const worktreePath = worktree && worktree.path ? worktree.path : null;
  assert.ok(worktreePath, '装配：认领应创建工作区');
  fs.mkdirSync(path.join(worktreePath, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktreePath, 'src', 'feat-serial.js'), 'export const feat = \'serial\';\n');
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(reportRun.code, 0, `装配：上报应成功：${f_tail(f_outputOf(reportRun))}`);
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：串行模式的回执（合回内联在回执里执行）
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  // 预期 1：回执在合回前被拒绝并点名两侧构建根
  assert.notEqual(receiptRun.code, 0, `异构构建的合回回执应被拒绝（实际退出码 ${receiptRun.code}）：${f_tail(f_outputOf(receiptRun))}`);
  const text = f_outputOf(receiptRun);
  assert.ok(text.includes(f_ROOT), `拒绝文案应点名项目构建根（${f_ROOT}）：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  assert.match(text, /构建/, `拒绝文案应说明构建不一致：${f_tail(text)}`);
  // 预期 2：合回不发生（Git 独立观测 + 工作区保留 + 不发起测试进程）
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
  assert.ok(fs.existsSync(worktreePath), '拒绝后工作区应保留（不被合回删除）');
  assert.equal(f_testCalls(calls).length, 0, `拒绝后不应发起 npm test（实际账本：${JSON.stringify(f_testCalls(calls))}）`);
});

/**
 * 场景：SC-04 受管项目由缺省端口上的异构看板服务承载时，loop mergeback 拒绝执行。
 * 实现前红灯：合回照常执行（退出码 0）。
 * 输入：【文件】普通受管项目（清单名 demo，非本体项目），1 条待合回条目（并发缺省）；
 *       【服务】8888 端口假看板：/api/health 的 projects 含本项目、build.root 为另一份构建
 *       （/mock/other-atb-build）；【命令】loop mergeback。
 * 预期：mergeback 非 0 退出，报错点名服务端口（8888）、服务构建根与执行构建根；
 * 预期 2：不产生合回、不发起 npm test。
 * 单号：BUG-20261218-013（EXPECT-03）。
 */
test('SC-04 受管项目由异构服务承载时 mergeback 被拒绝', async function testMergebackRefusedWhenBoardServiceIsAnotherBuild(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { devConcurrency: 2, npm: { testStatus: 0 } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功（上报只登记待合回）');
  // 输入：8888 端口上的异构看板服务（projects 含本项目、构建根不同）
  await f_fakeBoard(t, 8888, () => ({ ok: true, port: 8888, projects: [f_ROOT], build: { root: '/mock/other-atb-build', commit: null, dirty: null } }));
  const headBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：拒绝并点名服务端口与两侧构建根
  assert.notEqual(merge.code, 0, `异构服务承载时合回应被拒绝（实际退出码 ${merge.code}）：${f_tail(f_outputOf(merge))}`);
  const text = f_outputOf(merge);
  assert.ok(text.includes('8888'), `拒绝文案应点名服务端口 8888：${f_tail(text)}`);
  assert.ok(text.includes('/mock/other-atb-build'), `拒绝文案应点名服务构建根：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  assert.match(text, /构建/, `拒绝文案应说明构建不一致：${f_tail(text)}`);
  // 预期 2：不产生合回、不发起全量测试
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '拒绝后 dev HEAD 应保持不变（无合回提交）');
  assert.equal(f_testCalls(calls).length, 0, `拒绝后不应发起 npm test（实际账本：${JSON.stringify(f_testCalls(calls))}）`);
});

/**
 * 场景：SC-06 调度提示词的合回 / 全量测试指令与调度核对入口同源（node 绝对入口），无裸 atb。
 * 实现前红灯：并发模式提示词仍用「在项目根执行 atb loop mergeback」「atb loop fulltest …」裸入口。
 * 输入：【文件】普通受管项目（并发缺省 > 1），2 条已计划条目；【命令】loop prompt。
 * 预期：提示词含 node 形态的合回入口（node <生成方构建 scripts/atb.mjs> loop mergeback）；
 * 预期 2：提示词不再出现裸 atb 调度指令（atb loop mergeback / atb loop fulltest 字样消失）。
 * 单号：BUG-20261218-013（EXPECT-04）。
 */
test('SC-06 调度提示词合回与全量测试指令用同源 node 入口', async function testLoopPromptCommandsUseInvokerBuildEntry(t) {
  const { agent } = f_world(t, { items: 2, devConcurrency: 2 });
  // 输入：读取开发调度提示词
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `loop prompt 应成功：${f_tail(f_outputOf(prompt))}`);
  const text = prompt.out;
  const atbEntry = path.join(f_REPOSITORY, 'scripts', 'atb.mjs');
  // 预期 1：合回指令为 node 绝对入口（与调度核对入口同形态）
  assert.ok(text.includes(`node ${atbEntry} loop mergeback`), `提示词应含 node 形态合回入口（${atbEntry}）：${f_tail(text)}`);
  // 预期 2：裸 atb 调度指令消失
  assert.ok(!text.includes('atb loop mergeback'), `提示词不应再有裸 atb loop mergeback 入口：${f_tail(text)}`);
  assert.ok(!text.includes('atb loop fulltest'), `提示词不应再有裸 atb loop fulltest 入口：${f_tail(text)}`);
});

/**
 * 场景：SC-07 本体项目上异构构建执行 loop fulltest --rerun 复测被拒绝。
 * 实现前红灯：空闲首轮补测照常放行并发起 npm test（退出码 0、命令账本 1 次）。
 * 输入：【文件】本体项目标记的世界（无在途运行、无既有全量留痕），npm test 装配为通过；
 *       【命令】loop fulltest --rerun。
 * 预期：非 0 退出，报错点名两侧构建根并说明构建不一致；
 * 预期 2：不发起测试进程（命令账本 0 次），loop 不进入待全量测试相位。
 * 单号：BUG-20261218-013（EXPECT-02）。
 */
test('SC-07 本体项目上异构构建执行 fulltest 复测被拒绝', async function testFulltestRerunRefusedForForeignBuildOnAtbRepo(t) {
  const { agent, f_ROOT, calls } = f_world(t, { devConcurrency: 1, npm: { testStatus: 0 }, atbRoot: true });
  // 输入：异构构建直接发起复测（首轮补测路径，无既有留痕）
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 1：拒绝并点名两侧构建根
  assert.notEqual(rerun.code, 0, `异构构建复测应被拒绝（实际退出码 ${rerun.code}）：${f_tail(f_outputOf(rerun))}`);
  const text = f_outputOf(rerun);
  assert.ok(text.includes(f_ROOT), `拒绝文案应点名项目构建根（${f_ROOT}）：${f_tail(text)}`);
  assert.ok(text.includes(f_REPOSITORY), `拒绝文案应点名执行构建根（${f_REPOSITORY}）：${f_tail(text)}`);
  assert.match(text, /构建/, `拒绝文案应说明构建不一致：${f_tail(text)}`);
  // 预期 2：不发起测试进程、相位不推进
  assert.equal(f_testCalls(calls).length, 0, `拒绝后不应发起 npm test（实际账本：${JSON.stringify(f_testCalls(calls))}）`);
  const check = await agent.json(['loop', 'check', '--json']);
  assert.notEqual(check.nextAction, 'fulltest', `拒绝后 loop 不应进入待全量测试动作（实际 ${check.nextAction}）：${JSON.stringify(check.counts)}`);
});

/**
 * 场景：护栏 G1 非 ATB 本体项目且无看板服务时，mergeback 行为与现状完全一致（放行边界）。
 * 输入：【文件】普通受管项目（清单名 demo），1 条待合回条目（并发缺省），npm test 通过；
 *       【命令】loop mergeback。【预期】退出码 0、合回发生、npm test 恰发起一次并留痕通过——
 *       校验不得对普通项目增加任何阻碍。护栏用例不登记、不计入条目用例。
 * 单号：BUG-20261218-013。
 * 预期：护栏G1 普通项目无服务时 mergeback 行为不变（下列各项逐条成立）。
 */
test('护栏G1 普通项目无服务时 mergeback 行为不变', async function testMergebackUnchangedForPlainProjectWithoutService(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { devConcurrency: 2, npm: { testStatus: 0 } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `普通项目无服务时合回应照常放行：${f_tail(f_outputOf(merge))}`);
  assert.equal(f_testCalls(calls).length, 1, `合回后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  assert.equal(f_testCalls(calls)[0].cwd, f_ROOT, `npm test 应在项目根发起（实际 ${f_testCalls(calls)[0].cwd}）`);
  const check = await agent.json(['loop', 'check', '--json']);
  assert.equal(check.fulltest.status, 'passed', `全量测试应留痕通过：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.commit, git.i_run(['rev-parse', 'HEAD']).stdout.trim(), '被测提交应为合回后的 dev HEAD');
});

/**
 * 场景：护栏 G2 受管项目由「同源构建」的看板服务承载时放行（服务 build.root 与执行构建根一致）。
 * 输入：【文件】普通受管项目，1 条待合回条目（并发缺省），npm test 通过；【服务】8888 假看板
 *       projects 含本项目且 build.root 等于执行构建根（真实仓库根）；【命令】loop mergeback。
 * 【预期】退出码 0、合回照常发生——同源不得被误拒。护栏用例不登记、不计入条目用例。
 * 单号：BUG-20261218-013。
 * 预期：护栏G2 服务构建与执行构建同源时放行（下列各项逐条成立）。
 */
test('护栏G2 服务构建与执行构建同源时放行', async function testMergebackProceedsWhenBoardServiceMatchesBuild(t) {
  const { agent, calls, f_ROOT } = f_world(t, { devConcurrency: 2, npm: { testStatus: 0 } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  await f_fakeBoard(t, 8888, () => ({ ok: true, port: 8888, projects: [f_ROOT], build: { root: f_REPOSITORY, commit: null, dirty: null } }));
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `同源服务承载时合回应放行：${f_tail(f_outputOf(merge))}`);
  assert.equal(f_testCalls(calls).length, 1, `合回后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
});
