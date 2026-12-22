// REQ-20261216-010 标签页标题用例，已按 BUG-20261217-016 规格修订（2026-12-19 分析）：页签标题改为
// 仅当前项目名——已选中项目时恰为项目名（路径末段短名，与顶栏切换器同源），不带「ATB · 」前缀与
// 「 beta」字样，beta/默认模式同形态且语言无关；未选中项目（首次加载未落定、「暂无项目」空态）时
// 为固定标题「Agent Team Board」（产品正式全名，不带 beta、不留空），首页 HTML 静态 <title> 同步。
// 健康结论不再影响标题（beta 字样整体退出标题，REQ-20261210-007 的失败回退/恢复还原机制取消，
// 健康故障期的标题表现由修订后的 serve-beta-title-req-20261210-007.test.mjs SC-04 承接）；
// 顶栏 beta 徽标与页内品牌不受影响（不在本单范围）。
// 空态前提（沿用本文件既有修订结论）：「暂无项目」空态不经启动直达——beta 源码启动下服务端对空注册
// 表有既有播种行为（把启动目录登记为默认项目），而启动横幅对「默认项目为空」尚无兜底
// （scripts/server.mjs f_onListening 对 null 直接 i_dataDirFrom 崩溃，既有问题、非标题单引入）；
// 用例经「管理项目」面板移出唯一项目（启动目录自身）落入空态——运行期空态由注册表 removed
// 清单保持（f_defaultProjectRoot 对已移出启动目录不回播，scripts/server.mjs 既有口径）。
// 入口口径与 serve-beta-title-req-20261210-007 同族：源码启动经宿主终端工具以 node 运行真实源码入口
// scripts/atb.mjs serve（模拟开发者在检出工作区起服务，beta 模式）；标题经浏览器页面 document.title
// 观测；首页静态标题经 GET / 回包观测。
// 环境边界：litenvi-node lite 门面（文件 / 网络 / 服务 / 子进程 / 进程走内存卷与虚拟世界，
// 浏览器走 lite-browser 共享真实浏览器），真实盘白名单只含仓库根、litenvi 库与钩子夹具根；
// 业务数据全部落内存卷，不写真实磁盘。
// REQ-20261222-006 装配适配（分析轮）：单实例闸门按实例登记文件裁决，本文件每次 serve 启动各携带
// 独立的 ATB_SERVER_REGISTRY 登记路径（内存卷）——文件级世界里多次真启动互不误判「已有实例」，
// 断言与验证意图不变。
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

// REQ-20261222-006 单实例闸门装配：每次 serve 启动生成独立的实例登记路径（ATB_SERVER_REGISTRY，
// 规格「检测方式」的测试覆盖项）——文件级 mock 世界里多次真启动互不串写登记，闸门各自看到
// 「没有实例」，既有场景与断言保持原意图。
let f_serverRegistrySeq = 0;
function f_nextServerRegistry() {
  f_serverRegistrySeq += 1;
  return `/mock/req-20261216-010/server-instance/server-${f_serverRegistrySeq}.json`;
}

