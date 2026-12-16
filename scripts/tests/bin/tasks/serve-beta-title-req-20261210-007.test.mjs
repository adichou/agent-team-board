// REQ-20261210-007 beta 模式网页标题加 beta 字样（标题基础格式已按 REQ-20261216-010 修订为
// 「ATB · 项目名」，不再出现「智能体团队看板 / Agent Team Board」字样）：beta 看板标签页标题呈
// 「ATB · 项目名 beta」，默认模式看板保持「ATB · 项目名」不带 beta；语言在中文/英文间切换后标题
// 不变且仍保留 beta 字样；健康结论读取失败时标题回退为无 beta 形态（项目名保留）、故障恢复后还原。
// 入口口径与 REQ-20261206-002 同族：源码启动经宿主终端工具以 node 运行真实源码入口
// scripts/atb.mjs serve（模拟开发者在检出工作区起服务）；命令启动经 package.json 声明的 atb 命令
// （bin/atb 包装器 → npm 安装产物，测试在真实临时目录按 npm 产物布局备好安装形态源码根再安装）。
// 标题经浏览器页面 document.title 观测；健康结论经 /api/health 公开接口与 lite-server 回包账本
// 独立观测（SC-04 的失败注入用 lite-server 服务端故障替换，不影响其余接口）。
// 环境边界：litenvi-node lite 门面（文件 / 网络 / 服务 / 子进程 / 进程走内存卷与虚拟世界，
// 浏览器走 lite-browser 共享真实浏览器），真实盘白名单只含仓库根、litenvi 库、安装形态源码根
// 与钩子夹具根；业务数据全部落内存卷，不写真实磁盘。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { expect } from '@playwright/test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node/npm 供 CLI、守护子进程与
// 安装形态链接式安装，os 供 bin/atb Shell 包装器的 sh 解释执行。
t_installNodeCommands();
t_installOsCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
// 宿主钩子夹具根（mock-agent 导入时已在真实盘备好守卫副本与 node_modules 符号链），一并走真实盘。
const f_HOOK_TMP_ROOT = path.dirname(i_hookPluginRoot());

// 安装形态源码根：mock 前在真实临时目录按 npm 产物布局备好（bin/atb + scripts 入口 + lib/web/node_modules
// 软链回真实仓库），物理路径含 node_modules 段——mock 世界禁止运行纯内存 ESM，真实盘是唯一可执行形态。
const f_CMDSTART = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'atb-cmdstart-')));
const f_CMDSTART_PKG = path.join(f_CMDSTART, 'node_modules', 'agent-team-board');
const f_CMD_PREFIX = '/mock/cmdstart-prefix'; // 安装形态源码根的全局安装前缀（内存卷）
{
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'bin'), { recursive: true });
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'scripts'), { recursive: true });
  liteFs.copyFileSync(path.join(f_REPO, 'bin', 'atb'), path.join(f_CMDSTART_PKG, 'bin', 'atb'));
  liteFs.writeFileSync(path.join(f_CMDSTART_PKG, 'package.json'), JSON.stringify({ name: 'agent-team-board', version: '0.3.15', bin: { atb: 'bin/atb' } }));
  liteFs.copyFileSync(path.join(f_REPO, 'scripts', 'atb.mjs'), path.join(f_CMDSTART_PKG, 'scripts', 'atb.mjs'));
  liteFs.copyFileSync(path.join(f_REPO, 'scripts', 'server.mjs'), path.join(f_CMDSTART_PKG, 'scripts', 'server.mjs'));
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'lib'), path.join(f_CMDSTART_PKG, 'scripts', 'lib'));
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'web'), path.join(f_CMDSTART_PKG, 'scripts', 'web'));
  liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), path.join(f_CMDSTART_PKG, 'node_modules'));
}

// 文件级 mock 世界：真实仓库、litenvi 库、安装形态源码根与钩子夹具根走真实盘，业务数据全落内存卷。
liteFs.t_mock({ exclude: [f_REPO, f_LIB, f_CMDSTART, f_HOOK_TMP_ROOT] });
liteHttp.t_mock();
liteServer.t_mock();
liteChildProcess.t_mock();
liteProcess.t_mock({ cwd: '/mock' });
liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在

