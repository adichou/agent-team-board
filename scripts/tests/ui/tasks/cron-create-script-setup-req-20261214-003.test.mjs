// REQ-20261214-003 定时任务创建时检测 package.json 的 lint 与 test:coverage 脚本：浏览器黑盒用例
// （lite 链：真实页面 + 生产前后端）。保存创建时服务端按运行时同口径检测脚本配置，缺失时拒绝
// 创建并在表单内提示，用户确认后由服务端把缺失脚本写入项目 package.json 再完成创建；覆盖缺失
// 提示、确认写入、取消、写入失败、package.json 缺失/损坏、直调接口拦截（SPEC-02～SPEC-08）。
// 环境边界经 litenvi-node：项目 package.json 种子逐例配置在 lite-fs 内存卷（真实形状：含既有
// test 脚本与 dependencies 字段），写入失败用 lite-fs 故障注入（只拦写、不拦读），npm 进程不
// 参与（创建流程不执行脚本命令），无需 npm 替身。
// 红灯结构统一为「软等待保存请求回包落定（409/201 都算落定，两种实现下都通过）→ assert 断言
// 『任务不创建』（当前实现直接创建成功，ERR_ASSERTION 红灯）→ 再等待实现落地后的界面元素做
// 后续断言」，保证每例红灯都是有效断言红灯而非等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_PKG_FILE = '/mock/project/package.json';
const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
// SPEC-03 默认命令（待人工确认；README 规格与确认框文案同源，调整时三处一起改）
const f_LINT_DEFAULT = 'eslint .';
const f_COV_DEFAULT = 'node --test --experimental-test-coverage';
const f_SETUP_TITLE = '项目缺少定时测试需要的 npm 脚本';

// 项目 package.json 种子（真实形状：name/version/type/dependencies + 已有 test 脚本；
// scripts 里传 null 的键不写入，用于构造缺失形态）
function f_seedPackage(fs, scripts = {}) {
  const picked = {};
  for (const [key, value] of Object.entries(scripts)) if (value) picked[key] = value;
  fs.writeTextFile(f_PKG_FILE, JSON.stringify({
    name: 'demo-project',
    version: '1.2.3',
    type: 'module',
    dependencies: { express: '^4.19.0' },
    scripts: { test: 'node --test', ...picked },
  }));
}

// 任务名清单（任务配置只在创建成功时落盘；读不到按空列表算）
function f_taskNames(f) {
  try {
    return JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks.map((x) => x.name);
  } catch {
    return [];
  }
}

// 当前 package.json 的 scripts（读不到按 null 算）
function f_packageScripts(f) {
  try {
    return JSON.parse(f.environment.fs.readTextFile(f_PKG_FILE)).scripts ?? null;
  } catch {
    return null;
  }
}

// 打开「任务 → 定时任务」页签并点「新建定时任务」，等表单就绪
async function f_openCreateForm(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f.page.locator('#cronCreate').click();
  await f.page.locator('#cronFormName').waitFor({ state: 'visible', timeout: 10_000 });
}

// 填名称与 cron 表达式并点「保存」（缺省值合法，保存只受脚本检测影响）
async function f_fillFormAndSave(f, { name = '夜间全量测试', cron = '30 2 * * *' } = {}) {
  await f.page.locator('#cronFormName').fill(name);
  await f.page.locator('#cronFormCron').fill(cron);
  await f.page.locator('#cronFormSave').click();
}

// 装配等待：指定请求已回包落定（回包送达或中断都算；不区分 4xx/2xx——两种实现下都会通过，
// 不作为红灯来源，红灯来自其后的断言）
async function f_waitResponse(f, method, path, { count = 1, timeoutMs = 10_000 } = {}) {
  await expect.poll(
    () => f.requests(method, path).filter((r) => r.response !== undefined || r.finished || r.aborted).length,
    { timeout: timeoutMs, message: `等待 ${method} ${path} 请求回包落定` },
  ).toBe(count);
}

const f_setupConfirmButton = (f) => f.page.getByRole('button', { name: '添加脚本并创建任务' });
const f_setupRegion = (f) => f.page.locator('.cron-script-setup');

