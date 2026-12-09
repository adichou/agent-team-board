// 已发布条目的漏选提交按被依赖提交自动纳入的用例（BUG-20261209-006）：条目 P 已纳入过某个
// 状态为「已合并」或「已发布」的版本计划时，它挂在 dev 上、从未入选任何版本的提交 A（改过本次
// 冲突文件、不是 main 祖先、main 上也没有它的重放副本）应作为被依赖的提交自动纳入，按祖先序
// 在冲突提交之前重放，纳入留账（merge.depsIncluded）记 origin=released-item、条目号与原版本
// 编号（SC-02，EXPECT-02）；合并失败时纳入记录照常留账、重试不重复纳入（SC-05，EXPECT-02）；
// 「缺少前置提交」点名条目已纳入其他版本计划时，报错说明不可重复纳入、不再给出做不到的加入
// 计划指引（SC-01，EXPECT-01），从未纳入任何版本的条目维持原点名口径（SC-04，EXPECT-01 护栏）；
// 不满足条件的现存条目提交（没改过冲突文件）仍然不纳入、不点名（SC-03，EXPECT-03）；界面
// 「自动纳入 N 个被依赖提交」折叠区块的归属徽标新增「已发布条目」，中英文同步（SC-06，
// EXPECT-04）。EXPECT-05（2.0.0 真实数据预演）需要真实仓库完整历史与版本计划，内存 Git 用例
// 无法装载，由本单的真实数据预演验收，同构行为已由 SC-02 / SC-05 黑盒覆盖。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（main 侧内容分叉让所选提交真实冲突，旧版本计划真实落盘，
// A1 的重放副本经 cherry-pick -x 真实进入 main），不 Mock 业务函数、不预置业务结果。用例注释
// 格式：用例上方「场景」多行注释；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：修复完成前 SC-01、SC-02、SC-05、SC-06 红灯——当前实现把已发布条目的漏选提交一律
// 当成「缺少前置提交」的 blocker（SC-01 的报错仍是加入计划引导、SC-02 停在点名报错、SC-05
// 首轮即报错无纳入留账、SC-06 区块无「已发布条目」徽标）；SC-03、SC-04 为护栏（现有行为已
// 正确），不作为红灯登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 另一个（更早的）版本计划号：条目 P 在该计划纳入过（1.0.0 已合并版本的同构）。
const f_OLD_PLAN_ID = 'BLD-20260901-001';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

// 读 main 分支上某文件内容（不存在返回 null，用于独立核对 main 树事实）。
function f_mainShow(file) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${file}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

