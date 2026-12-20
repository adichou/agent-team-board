// REQ-20261214-003 定时任务创建时检测 package.json 的 lint 与 test:coverage 脚本：浏览器黑盒用例
// （lite 链：真实页面 + 生产前后端）。REQ-20261218-006 SPEC-07 修订：能识别出栈的项目（项目根
// 有 package.json 或 Package.swift 任一）运行时按栈目录命令执行，创建不再因缺 lint /
// test:coverage 脚本被拦、不再进入脚本补写确认——本文件「脚本齐全 / 缺失 / 损坏」夹具的保存
// 都直接创建成功，且创建全程不改写 package.json；REQ-20261214-003 的检测与确认流程只保留在
// 无法识别栈的项目这一残面（项目根没有任何清单文件），残面行为由 SC-CS-06 承载不变。
// 环境边界经 litenvi-node：项目 package.json 种子逐例配置在 lite-fs 内存卷（真实形状：含既有
// test 脚本与 dependencies 字段），写入失败用 lite-fs 故障注入（只拦写、不拦读），npm 进程不
// 参与（创建流程不执行脚本命令），无需 npm 替身。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_PKG_FILE = '/mock/project/package.json';
const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
// 默认命令（确认框文案同源，调整时与确认框一起改；SPEC-07 后仅作夹具脚本值）
const f_LINT_DEFAULT = 'eslint .';
const f_COV_DEFAULT = 'node --test --experimental-test-coverage';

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
// 保存按钮定位钩子（与本文件其他定位钩子同一形态；SC-CS-09 双击窗口经它注入）
const f_setupSaveButton = (f) => f.page.locator('#cronFormSave');
const f_setupRegion = (f) => f.page.locator('.cron-script-setup');

/**
 * 场景：项目只缺 lint 脚本时保存创建，任务直接创建成功且 package.json 不被改写（REQ-20261218-006
 * SPEC-07：能识别出栈的项目不再因缺 npm 脚本被拦、不进脚本补写确认，从真实页面保存按钮入口验证）。
 * 输入：【文件】package.json 有 test 与 test:coverage 脚本、缺 lint；【界面】新建定时任务表单
 * 填合法名称与 cron 后点「保存」。
 * 预期：保存直接创建成功（任务落在任务列表）；全程不出现脚本设置提示区；package.json 逐字节不变。
 * 单号：REQ-20261214-003（SPEC-02；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：缺 lint 时保存被拒并只提示 lint 一行（确认流程已被 SPEC-07 移除）。 */
test('SC-CS-01 缺 lint 脚本时保存直接创建且文件不变', async function testMissingLintCreatesDirectly(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1：任务直接创建成功（缺 npm 脚本不再被拦）
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务直接创建' }).toEqual(['夜间全量测试']);
  // 预期 2：全程不出现脚本设置提示区
  await expect(f_setupRegion(f), '可识别栈项目缺脚本不得出现脚本设置提示区').toHaveCount(0, { timeout: 10_000 });
  // 预期 3：创建全程不改写 package.json（逐字节不变）
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '创建不应改写 package.json');
});

/**
 * 场景：两个脚本都缺失时保存创建，任务同样直接创建成功（REQ-20261218-006 SPEC-07 多缺失并列
 * 形态——缺失哪些 npm 脚本不再影响创建）。
 * 输入：【文件】package.json 只有 test 脚本（lint 与 test:coverage 都缺）；【界面】同上保存。
 * 预期：任务直接创建成功；无脚本设置提示区；表单关闭。
 * 单号：REQ-20261214-003（SPEC-02；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：两脚本都缺失时保存被拒并列出两行缺失（确认流程已被 SPEC-07 移除）。 */
