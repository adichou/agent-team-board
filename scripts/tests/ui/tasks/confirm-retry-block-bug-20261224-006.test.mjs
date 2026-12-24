// BUG-20261224-006 红灯用例：合回重试（「确认并继续」）被 ESLint 配置受保护拦截挡回时，拦截结果
// 必须回写确认记录（protectedBlock），看板据此展示受保护差异表并把按钮换为「确认合回」，人工确认
// 后以 allowProtected 重入合回成功。当前缺陷：重试拦截只写工作区运行记录（worktree.mjs
// f_mergeBackAsync），确认记录始终不带块，人工没有任何确认合回入口，条目永久卡在待确认。
// 真实页面黑盒：lite 装配（内存卷 + 真实服务端 + 模拟 Agent 领取/上报 + lite git），ESLint 在 npm
// 进程边界以官方 Linter 真实校验工作区配置与源文件。红灯口径：等待回填的 poll 超时由用例捕获后
// 以 assert 失败收口（ERR_ASSERTION），不让等待超时本身充当失败形态。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { expect } from '@playwright/test';
import { Linter } from 'eslint';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_readState } from '../../lib/lite-board.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';

const f_OWNER = 'confirm-retry-block';
const f_CONFIG = 'eslint.config.mjs';
const f_BROKEN = 'src/broken.js';
const f_CONFIG_PREFIX = 'export default ';
// dev 基线配置检查 todo；工作区版改查 fixme——改 ESLint 配置本身即受保护改动（BUG-20261224-001）。
const f_DEV_CONFIG = [{ rules: { 'no-warning-comments': ['error', { terms: ['todo'] }] } }];
const f_NEW_CONFIG = [{ rules: { 'no-warning-comments': ['error', { terms: ['fixme'] }] } }];
// 首轮让合回前验证 lint 失败的违规内容（fixme 注释命中工作区版配置）与修好后的内容。
const f_DIRTY = '// fixme 待修复的违规注释\nexport const broken = 1;\n';
const f_FIXED = 'export const broken = 1;\n';

function f_configModule(config) {
  return `${f_CONFIG_PREFIX}${JSON.stringify(config)}\n`;
}

// 在 npm 进程边界接入真实 ESLint：按生效配置校验 src/broken.js；依赖安装即时成功（无依赖变更，
// 合回结束的轮次不拉真实进程）。返回调用账本供用例核对 lint 真实执行。
function f_trackLint(t) {
  const observed = [];
  const linter = new Linter();
  mgr.command('npm').t_onRun(({ argv, options }) => {
    if (argv[0] === 'install') return { status: 0, stdout: '', stderr: '' };
    if (argv[0] !== 'run' || argv[1] !== 'lint') return undefined;
    const cwd = options.cwd;
    let messages = [];
    try {
      const config = JSON.parse(fs.readFileSync(path.join(cwd, f_CONFIG), 'utf8').slice(f_CONFIG_PREFIX.length));
      messages = linter.verify(fs.readFileSync(path.join(cwd, f_BROKEN), 'utf8'), config);
    } catch (e) {
      messages = [{ message: `lint 环境读取失败（配置或被检文件不可读）：${e.message}` }];
    }
    observed.push({ cwd, failed: messages.length > 0 });
    return { status: Number(messages.length > 0), stdout: '', stderr: messages.map((m) => `${f_BROKEN}:1:1 error ${m.message}\n`).join('') };
  });
  t.after(() => mgr.command('npm').t_onRun(null));
  return observed;
}