/**
 * 场景：项目只缺 lint 脚本时保存创建，任务不创建且表单内出现只列 lint 的脚本设置提示（SPEC-02，
 * 从真实页面保存按钮入口验证）。
 * 输入：【文件】package.json 有 test 与 test:coverage 脚本、缺 lint；【界面】新建定时任务表单
 * 填合法名称与 cron 后点「保存」。
 * 预期：保存被拒绝（任务不落任务配置）；提示区出现且只列 lint 缺失行（含将写入的 eslint .），
 * 不列 test:coverage 缺失行；package.json 文件内容保持不变（提示阶段不改写）。
 * 单号：REQ-20261214-003（SPEC-02）。
 * 当前红灯原因：创建入口不检测脚本配置，保存直接创建成功，预期 1 的「任务不创建」断言失败。 */
test('SC-CS-01 缺 lint 脚本时保存被拒且只提示 lint 一行', async function testMissingLintPromptsSetupOnly(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定（409/201 都算落定）
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：任务不创建（保存被拒绝，任务配置不落盘）
  assert.deepEqual(f_taskNames(f), [], `缺 lint 时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 预期 2：提示区只列缺失的 lint 行，不列已配置的 test:coverage
  await expect(f_setupRegion(f), '缺脚本保存后应出现脚本设置提示区').toBeVisible({ timeout: 10_000 });
  const regionText = String(await f_setupRegion(f).textContent());
  assert.ok(String(regionText).includes(f_SETUP_TITLE), `提示区应有标题：${regionText}`);
  assert.match(String(regionText), /lint（静态检查）：将写入 eslint \./, `提示区应列出 lint 缺失行：${regionText}`);
  assert.doesNotMatch(String(regionText), /test:coverage（覆盖率测试）/, `已配置的 test:coverage 不应列入缺失行：${regionText}`);
  // 预期 3：提示阶段不改写 package.json（逐字节不变）
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '提示阶段 package.json 应保持原样');
});

/**
 * 场景：两个脚本都缺失时保存创建，任务不创建且提示区同时列出两行（SPEC-02 多缺失并列形态）。
 * 输入：【文件】package.json 只有 test 脚本（lint 与 test:coverage 都缺）；【界面】同上保存。
 * 预期：任务不创建；提示区同时出现 lint 缺失行与 test:coverage 缺失行（各行带将写入的命令）。
 * 单号：REQ-20261214-003（SPEC-02）。
 * 当前红灯原因：创建入口不检测脚本配置，保存直接创建成功，预期 1 的「任务不创建」断言失败。 */
test('SC-CS-02 两脚本都缺失时提示区同时列出两行', async function testBothMissingListedTogether(t) {
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：任务不创建
  assert.deepEqual(f_taskNames(f), [], `两脚本都缺失时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 预期 2：提示区出现且两行缺失提示都在（各带默认命令）
  await expect(f_setupRegion(f), '两脚本都缺失时保存后应出现提示区').toBeVisible({ timeout: 10_000 });
  const regionText = String(await f_setupRegion(f).textContent());
  assert.match(regionText, /lint（静态检查）：将写入 eslint \./, `应列出 lint 缺失行：${regionText}`);
  assert.match(regionText, /test:coverage（覆盖率测试）：将写入 node --test --experimental-test-coverage/, `应列出 test:coverage 缺失行：${regionText}`);
});

/**
 * 场景：确认后服务端只把缺失脚本写入 package.json 并自动完成创建（SPEC-03 主链路），并在同一
 * 装配内续验「脚本齐全后保存直接创建」（SPEC-01）与「package.json 改坏后编辑既有任务不做脚本
 * 检测」（SPEC-05）两条既有行为保持。
 * 输入：【文件】package.json 只有 test 脚本与 dependencies 等字段，随后被改回缺 lint；【界面】
 * 保存 → 提示区点「添加脚本并创建任务」→ 重开表单再保存一次 → 点既有任务「编辑」改 cron 保存。
 * 预期：确认前任务不创建；写入只补缺失键、既有字段原样保留（parse 后语义不变）；任务自动创建
 * 出现在列表、表单关闭、出现「请检查并提交 package.json」提示；脚本齐全后再次保存直接创建且无
 * 提示区；改坏文件后编辑保存成功、无提示区、文件不再被改写。
 * 单号：REQ-20261214-003（SPEC-03；尾段同时验证 SPEC-01 / SPEC-05 的既有行为保持）。
 * 当前红灯原因：保存不检测直接创建成功，预期 1 的「确认前任务不创建」断言失败。 */
test('SC-CS-03 确认后写入缺失脚本并自动创建任务', async function testConfirmWritesScriptsAndCreates(t) {
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
  } });
  // 输入：保存，等响应落定
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：确认前任务不创建
  assert.deepEqual(f_taskNames(f), [], `缺脚本时保存不得直接创建任务（应等用户确认）：${JSON.stringify(f_taskNames(f))}`);
  // 输入：提示区点「添加脚本并创建任务」
  await f_setupConfirmButton(f).waitFor({ state: 'visible', timeout: 10_000 });
  await f_setupConfirmButton(f).click();
  // 预期 2：写入只补缺失键，既有内容全部保留（parse 后语义比较，不钉缩进）
  await expect.poll(() => Object.keys(f_packageScripts(f) ?? {}), { timeout: 10_000, message: '等待脚本写入 package.json' })
    .toEqual(expect.arrayContaining(['lint', 'test:coverage', 'test']));
  const scripts = f_packageScripts(f);
  assert.equal(scripts.lint, f_LINT_DEFAULT, `lint 应写入默认命令：${scripts.lint}`);
  assert.equal(scripts['test:coverage'], f_COV_DEFAULT, `test:coverage 应写入默认命令：${scripts['test:coverage']}`);
  assert.equal(scripts.test, 'node --test', `既有 test 脚本应原样保留：${scripts.test}`);
  const pkg = JSON.parse(f.environment.fs.readTextFile(f_PKG_FILE));
  assert.deepEqual(pkg.dependencies, { express: '^4.19.0' }, 'dependencies 字段应原样保留');
  assert.equal(pkg.name, 'demo-project', 'name 字段应原样保留');
  assert.equal(pkg.version, '1.2.3', 'version 字段应原样保留');
  // 预期 3：任务自动创建且出现在任务列表
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务创建' }).toEqual(['夜间全量测试']);
  const taskRow = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await taskRow.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 4：表单关闭，界面提示检查并提交 package.json
  await expect(f.page.locator('#cronFormSave'), '创建成功后表单应已关闭').toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => String(await f.page.locator('#runsView .cron-panel').textContent()), { timeout: 10_000, message: '等待提交提醒出现' })
    .toMatch(/已在 package\.json 中添加 lint、test:coverage 脚本，请检查并提交/);
  // 预期 5（SPEC-01 行为保持）：脚本已齐全，重开表单再保存直接创建，无脚本设置提示
  await f_openCreateForm(f);
  await f_fillFormAndSave(f, { name: '齐全直建', cron: '0 4 * * *' });
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待第二条任务直接创建' }).toEqual(['夜间全量测试', '齐全直建']);
  await expect(f_setupRegion(f), '脚本齐全时不得出现脚本设置提示').toHaveCount(0, { timeout: 10_000 });
  // 预期 6（SPEC-05 行为保持）：把 package.json 改回缺 lint，编辑既有任务保存不做脚本检测
  f.environment.fs.writeTextFile(f_PKG_FILE, JSON.stringify({ name: 'demo-project', version: '1.2.3', scripts: { test: 'node --test', 'test:coverage': f_COV_DEFAULT } }));
  const pkgBroken = f.environment.fs.readTextFile(f_PKG_FILE);
  const firstTaskRow = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await firstTaskRow.getByRole('button', { name: '编辑' }).click();
  await f.page.locator('#cronFormCron').waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.locator('#cronFormCron').fill('45 3 * * *');
  await f.page.locator('#cronFormSave').click();
  await expect.poll(() => {
    try {
      const tasks = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks;
      return tasks.find((x) => x.name === '夜间全量测试')?.cron;
    } catch {
      return null;
    }
  }, { timeout: 10_000, message: '等待编辑保存生效' }).toBe('45 3 * * *');
  await expect(f_setupRegion(f), '编辑保存全程不应出现脚本设置提示').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBroken, '编辑不应改写 package.json');
});