test('SC-CS-02 两脚本都缺失时保存直接创建', async function testBothMissingCreatesDirectly(t) {
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1：任务直接创建成功
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务直接创建' }).toEqual(['夜间全量测试']);
  // 预期 2：无脚本设置提示区，表单关闭
  await expect(f_setupRegion(f), '两脚本都缺失时不得出现脚本设置提示区').toHaveCount(0, { timeout: 10_000 });
  await expect(f.page.locator('#cronFormSave'), '创建成功后表单应已关闭').toHaveCount(0, { timeout: 10_000 });
});

/**
 * 场景：缺脚本项目的创建不再改写 package.json，任务直接落任务列表，且同一装配内续验
 * 「保存直接创建后表单关闭、无提交提醒」（REQ-20261218-006 SPEC-07 主链路）与「package.json
 * 改坏后编辑既有任务不做脚本检测」（SPEC-05 残面行为保持）。
 * 输入：【文件】package.json 只有 test 脚本与 dependencies 等字段，创建后被改成损坏 JSON；
 * 【界面】保存创建 → 点既有任务「编辑」改 cron 保存。
 * 预期：保存直接创建成功（无「请检查并提交 package.json」提示——没有脚本写入）；既有字段
 * 原样保留（逐字节不变）；改坏文件后编辑保存成功、无提示区、文件不再被改写。
 * 单号：REQ-20261214-003（SPEC-03；REQ-20261218-006 SPEC-07 修订——确认写入流程已移除，
 * 修订依据见文件头；尾段同时验证 SPEC-05 的既有行为保持）。
 * 修订前场景：确认后写入缺失脚本并自动创建任务（确认流程已被 SPEC-07 移除）。 */
test('SC-CS-03 缺脚本项目直接创建且不改写清单，编辑不做脚本检测', async function testDirectCreateKeepsPackageAndEditSkipsCheck(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：保存，等响应落定
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1：任务直接创建成功，既有内容逐字节保留（不补写任何脚本键）
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务创建' }).toEqual(['夜间全量测试']);
  const taskRow = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await taskRow.waitFor({ state: 'visible', timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '创建不应改写 package.json（既有字段与缺失脚本都保持原样）');
  // 预期 2：表单关闭，无「请检查并提交 package.json」提示（没有脚本写入发生）
  await expect(f.page.locator('#cronFormSave'), '创建成功后表单应已关闭').toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => String(await f.page.locator('#runsView .cron-panel').textContent()), { timeout: 10_000, message: '等待面板刷新' })
    .not.toMatch(/已在 package\.json 中添加/);
  // 预期 3（SPEC-05 行为保持）：把 package.json 改坏，编辑既有任务保存不做脚本检测
  f.environment.fs.writeTextFile(f_PKG_FILE, '{"name": "demo-project", "scripts":');
  const pkgBroken = f.environment.fs.readTextFile(f_PKG_FILE);
  await taskRow.getByRole('button', { name: '编辑' }).click();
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
 * 场景：缺脚本项目从表单保存后任务直接创建、表单关闭且 package.json 不变（REQ-20261218-006
 * SPEC-07——原「暂不设置」取消分支已随确认流程移除，改验直接创建形态）。
 * 输入：【文件】package.json 缺 lint；【界面】新建定时任务表单填名称与 cron 后点「保存」。
 * 预期：任务直接创建成功；无脚本设置提示区（无「暂不设置」按钮）；表单关闭；package.json
 * 逐字节不变。
 * 单号：REQ-20261214-003（SPEC-04；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：保存出现提示区后点「暂不设置」不写不建（确认流程已被 SPEC-07 移除）。 */
test('SC-CS-04 缺脚本项目表单保存直接创建且文件不变', async function testFormSaveCreatesDirectly(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f, { name: '白天的任务', cron: '15 9 * * *' });
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1：任务直接创建成功
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务直接创建' }).toEqual(['白天的任务']);
  // 预期 2：无脚本设置提示区与确认 / 暂不设置按钮（确认流程不再出现）
  await expect(f_setupRegion(f), '缺脚本项目不得出现脚本设置提示区').toHaveCount(0, { timeout: 10_000 });
  await expect(f_setupConfirmButton(f), '不得出现「添加脚本并创建任务」按钮').toHaveCount(0, { timeout: 10_000 });
  await expect(f.page.getByRole('button', { name: '暂不设置' }), '不得出现「暂不设置」按钮').toHaveCount(0, { timeout: 10_000 });
  // 预期 3：表单关闭、package.json 保持原样
  await expect(f.page.locator('#cronFormSave'), '创建成功后表单应已关闭').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '创建不应改写 package.json');
});

