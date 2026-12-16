// REQ-20261216-010 浏览器标签页标题改为「ATB · 项目名」：已选中项目时标题为「ATB · 项目名」且不再
// 含「智能体团队看板 / Agent Team Board」字样，beta 模式在末尾附加 beta 字样（beta 徽标不受影响）；
// 切换项目（管理项目面板「切换」）后标题项目名段同步更新；中/英文切换标题不变且保留 beta 字样；
// 无选中项目（「暂无项目」空态）时标题只有「ATB」（beta 模式「ATB beta」），首页 HTML 静态
// <title> 同步为「ATB」。健康读取失败的回退/还原见同族既有用例 serve-beta-title-req-20261210-007
// （已按本单规格修订）。
// SC-04 空态前提（交回分析修订）：「暂无项目」空态不经启动直达——beta 源码启动下服务端对空注册
// 表有既有播种行为（把启动目录登记为默认项目），而启动横幅对「默认项目为空」尚无兜底
// （scripts/server.mjs f_onListening 对 null 直接 i_dataDirFrom 崩溃，既有问题、非本单引入）；
// 用例改为经「管理项目」面板移出唯一项目（启动目录自身）落入空态——运行期空态由注册表 removed
// 清单保持（f_defaultProjectRoot 对已移出启动目录不回播，scripts/server.mjs 既有口径）。
// 入口口径与 serve-beta-title-req-20261210-007 同族：源码启动经宿主终端工具以 node 运行真实源码入口
// scripts/atb.mjs serve（模拟开发者在检出工作区起服务，beta 模式）；标题经浏览器页面 document.title
// 观测；首页静态标题经 GET / 回包观测。
// 环境边界：litenvi-node lite 门面（文件 / 网络 / 服务 / 子进程 / 进程走内存卷与虚拟世界，
// 浏览器走 lite-browser 共享真实浏览器），真实盘白名单只含仓库根、litenvi 库与钩子夹具根；
// 业务数据全部落内存卷，不写真实磁盘。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { expect } from '@playwright/test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node/npm 供 CLI 与守护子进程，
// os 供 serve 守护链路的 Shell 解释执行。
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

// 进程级收尾：浏览器与内存门面统一交还（浏览器先关，避免半开连接拖住 close）。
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

// 私有：对指定端口请求文本回包（GET），网络错误转成 ok:false（由用例断言给出诊断，不作为环境异常逸出）。
function f_getText(port, reqPath) {
  return new Promise((resolve) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}${reqPath}`, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({ ok: response.statusCode === 200, status: response.statusCode, text }));
    });
    request.on('error', (error) => resolve({ ok: false, status: null, text: '', error: String(error && error.message ? error.message : error) }));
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
// boot 先 await 健康结论再渲染首屏，#reqView 就绪即健康通道（标题同步点）已完成。
async function f_openBoard(page, port, projectRoot) {
  await page.goto(`http://127.0.0.1:${port}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
}

/**
 * 场景：beta 看板（已选中项目）的标签页标题格式（从真实启动入口驱动，浏览器打开首页观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【页面】该项目看板首页（URL 深链 ?project= 落定项目）。
 * 预期：标签页标题为「ATB · beta-board beta」（「ATB · 项目名」基础格式 + beta 字样），不含
 *       「智能体团队看板 / Agent Team Board」字样；顶栏品牌区 beta 徽标照常渲染（标题改动不
 *       影响页内品牌与徽标）。
 * 单号：REQ-20261216-010（SPEC-01 / SC-01）。
 */
