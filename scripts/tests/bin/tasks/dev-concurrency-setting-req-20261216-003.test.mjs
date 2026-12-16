// REQ-20261216-003 AI 开发并发度生效（SC-09 / SC-10）：任务设置 concurrency.develop 配置化后，
// 开发 loop 的领取门闸、核对提示、调度提示词与合回口径按设置值生效。缺省与派发设置旧值的
// 回退护栏由既有 dev-loop-concurrency-req-20261212-001 等用例守护，不在此重复。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实领取 / 上报 / 回执 / 合回；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 边界装配 lint 成功（上报收口核验用）。
// 实现前红灯：开发并发度仍只读派发设置（任务设置不生效）——SC-09 红在提示仍按缺省 3，
// SC-10 红在「并发度=1 时第二个领取仍成功、上报仍延迟合回」。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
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
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配上报收口核验用的 npm run lint（成功）；其余 npm 参数按未装配失败。
function f_lintCommand() {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint\n' };
    },
  });
}

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目 + 任务设置并发度种子）并返回 Agent 与 Git 句柄。
// 条目状态、文档与任务设置属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { items = 2, concurrency = null } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-conc-setting-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  f_lintCommand();
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  if (concurrency) {
    fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ concurrency }));
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用不含 litenvi-node 的最小清单：本单验证并发口径接线，不把用例登记等 litenvi 专属门槛混进来。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261216-90${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `并发设置条目 ${i}`, createdAt: `2026-12-16T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 并发设置条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261216-003']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部（CLI 用法输出含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：把一条已预留的运行走完上报周期——认领、在工作区写实现文件、report、receipt reported。
async function f_reportClaimed(agent, owner, runId, itemId) {
  const claimedNow = await agent.run(['claim', itemId, '--by', owner, '--run', runId]);
  if (claimedNow.code !== 0) return { receipt: null, claimErr: claimedNow.err || claimedNow.out };
  const worktree = (await agent.json(['show', itemId])).worktree;
  // 在工作区写一个实现文件（与既有收口用例同口径）；test-report.md 由 atb report 生成，夹具不手写。
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', runId]);
  if (reportRun.code !== 0) return { receipt: null, reportErr: reportRun.err || reportRun.out };
  const receiptRun = await agent.run(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { receipt: receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null };
}

/** 场景：AI 开发并发度设为 10 时门闸与提示按 10（SC-09）——在途核对与调度提示词都按设置值。
 * 实现前红灯：开发并发度仍只读派发设置（本例未种旧值，取缺省 3），提示按 3。
 * 输入：4 条已计划条目；种子任务设置 concurrency: { refine: 3, develop: 10 }。
 * 操作：w1、w2 依次 loop next --json 预留并认领（保持在途运行态）→ loop check --json 核对 → loop prompt 读提示词。
 * 预期 1：w1 / w2 均领取成功且条目不同。
 * 预期 2：check 提示含「在途 2/并发度 10」。
 * 预期 3：提示词含「同一项目至多 10 个开发子代理同时在途」。
 * 单号：REQ-20261216-003（SPEC-05）
 */
test('SC-09 开发并发度为十时核对与提示词按十', async function testDevConcurrencyTenShowsInCheckAndPrompt(t) {
  // 输入：并发度 10 的世界 + 两个保持在途的领取（预留后认领，运行进入在途运行态）
  const { agent } = f_world(t, { items: 4, concurrency: { refine: 3, develop: 10 } });
  const w1 = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const w2 = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  const claimOf = (r) => JSON.parse(r.out.trim());

  // 预期 1：两个领取成功且条目不同
  assert.ok(claimOf(w1).itemId, `w1 领取应成功：${f_tail(w1.out)}`);
  assert.ok(claimOf(w2).itemId, `w2 领取应成功（并发度 10 允许两个在途）：${f_tail(w2.out)}`);
  assert.notEqual(claimOf(w1).itemId, claimOf(w2).itemId, '两个领取应认领不同条目');
  const claimed1 = await agent.run(['claim', claimOf(w1).itemId, '--by', 'w1', '--run', claimOf(w1).runId]);
  const claimed2 = await agent.run(['claim', claimOf(w2).itemId, '--by', 'w2', '--run', claimOf(w2).runId]);
  assert.equal(claimed1.code, 0, `装配：w1 认领应成功：${f_tail(claimed1.err || claimed1.out)}`);
  assert.equal(claimed2.code, 0, `装配：w2 认领应成功：${f_tail(claimed2.err || claimed2.out)}`);

  // 预期 2：核对提示按并发度 10
  const check = await agent.json(['loop', 'check', '--json']);
  assert.match(String(check.notice || ''), /在途 2\/并发度 10/, `核对提示应含「在途 2/并发度 10」：${JSON.stringify(check.notice)}`);

  // 预期 3：调度提示词按并发度 10 生成
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `loop prompt 应成功：${f_tail(prompt.err || prompt.out)}`);
  assert.match(prompt.out, /同一项目至多 10 个开发子代理同时在途/, `提示词应按并发度 10 生成：${f_tail(prompt.out)}`);
});

/** 场景：AI 开发并发度设为 1 时回到串行口径（SC-10）——第二个领取被拒；在途上报即自动合回。
 * 实现前红灯：任务设置不生效，缺省并发 3 下第二个领取照常成功、上报延迟合回。
 * 输入：2 条已计划条目；种子任务设置 concurrency: { refine: 3, develop: 1 }。
 * 操作：w1 loop next 领取 → w2 loop next 再领取 → w1 完整上报周期 → 比对 dev HEAD 与待合回计数。
 * 预期 1：w1 领取成功。
 * 预期 2：w2 领取被拒（并发已满 / 实施互斥占用），无条目可领。
 * 预期 3：w1 上报回执后 dev HEAD 前进（上报即自动合回），待合回计数为 0。
 * 单号：REQ-20261216-003（SPEC-05 / SPEC-06）
 */
test('SC-10 开发并发度为一时串行领取且上报即合回', async function testDevConcurrencyOneSerialClaimAndAutoMerge(t) {
  // 输入：并发度 1 的世界 + 第一个领取保持在途
  const { agent, git } = f_world(t, { items: 2, concurrency: { refine: 3, develop: 1 } });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const w1 = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const claim1 = JSON.parse(w1.out.trim());
  assert.ok(claim1.itemId, `w1 领取应成功：${f_tail(w1.out)}`);

  // 预期 2：w2 领取被拒（实现后可能为报错退出或 busy 停止载荷，两态都算拒）
  const w2 = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  const w2Payload = w2.code === 0 && w2.out.trim().startsWith('{') ? JSON.parse(w2.out.trim()) : null;
  const rejected = w2.code !== 0 || !w2Payload.itemId;
  assert.ok(rejected, `并发度 1 时第二个领取应被拒：code=${w2.code} out=${f_tail(w2.out)}`);
  const rejectText = (w2Payload && w2Payload.notice) || `${w2.out}\n${w2.err}`;
  assert.match(String(rejectText), /并发已满|锁被占用|占用/, `拒绝说明应指明实施占用：${f_tail(rejectText)}`);

  // 输入：w1 完整上报周期
  const { receipt } = await f_reportClaimed(agent, 'w1', claim1.runId, claim1.itemId);
  assert.ok(receipt, `装配：w1 上报回执应成功：${f_tail(w1.out)}`);

  // 预期 3：上报即自动合回（dev HEAD 前进、无待合回）
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '并发度 1 时上报应即自动合回 dev');
  const check = await agent.json(['loop', 'check', '--json']);
  assert.equal(check.counts.pendingMerge, 0, `上报即合回后不应有待合回：${JSON.stringify(check.counts)}`);
});