/**
 * 场景：package.json 的写操作被磁盘拒绝时创建仍直接成功——创建流程不写脚本（REQ-20261218-006
 * SPEC-07 的反向证据：若实现仍尝试补写脚本，写失败会让创建失败）。
 * 输入：【文件】package.json 缺 lint；【环境】lite-fs 故障注入——对 package.json 的写操作返回
 * EACCES（读不受影响）；【界面】保存。
 * 预期：任务直接创建成功（全程无写 package.json 动作）；package.json 内容不变；无脚本设置
 * 提示区。
 * 单号：REQ-20261214-003（SPEC-06；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：确认补写脚本遇写入失败时不创建、提示脚本设置失败（确认流程已被 SPEC-07 移除）。 */
test('SC-CS-05 清单写入被拒时创建仍直接成功', async function testWriteFailureStillCreates(t) {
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
  // 预期 1：任务直接创建成功（创建不写清单，写入被拒不影响）
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务直接创建' }).toEqual(['夜间全量测试']);
  // 预期 2：无脚本设置提示区；package.json 保持原样
  await expect(f_setupRegion(f), '不得出现脚本设置提示区').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, 'package.json 应保持原样（不被补写）');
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
 * 场景：package.json 存在但不是合法 JSON 时保存创建，任务直接创建成功且损坏文件不被改写
 * （REQ-20261218-006 SPEC-07：栈识别按清单存在性——文件存在即识别为 Node 栈，运行时按栈
 * 目录命令执行，损坏内容只影响该轮运行的清单读取，不再拦创建）。
 * 输入：【文件】package.json 内容为非法 JSON；【界面】保存。
 * 预期：任务直接创建成功；无脚本设置提示区；损坏文件保持原样（不做任何写入）。
 * 单号：REQ-20261214-003（SPEC-07；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：损坏时提示不可设置且不改文件（识别口径改为按存在性后直接创建）。 */
test('SC-CS-07 package.json 损坏时保存直接创建且不改文件', async function testBrokenPackageFileCreatesDirectly(t) {
  const broken = '{"name": "demo-project", "scripts":';
  const f = await i_openBoard(t, { setup({ fs }) {
    fs.writeTextFile(f_PKG_FILE, broken);
  } });
  // 输入：打开创建表单并保存
  await f_openCreateForm(f);
  await f_fillFormAndSave(f);
  // 装配等待：保存请求回包落定
  await f_waitResponse(f, 'POST', '/api/cron-tasks');
  // 预期 1：任务直接创建成功
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务直接创建' }).toEqual(['夜间全量测试']);
  // 预期 2：无脚本设置提示区；损坏文件保持原样
  await expect(f_setupRegion(f), '损坏文件场景不得出现脚本设置提示区').toHaveCount(0, { timeout: 10_000 });
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), broken, '损坏的 package.json 应保持原样，不得尝试改写');
});

/**
 * 场景：绕过界面直调创建接口，缺脚本项目同样直接创建成功（SPEC-08 检测在服务端创建入口——
 * REQ-20261218-006 SPEC-07 后入口对可识别栈项目不再拦截）。
 * 输入：【文件】package.json 只有 test 脚本；【接口】直接 POST /api/cron-tasks 创建任务。
 * 预期：返回 201 与任务对象（无 missingScripts 缺失拦截）；任务落任务配置；package.json 不被
 * 接口调用改动。
 * 单号：REQ-20261214-003（SPEC-08；REQ-20261218-006 SPEC-07 修订——修订依据见文件头）。
 * 修订前场景：直调创建缺脚本项目被 409 拒绝并返回缺失详情（拦截已随 SPEC-07 移除）。 */
