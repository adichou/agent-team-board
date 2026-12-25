// REQ-20261224-004 看板确认卡用例：package.json 改动内置转人工确认后的两条人工出口（红灯用例）。
// 现行收口对 package.json 改动先跑合回前验证（暂换合成版清单）再自动合回，没有确认卡；本单预期
// 改动集含 package.json 的条目在合回前验证之前整体转人工确认——确认前 lint 零执行；看板确认卡
// 来源提示点名 package.json，受保护改动表只列 package.json（可展开差异），锁文件 package-lock.json
// 随普通改动列出、无查看差异入口；「确认合回」后合回前验证按工作区版清单整体执行（scripts.lint 等
// 字段不再按 dev 版合成覆盖）并落已合入；「退回修改」填原因后条目保持开发中、工作区保留、全程未跑
// 验证。装配同 BUG-20261224-001：i_openDevelop 真实看板 + 模拟 Agent 领取上报，npm 在进程命令边界
// 记账（lint 读执行目录生效清单、install 即时成功），不模拟真实 ESLint。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_readState } from '../../lib/lite-board.mjs';

const f_OWNER = 'manifest-confirm';
const f_LINT_DEV = 'eslint . --max-warnings 0'; // dev 版 scripts.lint（守卫基线）
const f_LINT_LOOSE = 'echo workspace'; // 工作区版 scripts.lint（本单确认后验证应按它执行）
const f_DEP = 'demo-new-lib'; // 工作区新增的依赖声明（夹具假想包）
const f_NOTE = '依赖改动会放松 lint 守卫，请恢复原声明后重新上报';

