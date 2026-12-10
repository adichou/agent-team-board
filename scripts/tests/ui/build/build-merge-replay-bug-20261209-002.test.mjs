// 依赖查找不认重放副本的用例（BUG-20261209-002）：挑选合并以 cherry-pick 重放进 main，原始
// 提交不会进入 main 历史，main 上只有另一个 hash 的重放副本。REQ-20261208-003 的依赖查找列
// 候选时只按「原始 hash 是否 main 祖先」判断，重放副本已在 main 上的提交仍被列为候选；无主
// 候选用尽后被当成「缺少前置提交（条目未入选）」的假障碍，合并被中止且报错误导。
// 覆盖面：SC-01（EXPECT-01）重放副本在 main 的祖先不再被报成缺少前置提交、报错按真实冲突口径；
// SC-02（EXPECT-03）前置确实未进 main 时才点名报错且条目号正确、重放副本在 main 的提交不被点名；
// SC-03（EXPECT-02，护栏）原始提交直接在 main 历史里的祖先同样不算候选，合并正常走完；
// SC-04（EXPECT-04，二轮分析新增）重放记录在另一个版本计划（当前计划没有）同样排除候选；
// SC-05（EXPECT-05，二轮分析新增）读不到任何重放记录时，main 上 cherry-pick -x 溯源标记同样
// 算「已进 main」证据。SC-04/SC-05 对应开发轮人工复核发现的实际场景：首轮修复只查当前版本
// 计划的 merge.replays，99e69313 的重放记录在 1.0.0 计划里，2.0.0 预演仍误报。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（cherry-pick 重放副本真实落进 main，冲突由内容分叉真实
// 产生），不 Mock 业务函数、不预置业务结果。用例注释格式：用例上方「场景」多行注释；语句中
// 「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：首轮登记的 SC-01、SC-02 已随首轮开发转绿（引用块与领取时逐字一致，本轮不再要求
// 红灯）；本轮新登记的 SC-04、SC-05 修复完成前红灯——当前实现只查当前版本计划的重放记录，
// 记录在其他计划（SC-04）或无记录仅靠 main 溯源标记（SC-05）时，仍把已在 main 上的提交当成
// 「缺少前置提交（未入选）」报出；SC-03 为护栏（现有行为已正确，合并应成功），不作为红灯登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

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