// 进程级收尾：浏览器与内存门面统一交还（浏览器先关，避免半开连接拖住 close），再清理真实临时目录。
after(async () => {
  try {
    await browser.t_close();
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteFs.t_unmock();
    liteFs.rmSync(f_CMDSTART, { recursive: true, force: true });
  }
});

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听。
// 各用例独占端口即独占 origin，浏览器 localStorage（语言选择等）互不串用。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：播种一个最小看板项目（数据/运行时骨架 + 项目根 package.json），packageName 决定它是否被
// 识别为 agent-team-board 项目（beta 看板仅收该类项目）。
function f_seedBoardProject(root, packageName) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261206', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.0', private: true }));
}

// 私有：播种项目注册表（各用例独立注册表文件，互不串写）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
}

// 私有：源码启动——宿主终端直接以 node 运行真实源码入口（不经安装包装器），返回 serve 进程结果。
// 守卫钩子经钩子夹具根的真实副本放行非写入命令；显式传端口（ATB_PORT 经环境传入守护进程）。
async function f_betaServe(projectRoot, registryFile, port) {
  const env = { ATB_REGISTRY: registryFile, ATB_PORT: String(port) };
  const agent = i_createMockAgent({ projectRoot, env });
  const outcome = await agent.bash(`node '${f_REPO}scripts/atb.mjs' serve`);
  if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
  return outcome.result;
}