test('SC-CS-08 直调创建接口缺脚本项目直接创建成功', async function testDirectApiCreatesDirectly(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': null });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：直调创建接口
  const res = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  // 预期 1：创建成功（201）并带任务对象
  assert.equal(res.status, 201, `缺脚本项目直调创建应直接成功（实际 ${res.status}）：${JSON.stringify(res.json)}`);
  assert.ok(res.json?.task?.id, '响应应带任务对象：' + JSON.stringify(res.json));
  // 预期 2：任务落任务配置；package.json 不被改动
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待任务落配置' }).toEqual(['夜间全量测试']);
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '直调创建不应改写 package.json');
});

/**
 * 场景：同一表单重复保存（双击窗口）不重复创建任务（SPEC-03 防重；REQ-20261218-006 SPEC-07
 * 后防重对象从「确认补写」改为「直接创建」）。
 * 输入：【文件】package.json 缺 lint；【界面】在页面内同一段脚本里对同一个「保存」按钮引用
 * 同步连点两次（BUG-20261214-004 注入口径：两次点击之间无驱动往返、无事件循环间隙，第二次
 * 点击必然落在「请求已发出、尚未返回」窗口内，结果不随机器负载变化）。
 * 预期：任务配置里恰创建一条任务；scripts.lint 保持缺失（创建不写脚本）；界面最终展示一条
 * 任务行。
 * 单号：REQ-20261214-003（SPEC-03）。
 * 单号：BUG-20261214-004（双击改为页面内同脚本同步连点：原先两次驱动点击的间隙在全量负载下
 * 被拉长到请求返回、面板重绘移除按钮之后，第二次点击落空并超时；同段脚本连点从根上消除间隙）。
 * REQ-20261218-006 SPEC-07 修订：确认流程移除后，防重改在保存按钮上验证（修订依据见文件头）。 */
test('SC-CS-09 重复保存不重复建任务', async function testRepeatedSaveCreatesOnce(t) {
  let pkgBefore = '';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_seedPackage(fs, { lint: null, 'test:coverage': f_COV_DEFAULT });
    pkgBefore = fs.readTextFile(f_PKG_FILE);
  } });
  // 输入：打开表单，等待保存按钮就绪后在页面内同一段脚本对同一按钮引用同步连点两次（同段脚本
  // 从头跑到尾期间页面不能被别的事情打断：第一次点击让处理函数同步跑到等待请求处停下——标记
  // 已置、按钮已禁用、请求刚发出；第二次点击紧接着执行，必然落在「请求已发出、尚未返回」窗口。
  // 禁用按钮不派发 click 事件，靠它拦下第二次点击；若实现未禁用按钮，第二次点击会产生第二个
  // 请求，预期 1 的「恰一条任务」会暴露它，「正在提交」标记这层守卫也会拦）
  await f_openCreateForm(f);
  await f.page.locator('#cronFormName').fill('夜间全量测试');
  await f.page.locator('#cronFormCron').fill('30 2 * * *');
  await f_setupSaveButton(f).evaluate((button) => { button.click(); button.click(); });
  // 预期 1：任务恰创建一条
  await expect.poll(() => f_taskNames(f), { timeout: 10_000, message: '等待创建落定' }).toEqual(['夜间全量测试']);
  // 预期 2：脚本不被补写（创建不写清单）
  assert.equal(f.environment.fs.readTextFile(f_PKG_FILE), pkgBefore, '创建不应改写 package.json');
  // 预期 3：任务列表最终只展示一条本名称任务行
  const rows = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await expect(rows, '重复保存后应只有一条本名称任务行').toHaveCount(1, { timeout: 10_000 });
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