function f_commit(file, content, message) {
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  f_git(['add', '--', file]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（含 lib.js），dev 为工作分支（合并前置要求当前分支在 dev）。
function f_initRepo() {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  f_git(['switch', '-c', 'dev']);
}

// 把提交号与重放证据写回版本记录（版本计划条目关联与 merge.replays 是合并的真实输入）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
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

/** 场景：SC-01（EXPECT-01）重放副本已在 main 上的祖先不算「未入选」——条目 P 的提交 A 经
 * cherry-pick 重放进 main（副本 hash 不同、版本计划留有重放记录），main 之后在 A 触及的同一
 * 文件上独立推进；本版条目 R 的提交 X 依赖无单号提交 D，X 冲突后 D 被自动纳入，D 重放冲突时
 * 依赖查找不得把 A 报成「缺少前置提交（其条目未入选）」，应按真实冲突口径报错。
 * 单号：BUG-20261209-002。 */
test('SC-01 重放副本在 main 的祖先不再被报成缺少前置提交', async function test_SC01_重放副本在main祖先不报缺少前置提交(t) {
  // 输入：看板条目 P（已发布、未入选本版本，提交 A 主题含 P 编号）与 R（入选本版本）；
  // Git：main 基线 → dev 提交 A（lib.js 追加 A-行）→ main 上 cherry-pick -x A 得重放副本，
  // main 再独立追加 M-行 → dev 提交 D（无单号，追加 D-行）→ X（R 的提交，把 D-行 改成 D-改）；
  // 版本关联 R 的 X，merge.replays 种入 A → 副本 重放记录
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, aReplay, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo();
      f_commit('lib.js', '基线\nA-行\n', `feat: 优化决策界面布局 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', aHash]); // 1.0.0 时期的重放：副本进 main，原始 A 不在 main 历史
      aReplay = f_git(['rev-parse', 'HEAD']);
      assert.notEqual(aReplay, aHash, '重放副本 hash 应与原始提交不同（cherry-pick 语义前提）');
      f_commit('lib.js', '基线\nA-行\nM-行\n', 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_commit('lib.js', '基线\nA-行\nD-行\n', 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA-行\nD-改\n', 'feat: 条目R修复提交');
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: r.id, commits: [xHash] }],
        merge: { replays: [{ itemId: p.id, original: aHash, replayed: aReplay }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——D 与当前 main 真实冲突，修复前后都不得误判已合并
  assert.equal(f_readVersion(f).status, 'failed', '无主依赖与 main 真实冲突时版本应停在失败待重试');
  const rowR = f_readVersion(f).items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '含未合入提交的条目不得标为已合并');
  // 预期 2（本单核心，未修复时红灯）：报错不得把重放副本已在 main 上的 A 点名成「缺少前置
  // 提交」——不出现 A 的短 hash、P 的条目号、「未入选本版本」与「请把该提交加入版本计划」
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(!error.includes('缺少前置提交'), `报错不得出现「缺少前置提交」假障碍（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(aHash.slice(0, 8)), `报错不得点名已在 main 上的重放副本提交 ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(p.id), `报错不得出现未入选条目 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得引导把已在 main 上的条目加入计划（实际：${error.slice(0, 240)}）`);
  // 预期 3：报错按真实冲突口径指明失败来源——含无主依赖 D 的短 hash 与「隔离合并冲突」字样
  //（未修复时报错为「缺少前置提交 A…」，不含隔离合并冲突口径，红灯）
  assert.ok(error.includes(dHash.slice(0, 8)), `报错应指明真实冲突提交（无主依赖 D ${dHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `排除重放副本后应按既有真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  // 预期 4：main 树独立核对——重放副本带来的 A 内容与 main 侧独立改动都保留，D 未落盘
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nM-行\n', 'main 应保留重放副本内容与 main 侧独立改动，依赖 D 不得落盘');
});

/** 场景：SC-02（EXPECT-03）报错只在条目确实未进 main 时出现——祖先里混有「重放副本已在 main」
 * 的提交 C1（条目 P1，较早）与「确实未进 main」的提交 C2（条目 P2，较晚）：点名报错必须指向
 * C2 与 P2 的真实条目号，重放副本在 main 的 C1/P1 不被点名。
 * 单号：BUG-20261209-002。 */
test('SC-02 报错只点名确实未进 main 的前置提交', async function test_SC02_报错只点名确实未进main的前置提交(t) {
  // 输入：看板条目 P1（重放副本在 main）、P2（确实未进 main，均在板未入选）与 R（入选本版本）；
  // Git：main 基线 → dev 提交 C1（P1，追加 A1-行）→ main 上 cherry-pick -x C1 得副本、main 再
  // 独立追加 M-行 → dev 提交 C2（P2，追加 A2-行）→ D（无单号，追加 D-行）→ X（R 的提交，把
  // D-行 改成 D-改）；版本关联 R 的 X，merge.replays 种入 C1 → 副本 重放记录
  const p1 = i_item(1, { status: 'done' });
  const p2 = i_item(2, { status: 'done' });
  const r = i_item(3, { status: 'done' });
  let c1Hash, c1Replay, c2Hash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p1, p2, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo();
      f_commit('lib.js', '基线\nA1-行\n', `feat: 决策界面布局优化 ${p1.id}`);
      c1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', c1Hash]); // P1 的重放副本进 main（原始 C1 不在 main 历史）
      c1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA1-行\nM-行\n', 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_commit('lib.js', '基线\nA1-行\nA2-行\n', `feat: 决策看板导出 ${p2.id}`); // P2 确实未进 main
      c2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA1-行\nA2-行\nD-行\n', 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA1-行\nA2-行\nD-改\n', 'feat: 条目R修复提交');
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: r.id, commits: [xHash] }],
        merge: { replays: [{ itemId: p1.id, original: c1Hash, replayed: c1Replay }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——确实未进 main 的 P2 前置不自动纳入，需要时停下点名
  assert.equal(f_readVersion(f).status, 'failed', '有确实未进 main 的条目前置时版本应停在失败待重试');
  // 预期 2（本单核心，未修复时红灯）：报错点名确实未进 main 的提交 C2 与其真实条目号 P2
  //（未修复时按祖先序把重放副本在 main 的 C1 当成第一个 blocker，报的是 C1/P1）
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes(`其条目 ${p2.id} 仍在看板`), `报错「其条目」槽位应显示确实未进 main 的条目号 ${p2.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(c2Hash.slice(0, 8)), `报错应点名确实未进 main 的提交短 hash ${c2Hash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  // 预期 3：重放副本已在 main 的 C1/P1 不被点名——不出现 C1 短 hash 与 P1 条目号
  assert.ok(!error.includes(c1Hash.slice(0, 8)), `报错不得点名重放副本已在 main 的提交 ${c1Hash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(p1.id), `报错不得出现重放副本已在 main 的条目 ${p1.id}（实际：${error.slice(0, 240)}）`);
  // 预期 4：报错保留点名诊断口径（缺少前置提交 + 引导语），只是对象必须真实
  assert.ok(error.includes('缺少前置提交'), `确有未进 main 的前置时应保留「缺少前置提交」点名诊断（实际：${error.slice(0, 240)}）`);
  // 预期 5：main 树独立核对——重放副本内容与 main 侧独立改动保留，P2/D/X 均未落盘
  assert.equal(f_mainShow('lib.js'), '基线\nA1-行\nM-行\n', 'main 应保留重放副本内容与 main 侧独立改动，未入选前置不得被带入');
});

/** 场景：SC-03（EXPECT-02，护栏）原始提交直接在 main 历史里的祖先不算候选——条目 P 的提交 A
 * 直接提交在 main 上（未经 cherry-pick，原始 hash 就是 main 祖先），dev 上的 D、X 以 A 为基础：
 * X 冲突后无单号依赖 D 应被自动纳入并先重放，X 随之重放成功，合并正常走完、不点名任何前置。
 * 现有行为已正确，作为护栏不登记红灯。
 * 单号：BUG-20261209-002。 */
test('SC-03 原始提交在 main 历史的祖先不算候选且合并正常走完', async function test_SC03_原始提交在main历史的祖先不算候选(t) {
  // 输入：看板条目 P（提交 A 直接在 main 历史里）与 R（入选本版本）；Git：main 基线 → main 上
  // 直接提交 A（lib.js 追加 A-行）→ dev 自 main 分出 → 提交 D（无单号，追加 D-行）→ X（R 的
  // 提交，把 D-行 改成 D-改）；版本关联 R 的 X，无重放记录
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] }],
    setup() {
      f_git(['init', '-b', 'main']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
      f_git(['add', '--', 'baseline.txt', 'lib.js']);
      f_git(['commit', '-m', 'chore: 基线']);
      f_commit('lib.js', '基线\nA-行\n', `feat: 优化决策界面布局 ${p.id}`); // A 直接落在 main 上
      aHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', '-c', 'dev']); // dev 自 main 分出，天然包含 A
      f_commit('lib.js', '基线\nA-行\nD-行\n', 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA-行\nD-改\n', 'feat: 条目R修复提交');
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：合并成功——main 祖先形态的 A 不进入候选，无主依赖 D 纳入后 X 正常重放
  assert.equal(f_readVersion(f).status, 'merged', `原始提交在 main 历史的祖先不应阻断合并（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  // 预期 2：条目 R 记录合并完成、无失败原因；版本报错为空，不出现任何「缺少前置提交」点名
  const saved = f_readVersion(f);
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '依赖链补齐后条目应记录合并完成');
  assert.equal(rowR.mergeError, null, '合并成功的条目不得残留失败原因');
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
  // 预期 3：纳入留账如实训。无单号依赖 D 恰好一条，被依赖者是 X
  const deps = saved.merge?.depsIncluded || [];
  assert.equal(deps.length, 1, `自动纳入留账应恰含无单号依赖 D 一条（实际：${JSON.stringify(deps).slice(0, 200)}）`);
  assert.equal(deps[0].hash, dHash, '纳入留账的提交应为无单号依赖 D');
  assert.equal(deps[0].origin, 'no-ticket', 'D 无单号，归属分类应为 no-ticket');
  assert.equal(deps[0].dependedBy, xHash, 'D 应被本版所选提交 X 依赖');
  assert.ok(!JSON.stringify(deps).includes(aHash.slice(0, 8)), 'main 祖先形态的 A 不得出现在纳入留账里');
  // 预期 4：重放证据记录 D（dep 行）与 X（R 的行）；A 无需重放、不出现在证据里
  const replayOriginals = (saved.merge?.replays || []).map((row) => row.original);
  assert.ok(replayOriginals.includes(dHash), '重放证据应含自动纳入的 D');
  assert.ok(replayOriginals.includes(xHash), '重放证据应含所选提交 X');
  assert.ok(!replayOriginals.includes(aHash), '已在 main 历史的 A 无需重放，不得出现在重放证据里');
  // 预期 5：main 树独立核对——A 内容保留，D 与 X 的变更依次落盘（lib.js 为 X 的最终内容）
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nD-改\n', 'main 应在 A 内容之上落盘 D 与 X 的变更');
});

// 另一个（更早的）版本计划号（EXPECT-04：重放证据落在这个计划里，当前计划没有）。
const f_OLD_PLAN_ID = 'BLD-20260901-001';

// 把另一个版本计划的记录打补丁（与 f_patchVersion 同口径，写 lite 卷内该计划的 version.json）。
function f_patchOtherVersion(patch) {
  const file = i_versionFile(f_OLD_PLAN_ID);
  const version = JSON.parse(liteFs.readFileSync(file, 'utf8'));
  liteFs.writeFileSync(file, JSON.stringify({ ...version, ...patch }));
}

/** 场景：SC-04（EXPECT-04）重放证据不限版本计划——条目 P 的提交 A 经 cherry-pick 重放进 main，
 * 但 A → 副本 的重放记录落在另一个（更早的）版本计划 merge.replays 里，当前要合并的版本计划
 * 没有这条记录；main 之后在 A 触及的同一文件上独立推进。本版条目 R 的提交 X 依赖无单号提交 D，
 * X 冲突后 D 被自动纳入，D 重放冲突时依赖查找不得把 A 报成「缺少前置提交（其条目未入选）」，
 * 应按真实冲突口径报错。对应实际场景：99e69313 的重放记录在 1.0.0（BLD-20260927-001）计划里，
 * 2.0.0 计划没有，首轮修复只查当前计划导致预演仍误报。单号：BUG-20261209-002。 */
test('SC-04 重放记录在其他版本计划同样不触发缺少前置提交', async function test_SC04_重放记录在其他版本计划不算未入选(t) {
  // 输入：看板条目 P（已发布、未入选本版本，提交 A 主题含 P 编号）与 R（入选本版本）；
  // Git：main 基线 → dev 提交 A（lib.js 追加 A-行）→ main 上 cherry-pick -x A 得重放副本，
  // main 再独立追加 M-行 → dev 提交 D（无单号，追加 D-行）→ X（R 的提交，把 D-行 改成 D-改）；
  // 版本关联 R 的 X 且当前计划 merge.replays 为空；A → 副本 重放记录种入另一版本计划
  // BLD-20260901-001 的 merge.replays（当前计划没有这条记录）
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, aReplay, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'released', merge: {}, items: [] },
    ],
    setup() {
      f_initRepo();
      f_commit('lib.js', '基线\nA-行\n', `feat: 优化决策界面布局 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', aHash]); // 更早版本时期的重放：副本进 main，原始 A 不在 main 历史
      aReplay = f_git(['rev-parse', 'HEAD']);
      assert.notEqual(aReplay, aHash, '重放副本 hash 应与原始提交不同（cherry-pick 语义前提）');
      f_commit('lib.js', '基线\nA-行\nM-行\n', 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_commit('lib.js', '基线\nA-行\nD-行\n', 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA-行\nD-改\n', 'feat: 条目R修复提交');
      xHash = f_git(['rev-parse', 'HEAD']);
      // 关键差异：当前计划的 merge.replays 保持为空，重放记录只落在另一个版本计划里
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
      f_patchOtherVersion({ merge: { replays: [{ itemId: p.id, original: aHash, replayed: aReplay }] } });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 0（基线核对）：两个版本计划均已落盘——当前计划无重放记录，另一计划持有 A → 副本
  const currentPlan = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  const oldPlan = JSON.parse(liteFs.readFileSync(i_versionFile(f_OLD_PLAN_ID), 'utf8'));
  assert.deepEqual(currentPlan.merge?.replays ?? [], [], '前置基线：当前版本计划不应持有重放记录');
  assert.equal(oldPlan.merge?.replays?.[0]?.original, aHash, '前置基线：另一版本计划应持有 A 的重放记录');
  // 预期 1（基线）：版本停在失败待重试——D 与当前 main 真实冲突，修复前后都不得误判已合并
  assert.equal(f_readVersion(f).status, 'failed', '无主依赖与 main 真实冲突时版本应停在失败待重试');
  const rowR = f_readVersion(f).items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '含未合入提交的条目不得标为已合并');
  // 预期 2（本单核心，未修复时红灯）：另一计划的重放记录同样算数——报错不得把 A 点名成
  // 「缺少前置提交」，不出现 A 的短 hash、P 的条目号与「请把该提交加入版本计划」引导
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(!error.includes('缺少前置提交'), `另一计划持有重放记录时不得出现「缺少前置提交」假障碍（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(aHash.slice(0, 8)), `报错不得点名已在 main 上的重放副本提交 ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(p.id), `报错不得出现未入选条目 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得引导把已在 main 上的条目加入计划（实际：${error.slice(0, 240)}）`);
  // 预期 3：报错按真实冲突口径指明失败来源——含无主依赖 D 的短 hash 与「隔离合并冲突」字样
  assert.ok(error.includes(dHash.slice(0, 8)), `报错应指明真实冲突提交（无主依赖 D ${dHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `排除另一计划证据后应按既有真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  // 预期 4：main 树独立核对——重放副本带来的 A 内容与 main 侧独立改动都保留，D 未落盘
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nM-行\n', 'main 应保留重放副本内容与 main 侧独立改动，依赖 D 不得落盘');
  // 预期 5：另一版本计划的记录不被本路径改动（数据不变量）
  const oldAfter = JSON.parse(liteFs.readFileSync(i_versionFile(f_OLD_PLAN_ID), 'utf8'));
  assert.equal(oldAfter.merge?.replays?.[0]?.replayed, aReplay, '另一版本计划的重放记录不得被合并路径改动');
});

/** 场景：SC-05（EXPECT-05）读不到任何版本计划的重放记录时，main 上 cherry-pick -x 的溯源
 * 标记同样算「已进 main」证据——条目 P 的提交 A 经 cherry-pick -x 重放进 main（副本提交信息
 * 自带 cherry picked from commit <A> 标记），任何版本计划都没有 A 的重放记录；main 之后独立
 * 推进。本版条目 R 的提交 X 依赖无单号提交 D，D 重放冲突时依赖查找不得凭「无重放记录」把
 * A 报成「缺少前置提交」，应按真实冲突口径报错。单号：BUG-20261209-002。 */
test('SC-05 main 上的 cherry-pick 溯源标记同样算已进 main 证据', async function test_SC05_main溯源标记同样不算未入选(t) {
  // 输入：看板条目 P（已发布、未入选本版本，提交 A 主题含 P 编号）与 R（入选本版本）；
  // Git：main 基线 → dev 提交 A（lib.js 追加 A-行）→ main 上 cherry-pick -x A（副本提交信息
  // 带溯源标记）→ main 独立追加 M-行 → dev 提交 D（无单号，追加 D-行）→ X（R 的提交）；
  // 当前版本计划 merge.replays 为空、无其他版本计划——全部证据只有 main 上的溯源标记
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, aReplay, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo();
      f_commit('lib.js', '基线\nA-行\n', `feat: 优化决策界面布局 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', aHash]); // -x 保留溯源：副本提交信息含 cherry picked from commit <A>
      aReplay = f_git(['rev-parse', 'HEAD']);
      const marker = f_git(['log', '-1', '--format=%B', aReplay]);
      assert.ok(marker.includes(`cherry picked from commit ${aHash}`), '前置基线：main 副本提交信息应带 cherry-pick -x 溯源标记');
      f_commit('lib.js', '基线\nA-行\nM-行\n', 'chore: main 侧独立推进');
      f_git(['switch', 'dev']);
      f_commit('lib.js', '基线\nA-行\nD-行\n', 'feat: 无单号依赖提交 D');
      dHash = f_git(['rev-parse', 'HEAD']);
      f_commit('lib.js', '基线\nA-行\nD-改\n', 'feat: 条目R修复提交');
      xHash = f_git(['rev-parse', 'HEAD']);
      // 关键差异：当前计划无重放记录、也无其他版本计划——依赖查找只能凭 main 上的溯源标记确认 A 已进 main
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 0（基线核对）：当前计划无重放记录，main 副本带溯源标记且是 main 祖先
  const currentPlan = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  assert.deepEqual(currentPlan.merge?.replays ?? [], [], '前置基线：版本计划不应持有任何重放记录');
  const ancestor = liteChildProcess.spawnSync('git', ['merge-base', '--is-ancestor', aReplay, 'main'], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(ancestor.status, 0, '前置基线：带溯源标记的副本应是 main 祖先');
  // 预期 1（基线）：版本停在失败待重试——D 与当前 main 真实冲突，修复前后都不得误判已合并
  assert.equal(f_readVersion(f).status, 'failed', '无主依赖与 main 真实冲突时版本应停在失败待重试');
  const rowR = f_readVersion(f).items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '含未合入提交的条目不得标为已合并');
  // 预期 2（本单核心，未修复时红灯）：溯源标记同样算证据——报错不得把 A 点名成「缺少前置
  // 提交」，不出现 A 的短 hash、P 的条目号与「请把该提交加入版本计划」引导
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(!error.includes('缺少前置提交'), `main 溯源标记可证 A 已进 main 时不得出现「缺少前置提交」假障碍（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(aHash.slice(0, 8)), `报错不得点名已在 main 上的重放副本提交 ${aHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(p.id), `报错不得出现未入选条目 ${p.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得引导把已在 main 上的条目加入计划（实际：${error.slice(0, 240)}）`);
  // 预期 3：报错按真实冲突口径指明失败来源——含无主依赖 D 的短 hash 与「隔离合并冲突」字样
  assert.ok(error.includes(dHash.slice(0, 8)), `报错应指明真实冲突提交（无主依赖 D ${dHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `凭溯源标记排除后应按既有真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  // 预期 4：main 树独立核对——重放副本带来的 A 内容与 main 侧独立改动都保留，D 未落盘
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nM-行\n', 'main 应保留重放副本内容与 main 侧独立改动，依赖 D 不得落盘');
});