test('SC-01 beta 看板标题为「ATB · 项目名 beta」且不含旧品牌字样', async function testTitleShowsProjectNameInBetaMode(t) {
  // 输入：内存卷 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261216-010/registry-title-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动（源码入口 = beta 模式，标题 beta 字样断言即模式观测面）
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：先等标题绘制收敛——只观察「任一实现终态出现」（旧「智能体团队看板 beta」/新
  // 「ATB · beta-board beta」），期望判定交给下方 node:assert（红灯核验按 ERR_ASSERTION 判定，
  // expect 终断言的失败码不作红灯口径）
  await expect.poll(() => page.title(), { timeout: 10000, message: '标签页标题应绘制收敛（旧终态「智能体团队看板 beta」或新终态「ATB · beta-board beta」）' }).toMatch(/^(智能体团队看板|ATB · beta-board) beta$/);
  // 预期 3：新格式标题「ATB · 项目名」+ beta 字样（本单新行为）
  const title = await page.title();
  assert.equal(title, 'ATB · beta-board beta', `beta 看板标签页标题应为「ATB · beta-board beta」，实际「${title}」`);
  // 预期 4：标题不再含旧品牌「智能体团队看板 / Agent Team Board」字样（本单新行为）
  assert.ok(!title.includes('智能体团队看板') && !title.includes('Agent Team Board'), `标题不应再含「智能体团队看板 / Agent Team Board」字样，实际「${title}」`);
  // 预期 5：顶栏品牌区 beta 徽标照常渲染（页内品牌与徽标不在本单范围，不受标题改动影响）
  const badgeCount = await page.locator('#betaBadge').count();
  assert.equal(badgeCount, 1, `beta 看板品牌区应仍渲染 1 个 #betaBadge 徽标，实际 ${badgeCount} 个`);
});

/**
 * 场景：切换项目后标签页标题的项目名段同步更新（从真实启动入口驱动，管理项目面板「切换」观测）。
 * 输入：【文件】内存卷中两个 agent-team-board 项目 /mock/proj-alpha、/mock/proj-beta 与独立注册表；
 *       【命令】宿主终端 node 源码入口 serve（显式空闲端口）；【界面】打开「管理项目」面板依次
 *       点击另一项目与原项目的「切换」（既有行为：项目切换不收起面板）。
 * 预期：打开时标题为「ATB · proj-alpha beta」；切到 proj-beta 后标题变为「ATB · proj-beta beta」，
 *       切回 proj-alpha 后恢复「ATB · proj-alpha beta」——项目名段始终跟随当前选中项目，无需刷新页面。
 * 单号：REQ-20261216-010（SPEC-02 / SC-02）。
 */
