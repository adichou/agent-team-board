// BUG-20261219-003 发布执行期间界面不自动刷新：真实页面黑盒用例，经 lite 链装配（atb serve +
// 共享浏览器），从发布页签点「发布」按钮驱动生产前后端。覆盖：点发布后进行中的运行自动出现
// （EXPECT-01）、执行期间步骤进度自动更新直至终态（EXPECT-02）、从失败步骤重试后执行进度自动
// 更新直至终态（EXPECT-04，与「发布」走同一启动边界）。启动失败提示（EXPECT-03）为既有行为
// 保留，护栏口径不登记。
// 实现前红灯：doPublishStart / doPublishRetry 都等启动请求返回（服务端十三步执行完才返回）后才
// 拉取发布数据，执行期间界面停在「启动中…」或旧的失败态、进度不出现——SC-01 / SC-02 在「运行
// 进行中界面自动显示进度」、SC-03 在「重试后失败步自动变进行中」断言处失败。
// 红灯断言口径：ATB 红灯核验要求失败诊断是真实断言失败（ERR_ASSERTION），playwright expect 的
// 等待超时（ERR_TEST_FAILURE）不算数——「自动刷新」主断言用观察 helper（f_observeVisible /
// f_observeText，只观测不断言）等待后以 node:assert 断言；其余形态与终态断言沿用 playwright
// expect（红灯路径在主断言处中止，执行不到）。
// 环境边界：npm test 在命令边界打桩并用 Promise 闸门扣住（模拟 dev / main 全量测试的真实耗时，
// 让「执行中」窗口稳定可观察）；npm view / install 按脚本回包，pack / publish 交给环境内建实现
//（本地版本包模式）；git 推送挂测试远端（scripts/tests/lib/publish-remote.mjs）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_item, i_waitPollSettled, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;
// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');
// npm test 有一个失败用例时的 TAP 输出（带真实 npm 运行头噪声；失败用例名带 RERUN-DEMO 标记，
// 供失败用例重跑定位）。首轮发布与重跑共用同一样形：两次都失败时 dev 全量测试步以失败收尾。
const f_TAP_FAIL = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  'ok 2 - 用例 2',
  'not ok 3 - SC-RERUN-DEMO 失败示例用例',
  '  ---',
  "  error: 'Expected values to be strictly equal:'",
  '  ...',
  'ok 4 - 用例 4',
  '1..4',
  '# tests 4',
  '# pass 3',
  '# fail 1',
].join('\n');

// Promise 闸门：扣住 npm test 回包，模拟全量测试的真实耗时，让「执行中」窗口稳定可观察。
function f_gate() {
  let open = () => {};
  const promise = new Promise((resolve) => { open = resolve; });
  return { promise, open };
}

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 真实提交
// 进 main（dev 指向同一提交并检出）；npm test 第 1 / 2 次调用分别被 gate1 / gate2 扣住（dev 与
// main 全量测试），放行后回 TAP 全过；git 推送挂测试远端。failFirstTest 为 true 时首轮发布的
// dev 全量测试立即回失败 TAP、失败用例重跑仍失败（运行以失败收尾），此后第 3 / 4 次调用（重试
// 的 dev 与 main 全量测试）才分别被 gate1 / gate2 扣住。返回 fixture 并附带两个闸门。
async function f_openReleasePane(t, { failFirstTest = false } = {}) {
  const gate1 = f_gate();
  const gate2 = f_gate();
  let remote = null;
  const f = await i_openBuild(t, { versions: [f_VERSION], git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    let testCalls = 0;
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION.version}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) {
        testCalls += 1;
        if (failFirstTest) {
          if (testCalls <= 2) return { status: 1, stdout: f_TAP_FAIL, stderr: '' }; // 首轮：dev 全量测试失败且重跑仍未通过
          if (testCalls === 3) await gate1.promise; // 重试：dev 全量测试，闸门扣住
          else await gate2.promise; // 重试：main 全量测试，闸门扣住
          return { status: 0, stdout: f_TAP_PASS, stderr: '' };
        }
        if (testCalls === 1) await gate1.promise; // dev 全量测试：闸门扣住
        else if (testCalls === 2) await gate2.promise; // main 全量测试：闸门扣住
        return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      }
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(f_VERSION.version));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(f_VERSION.version));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  f.gates = [gate1, gate2];
  f.remote = remote;
  // 断言失败中断用例时兜底放行闸门，避免在途发布跨用例残留；正常路径用例结尾已放行并等落定。
  t.after(async () => {
    f.gates.forEach((gate) => gate.open());
    try {
      await expect.poll(() => { const { run } = f_readRun(f); return run ? run.status : 'missing'; }, { timeout: 10_000, message: '兜底放行后发布运行应收尾' }).toMatch(/^(succeeded|failed|canceled|missing)$/);
    } catch (error) {
      console.warn(`兜底收尾未观察到运行终态（不追加断言失败）：${error?.message}`);
    }
  });
  return f;
}

