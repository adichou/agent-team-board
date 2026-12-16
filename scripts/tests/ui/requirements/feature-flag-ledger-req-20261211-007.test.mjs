// REQ-20261211-007 特性开关登记与移除（浏览器 + 真实 CLI 黑盒，lite 链：真实页面 + 生产前后端
// + 虚拟子进程；环境边界经 litenvi-node 内存卷 / socket 服务 / 命令替身）。覆盖 README 规格：
// SC-3（特性开关需求单收口合回 dev 后自动登记并入 Git）、SC-6（去掉开关需求单收口合回 dev 后
// 从登记文件移除对应记录）。全链从真实入口走：页面按钮 / 创建面板创建需求单 → 人工专属流转经
// 真实 CLI（atb status，人工终端口径，不经过开发钩子）→ 真实 CLI claim（建独立工作区）→
// 真实 CLI report 收口合回；npm 用户命令用替身（lint 与 test:coverage 成功），零真实 OS 进程。
// 登记断言的独立事实源：内存卷登记文件 + dev 分支 git 内容（environment.git），不只看页面回显。
// 行为未实现时给出的是断言红灯（ERR_ASSERTION），而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_item, i_openReqBoard, i_boardData, i_readItems } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_T0 = '2026-12-10T09:00:00.000Z';
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');
const f_FLAG_FILE = `${i_BOARD_ROOT}/data/requirements/feature-flags.json`;
const f_WORKSPACE_DIR = `${i_BOARD_ROOT}/runtime/workspaces`;

// 私有：等待一条事实成立（最多 15 秒；合回清理含收口验证与提交链路，窗口比页面断言更长），
// 返回是否成立。登记用例据此用 node:assert 断言，行为尚未实现时得到的是断言红灯
//（ERR_ASSERTION）而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待事实成立（最多 15 秒，结果交回用例断言）', timeout: 15_000 }).toBe(true).then(() => true, () => false);
}

