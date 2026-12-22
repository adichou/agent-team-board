// BUG-20261211-002 beta 看板浏览器黑盒用例：真实页面与生产前后端（源码 node scripts/atb.mjs serve
// 启动 beta 看板、lite-browser 进入首页操作）。覆盖：深链直开普通项目正常渲染（EXPECT-01）、beta
// 徽标悬停提示新模式语义且中英同步（EXPECT-06）、beta 下反馈入口显隐与提交落单（EXPECT-07）。
// 入口口径：bin 分区——真实调用 package.json bin.atb 指向的入口脚本（经 Node 解释器运行源码
// scripts/atb.mjs serve）；浏览器经 litenvi-node/lite-browser.mjs 导航到业务首页。环境边界走
// litenvi-node lite 链，前置注册表混入另一类项目（agent-team-board + 普通项目）。实现未开始——
// 三例当前预期红灯（深链被拒、徽标提示仍旧文案、beta 反馈入口恒隐藏），红灯点统一用立即取值断言
// 快速失败，不拖默认超时。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { expect } from '@playwright/test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/守护子进程。
t_installNodeCommands();
t_installOsCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
// 宿主钩子夹具根（mock-agent 导入时已在真实盘备好守卫副本与 node_modules 符号链），一并走真实盘。
const f_HOOK_TMP_ROOT = path.dirname(i_hookPluginRoot());

// 文件级 mock 世界：真实仓库、litenvi 库与钩子夹具根走真实盘，业务数据全落内存卷。
liteFs.t_mock({ exclude: [f_REPO, f_LIB, f_HOOK_TMP_ROOT] });
liteHttp.t_mock();
liteServer.t_mock();
liteChildProcess.t_mock();
liteProcess.t_mock({ cwd: '/mock' });
liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在

// 进程级收尾：浏览器先关（避免半开连接拖住 close），再统一交还内存门面。
after(async () => {
  try {
    await browser.t_close();
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteFs.t_unmock();
  }
});

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：播种一个最小看板项目（数据/运行时骨架 + 项目根 package.json），packageName 决定它是否被
// 识别为 agent-team-board 项目。
function f_seedBoardProject(root, packageName) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261211', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.0', private: true }));
}

// 私有：把项目播种成满足 REQ-20261126-002 识别标准的反馈目标（根下同时有 scripts/atb.mjs、
// name 为 agent-team-board 的 package.json、已初始化的 agent-team-board/data）。
function f_seedFeedbackTarget(root) {
  f_seedBoardProject(root, 'agent-team-board');
  liteFs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'scripts', 'atb.mjs'), '// agent-team-board CLI 入口（测试夹具）\n');
}

// 私有：播种项目注册表（各用例独立注册表文件，互不串写）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
}

// REQ-20261222-006 单实例闸门装配：每次 serve 启动生成独立的实例登记路径（ATB_SERVER_REGISTRY，
// 规格「检测方式」的测试覆盖项）——文件级 mock 世界里多次真启动互不串写登记，闸门各自看到
// 「没有实例」，既有场景与断言保持原意图。
let f_serverRegistrySeq = 0;
function f_nextServerRegistry() {
  f_serverRegistrySeq += 1;
  return `/mock/bug-20261211-002-ui/server-instance/server-${f_serverRegistrySeq}.json`;
}

// 私有：源码启动（beta 模式）——宿主终端直接以 node 运行真实源码入口，返回 serve 进程结果。
async function f_betaServe(projectRoot, registryFile, port) {
  const agent = i_createMockAgent({ projectRoot, env: { ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry() } });
  const outcome = await agent.bash(`node '${f_REPO}scripts/atb.mjs' serve`);
  if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
  return outcome.result;
}