// 私有：npm 进程命令边界记账——install 即时成功（合回后依赖安装，BUG-20261224-001 夹具同口径，
// 假想包 demo-new-lib 不落真实 registry，回落虚拟 npm 必失败会以「已合回，依赖安装失败」拦住收尾）；
// run lint 读执行目录生效清单记入 observed 并返回通过；其余形态回落内置命令。返回观测账本（只读）。
function f_trackLint(t) {
  const observed = [];
  mgr.command('npm').t_onRun(({ argv, options }) => {
    if (argv[0] === 'install') return { status: 0, stdout: '', stderr: '' };
    if (argv[0] !== 'run' || argv[1] !== 'lint') return undefined;
    const cwd = options.cwd;
    let manifest = null;
    try { manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')); } catch { manifest = null; }
    observed.push({ cwd, manifest });
    return { status: 0, stdout: '', stderr: '' };
  });
  t.after(() => mgr.command('npm').t_onRun(null));
  return observed;
}

// 私有：统计「条目工作区目录」里的 lint 执行次数（观测面按 cwd 过滤，与 dev 目录区分）。
function f_worktreeLintCount(observed, worktreePath) {
  return observed.filter((call) => call.cwd === worktreePath).length;
}

// 私有：装配假世界并完成「基线提交 → 认领 → 工作区改清单 → 上报」。lockToo 时基线一并提交
// package-lock.json 并在工作区改锁文件版本号（SPEC-04 锁文件随清单带入的现场）。返回夹具句柄。
async function f_seedReport(t, { lockToo = false } = {}) {
  const item = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [item] }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const packageBase = {
    name: 'fixture', version: '1.0.0', type: 'module',
    scripts: { lint: f_LINT_DEV, test: 'node --test' },
    dependencies: { 'cron-parser': '^5.10.6' },
  };
  const lockBase = { name: 'fixture', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'fixture', version: '1.0.0' } } };
  const paths = ['package.json'];
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'), JSON.stringify(packageBase));
  if (lockToo) {
    paths.push('package-lock.json');
    f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package-lock.json'), JSON.stringify(lockBase));
  }
  f.environment.git.i_run(['add', '--', ...paths]);
  const baseline = f.environment.git.i_run(['commit', '-m', 'chore: package.json 确认卡测试基线']);
  const before = f.environment.git.i_log().length;
  const claim = await agent.run(['claim', item.id, '--by', f_OWNER]);
  const { worktree } = await agent.json(['show', item.id]);
  const worktreePath = worktree?.path;
  const manifest = JSON.parse(fs.readFileSync(path.join(worktreePath, 'package.json'), 'utf8'));
  manifest.scripts.lint = f_LINT_LOOSE; // 工作区把守卫键改松：确认卡应完整展示差异（放行关口是人工）
  manifest.dependencies[f_DEP] = '1.0.0';
  fs.writeFileSync(path.join(worktreePath, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (lockToo) {
    const lock = JSON.parse(fs.readFileSync(path.join(worktreePath, 'package-lock.json'), 'utf8'));
    lock.version = '1.0.1';
    lock.packages[''].version = '1.0.1';
    fs.writeFileSync(path.join(worktreePath, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  }
  const lintCalls = f_trackLint(t);
  const report = await agent.run(['report', item.id, '--framework', 'node:test', '--summary', '改清单上报', '--by', f_OWNER]);
  await f.page.reload();
  return { f, item, worktreePath, report, claim, baseline, before, lintCalls, packageBase };
}

/**
 * 场景：SC-01（SPEC-01 / SPEC-03 确认合回出口）人工看过差异确认合回后，合回前验证按工作区版清单
 * 整体执行并落已合入——确认前 lint 零执行（先确认后验证）；验证时点 scripts.lint 为工作区版（取消
 * 暂换合成，不再按 dev 版覆盖），依赖段保留工作区新增声明；dev 收录工作区版清单，确认留痕进历史。
 * 输入：基线提交清单（dev 声明规范 lint）；工作区改松 scripts.lint 并新增依赖 demo-new-lib；
 * report 后在看板打开确认卡、展开 package.json 差异、点「确认合回」。
 * 预期：上报后确认卡出现且确认前工作区 lint 执行 0 次（现状验证先跑 lint 后自动合回、无确认卡
 * → 断言红灯）；确认后 lint 在工作区执行且读到的清单 scripts.lint = echo workspace、依赖含
 * demo-new-lib（现状合成版把 scripts.lint 按 dev 版覆盖 → 红灯）；条目落已合入、dev 清单为工作区
 * 版、历史留痕确认合回。
 * 单号：REQ-20261224-004（SPEC-01 / SPEC-03）。
 */
test('SC-01 确认合回后按工作区版清单验证并落已合入', async function test_SC01_ConfirmThenVerifyUsesWorkspaceManifest(t) {
  // 输入：装配现场并上报，打开确认卡展开清单差异后确认合回
  const { f, item, worktreePath, report, claim, baseline, before, lintCalls } = await f_seedReport(t);
  assert.equal(baseline.status, 0, `前置：基线应提交成功：${baseline.stderr}`);
  assert.equal(claim.code, 0, `前置：应认领成功：${claim.err || claim.out}`);
  assert.equal(report.code, 0, `前置：应上报成功：${report.err || report.out}`);
  // 预期 1（SPEC-03，红灯来源）：确认前合回前验证零执行——现状验证先执行 lint 且无确认卡
  assert.equal(f_worktreeLintCount(lintCalls, worktreePath), 0, `人工确认前收口 lint 不应执行（实际 ${f_worktreeLintCount(lintCalls, worktreePath)} 次）`);
  assert.equal(f.environment.git.i_log().length, before, '前置：人工确认前 dev 应保持原提交数');
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  // 预期 2（SPEC-02 界面，红灯来源）：确认卡来源提示应点名 package.json——现状无确认卡
  await expect(f.page.locator('.confirm-protected-hint'), '确认卡来源提示应点名 package.json').toContainText('package.json');
  await f.page.locator('[data-confirm-diff="package.json"]').click();
  await expect(f.page.locator('#confirmDiffBox'), '差异区应展示工作区新增依赖声明').toContainText(f_DEP);
  const beforeApproval = f_worktreeLintCount(lintCalls, worktreePath);
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 3（SPEC-03 / SPEC-01，红灯来源）：确认后验证在工作区执行，且读到工作区版清单整体
  await expect.poll(() => f_worktreeLintCount(lintCalls, worktreePath), {
    message: '确认后应在条目工作区执行合回前 lint',
  }).toBeGreaterThan(beforeApproval);
  const staged = lintCalls.filter((call) => call.cwd === worktreePath).at(-1);
  assert.equal(staged.manifest.scripts.lint, f_LINT_LOOSE, `合回前验证应按工作区版 scripts.lint 执行（取消暂换合成，不得回退 dev 版 ${f_LINT_DEV}）：${staged.manifest.scripts.lint}`);
  assert.equal(staged.manifest.dependencies[f_DEP], '1.0.0', '验证时点清单应保留工作区新增依赖声明');
  // 预期 4：条目落已合入，dev 收录工作区版清单，确认留痕进条目历史
  await expect.poll(() => i_readState(f, item.id).status, { message: '合回成功后应落已合入状态' }).toBe('merged');
  const devShow = f.environment.git.i_run(['show', 'dev:package.json']);
  assert.equal(devShow.status, 0, `前置：dev 清单应可读取：${devShow.stderr}`);
  const devManifest = JSON.parse(devShow.stdout);
  assert.equal(devManifest.scripts.lint, f_LINT_LOOSE, 'dev 应收录工作区版 scripts.lint');
  assert.equal(devManifest.dependencies[f_DEP], '1.0.0', 'dev 应收录工作区新增依赖声明');
  const history = i_readState(f, item.id).history;
  assert.match(JSON.stringify(history), /确认合回/, '条目历史应记录人工确认合回');
});

/**
 * 场景：SC-02（SPEC-03 退回出口 / SPEC-04 锁文件呈现）确认卡点名 package.json，锁文件随普通改动
 * 列出且无查看差异入口；带原因退回修改后条目保持开发中、工作区保留、dev 无新提交，全程未跑验证。
 * 输入：基线提交清单与锁文件；工作区同改两者；report 后在看板打开确认卡，先空原因提交退回（应被
 * 拦截），再填原因并二次确认退回。
 * 预期：来源提示点名 package.json；受保护改动表只有 package.json 可展开差异、锁文件在普通改动
 * 清单（现状验证无确认卡 → 红灯）；空原因不发退回请求；退回成功后状态、工作区、dev 提交数与
 * lint 执行次数均证明「退回不写 dev、不跑验证」（现状验证在确认前已跑 lint → 红灯）。
 * 单号：REQ-20261224-004（SPEC-03 / SPEC-04）。
 */
test('SC-02 确认卡锁文件随普通改动呈现且退回修改不写 dev 不跑验证', async function test_SC02_ReturnForModificationSkipsVerification(t) {
  // 输入：装配现场（含锁文件）并上报，打开确认卡
  const { f, item, worktreePath, report, before, lintCalls } = await f_seedReport(t, { lockToo: true });
  assert.equal(report.code, 0, `前置：应上报成功：${report.err || report.out}`);
  // 预期 0（SPEC-03，红灯来源）：确认前合回前验证零执行——现状验证先执行 lint 再自动合回、无确认卡
  assert.equal(f_worktreeLintCount(lintCalls, worktreePath), 0, `人工确认前收口 lint 不应执行（实际 ${f_worktreeLintCount(lintCalls, worktreePath)} 次）`);
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  // 预期 1（SPEC-02 界面，红灯来源）：来源提示点名 package.json——现状无确认卡
  const hint = f.page.locator('.confirm-protected-hint');
  await hint.waitFor({ state: 'visible' });
  assert.match(await hint.textContent(), /package\.json/, '确认卡来源提示应点名 package.json');
  // 预期 2（SPEC-04，红灯来源）：受保护改动表只有 package.json 可展开差异；锁文件在普通改动清单
  assert.equal(await f.page.locator('[data-confirm-diff="package.json"]').count(), 1, 'package.json 应有查看差异入口');
  assert.equal(await f.page.locator('[data-confirm-diff="package-lock.json"]').count(), 0, '锁文件不应有查看差异入口（随普通改动整体带入）');
  await expect(f.page.locator('.confirm-plain-list'), '锁文件应列在普通改动清单').toContainText('package-lock.json');
  await f.page.locator('[data-confirm-diff="package.json"]').click();
  await expect(f.page.locator('#confirmDiffBox'), '差异区应展示工作区改松的 lint 声明').toContainText(f_LINT_LOOSE);
  // 预期 3：空原因提交退回应被拦截且不发请求
  await f.page.locator('#confirmReturnBtn').click();
  await f.page.locator('#confirmReturnSubmitBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), '空白原因应提示填写').toContainText('原因');
  const route = `/api/confirms/${item.id}/protected-return`;
  assert.equal(f.requests('POST', route).length, 0, '空白原因不应发起退回请求');
  // 输入：填写原因并二次确认退回
  await f.page.locator('#confirmReturnReason').fill(f_NOTE);
  await f.page.locator('#confirmReturnSubmitBtn').click();
  await f.page.getByRole('button', { name: '退回修改', exact: true }).last().click();
  // 预期 4（SPEC-03 退回出口，红灯来源）：退回成功且全程未跑验证——现状验证在确认前已执行
  await expect.poll(() => f.requests('POST', route).at(-1)?.serverResponse?.status, {
    message: '提交带原因的退回应成功',
  }).toBe(200);
  assert.equal(f_worktreeLintCount(lintCalls, worktreePath), 0, `退回全程不应执行合回前验证（实际 ${f_worktreeLintCount(lintCalls, worktreePath)} 次）`);
  const state = i_readState(f, item.id);
  assert.equal(state.status, 'in-progress', '退回后应保留开发中状态');
  assert.match(JSON.stringify(state.history), new RegExp(f_NOTE), '应记录实际退回原因');
  const kept = JSON.parse(fs.readFileSync(path.join(worktreePath, 'package.json'), 'utf8'));
  assert.equal(kept.scripts.lint, f_LINT_LOOSE, '退回应保留工作区改动（清单原样）');
  assert.equal(f.environment.git.i_log().length, before, '退回时 dev 不应产生本单提交');
});