// 读取发布运行记录（内存卷 run.json 落盘事实）。runs 目录缺失（运行未创建）或为空时返回 null。
function f_readRun(f) {
  let ids = [];
  try { ids = liteFs.readdirSync(f_RUNS_ROOT); } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return { id: null, run: null };
  }
  if (!ids.length) return { id: null, run: null };
  try {
    return { id: ids[0], run: JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${ids[0]}/run.json`, 'utf8')) };
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return { id: ids[0], run: null };
  }
}

// 等服务端事实：运行创建并启动到指定步骤（闸门扣住 npm test，状态稳定）。返回运行编号。
async function f_waitRunAtStep(f, stepKey) {
  await expect.poll(() => {
    const { run } = f_readRun(f);
    if (!run) return 'missing';
    const step = (run.steps || []).find((s) => s.key === stepKey);
    return run.status === 'running' && step?.status === 'running' ? 'at-step' : 'pending';
  }, { timeout: 20_000, message: `发布运行应启动并执行到 ${stepKey}（npm test 闸门扣住期间状态稳定）` }).toBe('at-step');
  return f_readRun(f).id;
}

// 等服务端事实：两步全量测试的执行形态（dev-test 已完成、main-test 进行中——闸门 2 扣住期间稳定）。
async function f_waitRunAdvanced(f) {
  await expect.poll(() => {
    const { run } = f_readRun(f);
    if (!run) return 'missing';
    const dev = (run.steps || []).find((s) => s.key === 'dev-test');
    const main = (run.steps || []).find((s) => s.key === 'main-test');
    return run.status === 'running' && dev?.status === 'done' && main?.status === 'running' ? 'advanced' : 'pending';
  }, { timeout: 20_000, message: '放行 dev 全量测试后，运行应推进到 main 全量测试（闸门 2 扣住期间状态稳定）' }).toBe('advanced');
}

// 放行全部闸门并等运行收尾、启动请求落账，避免在途发布跨用例残留。
async function f_releaseGatesAndSettle(f) {
  f.gates.forEach((gate) => gate.open());
  await expect.poll(() => {
    const { run } = f_readRun(f);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '放行后发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  await i_waitPollSettled(f);
}

// 页面文档时间原点（每次导航都会变化）：对比点击前后的取值即可证明页面没有重载。
function f_timeOrigin(f) {
  return f.page.evaluate(() => performance.timeOrigin);
}

// 观测：在时限内等元素可见（playwright 自动等待真实页面状态，无固定睡眠），返回是否等到。
// 只观测不断言——断言本体是用例里的 node:assert（红灯失败以 ERR_ASSERTION 落进诊断；playwright
// expect 的等待超时是 ERR_TEST_FAILURE，不满足 ATB 红灯核验对真实断言失败的要求）。
async function f_observeVisible(locator, timeout = 10_000) {
  try {
    await locator.waitFor({ state: 'visible', timeout });
    return true;
  } catch { return false; }
}

// 观测：在时限内等元素文本出现期望值（hasText 为包含语义的等待信号，精确相等交给用例断言），
// 返回最后实得文本（null = 元素不存在）。窗口内未等到是预期分支——超时在 promise 拒绝分支显式
// 转为「未等到」，不进 catch 块；实得文本由用例断言判非。
async function f_observeText(locator, expected, timeout = 10_000) {
  await locator.filter({ hasText: expected }).waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  return locator.textContent({ timeout: 1_000 }).then((text) => text?.trim() ?? null, () => null);
}

/**
 * 场景：点「发布」后无需手动刷新，发布页签自动出现进行中的发布运行（EXPECT-01）。
 * 输入：【文件】可发布版本计划（2.0.2，已提交 dev / main）；【界面】发布页签点「发布」；
 * 【边界】npm test 闸门扣住 dev 全量测试，运行稳定停在执行中。【操作】点发布后只等页面自动
 * 更新，不点「刷新」、不重载页面。
 * 预期 1：动作清单自动出现，dev 全量测试步显示「进行中」。
 * 预期 2：「发布」按钮自动变「发布中…」禁用态；「取消发布」入口自动出现。
 * 预期 3：页面未重载（点击前后文档时间原点一致）——观察到的更新是页面自动刷新的结果。
 * 实现前红灯：执行期间界面停在「启动中…」、清单不出现，「清单应自动出现」断言失败（等待窗口
 * 内仍不可见，ERR_ASSERTION）。
 * 单号：BUG-20261219-003
 */
test('SC-01 点发布后进行中的运行自动出现', async function testReleaseProgressAppearsAutomatically(t) {
  const f = await f_openReleasePane(t);
  await f.page.locator('#buildView .rel-detail').waitFor();
  // 输入：切到发布页签，等首次发布数据装载完成（运行记录为空的基线）
  await f.page.locator('[data-step="release"]').click();
  const startBtn = f.page.locator('[data-rel-start]');
  await expect(startBtn, '发布页签应显示「发布」按钮').toBeVisible();
  await expect(startBtn, '基线：未启动前发布按钮应可点且文案为「发布」').toHaveText('发布');
  await expect(f.page.locator('#buildView'), '基线：启动前清单区域应显示还没有发布记录').toContainText('还没有发布记录');
  // 记录页面文档时间原点：断言阶段复查它未变化，证明观察到的更新不是页面重载带来的
  const timeOriginAtClick = await f_timeOrigin(f);
  // 输入：点「发布」启动一键发布（npm test 被闸门扣住，执行中窗口稳定）
  await startBtn.click();
  await f_waitRunAtStep(f, 'dev-test');
  // 预期 1：动作清单自动出现，dev 全量测试步显示「进行中」（不点刷新、不重载）
  assert.ok(await f_observeVisible(f.page.locator('.rel-steps')), '点发布后动作清单应自动出现（无需手动刷新）——等待窗口内清单仍不可见');
  assert.equal(await f_observeText(f.page.locator('[data-rel-step="dev-test"] .st'), '进行中'), '进行中', 'dev 全量测试步应自动显示「进行中」');
  // 预期 2：按钮自动变「发布中…」禁用；「取消发布」自动出现
  await expect(startBtn, '发布按钮应自动变「发布中…」').toHaveText('发布中…', { timeout: 10_000 });
  await expect(startBtn, '执行中发布按钮应禁用').toBeDisabled();
  await expect(f.page.locator('[data-rel-cancel]'), '执行中「取消发布」入口应自动出现').toBeVisible();
  // 预期 3：页面未重载（文档时间原点未变化）
  assert.equal(await f_timeOrigin(f), timeOriginAtClick, '观察期间页面不应重载（重载会更换文档时间原点）');
  // 收尾：放行闸门等运行收尾并落账，不在途残留
  await f_releaseGatesAndSettle(f);
});

/**
 * 场景：执行期间步骤进度自动更新直至终态（EXPECT-02）——放行 dev 全量测试后，运行推进到
 * main 全量测试，页面在无手动刷新的情况下自动显示新的执行位置；放行 main 后自动显示成功终态。
 * 输入：【文件】可发布版本计划；【界面】发布页签点「发布」；【边界】npm test 两次调用分别被
 * 两个闸门扣住。【操作】点发布、放行闸门 1、放行闸门 2，全程不点「刷新」、不重载页面。
 * 预期 1：执行位置变化自动上屏：dev 全量测试步自动变「已完成」，main 全量测试步自动显示「进行中」。
 * 预期 2：放行 main 后运行收尾，页面自动显示「发布成功」终态，按钮恢复「发布」可点。
 * 实现前红灯：执行期间界面无任何进度显示，「进行中」断言失败（等待窗口内元素不存在，ERR_ASSERTION）。
 * 单号：BUG-20261219-003
 */
test('SC-02 执行期间步骤进度自动更新直至终态', async function testReleaseProgressUpdatesAutomatically(t) {
  const f = await f_openReleasePane(t);
  await f.page.locator('#buildView .rel-detail').waitFor();
  // 输入：切到发布页签、点「发布」，运行停在 dev 全量测试（闸门 1 扣住）
  await f.page.locator('[data-step="release"]').click();
  const startBtn = f.page.locator('[data-rel-start]');
  await expect(startBtn, '发布页签应显示「发布」按钮').toBeVisible();
  const timeOriginAtClick = await f_timeOrigin(f);
  await startBtn.click();
  await f_waitRunAtStep(f, 'dev-test');
  // 基线：进行中的运行自动可见（EXPECT-01 的前置；实现前红灯在本断言失败）
  assert.equal(await f_observeText(f.page.locator('[data-rel-step="dev-test"] .st'), '进行中'), '进行中', 'dev 全量测试步应自动显示「进行中」（无需手动刷新）');
  // 输入：放行闸门 1，运行推进到 main 全量测试（闸门 2 扣住）
  await f.gates[0].open();
  await f_waitRunAdvanced(f);
  // 预期 1：执行位置变化自动上屏（不点刷新、不重载）
  await expect(f.page.locator('[data-rel-step="main-test"] .st'), 'main 全量测试步应自动显示「进行中」（无需手动刷新）').toHaveText('进行中', { timeout: 20_000 });
  await expect(f.page.locator('[data-rel-step="dev-test"] .st'), 'dev 全量测试步应自动变「已完成」').toHaveText('已完成', { timeout: 10_000 });
  assert.equal(await f_timeOrigin(f), timeOriginAtClick, '观察期间页面不应重载（重载会更换文档时间原点）');
  // 输入：放行闸门 2，运行执行到成功收尾
  await f.gates[1].open();
  // 预期 2：终态自动上屏：发布成功提示出现，按钮恢复「发布」可点
  await expect(f.page.locator('#buildView'), '运行成功后页面应自动显示发布成功终态（无需手动刷新）').toContainText('发布成功', { timeout: 20_000 });
  await expect(startBtn, '终态后发布按钮应恢复「发布」可点').toHaveText('发布', { timeout: 10_000 });
  await expect(startBtn, '终态后发布按钮应可点').toBeEnabled();
  // 收尾：确认请求全部落账，不在途残留
  await i_waitPollSettled(f);
});

/**
 * 场景：「从失败步骤重试」走与「发布」相同的启动边界（EXPECT-04）——失败收尾后点重试，重试
 * 执行期间页面在无手动刷新的情况下自动从旧的失败态切换为进行中的运行；重试收尾后自动显示终态。
 * 输入：【文件】可发布版本计划，首轮发布 dev 全量测试失败（失败用例重跑仍失败）；【界面】发布
 * 页签先点「发布」等运行失败收尾，再点「从失败步骤重试」；【边界】重试的 dev 全量测试被闸门 1
 * 扣住、main 全量测试被闸门 2 扣住。【操作】点重试、放行闸门 1、放行闸门 2，全程不点「刷新」、
 * 不重载页面。
 * 预期 1：重试执行中自动上屏——dev 全量测试步自动从「失败」变「进行中」，发布按钮自动变
 * 「发布中…」禁用，「取消发布」入口自动出现，旧的失败原因条自动消失。
 * 预期 2：执行位置变化自动上屏（dev 步变「已完成」、main 步「进行中」）；全部放行后页面自动
 * 显示「发布成功」终态，按钮恢复「发布」可点。
 * 预期 3：页面未重载（点击前后文档时间原点一致）——观察到的更新是页面自动刷新的结果。
 * 实现前红灯：doPublishRetry 等重试请求返回（服务端执行完才返回）后才拉取发布数据，重试执行
 * 期间界面停在旧的失败态，「进行中」断言失败（等待窗口内实得「失败」，ERR_ASSERTION）。
 * 单号：BUG-20261219-003
 */
test('SC-03 从失败步骤重试后执行进度自动更新直至终态', async function testRetryProgressUpdatesAutomatically(t) {
  const f = await f_openReleasePane(t, { failFirstTest: true });
  await f.page.locator('#buildView .rel-detail').waitFor();
  // 输入：切到发布页签，点「发布」，首轮发布在 dev 全量测试失败收尾（失败 TAP 即回，无闸门）
  await f.page.locator('[data-step="release"]').click();
  const startBtn = f.page.locator('[data-rel-start]');
  await expect(startBtn, '发布页签应显示「发布」按钮').toBeVisible();
  await startBtn.click();
  await expect.poll(() => { const { run } = f_readRun(f); return run ? run.status : 'missing'; }, { timeout: 30_000, message: '首轮发布应以失败收尾（dev 全量测试失败且失败用例重跑仍未通过）' }).toBe('failed');
  // 基线：失败态自动可见（失败运行随启动请求返回后的既有刷新链路上屏）——重试按钮、失败原因、失败步骤
  const retryBtn = f.page.locator('[data-rel-retry]');
  await expect(retryBtn, '失败后「从失败步骤重试」按钮应出现').toBeVisible({ timeout: 20_000 });
  await expect(f.page.locator('#buildView'), '失败原因条应显示').toContainText('发布失败：');
  await expect(f.page.locator('[data-rel-step="dev-test"] .st'), '基线：dev 全量测试步应显示「失败」').toHaveText('失败');
  const timeOriginAtRetry = await f_timeOrigin(f);
  // 输入：点「从失败步骤重试」启动续跑（重试的 dev 全量测试被闸门 1 扣住，执行中窗口稳定）
  await retryBtn.click();
  await f_waitRunAtStep(f, 'dev-test');
  // 预期 1：重试执行中自动上屏（不点刷新、不重载）
  assert.equal(await f_observeText(f.page.locator('[data-rel-step="dev-test"] .st'), '进行中'), '进行中', '重试后 dev 全量测试步应自动从「失败」变「进行中」（无需手动刷新）');
  await expect(startBtn, '重试执行中发布按钮应自动变「发布中…」').toHaveText('发布中…', { timeout: 10_000 });
  await expect(startBtn, '重试执行中发布按钮应禁用').toBeDisabled();
  await expect(f.page.locator('[data-rel-cancel]'), '重试执行中「取消发布」入口应自动出现').toBeVisible();
  await expect(f.page.locator('#buildView'), '重试执行中旧的失败原因条应自动消失').not.toContainText('发布失败：');
  // 预期 3：页面未重载（文档时间原点未变化）
  assert.equal(await f_timeOrigin(f), timeOriginAtRetry, '观察期间页面不应重载（重载会更换文档时间原点）');
  // 输入：放行闸门 1，运行推进到 main 全量测试（闸门 2 扣住）；再放行闸门 2 收尾
  await f.gates[0].open();
  await f_waitRunAdvanced(f);
  await expect(f.page.locator('[data-rel-step="main-test"] .st'), '重试执行中 main 全量测试步应自动显示「进行中」（无需手动刷新）').toHaveText('进行中', { timeout: 20_000 });
  await expect(f.page.locator('[data-rel-step="dev-test"] .st'), 'dev 全量测试步应自动变「已完成」').toHaveText('已完成', { timeout: 10_000 });
  await f.gates[1].open();
  // 预期 2：重试收尾终态自动上屏：发布成功提示出现，按钮恢复「发布」可点
  await expect(f.page.locator('#buildView'), '重试成功后页面应自动显示发布成功终态（无需手动刷新）').toContainText('发布成功', { timeout: 20_000 });
  await expect(startBtn, '终态后发布按钮应恢复「发布」可点').toHaveText('发布', { timeout: 10_000 });
  await expect(startBtn, '终态后发布按钮应可点').toBeEnabled();
  // 收尾：确认请求全部落账，不在途残留
  await i_waitPollSettled(f);
});