// files 为 [相对路径, 内容] 数组：逐个写入（父目录缺失时先建目录），一次性 add 后提交。
function f_commit(files, message) {
  for (const [file, content] of files) {
    const parts = `${i_PROJECT_ROOT}/${file}`.split('/');
    const dirPath = parts.slice(0, -1).join('/');
    if (dirPath && !liteFs.existsSync(dirPath)) liteFs.mkdirSync(dirPath, { recursive: true });
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  }
  f_git(['add', '--', ...files.map(([file]) => file)]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（lib.js 必有，可带附加既有文件），dev 为工作分支（合并前置要求
// 当前分支在 dev）。
function f_initRepo(baselineFiles = []) {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  if (baselineFiles.length) f_commit(baselineFiles, 'chore: main 既有遗留文件');
  f_git(['switch', '-c', 'dev']);
}

// 把提交号与重放证据写回当前版本记录（版本计划条目关联与 merge.replays 是合并的真实输入）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
}

// 把旧版本计划的记录打补丁（写 lite 卷内该计划的 version.json）。
function f_patchOtherVersion(patch) {
  const file = i_versionFile(f_OLD_PLAN_ID);
  const version = JSON.parse(liteFs.readFileSync(file, 'utf8'));
  liteFs.writeFileSync(file, JSON.stringify({ ...version, ...patch }));
}

function f_readVersion(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

// 从发布页真实入口执行挑选合并（选版本卡 → 合并步 → 合并按钮 → 确认）。
async function f_mergeViaPage(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
}

// 等合并走到终态（merged / failed 任一）再由用例断言核对——不预设成败，失败快结算；
// 期望值核对一律用 node:assert（ERR_ASSERTION），不用 playwright expect（其失败不计有效红灯）。
async function f_waitMergeSettled(f) {
  await expect.poll(() => f_readVersion(f).status, { timeout: 15_000, message: '等待合并结算到终态' }).toMatch(/^(merged|failed)$/);
}

// 重试轮的等待：合并按钮点击后状态会短暂停留在上一轮终态（failed），以 merge.startedAt 变化
// 确认新一轮合并已启动，再等终态（避免把上一轮的 failed 当成本轮结果）。
async function f_waitRetryStarted(f, startedBefore) {
  await expect.poll(() => f_readVersion(f).merge?.startedAt, { timeout: 15_000, message: '等待重试合并启动' }).not.toEqual(startedBefore);
}

/** 场景：SC-01（EXPECT-01）报错不再给出做不到的指引——blocker 条目 P 已纳入另一个版本计划
 *（状态 draft，未合并未发布，不满足自动纳入条件）时，「缺少前置提交」的报错应说明「该条目
 * 已纳入版本 X，不能重复纳入」，不再提示「请把该提交加入版本计划后重试」（照提示会被占用
 * 规则拒绝）。单号：BUG-20261209-006。 */
test('SC-01 已纳入其他版本计划的条目报错不再引导加入计划', async function test_SC01_已纳入其他版本计划的条目报错不再引导加入计划(t) {
  // 输入：看板条目 P（在板未入选本版本）与 R（入选本版本）；Git：main 基线 → dev 提交 A
  //（P 的漏选提交，改 lib.js 追加 A-行）→ D（无单号，追加 D-行）→ X（R 的提交，把 D-行 改成
  // D-改）→ main 侧独立改写 lib.js；另一版本计划 BLD-20260901-001（状态 draft）已纳入 P；
  // 当前版本关联 R 的 X
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'draft', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo();
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 记录条目漏选功能 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nD-行\n']], 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nD-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['lib.js', 'M-改\n基线\n']], 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——P 所在计划未合并未发布，A 不自动纳入，前置缺失真实存在
  assert.equal(f_readVersion(f).status, 'failed', '前置缺失时版本应停在失败待重试');
  const rowR = f_readVersion(f).items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '含未合入提交的条目不得标为已合并');
  // 预期 2（本单核心，未修复时红灯）：报错说明条目已纳入的版本编号与不可重复纳入，不再引导加入计划
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('缺少前置提交'), `应保留「缺少前置提交」点名诊断（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(aHash.slice(0, 8)), `报错应点名前置提交 A ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(p.id), `报错应显示条目号 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(`已纳入版本 ${f_OLD_PLAN_ID}`), `报错应说明 P 已纳入版本 ${f_OLD_PLAN_ID}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('不能重复纳入'), `报错应说明不能重复纳入（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `已纳入其他版本的条目不得再引导加入计划（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('仍在看板、未入选本版本'), `已纳入其他版本的条目不得再报「未入选本版本」（实际：${error.slice(0, 240)}）`);
  // 预期 3：A 未自动纳入（留账恰含无单号依赖 D），失败合并不改动 main
  const saved = f_readVersion(f);
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps.map((d) => d.hash), [dHash], `纳入留账应恰含无单号依赖 D、不含 A（实际：${deps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  assert.equal(f_mainShow('lib.js'), 'M-改\n基线\n', '失败合并不得改动 main');
});

/** 场景：SC-02（EXPECT-02）已发布条目的漏选提交按被依赖提交自动纳入并记原版本——条目 P 在
 * 状态 merged 的旧版本计划纳入过（其已发布提交 A1 经 cherry-pick -x 在 main 有重放副本），dev
 * 上还挂着 P 的漏选提交 A2（改过冲突文件 lib.js、不在 main、无重放副本）：X 冲突后 A2 应与
 * 无主代码提交同一条纳入路径按祖先序重放，depsIncluded 记 origin=released-item、条目号 P 与
 * 原版本编号，合并走完。单号：BUG-20261209-006。 */
test('SC-02 已发布条目的漏选提交自动纳入并记原版本', async function test_SC02_已发布条目的漏选提交自动纳入并记原版本(t) {
  // 输入：看板条目 P（已纳入旧版本 BLD-20260901-001，状态 merged）与 R（入选本版本）；Git：
  // main 基线（lib.js + other.js）→ dev 提交 A1（P 的已发布提交，lib.js 追加 A-行）→ main 上
  // cherry-pick -x A1（旧版本时期的重放副本）→ main 独立推进 other.js → dev 提交 A2（P 的漏选
  // 提交，lib.js 追加 A2-行）→ D（无单号，追加 D-行）→ X（R 的提交，改 lib.js 与 other.js）；
  // 当前版本关联 R 的 X，旧计划关联 P 的 A1 并种 A1 → 副本 重放记录
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let a1Hash, a1Replay, a2Hash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo([['other.js', 'O-1\n']]);
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 优化决策界面布局 ${p.id}`);
      a1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', a1Hash]); // 旧版本时期的重放：副本进 main，原始 A1 不在 main 历史
      a1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\n']], `feat: 测试采集域命令入口与配套 ${p.id}`);
      a2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\nD-行\n']], 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\nD-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
      f_patchOtherVersion({ items: [{ itemId: p.id, commits: [a1Hash] }], merge: { replays: [{ itemId: p.id, original: a1Hash, replayed: a1Replay }] } });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完——A2 自动纳入后依赖链完整，不再停在「缺少前置提交」
  assert.equal(f_readVersion(f).status, 'merged', `已发布条目的漏选提交应自动纳入使合并走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：纳入留账按祖先序恰含 A2 与 D；A2 行记 origin=released-item、条目号 P、原版本编号
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps.map((d) => d.hash), [a2Hash, dHash], `纳入留账应按祖先序恰含 A2 与 D（实际：${deps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  const depA2 = deps.find((d) => d.hash === a2Hash);
  assert.ok(depA2, '纳入留账应含 A2');
  assert.equal(depA2.origin, 'released-item', '已发布条目归属应标 released-item');
  assert.equal(depA2.ticket, p.id, `留账应附条目号 ${p.id}`);
  assert.equal(depA2.releasedIn, f_OLD_PLAN_ID, `留账应附原版本编号 ${f_OLD_PLAN_ID}`);
  assert.equal(depA2.dependedBy, xHash, 'A2 应被所选提交 X 依赖');
  assert.equal(deps.find((d) => d.hash === dHash)?.origin, 'no-ticket', '无单号依赖 D 保持 no-ticket 口径');
  // 预期 3：重放证据含 A2（dep 行）与 X（R 的行），不含 A1（已在 main，幂等不重放）
  const replayRows = saved.merge?.replays || [];
  assert.ok(replayRows.some((row) => row.original === a2Hash && row.itemId === 'dep'), '重放证据应含自动纳入的 A2（dep 行）');
  assert.ok(replayRows.some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X（R 的行）');
  assert.ok(!replayRows.some((row) => row.original === a1Hash), '已在 main 的 A1 幂等不重放，不得出现在重放证据里');
  // 预期 4：main 树独立核对——A2、D、X 的变更依次落盘，main 侧独立改动保留
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nA2-行\nD-改\n', 'main 应在 A-行 之上落盘 A2、D 与 X 的变更');
  assert.equal(f_mainShow('other.js'), 'O-M\n', 'main 侧独立推进的 other.js 保留、X 对它的改动未落盘（SC-02 布局 X 只改 lib.js 上下文此处应为 main 内容）');
  // 预期 5：条目 R 记录合并完成、版本报错为空
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '依赖链补齐后条目应记录合并完成');
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
});

/** 场景：SC-03（EXPECT-03）不满足条件的现存条目提交仍然拦下——条目 P 已纳入已合并旧版本，
 * 但它的漏选提交 A 只改了与冲突文件零交集的 lib2.js：既不自动纳入（EXPECT-02 条件 3 不满足）
 * 也不点名（BUG-20261209-005 口径），无主依赖 D 重放冲突后按真实冲突口径报错。现有行为已
 * 正确，作为护栏不登记红灯。单号：BUG-20261209-006。 */
test('SC-03 没改冲突文件的已发布条目提交不纳入不点名', async function test_SC03_没改冲突文件的已发布条目提交不纳入不点名(t) {
  // 输入：看板条目 P（已纳入旧版本，状态 merged）与 R（入选本版本）；Git：main 基线 → dev
  // 提交 A（P 的漏选提交，只改 lib2.js）→ D（无单号，lib.js 追加 D-行）→ X（R 的提交，把
  // D-行 改成 D-改）→ main 侧独立改写 lib.js；当前版本关联 R 的 X
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo();
      f_commit([['lib2.js', 'A-内容\n']], `feat: 条目自有页面组件 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nD-行\n']], 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nD-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['lib.js', 'M-改\n基线\n']], 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——D 与 main 真实冲突
  assert.equal(f_readVersion(f).status, 'failed', '无主依赖与 main 真实冲突时版本应停在失败待重试');
  // 预期 2（本单核心）：没改过冲突文件的 A 不纳入、不点名——报错按真实冲突口径（提交 D），
  // 不出现「缺少前置提交」、A 短 hash、P 条目号与加入计划引导
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(!error.includes('缺少前置提交'), `没改过冲突文件的 A 不得被点名（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(aHash.slice(0, 8)), `报错不得出现 A 短 hash ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(p.id), `报错不得出现条目 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得出现加入计划引导（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `应按真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(dHash.slice(0, 8)), `报错应指明真实冲突提交 D ${dHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('lib.js'), `报错应列出冲突文件 lib.js（实际：${error.slice(0, 240)}）`);
  // 预期 3：纳入留账恰含 D（A 不在），main 树无 lib2.js、lib.js 保持 main 侧内容
  const saved = f_readVersion(f);
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps.map((d) => d.hash), [dHash], `纳入留账应恰含 D、不含 A（实际：${deps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  assert.equal(f_mainShow('lib2.js'), null, '没改冲突文件的 A 不得落进 main');
  assert.equal(f_mainShow('lib.js'), 'M-改\n基线\n', '失败合并不得改动 main');
});

/** 场景：SC-04（EXPECT-01 护栏）从未纳入任何版本计划的条目维持原点名口径——blocker 条目 P
 * 没有纳入任何版本计划（不存在「已纳入版本 X」的情况）时，「缺少前置提交」报错保留原有
 * 「仍在看板、未入选本版本」说明与「请把该提交加入版本计划后重试」指引（照提示可加入）。
 * 现有行为已正确，作为护栏不登记红灯。单号：BUG-20261209-006。 */
test('SC-04 从未纳入版本的条目维持原点名口径', async function test_SC04_从未纳入版本的条目维持原点名口径(t) {
  // 输入：看板条目 P（在板未入选，且没有任何版本计划包含它）与 R（入选本版本）；Git 布局与
  // SC-01 相同，但不建旧版本计划；当前版本关联 R 的 X
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo();
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 记录条目漏选功能 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nD-行\n']], 'feat: 无单号依赖提交 D');
      f_commit([['lib.js', '基线\nA-行\nD-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['lib.js', 'M-改\n基线\n']], 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试
  assert.equal(f_readVersion(f).status, 'failed', '前置缺失时版本应停在失败待重试');
  // 预期 2（护栏）：报错保留原点名口径——「缺少前置提交」+ 条目号 +「仍在看板、未入选本版本」
  // +「请把该提交加入版本计划后重试」，不出现「已纳入版本」「不能重复纳入」
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('缺少前置提交'), `应保留「缺少前置提交」点名诊断（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(aHash.slice(0, 8)), `报错应点名前置提交 A ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(p.id), `报错应显示条目号 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('仍在看板、未入选本版本'), `未纳入任何版本的条目应保留「仍在看板、未入选本版本」说明（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('请把该提交加入版本计划后重试'), `未纳入任何版本的条目应保留加入计划指引（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('已纳入版本'), `未纳入任何版本的条目不得出现「已纳入版本」说明（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('不能重复纳入'), `未纳入任何版本的条目不得出现「不能重复纳入」（实际：${error.slice(0, 240)}）`);
});

/** 场景：SC-05（EXPECT-02）合并失败时纳入记录照常留账、重试不重复纳入——SC-02 形态上让
 * 所选提交 X 携带一处与 main 真实分叉的 other.js 改动：首轮 A2、D 纳入并重放成功后，X 重试仍
 * 因 other.js 真实冲突失败，版本停 failed；depsIncluded 照常留 A2 的账；再次重试时 A2、D 凭
 * 重放副本排除出候选，不再重复纳入，留账不膨胀。单号：BUG-20261209-006。 */
test('SC-05 合并失败留账且重试不重复纳入', async function test_SC05_合并失败留账且重试不重复纳入(t) {
  // 输入：与 SC-02 相同的 P/A1/A2/D 布局（A1 重放副本在 main、A2 改 lib.js、D 无单号）；差异：
  // X 额外把 other.js 改为 'O-1X'，而 main 侧已把 other.js 独立推进为 'O-M'（真实分叉，无法
  // 靠纳入补齐）；当前版本关联 R 的 X，旧计划关联 P 的 A1 并种重放记录
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let a1Hash, a1Replay, a2Hash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo([['other.js', 'O-1\n']]);
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 优化决策界面布局 ${p.id}`);
      a1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', a1Hash]);
      a1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\n']], `feat: 测试采集域命令入口与配套 ${p.id}`);
      a2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\nD-行\n']], 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit([
        ['lib.js', '基线\nA-行\nA2-行\nD-改\n'],
        ['other.js', 'O-1X\n'],
      ], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
      f_patchOtherVersion({ items: [{ itemId: p.id, commits: [a1Hash] }], merge: { replays: [{ itemId: p.id, original: a1Hash, replayed: a1Replay }] } });
    } });
  // 首轮合并：X 冲突 → 纳入 A2、D → A2、D 重放成功 → X 重试仍因 other.js 真实冲突失败
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：首轮停在 failed（X 与 main 真实冲突），报错按真实冲突口径且不再点名「缺少前置提交」
  assert.equal(f_readVersion(f).status, 'failed', 'X 与 main 真实冲突时版本应停在失败待重试');
  const firstError = String(f_readVersion(f).merge?.error || '');
  assert.ok(!firstError.includes('缺少前置提交'), `纳入 A2 后不得再报「缺少前置提交」（实际：${firstError.slice(0, 240)}）`);
  assert.ok(firstError.includes('隔离合并冲突'), `X 的真实冲突应按既有口径报错（实际：${firstError.slice(0, 240)}）`);
  // 预期 2（本单核心）：失败时纳入记录照常留账——depsIncluded 恰含 A2（released-item + 条目号
  // + 原版本编号）与 D
  const firstDeps = f_readVersion(f).merge?.depsIncluded || [];
  assert.deepEqual(firstDeps.map((d) => d.hash), [a2Hash, dHash], `失败时纳入留账应恰含 A2 与 D（实际：${firstDeps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  assert.equal(firstDeps.find((d) => d.hash === a2Hash)?.releasedIn, f_OLD_PLAN_ID, `A2 留账应附原版本编号 ${f_OLD_PLAN_ID}`);
  // 预期 3：重试后 A2、D 凭重放副本排除出候选，不再重复纳入——留账仍是 [A2, D] 各一条
  const startedBefore = f_readVersion(f).merge?.startedAt;
  await f_mergeViaPage(f);
  await f_waitRetryStarted(f, startedBefore);
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'failed', '重试后 X 的真实冲突仍未解决，版本应停在失败待重试');
  const depsAfter = f_readVersion(f).merge?.depsIncluded || [];
  assert.deepEqual(depsAfter.map((d) => d.hash), [a2Hash, dHash], `重试不得重复纳入：留账应仍恰含 A2 与 D 各一条（实际：${depsAfter.map((d) => `${d.hash.slice(0, 8)}(${d.origin})`).join('、') || '空'}）`);
  // 预期 4：main 树核对——A2、D 的重放恰一份落盘（不重复重放），X 与 main 分叉的 other.js 未落盘
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nA2-行\nD-行\n', 'main 应含 A2 与 D 的重放结果，X 的 lib.js 改动不落盘');
  assert.equal(f_mainShow('other.js'), 'O-M\n', 'X 与 main 真实分叉的 other.js 不得落盘，main 侧独立改动保留');
  // 预期 5：重放证据里 A2 的 dep 行恰一条（重试不重复产生重放）
  const replayA2 = (f_readVersion(f).merge?.replays || []).filter((row) => row.original === a2Hash);
  assert.equal(replayA2.length, 1, `重放证据里 A2 应恰一条 dep 行（实际：${replayA2.length} 条）`);
});

/** 场景：SC-06（EXPECT-04）界面徽标如实显示已发布条目纳入——SC-02 形态合并走完后，「自动纳入
 * N 个被依赖提交」折叠区块里 A2 的归属徽标显示「已发布条目」并写明条目号与原版本编号，与既有
 * 「已删除条目」「无单号提交」徽标并列；切换英文后徽标同步为英文文案。单号：BUG-20261209-006。 */
test('SC-06 界面徽标显示已发布条目且中英文同步', async function test_SC06_界面徽标显示已发布条目且中英文同步(t) {
  // 输入：与 SC-02 相同的装配（P 纳入旧版本 merged、A2 漏选提交改 lib.js、D 无单号、X 所选）；
  // 合并走完后展开 bld-iso-auto 区块核对徽标，再切换语言核对英文文案
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let a1Hash, a1Replay, a2Hash, dHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo([['other.js', 'O-1\n']]);
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 优化决策界面布局 ${p.id}`);
      a1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', a1Hash]);
      a1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\n']], `feat: 测试采集域命令入口与配套 ${p.id}`);
      a2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\nD-行\n']], 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\nD-改\n']], `feat: 条目R修复提交 ${r.id}`);
      const xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
      f_patchOtherVersion({ items: [{ itemId: p.id, commits: [a1Hash] }], merge: { replays: [{ itemId: p.id, original: a1Hash, replayed: a1Replay }] } });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完以便核对纳入区块（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  // 预期 1（本单核心，未修复时红灯）：区块渲染且 summary 汇总数量
  const auto = f.page.locator('.bld-iso-auto');
  await expect(auto, '合并步应渲染依赖纳入区块：f.page.locator(\'.bld-iso-auto\')').toContainText('自动纳入 2 个被依赖提交');
  // 输入：展开区块——bld-iso-auto 折叠 details 默认收起，innerText 只含 summary 一行，
  // 须先点 summary 展开再断言行内容（对齐 SC-DEPS-03 的交互步骤）
  await auto.locator('summary').click();
  // 预期 2：逐条列出两行；A2 的徽标显示「已发布条目」并写明条目号与原版本编号
  await expect(auto.locator('li'), '依赖纳入区块应有两行：auto.locator(\'li\')').toHaveCount(2);
  const blockText = await auto.innerText();
  assert.ok(blockText.includes(a2Hash.slice(0, 8)), `区块应含 A2 短 hash ${a2Hash.slice(0, 8)}（实际：${blockText.slice(0, 300)}）`);
  assert.ok(blockText.includes(dHash.slice(0, 8)), `区块应含 D 短 hash ${dHash.slice(0, 8)}（实际：${blockText.slice(0, 300)}）`);
  assert.ok(blockText.includes(`已发布条目 ${p.id}（原版本 ${f_OLD_PLAN_ID}）`), `A2 徽标应显示「已发布条目 ${p.id}（原版本 ${f_OLD_PLAN_ID}）」（实际：${blockText.slice(0, 300)}）`);
  assert.ok(blockText.includes('无单号提交'), 'D 应保持「无单号提交」徽标');
  // 预期 3（中英文同步）：切换英文后徽标同步为英文文案
  await f.page.locator('#btnLang').click();
  await expect(auto, `切英文后徽标应为 Released item ${p.id} (originally in version ${f_OLD_PLAN_ID})`).toContainText(`Released item ${p.id} (originally in version ${f_OLD_PLAN_ID})`);
  await expect(auto, '切英文后无单号徽标应为 No-ticket commit').toContainText('No-ticket commit');
});