/**
 * 场景：点「暂不设置」取消后不写文件不建任务，表单保留已填内容（SPEC-04）。
 * 输入：【文件】package.json 缺 lint；【界面】保存出现提示区后点「暂不设置」。
 * 预期：package.json 不变；任务不创建；提示区收起；表单仍打开且名称与 cron 输入框保留原值。
 * 单号：REQ-20261214-003（SPEC-04）。
 * 当前红灯原因：保存不检测直接创建成功，预期 1 的「任务不创建」断言失败。 */
test('SC-CS-04 取消后不写不建且表单保留已填内容', async function testCancelKeepsFormAndSkipsSetup(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：保存出现提示区后点「暂不设置」
  await f_openCreateForm(f);
  await f_fillFormAndSave(f, { name: '白天的任务', cron: '15 9 * * *' });
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：取消前任务就不应创建（保存被拒，等用户选择）
  assert.deepEqual(f_taskNames(f), [], `缺脚本时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  await f.page.getByRole('button', { name: '暂不设置' }).waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.getByRole('button', { name: '暂不设置' }).click();
  // 预期 2：提示区收起，表单仍打开
  await expect(f_setupConfirmButton(f), '取消后确认按钮应消失').toHaveCount(0, { timeout: 10_000 });
  await expect(f.page.locator('#cronFormSave'), '取消后表单应仍打开').toBeVisible({ timeout: 10_000 });
  // 预期 3：已填内容保留，可改后重新保存
  assert.equal(await f.page.locator('#cronFormName').inputValue(), '白天的任务', '取消后任务名称应保留');
  assert.equal(await f.page.locator('#cronFormCron').inputValue(), '15 9 * * *', '取消后 cron 表达式应保留');
  // 预期 4：不写文件、不建任务
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '取消后 package.json 应保持原样');
  assert.deepEqual(f_taskNames(f), [], `取消后不得创建任务：${JSON.stringify(f_taskNames(f))}`);
});

/**
 * 场景：脚本写入失败（磁盘拒绝）时任务不创建、文件保持原样、显示含错误码的可读原因，可重试
 * （SPEC-06）。
 * 输入：【文件】package.json 缺 lint；【环境】lite-fs 故障注入——对 package.json 的写操作返回
 * EACCES（读不受影响，检测阶段能正常读到缺失）；【界面】保存 → 提示区点「添加脚本并创建任务」。
 * 预期：确认前任务不创建；确认后提示区保留且错误行显示「脚本设置失败」与 EACCES 码；任务不创建；
 * package.json 内容不变；确认按钮恢复可用（可再次点击重试）。
 * 单号：REQ-20261214-003（SPEC-06）。
 * 当前红灯原因：保存不检测直接创建成功，预期 1 的「确认前任务不创建」断言失败。 */
test('SC-CS-05 写入失败时不创建且可重试', async function testWriteFailureKeepsEverything(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：对 package.json 的写注入 EACCES（两种写入形态都拦，读不拦）
  const f_matches = (target) => String(target).endsWith('/package.json');
  const rmSyncWrite = liteFs.t_inject({ op: 'writeFileSync', code: 'EACCES', matches: f_matches });
  const rmAsyncWrite = liteFs.t_inject({ op: 'writeFile', code: 'EACCES', matches: f_matches });
  t.after(() => { rmSyncWrite(); rmAsyncWrite(); });
  // 输入：保存，等响应落定
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：确认前任务不创建
  assert.deepEqual(f_taskNames(f), [], `缺脚本时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 输入：提示区点「添加脚本并创建任务」
  await f_setupConfirmButton(f).waitFor({ state: 'visible', timeout: 10_000 });
  await f_setupConfirmButton(f).click();
  // 预期 2：错误反馈含「脚本设置失败」与系统错误码 EACCES
  await expect.poll(async () => String(await f.page.locator('#runsView .cron-panel').textContent()), { timeout: 10_000, message: '等待失败反馈出现' })
    .toMatch(/脚本设置失败：.*EACCES/);
  // 预期 3：任务不创建、package.json 保持原样
  assert.deepEqual(f_taskNames(f), [], `写入失败不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '写入失败后 package.json 应保持原样');
  // 预期 4：确认按钮恢复可用，可重试
  await expect(f_setupConfirmButton(f), '写入失败后确认按钮应恢复可重试').toBeEnabled({ timeout: 10_000 });
});

/**
 * 场景：项目没有 package.json 时保存创建，提示无法读取且不提供自动写入（SPEC-07 缺失形态）。
 * 输入：【文件】项目根无 package.json；【界面】保存。
 * 预期：任务不创建；提示区显示「无法读取项目 package.json」与指引；不出现「添加脚本并创建任务」
 * 按钮；文件系统仍无 package.json（不新建）。
 * 单号：REQ-20261214-003（SPEC-07）。
 * 当前红灯原因：创建入口不检测，保存直接创建成功，预期 1 的「任务不创建」断言失败。 */
test('SC-CS-06 package.json 缺失时提示不可设置且不新建文件', async function testMissingPackageFilePromptsUnavailable(t) {
  const f = await i_openBoard(t);
  // 输入：打开创建表单并保存（项目根无 package.json）
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：任务不创建
  assert.deepEqual(f_taskNames(f), [], `package.json 缺失时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 预期 2：提示区显示不可设置原因
  await expect(f_setupRegion(f), 'package.json 缺失时保存后应出现提示区').toBeVisible({ timeout: 10_000 });
  const regionText = String(await f_setupRegion(f).textContent());
  assert.match(regionText, /无法读取项目 package\.json/, `应提示无法读取：${regionText}`);
  // 预期 3：不提供确认写入按钮
  await expect(f_setupConfirmButton(f), '不可设置时不得提供确认写入按钮').toHaveCount(0, { timeout: 10_000 });
  // 预期 4：不替用户新建 package.json
  assert.ok(!f.environment.fs.exists(f_PKG_FILE), 'package.json 缺失时不得替用户新建该文件');
});

/**
 * 场景：package.json 存在但不是合法 JSON 时保存创建，提示不可设置且不写坏文件（SPEC-07 损坏
 * 形态，与缺失同一检测口径）。
 * 输入：【文件】package.json 内容为非法 JSON；【界面】保存。
 * 预期：任务不创建；提示「无法读取项目 package.json」；无确认写入按钮；文件内容保持损坏原样
 * （不做任何写入）。
 * 单号：REQ-20261214-003（SPEC-07）。
 * 当前红灯原因：创建入口不检测，保存直接创建成功，预期 1 的「任务不创建」断言失败。 */
test('SC-CS-07 package.json 损坏时提示不可设置且不改文件', async function testBrokenPackageFileStaysUntouched(t) {
  const broken = '{"name": "demo-project", "scripts":';
  const f = await i_openBoard(t, { setup({ fs }) {
    fs.writeTextFile(f_PKG_FILE, broken);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：任务不创建
  assert.deepEqual(f_taskNames(f), [], `package.json 损坏时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 预期 2：提示区显示不可设置原因
  await expect(f_setupRegion(f), 'package.json 损坏时保存后应出现提示区').toBeVisible({ timeout: 10_000 });
  const regionText = String(await f_setupRegion(f).textContent());
  assert.match(regionText, /无法读取项目 package\.json/, `应提示无法读取：${regionText}`);
  // 预期 3：无确认写入按钮；损坏文件保持原样
  await expect(f_setupConfirmButton(f), '损坏文件场景不得提供确认写入按钮').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), broken, '损坏的 package.json 应保持原样，不得尝试改写');
});

/**
 * 场景：绕过界面直调创建接口，服务端同样检测并拒绝（SPEC-08，检测在服务端创建入口）。
 * 输入：【文件】package.json 只有 test 脚本；【接口】直接 POST /api/cron-tasks 创建任务。
 * 预期：返回 409（非 2xx），响应体 error 非空且 missingScripts 列出两个缺失键（各带建议命令，
 * pkgAvailable 不为 false）；任务不创建；package.json 不被接口调用改动。
 * 单号：REQ-20261214-003（SPEC-08）。
 * 当前红灯原因：创建入口不检测脚本配置，直调直接创建成功（201），预期 1 的状态码断言失败。 */
test('SC-CS-08 直调创建接口缺脚本时被拒并返回缺失详情', async function testDirectApiRejectedWithDetails(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：直调创建接口
  const res = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  // 预期 1：创建被拒（409）并带结构化缺失详情
  assert.equal(res.status, 409, `缺脚本时直调创建应被拒绝（实际 ${res.status}）：${JSON.stringify(res.json)}`);
  assert.ok(String(res.json?.error || '').length > 0, '响应应带可读原因');
  const missing = Array.isArray(res.json?.missingScripts) ? res.json.missingScripts : [];
  assert.deepEqual(missing.map((x) => x.key).sort(), ['lint', 'test:coverage'], `missingScripts 应列出两个缺失键：${JSON.stringify(missing)}`);
  for (const item of missing) assert.ok(typeof item.command === 'string' && item.command, `缺失项应带建议命令：${JSON.stringify(item)}`);
  assert.notEqual(res.json?.pkgAvailable, false, '文件可读时 pkgAvailable 不应为 false');
  // 预期 2：任务不创建；package.json 不被改动
  assert.deepEqual(f_taskNames(f), [], `接口被拒后不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '直调被拒后 package.json 应保持原样');
});

/**
 * 场景：同一表单重复确认（双击窗口）不重复写脚本、不重复创建任务（SPEC-03 防重）。
 * 输入：【文件】package.json 缺 lint；【界面】保存出现提示区后，在页面内同一段脚本里对同一个
 * 确认按钮引用同步连点两次（BUG-20261214-004 修订注入方式：两次点击之间无驱动往返、无事件
 * 循环间隙，第二次点击必然落在「请求已发出、尚未返回」窗口内，结果不随机器负载变化）。
 * 预期：确认前任务不创建；确认后任务配置里恰创建一条任务；scripts.lint 值正确（写入只补一次）；
 * 界面最终展示一条任务行。
 * 单号：REQ-20261214-003（SPEC-03）。
 * 单号：BUG-20261214-004（双击改为页面内同脚本同步连点：原先两次驱动点击的间隙在全量负载下
 * 被拉长到请求返回、面板重绘移除按钮之后，第二次点击落空并超时；同段脚本连点从根上消除间隙）。 */
test('SC-CS-09 重复确认不重复写脚本不重复建任务', async function testRepeatedConfirmCreatesOnce(t) {
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
  } });
  // 输入：保存，等响应落定
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1（本单新行为）：确认前任务不创建
  assert.deepEqual(f_taskNames(f), [], `缺脚本时保存不得创建任务：${JSON.stringify(f_taskNames(f))}`);
  // 输入：双击窗口——页面内同一段脚本对同一按钮引用同步连点两次（同段脚本从头跑到尾期间页面
  // 不能被别的事情打断：第一次点击让处理函数同步跑到等待请求处停下——标记已置、按钮已禁用、
  // 请求刚发出；第二次点击紧接着执行，必然落在「请求已发出、尚未返回」窗口。禁用按钮不派发
  // click 事件，靠它拦下第二次点击；若实现未禁用按钮，第二次点击会产生第二个请求，预期 2 的
  // 「恰一条任务」会暴露它，「正在提交」标记这层守卫也会拦）
  await f_setupConfirmButton(f).waitFor({ state: 'visible', timeout: 10_000 });
  await f_setupConfirmButton(f).evaluate((button) => { button.click(); button.click(); });
  // 预期 2：任务恰创建一条
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待创建落定' }).toEqual(['夜间全量测试']);
  // 预期 3：脚本只补一次，值正确、无重复键
  const scripts = f_packageScripts(f);
  assert.equal(scripts.lint, f_LINT_DEFAULT, `lint 应写入默认命令：${JSON.stringify(scripts)}`);
  assert.equal(scripts['test:coverage'], f_COV_DEFAULT, '已有 test:coverage 不应被改动');
  // 预期 4：任务列表最终只展示一条本名称任务行
  const rows = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await expect(rows, '重复确认后应只有一条本名称任务行').toHaveCount(1, { timeout: 10_000 });
});

// ---------- 护栏（本单不应改变的既有行为；不登记红灯，保持绿） ----------

/**
 * 场景：护栏——脚本齐全时保存直接创建，不出现脚本设置提示，package.json 一个字节不变
 * （SPEC-01 既有行为保持）。
 * 输入：【文件】package.json 有 lint 与 test:coverage；【界面】保存。
 * 预期：任务直接创建成功并出现在列表；无提示区；package.json 逐字节不变。
 * 单号：REQ-20261214-003（SPEC-01，护栏不登记）。 */
test('SC-G-01 脚本齐全时保存直接创建且文件不变', async function testCompleteScriptsCreateDirectly(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: 'eslint . --max-warnings 0', 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 预期 1：任务创建成功并出现在任务列表
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务创建' }).toEqual(['夜间全量测试']);
  const taskRow = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await taskRow.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：无脚本设置提示；表单关闭
  await expect(f_setupRegion(f), '脚本齐全时不得出现提示区').toHaveCount(0, { timeout: 10_000 });
  await expect(f.page.locator('#cronFormSave'), '直建成功后表单应已关闭').toHaveCount(0, { timeout: 10_000 });
  // 预期 3：package.json 逐字节不变
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '脚本齐全时 package.json 应保持原样');
});

/**
 * 场景：护栏——编辑既有任务保存不做脚本检测（SPEC-05 边界；运行阶段检查兜底不变）。
 * 输入：【文件】package.json 先齐全（任务经创建检测落地），随后改回缺 lint（模拟用户事后改坏）；
 * 【界面】任务行点「编辑」改 cron 表达式后保存。
 * 预期：编辑保存成功（任务配置 cron 更新、任务行文本更新），全程无脚本设置提示，package.json
 * 保持缺脚本的改后状态不变（编辑不写它）。
 * 单号：REQ-20261214-003（SPEC-05，护栏不登记）。 */
test('SC-G-02 编辑既有任务不做脚本检测', async function testEditSkipsScriptCheck(t) {
  let pkgAfterBreak = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: f_LINT_DEFAULT, 'test:coverage': f_COV_DEFAULT });
  } });
  // 输入：直调创建一条任务（脚本齐全时创建通过），随后把 package.json 改成缺 lint
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '既有任务', cron: '30 2 * * *', enabled: true });
  assert.equal(created.status, 201, `种子创建应成功：${created.status}`);
  f.environment.fs.writeTextFile(f_PKG_FILE, JSON.stringify({ name: 'demo-project', version: '1.2.3', scripts: { test: 'node --test', 'test:coverage': f_COV_DEFAULT } }));
  pkgAfterBreak = f.environment.fs.readTextFile(f_PKG_FILE);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: '既有任务' });
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  // 输入：点「编辑」，改 cron 后保存
  await row.getByRole('button', { name: '编辑' }).click();
  await f.page.locator('#cronFormCron').waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.locator('#cronFormCron').fill('45 3 * * *');
  await f.page.locator('#cronFormSave').click();
  // 预期 1：编辑保存成功（任务配置 cron 更新为 45 3 * * *，任务行文本随之更新）
  await expect.poll(() => {
    try {
      return JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks[0]?.cron;
    } catch {
      return null;
    }
  }, { timeout: 10_000, message: '等待编辑保存生效' }).toBe('45 3 * * *');
  await expect(row.locator('.cron-task-cron'), '任务行 cron 应更新为编辑后的值').toHaveText('45 3 * * *', { timeout: 10_000 });
  // 预期 2：全程无脚本设置提示；package.json 保持改后状态（编辑不写它）
  await expect(f_setupRegion(f), '编辑保存全程不应出现脚本设置提示').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgAfterBreak, '编辑不应改写 package.json');
});