// 准备（不藏断言）：真实领取检出工作区，写入「ESLint 配置改动 + 普通文件」后上报。dirtyBroken 为真
// 时普通文件首版带 fixme 违规——合回前验证 lint 失败、首次挂起不带受保护块（本单缺陷前提）；
// 为假时首版干净——首次挂起即受保护拦截（REQ-20261220-004 既有形态）。返回原始结果由用例断言。
async function f_scene(t, { dirtyBroken }) {
  const item = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [item] }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'), `${JSON.stringify({
    name: 'fixture', version: '1.0.0', type: 'module', scripts: { lint: 'eslint . --max-warnings 0' },
  })}\n`);
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, f_CONFIG), f_configModule(f_DEV_CONFIG));
  f.environment.git.i_run(['add', '--', 'package.json', f_CONFIG]);
  const baseline = f.environment.git.i_run(['commit', '-m', 'chore: 重试拦截测试基线']);
  const before = f.environment.git.i_log().length;
  const claim = await agent.run(['claim', item.id, '--by', f_OWNER]);
  const { worktree } = await agent.json(['show', item.id]);
  const wt = worktree?.path;
  fs.writeFileSync(path.join(wt, f_CONFIG), f_configModule(f_NEW_CONFIG));
  fs.mkdirSync(path.join(wt, 'src'), { recursive: true });
  fs.writeFileSync(path.join(wt, f_BROKEN), dirtyBroken ? f_DIRTY : f_FIXED);
  f_trackLint(t);
  const report = await agent.run(['report', item.id, '--framework', 'node:test', '--summary', '重试拦截挂起', '--by', f_OWNER]);
  await f.page.reload();
  return { f, item, agent, wt, baseline, before, claim, report };
}

// 在条目工作区提交一版 src/broken.js 内容（真实开发动作：修好 lint / 重新弄脏）。
// lite git 按 pathspec 口径装配：add 与 commit 都显式携带路径（不带 pathspec 的 -A 不生效）。
function f_commitBroken(wt, content, message) {
  fs.writeFileSync(path.join(wt, f_BROKEN), content);
  const wtGit = i_gitFace(wt);
  const added = wtGit.i_run(['add', '--', f_BROKEN]);
  if (added.status !== 0) throw new Error(`工作区暂存应成功：${added.stderr}`);
  const committed = wtGit.i_run(['commit', '-m', message, '--', f_BROKEN]);
  if (committed.status !== 0) throw new Error(`工作区提交应成功：${committed.stderr || committed.stdout}`);
}

// 观测：轮询确认详情直到受保护块出现（真实完成信号：确认任务结束后的详情回读）。缺陷下块永不
// 出现、poll 超时——由调用方捕获后以 assert 收口，不把超时当红灯形态。
async function f_waitProtectedBlock(agent, id, timeoutMs = 20_000) {
  try {
    await expect.poll(async () => Boolean((await agent.json(['confirm', 'show', id]))?.protectedBlock),
      { timeout: timeoutMs, intervals: [500], message: '确认记录应带上受保护块 protectedBlock' }).toBe(true);
    return true;
  } catch {
    return false;
  }
}

// 观测：轮询确认详情直到核验原因里出现指定片段（拦截 / lint 失败落账）。
async function f_waitVerifyReason(agent, id, needle, timeoutMs = 20_000) {
  try {
    await expect.poll(async () => ((await agent.json(['confirm', 'show', id]))?.verify?.reasons || [])
      .some((r) => String(r).includes(needle)), { timeout: timeoutMs, intervals: [500], message: `核验原因应出现：${needle}` }).toBe(true);
    return true;
  } catch {
    return false;
  }
}

// 观测：轮询确认面板主按钮文案到达目标（确认并继续 / 确认合回 / 已确认合回）。面板在确认任务
// 结束后自动回读详情重渲染；渲染中按钮可能短暂不存在，读不到按空串重试。
async function f_waitPanelButton(page, text, timeoutMs = 20_000) {
  const btn = page.locator('#confirmContinueBtn');
  try {
    await expect.poll(async () => {
      const seen = await btn.innerText().catch(() => '');
      return seen === text;
    }, { timeout: timeoutMs, intervals: [500], message: `确认面板主按钮应显示：${text}` }).toBe(true);
    return true;
  } catch {
    return false;
  }
}

/**
 * 场景：EXPECT-01——先因 lint 失败挂起（确认记录不带受保护块），修好后点「确认并继续」，重试被
 * ESLint 配置拦截时确认记录必须同步带上受保护块，面板随之出现差异表与「确认合回」按钮。
 * 输入：【工作区】eslint.config.mjs 改查 fixme + src/broken.js 带 fixme 违规；上报（首次挂起原
 * 因 lint 失败）→ 工作区修好 lint 并提交 → 看板点「确认并继续」触发重试合回。
 * 预期：确认记录 protectedBlock 列出 eslint.config.mjs（+1 −1）与普通改动 src/broken.js，
 * listPath 为 null（内置确认无清单）、unparsable 为 false；核验原因注明 ESLint 拦截；面板按钮
 * 变为「确认合回」并出现受保护差异表；dev 仍无本单提交、条目保持开发中。
 * 单号：BUG-20261224-006（EXPECT-01）。
 */
test('SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块', async function testRetryInterceptionWritesProtectedBlockToRecord(t) {
  // 输入：造「先 lint 失败挂起」现场并修好 lint
  const s = await f_scene(t, { dirtyBroken: true });
  // 前置基线：首次挂起成立且确认记录不带受保护块（缺陷前提，也是「普通失败不写块」的既有口径）
  assert.equal(s.baseline.status, 0, `前置：项目基线应提交成功：${s.baseline.stderr}`);
  assert.equal(s.claim.code, 0, `前置：应认领成功：${s.claim.err || s.claim.out}`);
  assert.equal(s.report.code, 0, `前置：上报应完成（收口被拦不等于上报失败）：${s.report.err || s.report.out}`);
  assert.equal(s.f.environment.git.i_log().length, s.before, '首次挂起（lint 失败）时 dev 不应有本单提交');
  assert.equal(i_readState(s.f, s.item.id).status, 'in-progress', '条目应停在开发中等待人工确认');
  const d0 = await s.agent.json(['confirm', 'show', s.item.id]);
  assert.equal(d0.protectedBlock ?? null, null, '首次挂起原因是合回前验证 lint 失败，确认记录不应带受保护块');
  assert.match(String(d0.reason || ''), /合回前验证失败/, `首次挂起原因应是合回前验证失败：${d0.reason}`);
  f_commitBroken(s.wt, f_FIXED, 'fix: 修复合回前验证的 lint 违规');
  // 操作：打开确认面板点「确认并继续」→ 重试合回被受保护拦截
  await s.f.page.locator(`[data-confirm-panel="${s.item.id}"]`).click();
  const btn = s.f.page.locator('#confirmContinueBtn');
  await expect(btn, '记录不带受保护块时按钮应是「确认并继续」').toHaveText('确认并继续', { timeout: 5_000 });
  await btn.click();
  // 预期 1：确认记录同步带上受保护块（红灯：拦截结果只写工作区记录，确认记录始终为空）
  const blocked = await f_waitProtectedBlock(s.agent, s.item.id);
  if (!blocked) {
    const now = await s.agent.json(['confirm', 'show', s.item.id]);
    assert.ok(blocked, `重试被 ESLint 配置拦截后确认记录应带上受保护块 protectedBlock（BUG-20261224-006：拦截结果只写入工作区运行记录，确认记录为空导致人工无确认合回入口）。重试确已发生并被拦截的旁证——核验原因：${JSON.stringify(now.verify?.reasons || [])}；确认记录 protectedBlock：${JSON.stringify(now.protectedBlock ?? null)}`);
  }
  const d1 = await s.agent.json(['confirm', 'show', s.item.id]);
  const pb = d1.protectedBlock;
  assert.equal(pb.listPath ?? null, null, 'ESLint 配置内置确认没有清单，listPath 应为 null');
  assert.equal(Boolean(pb.unparsable), false, '本次拦截与清单无关，unparsable 应为 false');
  const cfgRow = (pb.files || []).find((x) => x.path === f_CONFIG);
  assert.ok(cfgRow, `受保护文件应列出 eslint.config.mjs：${JSON.stringify(pb.files)}`);
  assert.equal(cfgRow.kind, '修改', 'eslint.config.mjs 的变更类型应为修改');
  assert.equal(cfgRow.adds, 1, '差异摘要应给出新增 1 行');
  assert.equal(cfgRow.dels, 1, '差异摘要应给出删除 1 行');
  assert.ok((pb.others || []).includes(f_BROKEN), `普通改动应列出 src/broken.js：${JSON.stringify(pb.others)}`);
  assert.ok((d1.verify?.reasons || []).some((r) => String(r).includes('ESLint 配置')), `核验原因应注明被 ESLint 配置拦截：${JSON.stringify(d1.verify?.reasons)}`);
  // 预期 2：面板自动呈现受保护差异表并把按钮换为「确认合回」（既有渲染按 d.protectedBlock 出牌）
  const merged = await f_waitPanelButton(s.f.page, '确认合回');
  assert.ok(merged, '确认记录带受保护块后面板主按钮应变为「确认合回」（BUG-20261224-006）');
  await expect(s.f.page.locator('#confirmForm'), '面板应展示受保护改动提示条').toContainText('ESLint 配置');
  await expect(s.f.page.locator('#confirmForm'), '面板应列出受保护文件 eslint.config.mjs').toContainText(f_CONFIG);
  await expect(s.f.page.locator('#confirmForm'), '面板应列出普通改动 src/broken.js').toContainText(f_BROKEN);
  // 预期 3：拦截挡回的现场不变——dev 无本单提交、条目保持开发中
  assert.equal(s.f.environment.git.i_log().length, s.before, '确认合回之前 dev 不得写入本单改动');
  assert.equal(i_readState(s.f, s.item.id).status, 'in-progress', '重试被拦截后条目应保持开发中');
});

/**
 * 场景：EXPECT-02——记录带受保护块后，人工点「确认合回」以 allowProtected 重入：越过拦截、其余
 * 核验照常，合回成功闭环。
 * 输入：同 SC-01 现场推进到「确认记录已带块」；点「确认合回」。
 * 预期：条目落已合入、dev 的 eslint.config.mjs 为工作区版（fixme 口径）、确认记录 resolved 且
 * 补交账目记录合回提交、条目历史留痕「确认合回受保护改动（受保护文件 eslint.config.mjs …）」。
 * 单号：BUG-20261224-006（EXPECT-02）。
 */
test('SC-02 确认合回以 allowProtected 重入并成功合回', async function testConfirmMergeBackReentersWithAllowProtected(t) {
  // 输入：造「先 lint 失败 → 修好 → 重试被拦截带块」现场
  const s = await f_scene(t, { dirtyBroken: true });
  assert.equal(s.report.code, 0, `前置：上报应完成：${s.report.err || s.report.out}`);
  const d0 = await s.agent.json(['confirm', 'show', s.item.id]);
  assert.equal(d0.protectedBlock ?? null, null, '前置：首次挂起不应带受保护块');
  f_commitBroken(s.wt, f_FIXED, 'fix: 修复合回前验证的 lint 违规');
  await s.f.page.locator(`[data-confirm-panel="${s.item.id}"]`).click();
  await s.f.page.locator('#confirmContinueBtn').click();
  const blocked = await f_waitProtectedBlock(s.agent, s.item.id);
  if (!blocked) {
    const now = await s.agent.json(['confirm', 'show', s.item.id]);
    assert.ok(blocked, `前置：重试被拦截后确认记录应带受保护块（BUG-20261224-006 修复前提）。重试确已发生并被拦截的旁证——核验原因：${JSON.stringify(now.verify?.reasons || [])}；确认记录 protectedBlock：${JSON.stringify(now.protectedBlock ?? null)}`);
  }
  const shown = await f_waitPanelButton(s.f.page, '确认合回');
  assert.ok(shown, '前置：面板按钮应已变为「确认合回」');
  // 操作：人工看过差异后点「确认合回」
  await s.f.page.locator('#confirmContinueBtn').click();
  // 预期 1：allowProtected 重入越过拦截、其余核验照常——条目真实落已合入
  const done = await f_pollTrue(async () => i_readState(s.f, s.item.id).status === 'merged');
  assert.ok(done, '确认合回后条目应越过拦截真实合回、状态落为已合入（BUG-20261224-006：无块时重入会再次被拦截、条目永远停在开发中）');
  // 预期 2：dev 落入工作区版 ESLint 配置（确认过的改动才进 dev）
  const devConfig = s.f.environment.git.i_run(['show', `dev:${f_CONFIG}`]);
  assert.equal(devConfig.status, 0, `前置：dev 上应能读到 eslint.config.mjs：${devConfig.stderr}`);
  assert.equal(devConfig.stdout, f_configModule(f_NEW_CONFIG), 'dev 应收录工作区版 ESLint 配置（人工确认合回的改动）');
  // 预期 3：确认记录闭环、账目与留痕齐全
  const d2 = await s.agent.json(['confirm', 'show', s.item.id]);
  assert.equal(d2.state, 'resolved', `确认记录应闭环为已确认恢复：${d2.state}`);
  assert.ok((d2.supplementCommits || []).length >= 1, `合回提交应记入补交账目：${JSON.stringify(d2.supplementCommits)}`);
  const history = JSON.stringify(i_readState(s.f, s.item.id).history || []);
  assert.match(history, /确认合回受保护改动/, '条目历史应留痕人工确认合回受保护改动');
  assert.match(history, /eslint\.config\.mjs/, '留痕应点名受保护文件 eslint.config.mjs');
});

/**
 * 场景：EXPECT-03 回归护栏（REQ-20261220-004）——首次即因 ESLint 配置拦截挂起的既有流程不变：
 * 声明即带块、确认合回重入中因 lint 仍失败（非受保护原因）挂起时确认记录不丢块，修好后再次确认
 * 合回成功。守住本单修复不碰既有通道、非受保护失败不清块。
 * 输入：【工作区】配置改动 + 干净的 src/broken.js（首验通过、首次挂起即拦截）→ 点「确认合回」
 * 前把 broken.js 弄脏并提交（重试 lint 失败）→ 修好后再点一次。
 * 预期：首次详情即带受保护块、按钮为「确认合回」；lint 失败后块保留、按钮不变、原因注明合回前
 * 验证失败；修好后重入成功、条目已合入。
 * 单号：BUG-20261224-006（EXPECT-03 回归守护 REQ-20261220-004，不随本单红灯登记）。
 */
test('护栏 首次拦截挂起的既有流程不回归、非受保护失败不丢块', async function testFirstSuspensionBlockSurvivesNonProtectedRetryFailure(t) {
  // 输入：首次挂起即受保护拦截的现场
  const s = await f_scene(t, { dirtyBroken: false });
  assert.equal(s.report.code, 0, `前置：上报应完成：${s.report.err || s.report.out}`);
  const d0 = await s.agent.json(['confirm', 'show', s.item.id]);
  assert.ok(d0.protectedBlock, `前置：首次即拦截的挂起应声明即带受保护块：${JSON.stringify(d0.protectedBlock)}`);
  await s.f.page.locator(`[data-confirm-panel="${s.item.id}"]`).click();
  const first = await f_waitPanelButton(s.f.page, '确认合回', 5_000);
  assert.ok(first, '前置：首次拦截挂起的面板按钮应是「确认合回」');
  // 操作：重试前弄脏 lint（非受保护的失败源），点「确认合回」
  f_commitBroken(s.wt, f_DIRTY, 'fix: 引入待修的 lint 违规');
  await s.f.page.locator('#confirmContinueBtn').click();
  const lintFailed = await f_waitVerifyReason(s.agent, s.item.id, '合回前验证失败');
  assert.ok(lintFailed, '重试应因合回前验证（lint）失败而挡回');
  // 预期 1：非受保护失败不清块——确认记录保留受保护块，按钮保持「确认合回」
  const d1 = await s.agent.json(['confirm', 'show', s.item.id]);
  assert.ok(d1.protectedBlock, '重试因 lint 失败挡回后确认记录不得丢失受保护块（EXPECT-03）');
  assert.equal(i_readState(s.f, s.item.id).status, 'in-progress', 'lint 失败挡回后条目应保持开发中');
  const kept = await f_waitPanelButton(s.f.page, '确认合回');
  assert.ok(kept, '块保留时面板按钮应保持「确认合回」');
  // 操作：修好 lint 后再次确认合回
  f_commitBroken(s.wt, f_FIXED, 'fix: 修好 lint 违规');
  await s.f.page.locator('#confirmContinueBtn').click();
  // 预期 2：既有通道完整走通——条目真实合回
  const done = await f_pollTrue(async () => i_readState(s.f, s.item.id).status === 'merged');
  assert.ok(done, '修好后再次确认合回应成功、条目落为已合入（REQ-20261220-004 既有流程）');
});

// 工具已并入各用例；以下为通用观测。
// 观测：通用轮询（条件转布尔；超时由调用方以 assert 收口）。
async function f_pollTrue(poll, timeoutMs = 30_000) {
  try {
    await expect.poll(poll, { timeout: timeoutMs, intervals: [500], message: '轮询条件应在时限内成立' }).toBe(true);
    return true;
  } catch {
    return false;
  }
}
