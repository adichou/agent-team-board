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

const f_OWNER = 'eslint-review';
const f_CONFIG = 'eslint.config.mjs';
const f_FEATURE = 'src/feature.js';
const f_LINT = 'eslint . --max-warnings 0';
const f_DEV_CONFIG = [{ rules: { 'no-warning-comments': ['error', { terms: ['todo'] }] } }];
const f_NEW_CONFIG = [{ rules: { 'no-warning-comments': ['error', { terms: ['fixme'] }] } }];
const f_CONFIG_PREFIX = 'export default ';
const f_NOTE = '请保留本项目的 TODO 检查';
const f_FEATURE_CODE = '// 测试登记项生效\nexport const feature = 1;\n';

function f_configModule(config) {
  return `${f_CONFIG_PREFIX}${JSON.stringify(config)}\n`;
}

// 仅在 npm 进程边界接入真实 ESLint 校验，记录启动时生效的文件；依赖安装即时成功（假想包
// demo-new-lib 不落真实 registry，回落虚拟 npm 必失败，会以「已合回，依赖安装失败」拦住确认
// 收尾）。ATB 继续执行真实合回。
function f_trackLint(t) {
  const observed = [];
  const linter = new Linter();
  mgr.command('npm').t_onRun(({ argv, options }) => {
    if (argv[0] === 'install') return { status: 0, stdout: '', stderr: '' };
    if (argv[0] !== 'run' || argv[1] !== 'lint') return undefined;
    const cwd = options.cwd;
    const config = JSON.parse(fs.readFileSync(path.join(cwd, f_CONFIG), 'utf8').slice(f_CONFIG_PREFIX.length));
    const manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
    const messages = linter.verify(fs.readFileSync(path.join(cwd, f_FEATURE), 'utf8'), config);
    observed.push({ cwd, config, manifest });
    return { status: Number(messages.length > 0), stdout: '', stderr: messages.map((message) => message.message).join('\n') };
  });
  t.after(() => mgr.command('npm').t_onRun(null));
  return observed;
}

// 通过真实领取和上报建立工作区。受保护清单仅用于隔离「人工确认后的配置选用」测试。
async function f_seedReport(t, { protectedList, addDependency = false }) {
  const item = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [item] }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const packageBase = { name: 'fixture', version: '1.0.0', type: 'module', scripts: { lint: f_LINT } };
  const paths = ['package.json', f_CONFIG];
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'), JSON.stringify(packageBase));
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, f_CONFIG), f_configModule(f_DEV_CONFIG));
  if (protectedList) {
    paths.push('arch/protected-paths.json');
    f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'arch/protected-paths.json'), JSON.stringify({ version: 1, paths: [f_CONFIG] }));
  }
  f.environment.git.i_run(['add', '--', ...paths]);
  const baseline = f.environment.git.i_run(['commit', '-m', 'chore: ESLint 测试基线']);
  const before = f.environment.git.i_log().length;
  const claim = await agent.run(['claim', item.id, '--by', f_OWNER]);
  const { worktree } = await agent.json(['show', item.id]);
  const worktreePath = worktree?.path;
  fs.writeFileSync(path.join(worktreePath, f_CONFIG), f_configModule(f_NEW_CONFIG));
  fs.mkdirSync(path.join(worktreePath, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktreePath, f_FEATURE), protectedList ? f_FEATURE_CODE : '// TODO 待人工核对\nexport const feature = 1;\n');
  if (addDependency) {
    fs.writeFileSync(path.join(worktreePath, 'package.json'), JSON.stringify({
      ...packageBase, scripts: { lint: 'echo workspace' }, dependencies: { 'demo-new-lib': '1.0.0' },
    }));
  }
  const lintCalls = f_trackLint(t);
  const report = await agent.run(['report', item.id, '--framework', 'node:test', '--summary', '修改 ESLint 配置', '--by', f_OWNER]);
  await f.page.reload();
  return { f, item, worktreePath, report, claim, baseline, before, lintCalls };
}

/**
 * 场景：人工展开配置差异后确认合回，验证读取工作区版 ESLint 配置。
 * 输入：基线配置检查 TODO，工作区改变检查项并新增依赖（REQ-20261224-004 起 package.json 改动
 * 让上报在合回前验证之前转人工确认），受保护路径清单与内置确认共同使上报挂起。
 * 预期：确认前工作区 lint 零执行（先确认后验证）；确认后合回核验解析工作区配置和整份工作区
 * 清单（取消暂换合成，scripts.lint 按工作区版执行，不再回退 dev 版），dev 落工作区配置，确认留痕。
 * 单号：BUG-20261224-001 · REQ-20261224-004（SPEC-01 / SPEC-03 既有用例修订）。
 */
