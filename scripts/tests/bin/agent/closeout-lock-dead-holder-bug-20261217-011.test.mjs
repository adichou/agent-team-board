// BUG-20261217-011 收口互斥锁持有者进程已死时按过期锁接管（命令行黑盒用例）：
// 合回途中 atb 进程被强行终止会在 runtime/workspaces/<ID>.closeout.lock 残留收口锁，现行实现
// 只按文件年龄（4 小时 TTL）判过期、从不检查持有者 pid 是否存活，残留锁把重试收口与解除清理
// 记录挡住近 4 小时，唯一出路是人工删锁。本单规格：获取锁时发现持有者进程已不存在（探测确认
// 不在）就按过期锁接管，不必等 TTL，也不必人工删锁。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），数据全部落 lite 内存卷；
// 「持有者已死」用真实形状构造：虚拟子进程真实存在过、已退出，其 pid 在生产世界的进程登记表
// 里查不到（信号 0 探测返回 ESRCH），与真实机器上 kill -9 后残留锁的持有者状态同构。
// 复现现场刻意不建工作区记录 / 建合回待清理记录：重试收口先过锁闸再查清理记录，越过锁闸后
// 的「该条目没有待重试的合回清理」正是锁已被接管的可见证据；解除路径用夹具按已合回待清理
// 口径直接构造工作区记录（沿用 BUG-20261204-004 SC-22 的夹具口径），被验证的锁接管行为不变。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createHumanTerminal } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-closeout-lock-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261008-002';
const f_LOCK_FILE = `${f_BOARD}/runtime/workspaces/${f_ID}.closeout.lock`;
const f_RECORD_FILE = `${f_BOARD}/runtime/workspaces/${f_ID}.json`;
const f_RELEASE_REASON = '修复需要重新开发才能进入 dev';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：装配独立项目——内存卷里的看板目录、一条已接受条目与 runtime/workspaces 目录；
// 不建工作区记录（重试收口路径在锁闸后即报「没有待重试的合回清理」，足够作为接管证据）。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  for (const dir of [`data/bugs/${f_ID}`, 'runtime/status', 'runtime/workspaces', 'runtime/.locks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  fs.writeFileSync(`${f_BOARD}/data/bugs/${f_ID}/README.md`, `# ${f_ID} 收口锁示例\n\n一条用于验证收口锁接管的示例条目，说明文字足够长。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: `收口锁接管示例 ${f_ID}`, status: 'accepted', parent: null, owner: null,
    createdAt: '2026-12-17T00:00:00.000Z', updatedAt: '2026-12-17T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  return { human: i_createHumanTerminal({ projectRoot: f_ROOT }) };
}

// 私有：构造「持有者已死」的锁载荷 pid——起一个随即退出的虚拟子进程，等到它退出关闭后取其
// pid：该进程真实存在过（与真实残留锁的来历同形），且在生产世界探测不到（已从登记表除名）。
async function f_deadHolderPid() {
  const exited = child.spawn('node', ['-e', 'process.exit(0)']);
  await child.waitForClose(exited);
  return exited.pid;
}

// 私有：播种一条持有者为已死进程、 freshly 写入的收口锁（文件年龄远小于 4 小时 TTL），
// 锁载荷与生产写入形态一致（f_withCloseoutLock 写 { pid: <持有者进程号> }）。
async function f_seedDeadHolderLock() {
  const deadPid = await f_deadHolderPid();
  fs.writeFileSync(f_LOCK_FILE, JSON.stringify({ pid: deadPid }));
  return deadPid;
}

// 私有：按已合回待清理口径夹具构造工作区记录（i_readWorktree 校验 itemId 与 path；
// 解除路径只读 cleanup 的 target / mergedTip / commits 写入留痕，不触 Git）。
function f_seedCleanupPendingRecord() {
  const mergedTip = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0';
  fs.writeFileSync(f_RECORD_FILE, JSON.stringify({
    version: 1,
    itemId: f_ID,
    path: `${f_ROOT}-worktrees/${f_ID}`,
    branch: `atb/${f_ID}`,
    state: 'cleanup-pending',
    reason: '已合回，复验失败：关联用例在主工作区失败（夹具构造现场）',
    cleanup: {
      target: 'dev',
      mergedTip,
      workTip: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0a1',
      commits: [{ hash: mergedTip, subject: `fix: 收口锁接管示例 ${f_ID}`, paths: ['src/fix.js'] }],
    },
  }, null, 2));
  return { mergedTip };
}

/**
 * 场景：SC-1 收口锁持有者进程已死时，重试收口不再被残留锁挡住——锁按过期锁接管、命令越过锁闸继续、锁用后释放。
 * 输入：【文件】 freshly 写入的收口锁，持有者为已退出的进程（真实存在过、现已不在）；
 *       【命令】人工终端执行 atb worktree-cleanup <ID>（重试收口；无清理记录）。
 * 预期：输出不再出现「锁被占用」（修复前正是被它挡住）；越过锁闸后的失败原因是「该条目没有待重试的
 *       合回清理」（锁接管成功的可见证据）；收口锁文件在命令结束后被释放删除，不留残留锁。
 * 单号：BUG-20261217-011（EXPECT-01）。
 */