test('SC-02 切换项目后标题项目名段同步更新', async function testTitleSyncsOnProjectSwitch(t) {
  // 输入：内存卷两个 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/proj-alpha';
  const otherRoot = '/mock/proj-beta';
  const registryFile = '/mock/req-20261216-010/registry-title-02.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedBoardProject(otherRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot, otherRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：打开时标题绘制收敛后项目名段为 proj-alpha（收敛观察同 SC-01 口径：只等任一实现
  // 终态出现，期望判定交给断言）
  await expect.poll(() => page.title(), { timeout: 10000, message: '打开看板后标题应绘制收敛（旧终态「智能体团队看板 beta」或新终态「ATB · proj-alpha beta」）' }).toMatch(/^(智能体团队看板|ATB · proj-alpha) beta$/);
  const baseTitle = await page.title();
  assert.equal(baseTitle, 'ATB · proj-alpha beta', `打开看板后标题应为「ATB · proj-alpha beta」，实际「${baseTitle}」`);
  // 输入：打开管理项目面板，点击 proj-beta 的「切换」
  await page.locator('#btnProjManage').click();
  await expect(page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible();
  await page.locator(`#projList [data-pj-switch="${otherRoot}"]`).click();
  // 预期 3：切到 proj-beta 后标题项目名段同步更新为 proj-beta（收敛观察：旧实现切换后标题不变、
  // 新实现变为新项目名段，任一终态出现即判定就绪；切换结论落账与标题绘制之间的异步间隙由轮询吸收）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切换后标题应收敛（旧终态「智能体团队看板 beta」或新终态「ATB · proj-beta beta」）' }).toMatch(/^(智能体团队看板|ATB · proj-beta) beta$/);
  const switchedTitle = await page.title();
  assert.equal(switchedTitle, 'ATB · proj-beta beta', `切换项目后标题应为「ATB · proj-beta beta」，实际「${switchedTitle}」`);
  // 输入：面板保持打开（切换不收起面板），点击原项目的「切换」切回
  await expect(page.locator('#projModalWrap'), '项目切换后面板应保持打开（切换不收起面板）').toBeVisible();
  await page.locator(`#projList [data-pj-switch="${projectRoot}"]`).click();
  // 预期 4：切回 proj-alpha 后标题恢复原项目名段（收敛观察 + 断言判定，同上）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切回后标题应收敛（旧终态「智能体团队看板 beta」或新终态「ATB · proj-alpha beta」）' }).toMatch(/^(智能体团队看板|ATB · proj-alpha) beta$/);
  const backTitle = await page.title();
  assert.equal(backTitle, 'ATB · proj-alpha beta', `切回原项目后标题应恢复「ATB · proj-alpha beta」，实际「${backTitle}」`);
});

/**
 * 场景：中/英文界面切换后标签页标题不变且保留 beta 字样（浏览器页面入口观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【界面】顶栏语言按钮 #btnLang 先切英文再切回中文。
 * 预期：标题始终为「ATB · beta-board beta」——ATB 与项目名不随界面语言翻译（取代旧行为「英文
 *       界面标题为 Agent Team Board beta」），语言切换不丢失 beta 字样。
 * 单号：REQ-20261216-010（SPEC-03 / SC-03）。
 */
test('SC-03 中英文切换后标题不变且保留 beta 字样', async function testTitleStaysAcrossLanguageSwitch(t) {
  // 输入：内存卷 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261216-010/registry-title-03.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：中文界面标题绘制收敛基线（收敛观察同 SC-01 口径：只等任一实现终态出现，判定交断言）
  await expect.poll(() => page.title(), { timeout: 10000, message: '中文界面标题应绘制收敛（旧终态「智能体团队看板 beta」或新终态「ATB · beta-board beta」）' }).toMatch(/^(智能体团队看板|ATB · beta-board) beta$/);
  const zhTitle = await page.title();
  assert.equal(zhTitle, 'ATB · beta-board beta', `中文界面标题应为「ATB · beta-board beta」，实际「${zhTitle}」`);
  // 输入：点击顶栏语言按钮切换到英文，等切换完成（按钮转为「中」，两种实现下都成立的完成信号）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切换到英文后按钮应显示「中」').toHaveText('中');
  // 预期 3：英文界面标题不变（收敛观察：旧实现英文终态「Agent Team Board beta」/新实现标题不变）
  await expect.poll(() => page.title(), { timeout: 10000, message: '英文界面标题应收敛（旧终态「Agent Team Board beta」或新终态保持「ATB · beta-board beta」）' }).toMatch(/^(智能体团队看板|Agent Team Board|ATB · beta-board) beta$/);
  const enTitle = await page.title();
  assert.equal(enTitle, 'ATB · beta-board beta', `英文界面标题应保持「ATB · beta-board beta」不变，实际「${enTitle}」`);
  // 输入：再点击语言按钮切回中文，等切换完成（按钮转回「EN」）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切回中文后按钮应显示「EN」').toHaveText('EN');
  // 预期 4：切回中文后标题仍为同一形态（收敛观察 + 断言判定）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切回中文后标题应收敛（旧终态「智能体团队看板 beta」或新终态「ATB · beta-board beta」）' }).toMatch(/^(智能体团队看板|ATB · beta-board) beta$/);
  const backTitle = await page.title();
  assert.equal(backTitle, 'ATB · beta-board beta', `切回中文后标题应保持「ATB · beta-board beta」，实际「${backTitle}」`);
});

/**
 * 场景：无选中项目（「暂无项目」空态）的标签页标题回退与首页静态标题
 * （从真实启动入口驱动；静态标题经 GET / 回包观测，动态标题经浏览器页面观测）。
 * 输入：【文件】内存卷 agent-team-board 项目 /mock（即 serve 启动目录，注册表唯一项目）；【命令】
 *       宿主终端 node 源码入口 serve（显式空闲端口，beta 模式）；【界面】打开首页（不带 ?project=
 *       深链）后经「管理项目」面板移出唯一项目并在确认弹层确认，落入「暂无项目」空态。
 *       空态前提（交回分析修订）：空注册表启动会被服务端既有播种行为登记启动目录为默认项目，且
 *       启动横幅对默认项目为空尚无兜底（既有问题，非本单引入），故空态经移出唯一项目到达；运行期
 *       空态由注册表 removed 清单保持（服务端对已移出启动目录不回播）。
 * 预期：首页 HTML 静态 <title> 为「ATB」（启动首帧形态，不含「智能体团队看板」）；默认项目落定后
 *       标题带「ATB · mock」项目段；唯一项目移出、空态落定后标签页标题为「ATB beta」（仅品牌短名
 *       + beta 字样，无悬挂的「 · 」分隔）。
 * 单号：REQ-20261216-010（SPEC-04 / SC-04）。
 */
test('SC-04 无选中项目标题为「ATB beta」且静态首页标题为「ATB」', async function testTitleWithoutProjectFallsBackToAtb(t) {
  // 输入：内存卷 agent-team-board 项目 /mock（serve 启动目录，注册表唯一项目）与宿主终端 node
  //       源码入口 serve（显式端口）
  const projectRoot = '/mock';
  const registryFile = '/mock/req-20261216-010/registry-title-04.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 2：首页 HTML 静态 <title> 为「ATB」（启动首帧形态，服务端交付的首页即此形态）
  const home = await f_getText(port, '/');
  assert.ok(home.ok, `首页应可访问（端口 ${port}）：${home.error || home.status || ''}`);
  const staticTitle = (/<title>([^<]*)<\/title>/.exec(home.text) || [])[1] || null;
  assert.equal(staticTitle, 'ATB', `首页 HTML 静态 <title> 应为「ATB」，实际「${staticTitle}」`);
  const page = await f_page();
  await page.goto(`http://127.0.0.1:${port}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  // 基线：服务端默认项目（启动目录 /mock）落定后标题带项目名段（收敛观察同 SC-01 口径：
  // 只等任一实现终态出现，期望判定交给下方 node:assert）
  await expect.poll(() => page.title(), { timeout: 10000, message: '默认项目落定后标题应绘制收敛（旧终态「智能体团队看板 beta」或新终态「ATB · mock beta」）' }).toMatch(/^(智能体团队看板|ATB · mock) beta$/);
  const baseTitle = await page.title();
  assert.equal(baseTitle, 'ATB · mock beta', `默认项目落定后标题应为「ATB · mock beta」，实际「${baseTitle}」`);
  // 输入：打开「管理项目」面板，移出唯一项目（启动目录 /mock）并在确认弹层确认
  await page.locator('#btnProjManage').click();
  await expect(page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible();
  await page.locator(`#projList [data-pj-remove="${projectRoot}"]`).click();
  await expect(page.locator('#projConfirm'), '移出确认弹层应打开').toBeVisible();
  await page.locator('#projRemoveOk').click();
  // 基线：移出落定——选择器进入「暂无项目」空态（服务端对已移出启动目录不回播，空态由 removed 保持）
  await expect.poll(() => page.locator('#projectSel').textContent(), { timeout: 15000, message: '唯一项目移出后应进入「暂无项目」空态（注册表重拉与清空落位完成）' }).toContain('暂无项目');
  // 预期 3：无选中项目时标签页标题为「ATB beta」（收敛观察：旧终态「智能体团队看板 beta」/新终态
  // 「ATB beta」，判定交断言）
  await expect.poll(() => page.title(), { timeout: 10000, message: '无项目标题应绘制收敛（旧终态「智能体团队看板 beta」或新终态「ATB beta」）' }).toMatch(/^(智能体团队看板|ATB) beta$/);
  const title = await page.title();
  assert.equal(title, 'ATB beta', `无选中项目时标签页标题应为「ATB beta」（仅品牌短名 + beta 字样，无悬挂分隔符），实际「${title}」`);
});