// 私有：npm 用户命令替身——收口验证的 lint 与 test:coverage 即时成功（命令边界模拟，与
// cron-manual-dev-mergeback 装配同型）；ATB 的收口提交、合回与登记动作全部真实执行。
function f_setupNpm(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') {
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      if (options.stdout) proc.stdout.write(options.stdout);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

// 私有：经真实 CLI 入口执行 atb 命令（虚拟子进程完整执行 atb.mjs，数据操作全在内存世界）。
async function f_spawnAtb(args) {
  const child = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(child);
  return { ...closed, stdout, stderr };
}

// 私有：播种一条「合回成功」留痕（形状与合回账本 run.json 一致），让原需求单呈已合入形态。
function f_seedMergeLedger(fs, id, title) {
  const dir = `${i_BOARD_ROOT}/runtime/commits/runs/run-20261210-090000-aa`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1,
    runId: 'run-20261210-090000-aa',
    batchId: 'auto:worktree-merge',
    itemId: id,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_T0,
    finishedAt: f_T0,
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits: [{ hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：读登记文件内容（文件缺失返回 null，交给用例断言）。
function f_readRegistry(f) {
  try {
    return JSON.parse(f.environment.fs.readTextFile(f_FLAG_FILE));
  } catch {
    return null;
  }
}

// 私有：读工作区记录（runtime/workspaces/<ID>.json），缺失返回 null。
function f_readWorkspace(f, id) {
  try {
    return JSON.parse(f.environment.fs.readTextFile(`${f_WORKSPACE_DIR}/${id}.json`));
  } catch {
    return null;
  }
}

// 私有：把一条待接受需求单经真实 CLI 以人工口径流转到已计划（accepted / planned 为人工专属
// 状态，测试模拟人工在终端执行，与 i_createHumanTerminal「不经过开发钩子」同口径）。
async function f_humanPlanItem(id) {
  const accepted = await f_spawnAtb(['status', id, 'accepted']);
  assert.equal(accepted.code, 0, `人工接受应成功：${accepted.stdout} ${accepted.stderr}`);
  const planned = await f_spawnAtb(['status', id, 'planned']);
  assert.equal(planned.code, 0, `人工移入计划应成功：${planned.stdout} ${planned.stderr}`);
}

// 私有：认领、写本单改动并收口上报（真实 CLI），等待合回完成（工作区记录被清理、dev 前进）。
async function f_claimAndMergeBack(f, id) {
  const claim = await f_spawnAtb(['claim', id, '--by', 'flag-dev']);
  assert.equal(claim.code, 0, `认领应成功：${claim.stdout} ${claim.stderr}`);
  const workspace = f_readWorkspace(f, id);
  assert.ok(workspace?.path, `认领应建独立工作区：${JSON.stringify(workspace)?.slice(0, 200)}`);
  f.environment.fs.writeTextFile(`${workspace.path}/src/flag.js`, 'export const flag = true;\n');
  const report = await f_spawnAtb(['report', id, '--framework', 'node:test', '--summary', '完成', '--by', 'flag-dev']);
  assert.equal(report.code, 0, `收口上报应成功：${report.stdout} ${report.stderr}`);
  // 等待合回完成：工作区记录被清理是收口链路（验证 → 提交 → 合回 → 清理）的可观察完成点
  await f_eventually(() => !f_readWorkspace(f, id));
  return { claim, report };
}

// 私有：装配「原需求已合入」的页面世界（含 npm 替身与 git），打开详情抽屉。
// REQ-20261215-003：已合入为独立状态（status merged），条目在已合入档。
async function f_openMergedDrawer(t, orig) {
  const f = await i_openReqBoard(t, i_boardData({
    items: [orig],
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK }); },
    seed(fs) { f_seedMergeLedger(fs, orig.id, orig.title); },
  }));
  await i_lane(f, 'merged');
  await i_openItem(f, orig.id);
  return f;
}

// 私有：从登记文件中按对应需求条目编号定位记录。
function f_findFlag(registry, flagReq) {
  return (registry?.flags || []).find((row) => row.flagReq === flagReq) || null;
}

// REQ-20261215-004 淘汰说明：SC-6-01 的入口「创建面板勾选开关生成去掉单」随该单 SPEC-03（候选面板整体删除）
// 删除，登记落账机制与 SC-3-01 保留；去掉单的创建入口缺失随该单留痕待人工决定是否补回。

/**
 * 场景：SC-3 特性开关需求单收口合回 dev 后自动登记并入 Git（README SC-3 正常流程）。
 * 输入：【文件】一条已合入原需求单（合回账本留痕）；【界面】详情点「增加特性开关」创建特性
 * 开关需求单；【命令】人工 status 流转 → CLI claim（建工作区、写改动）→ CLI report 收口合回；
 * npm 替身成功。
 * 预期：合回完成后登记文件出现一条记录（原始需求编号与标题、对应需求条目=特性开关需求单
 * 编号、加入时间非空），且 dev 分支 git 中包含该登记文件。
 * 单号：REQ-20261211-007。
 */
test('SC-3-01 特性开关需求单合回后自动登记', async function testFlagItemMergeBackRegistersFlag(t) {
  const orig = i_item(1, { title: '看板数据导出为 PDF 报表', status: 'merged', agentCompletedAt: f_T0, description: '支持把看板数据导出为 PDF 报表。' });
  const f = await f_openMergedDrawer(t, orig);

  // 输入：页面点击「增加特性开关」创建特性开关需求单（真实页面入口）
  const addBtn = f.page.locator('#drawer [data-flag-add]');
  assert.equal(
    await f_eventually(async () => (await addBtn.count()) === 1),
    true,
    '点击前应存在「增加特性开关」按钮（REQ-20261211-007 SC-3；按钮未实现时红灯在此）',
  );
  await addBtn.click();
  assert.equal(
    await f_eventually(async () => i_readItems(f).length === 2),
    true,
    '点击后应新增一条特性开关需求单（REQ-20261211-007 SC-3）',
  );
  const flagItem = i_readItems(f).find((it) => it.id !== orig.id);
  assert.ok(flagItem, '特性开关需求单应存在');
  assert.equal(flagItem.status, 'submitted', '新单应为待接受状态（REQ-20261211-007 SC-3）');

  // 输入：人工接受、移入计划；认领（建工作区）→ 写改动 → 收口上报合回
  await f_humanPlanItem(flagItem.id);
  await f_claimAndMergeBack(f, flagItem.id);

  // 预期 1：登记文件出现一条记录（行为未实现时这里是断言红灯）
  assert.equal(
    await f_eventually(() => f_readRegistry(f) !== null && (f_readRegistry(f).flags || []).length === 1),
    true,
    `合回后登记文件 ${f_FLAG_FILE} 应恰有一条登记记录（REQ-20261211-007 SC-3）`,
  );
  const registry = f_readRegistry(f);
  const row = f_findFlag(registry, flagItem.id);
  assert.ok(row, '登记记录应按对应需求条目编号可定位');
  assert.equal(row.sourceReq, orig.id, `登记应含原始需求编号 ${orig.id}（REQ-20261211-007 SC-3）`);
  assert.equal(row.sourceTitle, orig.title, `登记应含原始需求标题「${orig.title}」（REQ-20261211-007 SC-3）`);
  assert.equal(row.flagReq, flagItem.id, '登记应含对应需求条目编号（REQ-20261211-007 SC-3）');
  assert.ok(row.addedAt, '登记应含加入时间（REQ-20261211-007 SC-3）');

  // 预期 2：登记文件已入 Git（dev 分支可见该文件内容）
  const devFile = f.environment.git.i_run(['show', `dev:agent-team-board/data/requirements/feature-flags.json`]).stdout;
  assert.ok(devFile.includes(flagItem.id), 'dev 分支的登记文件应包含特性开关需求单编号（REQ-20261211-007 SC-3）');

  // 预期 3：原需求单状态不变（登记是合回的附带动作，不改原单；REQ-20261215-003 起保持已合入独立状态）
  const origAfter = i_readItems(f).find((it) => it.id === orig.id);
  assert.equal(origAfter.status, 'merged', '原需求单应保持已合入状态不变（REQ-20261211-007 SC-3）');
});