// 私有：对指定端口请求健康接口（独立观测面，不经页面）。
function f_health(port) {
  return new Promise((resolve) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}/api/health`, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ ok: response.statusCode === 200, status: response.statusCode, json, text });
      });
    });
    request.on('error', (error) => resolve({ ok: false, error: String(error && error.message ? error.message : error) }));
  });
}

let f_browserOpened = false;
// 私有：确保共享浏览器已打开并返回页面（首例打开，文件收尾统一关闭）。
async function f_page() {
  if (!f_browserOpened) {
    await browser.t_open({ locale: 'zh-CN' });
    f_browserOpened = true;
  }
  return browser.t_page();
}

// 私有：打开 beta 看板深链并等待页面引导完成（reqView 可见 + 首轮轮询离开「连接中…」——成功或
// 失败都算稳定终态，红灯断言在稳定态上取值，不在加载过渡态上猜时序）。
async function f_openBoard(page, port, projectRoot) {
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  await page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 15000 });
}

// 私有：当日本地日期戳（单号日期段），测试侧独立推导，不导入生产实现。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：等待项目切换的注册表重拉落定（switchProject 链以 GET /api/health 新回包为完成信号——
// 反馈入口显隐随这次重拉刷新）。账本跨用例累积，按进入时基线等「新回包出现」，不用绝对计数。
async function f_waitRegistryRefresh(baseline) {
  const healthSettled = () => liteServer.t_requests()
    .filter((r) => r.method === 'GET' && r.path === '/api/health' && (r.response !== undefined || r.finished || r.aborted)).length;
  await expect.poll(healthSettled, { timeout: 15000, message: '项目切换后注册表重拉应落定（/api/health 出现新回包）' }).toBeGreaterThan(baseline);
}

/**
 * 场景：SC-05 beta 看板页面——?project= 深链直开已初始化普通项目时看板正常渲染（BUG-20261211-002
 *       EXPECT-01 页面入口面），下拉框全列两类项目且选中深链项目。
 * 输入：【文件】内存卷中已初始化的 agent-team-board 项目 /mock/beta-board 与已初始化的普通项目
 *       /mock/plain-project（两类混存，独立注册表）；【页面】显式端口的 beta 看板深链
 *       /?project=<普通项目>。
 * 预期：1 健康接口全列两项目（伴随，当前绿）；2 首轮轮询为实时连接、看板主体可见（红灯点：当前
 *       深链被拒、页面停留离线错误态）；3 下拉框选中深链的普通项目（伴随）。
 * 单号：BUG-20261211-002（EXPECT-01）。
 */
test('SC-BUG-20261211-002-05 beta 看板深链直开普通项目正常渲染', async function testBetaBoardDeepLinkOpensPlainProject(t) {
  const projectRoot = '/mock/beta-board';
  const plainRoot = '/mock/plain-project';
  const registryFile = '/mock/bug-20261211-002/registry-beta-ui-05.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedBoardProject(plainRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot, plainRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 1：健康接口全列注册表项目（伴随约束，独立观测面）
  const health = await f_health(port);
  assert.ok(health.ok, `健康接口应可访问（端口 ${port}）：${health.error || health.status || ''}`);
  assert.deepEqual(health.json && health.json.projects, [projectRoot, plainRoot], `健康接口应全列注册表项目：${JSON.stringify(health.json)}`);
  // 输入：浏览器深链直开普通项目
  const page = await f_page();
  await f_openBoard(page, port, plainRoot);
  // 预期 2：首轮轮询为实时连接（红灯点：当前深链 400，页面停留「服务离线」错误态）
  const pollTitle = await page.locator('#pollState').getAttribute('title');
  assert.equal(pollTitle, '实时连接：每 2 秒自动刷新', `深链普通项目后应为实时连接（红灯点，当前：${pollTitle}）`);
  const boardHidden = await page.locator('#board').evaluate((el) => el.classList.contains('hidden'));
  assert.equal(boardHidden, false, `看板主体应可见（红灯点：当前 ${boardHidden ? '隐藏' : '可见'}）`);
  // 预期 3：下拉框全列且当前选中深链的普通项目（伴随）
  const selected = await page.locator('#projectSel').inputValue();
  assert.equal(selected, plainRoot, `下拉框应选中深链的普通项目（当前 ${selected}）`);
});

/**
 * 场景：SC-06 beta 徽标悬停提示与实际行为一致且中英文同步（BUG-20261211-002 EXPECT-06）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board、普通项目 /mock/plain-project
 *       与混存注册表；【页面】显式端口的 beta 看板首页，读徽标 title 后点顶栏语言切换按钮再读。
 * 预期：1 中文 title 含「可查看和使用所有项目」且不含「仅支持」（红灯点：当前为旧文案）；
 *       2 徽标文本仍为 beta（伴随）；3 切英文后 title 同步为含 all projects、不含 only the
 *       agent-team-board project 的英文文案（红灯点，经翻译落定信号等待后取值）。
 * 单号：BUG-20261211-002（EXPECT-06）。
 */
test('SC-BUG-20261211-002-06 beta 徽标悬停提示与语言同步', async function testBetaBadgeTooltipMatchesNewScope(t) {
  const projectRoot = '/mock/beta-board';
  const plainRoot = '/mock/plain-project';
  const registryFile = '/mock/bug-20261211-002/registry-beta-ui-06.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedBoardProject(plainRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot, plainRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 输入：浏览器打开 beta 看板（agent-team-board 自身看板，徽标显示入口）
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 1：中文 title 与新模式语义一致（红灯点：当前为「仅支持 agent-team-board 项目」旧文案）
  const zhTitle = await page.locator('#betaBadge').getAttribute('title');
  assert.ok(zhTitle.includes('可查看和使用所有项目') && !zhTitle.includes('仅支持'), `中文悬停提示应为「可查看和使用所有项目」语义（红灯点，当前：${zhTitle}）`);
  // 预期 2：徽标文本保持 beta（伴随，REQ-20261206-002 既有行为不变）
  assert.equal((await page.locator('#betaBadge').innerText()).trim(), 'beta', '徽标文本应保持 beta');
  // 输入：点顶栏语言切换按钮（中文 ⇄ English，初始中文 → 切英文）
  await page.locator('#btnLang').click();
  // 预期 3：英文 title 同步（翻译层异步重翻译，以 title 出现英文词条为落定信号；红灯点：当前无英文词条）
  await expect.poll(async () => page.locator('#betaBadge').getAttribute('title'), { timeout: 15000, message: '切英文后徽标悬停提示应同步英文文案' })
    .toMatch(/all projects/);
  const enTitle = await page.locator('#betaBadge').getAttribute('title');
  assert.ok(!enTitle.includes('only the agent-team-board project'), `英文提示不应再宣称仅支持 agent-team-board 项目（当前：${enTitle}）`);
});

/**
 * 场景：SC-07 beta 反馈入口显隐与提交落单（BUG-20261211-002 EXPECT-07）：ATB 项目自身看板入口
 *       隐藏（伴随，REQ-20261126-002 SC-02 口径），切到普通项目后入口可见、面板打开、提交后条目
 *       落在 agent-team-board 项目的看板数据，当前普通项目零落单。
 * 输入：【文件】内存卷中满足反馈识别标准的 agent-team-board 项目 /mock/beta-board（scripts/atb.mjs
 *       + name 为 agent-team-board 的 package.json + 已初始化数据目录）、已初始化的普通项目
 *       /mock/plain-project 与混存注册表；【页面】显式端口的 beta 看板，先开 ATB 自身再下拉框切普通
 *       项目，点「反馈」填表提交。
 * 预期：1 ATB 自身看板反馈按钮隐藏（伴随，当前绿）；2 切普通项目并等注册表重拉落定后反馈按钮可见
 *       （红灯点：当前 beta 恒隐藏）；3 面板目标条含提交目标 agent-team-board；4 成功提示含当天新单号
 *       REQ-<今天>-001；5 ATB 项目状态文件落盘 requirement/submitted（独立观测）；6 普通项目零落单。
 * 单号：BUG-20261211-002（EXPECT-07）。
 */
test('SC-BUG-20261211-002-07 beta 反馈入口显隐与提交落单', async function testBetaFeedbackEntryVisibleAndSubmits(t) {
  const stamp = f_today();
  const reqId = `REQ-${stamp}-001`;
  const projectRoot = '/mock/beta-board';
  const plainRoot = '/mock/plain-project';
  const registryFile = '/mock/bug-20261211-002/registry-beta-ui-07.json';
  f_seedFeedbackTarget(projectRoot); // 满足识别标准的反馈目标（当前项目为它时入口隐藏）
  f_seedBoardProject(plainRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot, plainRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 输入：浏览器打开 ATB 项目自身看板
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 1：ATB 项目自身看板反馈入口隐藏（伴随约束，当前项目是 agent-team-board 自身）
  const hiddenAtSelf = await page.locator('#btnFeedback').evaluate((el) => el.classList.contains('hidden'));
  assert.equal(hiddenAtSelf, true, `ATB 项目自身看板反馈入口应隐藏（当前 ${hiddenAtSelf ? '隐藏' : '可见'}）`);
  // 输入：顶栏项目选择器切到普通项目（switchProject 链重拉注册表，反馈入口随重拉刷新）
  const healthBaseline = liteServer.t_requests()
    .filter((r) => r.method === 'GET' && r.path === '/api/health' && (r.response !== undefined || r.finished || r.aborted)).length;
  await page.locator('#projectSel').selectOption(plainRoot);
  await f_waitRegistryRefresh(healthBaseline);
  // 预期 2：普通项目看板反馈入口可见（红灯点：当前 beta 模式恒隐藏，立即取值断言快速红灯）
  const feedbackButton = page.locator('#btnFeedback');
  assert.equal(await feedbackButton.count(), 1, '预期 2：beta 普通项目看板应有「反馈」按钮（红灯点）');
  assert.equal(await feedbackButton.evaluate((el) => !el.classList.contains('hidden') && el.getBoundingClientRect().width > 0), true, '预期 2：beta 普通项目看板「反馈」按钮应可见（红灯点：当前恒隐藏）');
  // 预期 3：点击打开反馈面板，目标项目条标注提交目标 agent-team-board
  await feedbackButton.click();
  await expect(page.locator('#feedbackPanelWrap'), '预期 3：反馈面板应打开').toBeVisible({ timeout: 5000 });
  await expect(page.locator('#fbBanner'), '预期 3：目标项目条应标注提交目标 agent-team-board').toContainText('agent-team-board', { timeout: 5000 });
  // 输入：填标题与描述并提交（类型保持「需求」）
  await page.locator('#fbTitle').fill('beta 调试提交的反馈');
  await page.locator('#fbDesc').fill('beta 模式下验证反馈功能（开发调试）。');
  await page.locator('#fbSubmit').click();
  // 预期 4：成功提示含当天新单号（红灯伴随——入口转可见后走通的提交流程）
  await expect(page.locator('#toast'), `预期 4：应显示含新单号 ${reqId} 的成功提示`).toContainText(reqId, { timeout: 10000 });
  // 预期 5：独立观测 ATB 项目状态文件——requirement、待接受（落单到 agent-team-board 看板数据）
  const stateFile = path.join(projectRoot, 'agent-team-board', 'runtime', 'status', `${reqId}.json`);
  const atbState = JSON.parse(liteFs.readFileSync(stateFile, 'utf8'));
  assert.deepEqual([atbState.type, atbState.status], ['requirement', 'submitted'], `预期 5：${reqId} 应落盘在 agent-team-board 项目（type/status = requirement/submitted）`);
  // 预期 6：当前普通项目零落单（反馈只写目标项目）
  assert.deepEqual(liteFs.readdirSync(path.join(plainRoot, 'agent-team-board', 'data', 'requirements')), [], '预期 6：普通项目 requirements 目录不应产生条目');
  assert.deepEqual(liteFs.readdirSync(path.join(plainRoot, 'agent-team-board', 'data', 'bugs')), [], '预期 6：普通项目 bugs 目录不应产生条目');
});