// 私有：命令启动——把安装形态源码根按 npm 全局流程装进内存前缀，再经声明的 atb 命令运行 serve。
async function f_defaultServe(projectRoot, registryFile, port) {
  const bin = path.join(f_CMD_PREFIX, 'bin');
  if (!liteFs.existsSync(path.join(bin, 'atb'))) {
    const installed = liteChildProcess.spawnSync('npm', ['install', '-g', f_CMDSTART_PKG, '--prefix', f_CMD_PREFIX], { cwd: f_CMDSTART_PKG, encoding: 'utf8' });
    if (installed.status !== 0) throw new Error(`安装形态源码根安装失败：${installed.stderr || installed.stdout}`);
  }
  const child = liteChildProcess.spawn('atb', ['serve'], {
    cwd: projectRoot,
    env: { ...process.env, ATB_REGISTRY: registryFile, ATB_PORT: String(port), PATH: bin + path.delimiter + process.env.PATH },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  return { exitCode: closed.code, stdout, stderr };
}

// 私有：从 serve 启动输出解析服务地址端口；解析不到返回 null（交由用例断言给出诊断）。
function f_portFromStdout(stdout) {
  const matched = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(stdout));
  return matched ? matched[1] : null;
}

// 私有：对指定端口请求健康接口，网络错误转成 ok:false（由用例断言给出诊断，不作为环境异常逸出）。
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

// 私有：确保共享浏览器已打开并返回页面（首例打开，文件收尾统一关闭）。
let f_browserOpened = false;
async function f_page() {
  if (!f_browserOpened) {
    await browser.t_open({ locale: 'zh-CN' });
    f_browserOpened = true;
  }
  return browser.t_page();
}

// 私有：在指定端口的看板 origin 上打开业务首页。先导航到同源健康检查页清空浏览器存储
// （防同端口复用时语言选择等残留串场），再进入带 ?project= 的看板首页并等待看板内容渲染完成——
// boot 先 await 健康结论再渲染首屏，#reqView 就绪即健康通道（徽标与标题同步点）已完成。
async function f_openBoard(page, port, projectRoot) {
  await page.goto(`http://127.0.0.1:${port}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
}

/**
 * 场景：beta 看板与默认模式看板的浏览器标签页标题对照（从真实启动入口驱动，浏览器打开首页观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与普通项目 /mock/plain-project
 *       及各自独立注册表；【命令】宿主终端 node 源码入口 serve（beta）与安装形态 atb serve（默认），
 *       均显式空闲端口；【页面】两个看板的首页。
 * 预期：beta 看板标题为「ATB · beta-board beta」（「ATB · 项目名」基础格式后附加 beta 字样，标题
 *       不含「智能体团队看板」字样）且徽标仍在；默认模式看板健康接口 mode=default，标题保持
 *       「ATB · plain-project」不带 beta。
 * 单号：REQ-20261210-007（SC-01 / SC-02）；标题基础格式按 REQ-20261216-010 修订（原「智能体团队
 *       看板」改为「ATB · 项目名」）。
 */
test('SC-01/SC-02 beta 看板标题带 beta 字样、默认看板标题不带 beta', async function testBoardTitleShowsBetaOnlyInBetaMode(t) {
  // 输入：beta——内存卷 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261210-007/registry-beta-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const betaPort = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, betaPort);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  assert.equal(f_portFromStdout(serve.stdout), String(betaPort), `启动输出应包含所传端口的服务地址：stdout=${serve.stdout}`);
  const betaPage = await f_page();
  await f_openBoard(betaPage, betaPort, projectRoot);
  // 预期 2：beta 模式标签页标题为「ATB · 项目名」基础格式 + beta 字样（REQ-20261216-010 修订后的形态）
  const betaTitle = await betaPage.title();
  assert.equal(betaTitle, 'ATB · beta-board beta', `beta 看板标签页标题应为「ATB · beta-board beta」，实际「${betaTitle}」`);
  // 预期 3：顶栏品牌区 beta 徽标仍渲染（REQ-20261206-002 既有行为不受标题改动影响）
  const badgeCount = await betaPage.locator('#betaBadge').count();
  assert.equal(badgeCount, 1, `beta 看板品牌区应仍渲染 1 个 #betaBadge 徽标，实际 ${badgeCount} 个`);

  // 输入：default——内存卷普通项目与独立注册表，安装形态 atb serve（显式端口）
  const plainRoot = '/mock/plain-project';
  const plainRegistry = '/mock/req-20261210-007/registry-default-02.json';
  f_seedBoardProject(plainRoot, 'plain-app');
  f_seedRegistry(plainRegistry, [plainRoot]);
  const defaultPort = await f_freePort();
  const defaultServe = await f_defaultServe(plainRoot, plainRegistry, defaultPort);
  // 预期 4：默认模式看板成功启动且健康接口标明 default 模式
  assert.equal(defaultServe.exitCode, 0, `默认模式看板应成功启动：stdout=${defaultServe.stdout} stderr=${defaultServe.stderr}`);
  const health = await f_health(defaultPort);
  assert.ok(health.ok, `默认模式健康接口应可访问（端口 ${defaultPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'default', `健康接口应标明 default 模式：${JSON.stringify(health.json)}`);
  await f_openBoard(betaPage, defaultPort, plainRoot);
  // 预期 5：默认模式标签页标题保持「ATB · plain-project」，不带 beta 字样（对照断言，REQ-20261216-010 修订后形态）
  const defaultTitle = await betaPage.title();
  assert.equal(defaultTitle, 'ATB · plain-project', `默认模式看板标题应保持「ATB · plain-project」不带 beta，实际「${defaultTitle}」`);
});

/**
 * 场景：beta 看板在中文/英文间切换语言后，标签页标题不变且仍保留 beta 字样（浏览器页面入口观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【界面】顶栏语言按钮 #btnLang 先切英文再切回中文。
 * 预期：中文标题为「ATB · beta-board beta」；切到英文标题不变（标题已按 REQ-20261216-010 改为
 *       「ATB · 项目名」格式，不再随语言翻译，取代旧的「Agent Team Board beta」形态）；切回中文
 *       标题仍不变——语言切换不丢失 beta 字样。
 * 单号：REQ-20261210-007（SC-03）；标题不随语言变化的口径按 REQ-20261216-010 SPEC-03 修订。
 */
test('SC-03 beta 看板语言切换后标题保留 beta 字样', async function testBetaTitleKeepsBetaAfterLanguageSwitch(t) {
  // 输入：内存卷 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261210-007/registry-beta-03.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：中文界面标签页标题为「ATB · 项目名」+ beta 字样（REQ-20261216-010 修订后基线）
  const zhTitle = await page.title();
  assert.equal(zhTitle, 'ATB · beta-board beta', `中文界面标题应为「ATB · beta-board beta」，实际「${zhTitle}」`);
  // 输入：点击顶栏语言按钮切换到英文，等切换完成（按钮转为「中」）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切换到英文后按钮应显示「中」').toHaveText('中');
  // 预期 3：英文界面标题不变（ATB 与项目名无需翻译），语言切换不丢 beta
  const enTitle = await page.title();
  assert.equal(enTitle, 'ATB · beta-board beta', `英文界面标题应保持「ATB · beta-board beta」不变，实际「${enTitle}」`);
  // 输入：再点击语言按钮切回中文，等切换完成（按钮转回「EN」）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切回中文后按钮应显示「EN」').toHaveText('EN');
  // 预期 4：切回中文后标题仍为同一形态
  const backTitle = await page.title();
  assert.equal(backTitle, 'ATB · beta-board beta', `切回中文后标题应保持「ATB · beta-board beta」，实际「${backTitle}」`);
});

/**
 * 场景：beta 看板健康结论读取失败时标签页标题回退为无 beta 形态，故障恢复后标题还原
 * （浏览器页面入口观测；失败用 lite-server 服务端故障把 /api/health 回包替换为 500）。
 * 输入：【文件】内存卷中两个 agent-team-board 项目 /mock/beta-board、/mock/beta-board-2 与独立
 *       注册表（「管理项目」面板可执行项目切换，切换是健康重拉的真实界面入口）；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【界面】打开「管理项目」面板点击另一项目「切换」，
 *       健康接口故障期间切换、移除故障后在保持打开的面板内直接切回原项目再触发健康重拉
 *       （既有行为：项目切换不收起面板）。
 * 预期：失败前标题已带 beta 字样；健康读取以 500 失败落账后标题回退为「ATB · beta-board-2」（与
 *       徽标移除同口径，模式未知不误标；标题保留切换后的当前项目名、仅去掉 beta 字样；健康结论
 *       落账与标题绘制之间有异步间隙，轮询等待回退完成）；故障移除、健康读取恢复后切回原项目，
 *       标题还原为「ATB · beta-board beta」（同为轮询等待还原完成）。
 * 单号：REQ-20261210-007（SC-04）；标题格式与「失败保留项目名」口径按 REQ-20261216-010
 *       （SPEC-01 / SPEC-05）修订。
 */
test('SC-04 健康结论读取失败标题回退、恢复后还原', async function testBetaTitleDropsBetaWhenHealthUnavailable(t) {
  // 输入：内存卷两个 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const otherRoot = '/mock/beta-board-2';
  const registryFile = '/mock/req-20261210-007/registry-beta-04.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedBoardProject(otherRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot, otherRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：失败前标签页标题已带 beta 字样（回退口径的前提基线）
  const beforeTitle = await page.title();
  assert.equal(beforeTitle, 'ATB · beta-board beta', `失败前标题应为「ATB · beta-board beta」，实际「${beforeTitle}」`);
  // 基线：当前健康接口成功回包数（恢复阶段按增量观测，不受启动期请求污染）
  const healthOkBefore = liteServer.t_requests().filter((r) => r.method === 'GET' && r.path === '/api/health' && r.status === 200).length;
  // 输入：打开管理项目面板，注入 /api/health 500 故障，点击另一项目的「切换」触发健康重拉
  await page.locator('#btnProjManage').click();
  await expect(page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible();
  const removeFault = liteServer.t_inject({ path: '/api/health', status: 500 });
  t.after(removeFault);
  await page.locator(`#projList [data-pj-switch="${otherRoot}"]`).click();
  // 预期 3：切换触发的健康读取以 500 失败落账（lite-server 回包账本独立观测）
  await expect.poll(() => liteServer.t_requests().filter((r) => r.method === 'GET' && r.path === '/api/health' && r.status === 500).length, { timeout: 10000, message: '切换应触发 /api/health 健康读取且以 500 失败落账' }).toBeGreaterThan(0);
  // 预期 4：健康读取失败后标签页标题回退为「ATB · beta-board-2」——去掉 beta 字样、保留切换后
  // 的当前项目名（失败结论落账与标题绘制之间有异步间隙，轮询等待回退完成，不做落账后立即读的时序假设）
  await expect.poll(() => page.title(), { timeout: 10000, message: '健康读取失败后标题应回退为「ATB · beta-board-2」（去掉 beta 字样、项目名保留，轮询等待回退完成）' }).toBe('ATB · beta-board-2');
  // 输入：移除故障。既有行为：项目切换不收起「管理项目」面板（面板只在初始化/导入成功或显式
  // 关闭时收起）——面板仍开着，直接点击原项目的「切换」按钮再次触发健康重拉；不再点
  // #btnProjManage（会被仍打开的 #projModalWrap 弹窗层拦截）
  removeFault();
  await expect(page.locator('#projModalWrap'), '项目切换后面板应保持打开（切换不收起面板），可直接再次切换').toBeVisible();
  await page.locator(`#projList [data-pj-switch="${projectRoot}"]`).click();
  // 预期 5：故障移除后的健康读取成功落账（按增量观测）
  await expect.poll(() => liteServer.t_requests().filter((r) => r.method === 'GET' && r.path === '/api/health' && r.status === 200).length, { timeout: 10000, message: '故障移除后切换应触发健康读取且成功落账' }).toBeGreaterThan(healthOkBefore);
  // 预期 6：健康恢复、切回原项目后标签页标题还原为「ATB · beta-board beta」
  // （恢复结论落账与标题绘制同为异步间隙，轮询等待还原完成）
  await expect.poll(() => page.title(), { timeout: 10000, message: '健康恢复后标题应还原为「ATB · beta-board beta」（轮询等待还原完成）' }).toBe('ATB · beta-board beta');
});