test('确认合回后使用工作区 ESLint 配置和工作区清单', async function testReviewUsesWorkspaceEslintConfig(t) {
  // 输入：作成待审阅记录，展开配置差异并授权合回。
  const { f, item, worktreePath, report, claim, baseline, before, lintCalls } = await f_seedReport(t, {
    protectedList: true, addDependency: true,
  });
  assert.equal(baseline.status, 0, `前置：基线应提交成功：${baseline.stderr}`);
  assert.equal(claim.code, 0, `前置：应认领成功：${claim.err || claim.out}`);
  assert.equal(report.code, 0, `前置：应上报成功：${report.err || report.out}`);
  // 预期 0（REQ-20261224-004 SPEC-03）：确认前合回前验证零执行——package.json 改动先转人工确认。
  assert.equal(lintCalls.filter((call) => call.cwd === worktreePath).length, 0, '人工确认前收口 lint 不应在条目工作区执行');
  assert.equal(f.environment.git.i_log().length, before, '前置：人工确认前 dev 应保持原提交数');
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  await f.page.locator(`[data-confirm-diff="${f_CONFIG}"]`).click();
  await expect(f.page.locator('#confirmDiffBox'), '应打开所选配置文件的差异区域').toContainText(f_CONFIG);
  const beforeApproval = lintCalls.length;
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：合回前 lint 读取工作区 ESLint 配置和整份工作区清单（scripts.lint 不再按 dev 版覆盖）。
  await expect.poll(() => lintCalls.slice(beforeApproval).filter((call) => call.cwd === worktreePath).length, {
    message: '确认后应在条目工作区执行合回前 lint',
  }).toBeGreaterThan(0);
  const staged = lintCalls.slice(beforeApproval).find((call) => call.cwd === worktreePath);
  assert.deepEqual(staged.config, f_NEW_CONFIG, '合回前 lint 应读取工作区 ESLint 配置');
  assert.equal(staged.manifest.scripts.lint, 'echo workspace', '合回前 lint 脚本应按工作区版清单执行（取消暂换合成，不得回退 dev 版）');
  assert.deepEqual(staged.manifest.dependencies, { 'demo-new-lib': '1.0.0' }, '验证时点清单应携带工作区依赖');
  // 预期 2：条目和 dev 的独立记录都表明本单已合回。
  await expect.poll(() => i_readState(f, item.id).status, { message: '合回成功后应落已合入状态' }).toBe('merged');
  const config = f.environment.git.i_run(['show', `dev:${f_CONFIG}`]);
  assert.equal(config.stdout, f_configModule(f_NEW_CONFIG), 'dev 应收录工作区版 ESLint 配置');
  const history = i_readState(f, item.id).history;
  assert.match(JSON.stringify(history), /受保护|确认合回/, '条目历史应记录人工确认');
});

/**
 * 场景：未配置保护清单的项目也能从 ESLint 配置改动的确认详情退回修改。
 * 输入：同步上报后，从看板打开待人工确认，先尝试空原因，再填原因退回。
 * 预期：页面指出触发原因，空原因不发退回请求，提交后保留开发状态、工作区和历史原因。
 * 单号：BUG-20261224-001。
 */
test('默认保护的 ESLint 配置可带原因退回修改', async function testEslintReviewCanReturnWithReason(t) {
  // 输入：上报配置变化并打开确认详情。
  const { f, item, worktreePath, report, before } = await f_seedReport(t, { protectedList: false });
  assert.equal(report.code, 0, `前置：应上报成功：${report.err || report.out}`);
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  // 预期 1：看板明确指出 ESLint 配置变更，空原因无法退回。
  const reason = f.page.locator('#confirmForm .confirm-reason');
  await reason.waitFor({ state: 'visible' });
  assert.match(await reason.textContent(), /ESLint 配置/, '详情应说明本单涉及 ESLint 配置');
  await f.page.locator(`[data-confirm-diff="${f_CONFIG}"]`).click();
  await expect(f.page.locator('#confirmDiffBox'), '配置差异应显示工作区新增检查项').toContainText('fixme');
  await f.page.locator('#confirmReturnBtn').click();
  await f.page.locator('#confirmReturnSubmitBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), '空白原因应提示填写').toContainText('原因');
  const route = `/api/confirms/${item.id}/protected-return`;
  assert.equal(f.requests('POST', route).length, 0, '空白原因不应发起退回请求');
  // 输入：填写原因，并在二次确认框中提交。
  await f.page.locator('#confirmReturnReason').fill(f_NOTE);
  await f.page.locator('#confirmReturnSubmitBtn').click();
  await f.page.getByRole('button', { name: '退回修改', exact: true }).last().click();
  // 预期 2：确认记录关闭，状态与现场保留且原因留痕。
  await expect.poll(() => f.requests('POST', route).at(-1)?.serverResponse?.status, {
    message: '提交带原因的退回应成功',
  }).toBe(200);
  const state = i_readState(f, item.id);
  assert.equal(state.status, 'in-progress', '退回后应保留开发中状态');
  assert.match(JSON.stringify(state.history), /请保留本项目的 TODO 检查/, '应记录实际退回原因');
  assert.equal(fs.readFileSync(path.join(worktreePath, f_CONFIG), 'utf8'), f_configModule(f_NEW_CONFIG), '退回应保留工作区改动');
  assert.equal(f.environment.git.i_log().length, before, '退回时 dev 不应产生本单提交');
});