// 私有：源码启动——宿主终端直接以 node 运行真实源码入口（不经安装包装器），返回 serve 进程结果。
// 守卫钩子经钩子夹具根的真实副本放行非写入命令；显式传端口（ATB_PORT 经环境传入守护进程）。
async function f_betaServe(projectRoot, registryFile, port) {
  const env = { ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry() };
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
 * 场景：beta 看板（已选中项目）的页签标题仅显示项目名（从真实启动入口驱动，浏览器打开首页观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【页面】该项目看板首页（URL 深链 ?project= 落定项目）。
 * 预期：页签标题恰为「beta-board」（BUG-20261217-016：不带「ATB · 」前缀与「 beta」模式后缀，也不含
 *       旧品牌「智能体团队看板 / Agent Team Board」字样——负面断言针对格式标记，项目名自身含
 *       「beta」字符不受影响）；顶栏品牌区 beta 徽标照常渲染（标题改动不影响页内品牌与徽标）。
 * 单号：BUG-20261217-016（EXPECT-01；原 REQ-20261216-010 SC-01 用例按本单规格修订）。
 */
test('SC-01 beta 看板页签标题仅「beta-board」（BUG-20261217-016 修订）', async function testTitleShowsProjectNameInBetaMode(t) {
  // 输入：内存卷 agent-team-board 项目与独立注册表，宿主终端 node 源码入口 serve（显式端口）
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261216-010/registry-title-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  // 预期 1：beta 看板成功启动（源码入口 = beta 模式）
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await f_openBoard(page, port, projectRoot);
  // 预期 2：先等标题绘制收敛——只观察「任一实现终态出现」（修订前终态「ATB · beta-board beta」/
  // 修订后终态「beta-board」），期望判定交给下方 node:assert（红灯核验按 ERR_ASSERTION 判定，
  // expect 终断言的失败码不作红灯口径）
  await expect.poll(() => page.title(), { timeout: 10000, message: '页签标题应绘制收敛（修订前终态「ATB · beta-board beta」或修订后终态「beta-board」）' }).toMatch(/^(ATB · beta-board beta|beta-board)$/);
  // 预期 3：标题恰为项目名「beta-board」（本单新行为：仅项目名，无前缀与模式字样）
  const title = await page.title();
  assert.equal(title, 'beta-board', `beta 看板页签标题应为「beta-board」（仅项目名），实际「${title}」`);
  // 预期 4：标题为纯项目名形态——不含「ATB · 」品牌前缀与「 beta」模式后缀，也不含旧品牌
  // 「智能体团队看板 / Agent Team Board」字样（本单退出标题的是模式字样，项目名自身含「beta」
  // 字符不受影响——与预期 3 的「beta-board」一致，不做子串级否定）
  assert.ok(
    !title.includes('ATB · ') && !title.endsWith(' beta') && !title.includes('智能体团队看板') && !title.includes('Agent Team Board'),
    `标题应为纯项目名形态（无「ATB · 」前缀、「 beta」后缀与旧品牌字样；项目名自身含 beta 不受影响），实际「${title}」`,
  );
  // 预期 5：顶栏品牌区 beta 徽标照常渲染（页内品牌与徽标不在本单范围，不受标题改动影响）
  const badgeCount = await page.locator('#betaBadge').count();
  assert.equal(badgeCount, 1, `beta 看板品牌区应仍渲染 1 个 #betaBadge 徽标，实际 ${badgeCount} 个`);
});

/**
 * 场景：切换项目后页签标题即时跟随新项目（从真实启动入口驱动，管理项目面板「切换」观测）。
 * 输入：【文件】内存卷中两个 agent-team-board 项目 /mock/proj-alpha、/mock/proj-beta 与独立注册表；
 *       【命令】宿主终端 node 源码入口 serve（显式空闲端口）；【界面】打开「管理项目」面板依次
 *       点击另一项目与原项目的「切换」（既有行为：项目切换不收起面板）。
 * 预期：打开时标题为「proj-alpha」；切到 proj-beta 后标题变为「proj-beta」，切回 proj-alpha 后恢复
 *       「proj-alpha」——标题始终恰为当前选中项目的项目名，无需刷新页面。
 * 单号：BUG-20261217-016（EXPECT-02；原 REQ-20261216-010 SC-02 用例按本单规格修订）。
 */
test('SC-02 切换项目后页签标题仅显示新项目名（BUG-20261217-016 修订）', async function testTitleSyncsOnProjectSwitch(t) {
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
  // 预期 2：打开时标题绘制收敛后为 proj-alpha（收敛观察同 SC-01 口径：只等任一实现终态出现，
  // 期望判定交给断言）
  await expect.poll(() => page.title(), { timeout: 10000, message: '打开看板后标题应绘制收敛（修订前终态「ATB · proj-alpha beta」或修订后终态「proj-alpha」）' }).toMatch(/^(ATB · proj-alpha beta|proj-alpha)$/);
  const baseTitle = await page.title();
  assert.equal(baseTitle, 'proj-alpha', `打开看板后标题应为「proj-alpha」（仅项目名），实际「${baseTitle}」`);
  // 输入：打开管理项目面板，点击 proj-beta 的「切换」
  await page.locator('#btnProjManage').click();
  await expect(page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible();
  await page.locator(`#projList [data-pj-switch="${otherRoot}"]`).click();
  // 预期 3：切到 proj-beta 后标题变为「proj-beta」（收敛观察：修订前切换后为「ATB · proj-beta beta」、
  // 修订后为「proj-beta」，任一终态出现即判定就绪；切换结论落账与标题绘制之间的异步间隙由轮询吸收）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切换后标题应收敛（修订前终态「ATB · proj-beta beta」或修订后终态「proj-beta」）' }).toMatch(/^(ATB · proj-beta beta|proj-beta)$/);
  const switchedTitle = await page.title();
  assert.equal(switchedTitle, 'proj-beta', `切换项目后标题应为「proj-beta」（仅项目名），实际「${switchedTitle}」`);
  // 输入：面板保持打开（切换不收起面板），点击原项目的「切换」切回
  await expect(page.locator('#projModalWrap'), '项目切换后面板应保持打开（切换不收起面板）').toBeVisible();
  await page.locator(`#projList [data-pj-switch="${projectRoot}"]`).click();
  // 预期 4：切回 proj-alpha 后标题恢复「proj-alpha」（收敛观察 + 断言判定，同上）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切回后标题应收敛（修订前终态「ATB · proj-alpha beta」或修订后终态「proj-alpha」）' }).toMatch(/^(ATB · proj-alpha beta|proj-alpha)$/);
  const backTitle = await page.title();
  assert.equal(backTitle, 'proj-alpha', `切回原项目后标题应恢复「proj-alpha」（仅项目名），实际「${backTitle}」`);
});

/**
 * 场景：中/英文界面切换后页签标题不变（浏览器页面入口观测）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【命令】宿主终端
 *       node 源码入口 serve（显式空闲端口）；【界面】顶栏语言按钮 #btnLang 先切英文再切回中文。
 * 预期：标题始终为「beta-board」——项目名为语言无关文案（BUG-20261217-016 修订后标题无品牌段与
 *       beta 字样，语言切换不改变标题内容）。
 * 单号：BUG-20261217-016（EXPECT-03；原 REQ-20261216-010 SC-03 用例按本单规格修订）。
 */
test('SC-03 中英文切换后页签标题不变（BUG-20261217-016 修订）', async function testTitleStaysAcrossLanguageSwitch(t) {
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
  await expect.poll(() => page.title(), { timeout: 10000, message: '中文界面标题应绘制收敛（修订前终态「ATB · beta-board beta」或修订后终态「beta-board」）' }).toMatch(/^(ATB · beta-board beta|beta-board)$/);
  const zhTitle = await page.title();
  assert.equal(zhTitle, 'beta-board', `中文界面标题应为「beta-board」（仅项目名），实际「${zhTitle}」`);
  // 输入：点击顶栏语言按钮切换到英文，等切换完成（按钮转为「中」，两种实现下都成立的完成信号）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切换到英文后按钮应显示「中」').toHaveText('中');
  // 预期 3：英文界面标题不变（收敛观察：修订前终态「ATB · beta-board beta」/修订后「beta-board」，
  // 项目名语言无关、语言切换不改变标题内容）
  await expect.poll(() => page.title(), { timeout: 10000, message: '英文界面标题应收敛（修订前终态「ATB · beta-board beta」或修订后终态「beta-board」）' }).toMatch(/^(ATB · beta-board beta|beta-board)$/);
  const enTitle = await page.title();
  assert.equal(enTitle, 'beta-board', `英文界面标题应保持「beta-board」不变，实际「${enTitle}」`);
  // 输入：再点击语言按钮切回中文，等切换完成（按钮转回「EN」）
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言切回中文后按钮应显示「EN」').toHaveText('EN');
  // 预期 4：切回中文后标题仍为同一形态（收敛观察 + 断言判定）
  await expect.poll(() => page.title(), { timeout: 10000, message: '切回中文后标题应收敛（修订前终态「ATB · beta-board beta」或修订后终态「beta-board」）' }).toMatch(/^(ATB · beta-board beta|beta-board)$/);
  const backTitle = await page.title();
  assert.equal(backTitle, 'beta-board', `切回中文后标题应保持「beta-board」，实际「${backTitle}」`);
});

/**
 * 场景：无选中项目（「暂无项目」空态）的页签标题回退为固定全名与首页静态标题
 * （从真实启动入口驱动；静态标题经 GET / 回包观测，动态标题经浏览器页面观测）。
 * 输入：【文件】内存卷 agent-team-board 项目 /mock（即 serve 启动目录，注册表唯一项目）；【命令】
 *       宿主终端 node 源码入口 serve（显式空闲端口，beta 模式）；【界面】打开首页（不带 ?project=
 *       深链）后经「管理项目」面板移出唯一项目并在确认弹层确认，落入「暂无项目」空态。
 *       空态前提（沿用既有修订）：空注册表启动会被服务端既有播种行为登记启动目录为默认项目，且
 *       启动横幅对默认项目为空尚无兜底（既有问题，非本单引入），故空态经移出唯一项目到达；运行期
 *       空态由注册表 removed 清单保持（服务端对已移出启动目录不回播）。
 * 预期：首页 HTML 静态 <title> 为「Agent Team Board」（启动首帧即未选中形态，BUG-20261217-016）；
 *       默认项目落定后标题为「mock」（仅项目名）；唯一项目移出、空态落定后页签标题为固定
 *       「Agent Team Board」（不带「ATB」「beta」字样、不留空）。
 * 单号：BUG-20261217-016（EXPECT-04；原 REQ-20261216-010 SC-04 用例按本单规格修订）。
 */
test('SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步（BUG-20261217-016 修订）', async function testTitleWithoutProjectFallsBackToAtb(t) {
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
  // 预期 2：首页 HTML 静态 <title> 为「Agent Team Board」（启动首帧即未选中形态，服务端交付的首页即此形态）
  const home = await f_getText(port, '/');
  assert.ok(home.ok, `首页应可访问（端口 ${port}）：${home.error || home.status || ''}`);
  const staticTitle = (/<title>([^<]*)<\/title>/.exec(home.text) || [])[1] || null;
  assert.equal(staticTitle, 'Agent Team Board', `首页 HTML 静态 <title> 应为「Agent Team Board」，实际「${staticTitle}」`);
  const page = await f_page();
  await page.goto(`http://127.0.0.1:${port}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  // 基线：服务端默认项目（启动目录 /mock）落定后标题仅项目名（收敛观察同 SC-01 口径：
  // 只等任一实现终态出现，期望判定交给下方 node:assert）
  await expect.poll(() => page.title(), { timeout: 10000, message: '默认项目落定后标题应绘制收敛（修订前终态「ATB · mock beta」或修订后终态「mock」）' }).toMatch(/^(ATB · mock beta|mock)$/);
  const baseTitle = await page.title();
  assert.equal(baseTitle, 'mock', `默认项目落定后标题应为「mock」（仅项目名），实际「${baseTitle}」`);
  // 输入：打开「管理项目」面板，移出唯一项目（启动目录 /mock）并在确认弹层确认
  await page.locator('#btnProjManage').click();
  await expect(page.locator('#projModalWrap'), '管理项目面板应打开').toBeVisible();
  await page.locator(`#projList [data-pj-remove="${projectRoot}"]`).click();
  await expect(page.locator('#projConfirm'), '移出确认弹层应打开').toBeVisible();
  await page.locator('#projRemoveOk').click();
  // 基线：移出落定——选择器进入「暂无项目」空态（服务端对已移出启动目录不回播，空态由 removed 保持）
  await expect.poll(() => page.locator('#projectSel').textContent(), { timeout: 15000, message: '唯一项目移出后应进入「暂无项目」空态（注册表重拉与清空落位完成）' }).toContain('暂无项目');
  // 预期 3：无选中项目时页签标题为固定「Agent Team Board」（收敛观察：修订前终态「ATB beta」/
  // 修订后终态「Agent Team Board」，判定交断言）
  await expect.poll(() => page.title(), { timeout: 10000, message: '无项目标题应绘制收敛（修订前终态「ATB beta」或修订后终态「Agent Team Board」）' }).toMatch(/^(ATB beta|Agent Team Board)$/);
  const title = await page.title();
  assert.equal(title, 'Agent Team Board', `无选中项目时页签标题应为固定「Agent Team Board」（不留空、无「ATB」与「beta」字样），实际「${title}」`);
});
