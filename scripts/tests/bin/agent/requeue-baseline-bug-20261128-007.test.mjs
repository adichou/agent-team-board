// BUG-20261128-007：条目退回已计划后重新认领，用例对照基准不随 dev 更新。命令经真实 atb 入口，
// 工作区、测试源文件和 Git 走 lite 环境；「别的条目收口合入 dev」用真实 Git 命令在内存仓库的 dev 上提交。
// 合回前/后验证以 spawnSync('node', ['--test', …]) 同步运行已登记用例，沿用项目既有装配
//（t_defineUserCommand 遮蔽 node 同步面，见 report-confirmed-cases-req-20261125-001）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_ROOT = '/mock/requeue-baseline';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261120-001';
const f_ITEM = `agent-team-board/data/requirements/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_OTHER = 'scripts/tests/bin/agent/returns.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
// dev 上别的条目合入后的版本：库存、退货两个已确认用例的正文都被调整
const f_STOCK_DEV = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 4); });\nconst stock = 4;\n";
const f_RETURNS_DEV = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 2, 4); });\n";
// 本单在开发轮次里自己改了已确认用例（与 dev 版本、第一次认领版本都不同）
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记样本用例，确保其他登记检查不会干扰本次断言。
function f_ref(file, method) {
  return '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```\n';
}

// 私有：用户级 node 命令替身——--test 形态按 --test-name-pattern 提取目标文件内的具名用例并回 TAP ok 行
//（不执行断言），其余同步面保持系统 node 原行为；异步面整体转发系统 node。
function f_installSyncNodeStub() {
  mgr.t_defineUserCommand('node', {
    i_run(argv, ctx, proc) {
      const nested = child.spawn('/mock-cmd/usr/local/bin/node', argv, {
        cwd: ctx.cwd(),
        env: { ...(ctx.options?.env ?? ctx.env) },
      });
      if (proc.stdin && nested.stdin) proc.stdin.pipe(nested.stdin);
      nested.stdout?.on('data', (chunk) => { proc.stdout.write(chunk); });
      nested.stderr?.on('data', (chunk) => { proc.stderr.write(chunk); });
      nested.once('error', (error) => { proc.stderr.write(`${error.message}\n`); });
      proc.once('exit', () => { nested.kill(); });
      ctx.onDispose?.(() => { nested.kill('SIGKILL'); });
      ctx.onSignal?.((signal) => { nested.kill(signal); return true; });
      nested.once('close', (code, signal) => {
        if (proc.stdin && nested.stdin) proc.stdin.unpipe(nested.stdin);
        proc.emit('exit', code ?? (signal ? null : 1), signal);
        proc.emit('close', code ?? (signal ? null : 1), signal);
      });
    },
    i_runSync(argv) {
      if (argv.includes('--test')) {
        let pattern = null;
        const files = [];
        for (let i = 0; i < argv.length; i++) {
          if (argv[i] === '--test-name-pattern') pattern = argv[++i] ?? null;
          else if (argv[i].startsWith('--test-name-pattern=')) pattern = argv[i].slice('--test-name-pattern='.length);
          else if (argv[i] !== '--' && !argv[i].startsWith('-')) files.push(argv[i]);
        }
        if (!files.length) return { status: 1, stdout: '', stderr: 'lite node 替身：--test 需要显式指定测试文件\n' };
        const titles = [];
        for (const file of files) {
          let source;
          try { source = fs.readFileSync(file, 'utf8'); } catch {
            return { status: 1, stdout: '', stderr: `Cannot find module '${file}'\n` };
          }
          for (const m of source.matchAll(/\b(?:test|it)(?:\.(?:skip|todo|only|concurrent))?\(\s*(['"])(.*?)\1/g)) titles.push(m[2]);
        }
        let regex = null;
        if (pattern) {
          try { regex = new RegExp(pattern); } catch {
            return { status: 1, stdout: '', stderr: `lite node 替身：--test-name-pattern 无效：${pattern}\n` };
          }
        }
        const rows = titles
          .filter((title) => !regex || regex.test(title))
          .map((title, index) => `ok ${index + 1} - ${title}`);
        return { status: 0, stdout: rows.length ? `TAP version 13\n${rows.join('\n')}\n` : '', stderr: '' };
      }
      if (argv.includes('-v') || argv.includes('--version')) return { status: 0, stdout: `${process.version}\n`, stderr: '' };
      return { status: 1, stdout: '', stderr: 'lite-cmd-node：node 入口的同步执行未实现（import 是异步的），请改用 spawn\n' };
    },
  });
}

// 私有：创建 Git 看板和两份认领时已有的样本测试。样本用例只作为上报检查的输入。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  i_seedLedgerItem(f_ROOT, { id: f_ID, title: '库存验收' });
  fs.mkdirSync(`${f_BOARD}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-requeue', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 库存验收\n\n## 背景\n\n开发用库存与退货用例验收仓库业务。\n\n## 痛点\n\n库存断言需要按当前验收条件核对数据。\n\n## 规格\n\n库存数量等于测试样本的预期数量。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, f_ref(f_TEST, 'testStock') + f_ref(f_OTHER, 'testReturns'));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  fs.writeFileSync(`${f_ROOT}/${f_OTHER}`, f_RETURNS);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）写入新版本并用真实 Git 命令提交。
function f_mergeOtherItemToDev(git, file, text) {
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  const added = git.i_run(['add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', `test: 别的条目调整用例 BUG-20261126-001`]);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：给开发运行提交报告。
function f_report(agent) {
  return agent.run(['report', f_ID, '--summary', '核对库存后上报', '--by', 'worker']);
}

// 私有：dev 当前版本里的文件原文。
function f_devText(git, file) {
  return git.i_run(['show', `dev:${file}`]).stdout;
}

/**
 * 场景：SC-01 退回已计划后，dev 上别的条目改过的测试文件不再被当成本单改动。
 * 输入：【命令】认领、退回已计划；【Git】别的条目把库存文件合入 dev；【命令】重新认领并上报。
 * 预期：工作区库存文件与 dev 版本一致，上报成功不被拦，dev 保留别的条目合入的版本。
 * 单号：BUG-20261128-007。
 */
test('SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动', async function testRequeueIgnoresDevBroughtTestChange(t) {
  const { agent, git } = f_world(t);
  // 输入：第一轮认领后人工退回已计划；期间别的条目把库存文件的调整合入 dev。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const firstWorktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${firstWorktree}/${f_TEST}`, 'utf8'), f_STOCK, '第一次认领时库存文件应是原版本');
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_mergeOtherItemToDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(worktree, firstWorktree, '重新认领应复用原工作区');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '重新认领应把 dev 最新提交同步进工作区（输入前置）');
  assert.equal(JSON.parse(fs.readFileSync(f_STATUS, "utf8")).status, "in-progress", "重新认领后应处于开发中");
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：工作区与 dev 一致的文件不触发「已确认用例被修改」，上报成功。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `dev 带入的用例文件改动不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|核对库存/, '上报反馈不应把 dev 带入的库存文件列为本单改动的用例');

  // 预期 2：上报后 dev 保留别的条目合入的版本，本单没有改写该文件。
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, '收口后 dev 的库存文件应保持别的条目合入的版本');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.notEqual(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '上报成功应更新条目状态记录');
});

/**
 * 场景：SC-02 dev 带入改动与本单自己改已确认用例同时存在时，只拦本单的改动。
 * 输入：【命令】认领、把库存断言改成 5、退回已计划；【Git】别的条目调整退货文件用例并合入 dev；【命令】重新认领并上报。
 * 预期：上报被拦且只点名库存用例，不点名退货文件；恢复库存用例后上报成功，dev 保留两份正确版本。
 * 单号：BUG-20261128-007。
 */
test('SC-02 dev 带入的改动与本单改动并存时只拦本单改动', async function testRequeueBlocksOnlyOwnChange(t) {
  const { agent, git } = f_world(t);
  // 输入：被退回轮次里本单自己改了库存用例；期间别的条目调整退货文件用例并合入 dev。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_mergeOtherItemToDev(git, f_OTHER, f_RETURNS_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  assert.equal(await f_path(agent), worktree, '重新认领应复用原工作区');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_OWN, '被退回轮次的本单改动应仍留在工作区（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_OTHER}`, 'utf8'), f_RETURNS_DEV, '重新认领应把 dev 上退货文件的新版本同步进工作区（输入前置）');
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单自己改的已确认用例仍被拦下，提示只点名库存用例。
  assert.notEqual(blocked.code, 0, '被退回轮次里本单自己修改的库存用例仍应拦下上报');
  assert.match(feedback, /用例保护检查未通过/, '拦截反馈应说明用例保护检查未通过');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), '拦截反馈应点名库存文件与库存用例');
  assert.equal(feedback.includes(f_OTHER) || feedback.includes('核对退货') || feedback.includes('核对换货'), false, `dev 带入的退货文件改动不得被列为本单改动的用例：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(git.i_log().length, 1, '被拦下时 dev 只应有别的条目的那一次提交');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_OWN, '检查不得擅自改写库存文件');

  // 预期 2：恢复第一次认领的库存用例后可上报，dev 两份文件各保持应有版本。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复库存用例后应能正常上报：${retry.err}`);
  assert.equal(f_devText(git, f_TEST), f_STOCK, '收口后 dev 的库存文件应是第一次认领的版本');
  assert.equal(f_devText(git, f_OTHER), f_RETURNS_DEV, '收口后 dev 的退货文件应保持别的条目合入的版本');
});