test('SC-1 持有者已死的收口锁被重试收口接管且用后释放', async function testRetryCleanupTakesOverDeadHolderLock(t) {
  const { human } = f_world(t);
  const deadPid = await f_seedDeadHolderLock();
  // 操作前基线：残留锁在场且持有者是已死进程
  assert.equal(fs.existsSync(f_LOCK_FILE), true, '前置：残留收口锁应在场');
  assert.equal(JSON.parse(fs.readFileSync(f_LOCK_FILE, 'utf8')).pid, deadPid, '前置：锁持有者应是已退出的进程');

  // 输入：人工终端重试收口（锁文件年龄远小于 4 小时 TTL，修复前按占用拒绝）
  const retried = await human.run(['worktree-cleanup', f_ID]);
  const text = retried.out + retried.err;

  // 预期 1：不再报「锁被占用」——持有者已死时锁被当作过期锁接管
  assert.doesNotMatch(text, /锁被占用/, `持有者已死时不得再报锁被占用：${text}`);
  // 预期 2：越过锁闸后的失败原因是「没有待重试的合回清理」（无工作区记录世界的接管证据）
  assert.ok(text.includes('该条目没有待重试的合回清理'), `接管后应越过锁闸报没有待重试的合回清理：${text}`);
  // 预期 3：锁在命令结束后释放删除，不留残留锁
  assert.equal(fs.existsSync(f_LOCK_FILE), false, `收口锁应在命令结束后释放删除：${fs.existsSync(f_LOCK_FILE) ? fs.readFileSync(f_LOCK_FILE, 'utf8') : '（已删除）'}`);
});

/**
 * 场景：SC-2 收口锁持有者进程已死时，解除清理记录不再被「收口处理正在进行中」误导——锁被接管后正常解除并留痕。
 * 输入：【文件】按已合回待清理口径夹具构造的工作区记录 + freshly 写入的收口锁（持有者为已退出的进程）；
 *       【命令】人工终端执行 atb worktree-cleanup <ID> --release --reason "…" --by human-ops。
 * 预期：退出码 0 并回显「已解除清理记录」；工作区记录的清理记录消失、状态已停放、留痕带原因与原合回提交；
 *       收口锁文件释放删除。
 * 单号：BUG-20261217-011（EXPECT-02）。
 */
test('SC-2 持有者已死的收口锁被解除清理记录接管并正常解除', async function testReleaseTakesOverDeadHolderLock(t) {
  const { human } = f_world(t);
  const { mergedTip } = f_seedCleanupPendingRecord();
  const deadPid = await f_seedDeadHolderLock();
  // 操作前基线：清理记录在场，残留锁持有者是已死进程
  assert.equal(JSON.parse(fs.readFileSync(f_RECORD_FILE, 'utf8')).state, 'cleanup-pending', '前置：工作区记录应是已合回待清理');
  assert.equal(JSON.parse(fs.readFileSync(f_LOCK_FILE, 'utf8')).pid, deadPid, '前置：锁持有者应是已退出的进程');

  // 输入：人工终端解除清理记录（修复前被死持有者锁挡住，误报「收口处理正在进行中，请等待完成」）
  const released = await human.run(['worktree-cleanup', f_ID, '--release', '--reason', f_RELEASE_REASON, '--by', 'human-ops']);
  const text = released.out + released.err;

  // 预期 1：解除成功并回显结果，不再误报收口处理进行中
  assert.equal(released.code, 0, `持有者已死时应能解除清理记录：${text}`);
  assert.doesNotMatch(text, /收口处理.*进行中/, `持有者已死时不得误报收口处理进行中：${text}`);
  assert.match(text, /已解除清理记录/, `成功提示应说明已解除清理记录：${text}`);
  // 预期 2：工作区记录的清理记录消失，状态已停放，留痕带原因与原合回提交
  const record = JSON.parse(fs.readFileSync(f_RECORD_FILE, 'utf8'));
  assert.equal(record.cleanup, undefined, '解除后工作区记录不应再有清理记录');
  assert.equal(record.state, 'parked', '解除后工作区记录应变为已停放');
  assert.equal(record.releasedCleanup?.reason, f_RELEASE_REASON, '解除留痕应记下原因');
  assert.equal(record.releasedCleanup?.mergedTip, mergedTip, '解除留痕应记下原合回提交');
  // 预期 3：锁在命令结束后释放删除，不留残留锁
  assert.equal(fs.existsSync(f_LOCK_FILE), false, '收口锁应在命令结束后释放删除');
});