/**
 * 场景：SC-03 重新认领后，dev 带入的版本成为新的受保护版本。
 * 输入：【命令】认领、退回已计划；【Git】别的条目把库存文件合入 dev；【命令】重新认领，再把库存断言改成 5 并上报。
 * 预期：上报被拦且点名库存用例；恢复到 dev 版本后上报成功，dev 保留 dev 版本。
 * 单号：BUG-20261128-007。
 */
test('SC-03 重新认领后以 dev 版本作为受保护的对照版本', async function testRequeueProtectsDevVersion(t) {
  const { agent, git } = f_world(t);
  // 输入：重新认领后，本单在 dev 版本基础上又改了库存断言。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_mergeOtherItemToDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '重新认领后工作区库存文件应是 dev 版本（输入前置）');
  const baselineBefore = fs.readFileSync(f_BASELINE, 'utf8');
  assert.equal(typeof JSON.parse(baselineBefore).files[f_TEST].object, 'string', '重新认领后应留有库存文件的对照版本（输入前置）');
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const blocked = await f_report(agent);

  // 预期 1：在 dev 版本上改动已确认用例仍被拦下。
  assert.notEqual(blocked.code, 0, '在 dev 版本上修改库存用例应被拦下');
  assert.ok((blocked.out + blocked.err).includes(f_TEST) && (blocked.out + blocked.err).includes('核对库存'), '拦截反馈应点名库存文件与库存用例');

  // 预期 2：恢复到 dev 版本（而不是第一次认领版本）即可上报，dev 不被回退。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_DEV);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复到 dev 版本后应能正常上报：${retry.err}`);
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, '收口后 dev 的库存文件应保持 dev 版本，不回退到第一次认领版本');
});
