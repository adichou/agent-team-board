// REQ-20261201-012 去掉批次概念后，与批次无关的「新建」表单与「初始化」页面入口照常可用——浏览器黑盒用例。
// 真实页面与生产前后端（经 atb serve 启动、浏览器进入首页后操作），环境边界使用 litenvi-node（lite 链）。
// 断言看页面回显与内存卷里的条目文档 / 状态文件 / 计数器 / Git 提交，不读产品源码、不替换业务函数。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openReqBoard, i_readItems, i_readState, i_boardData, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// 私有：当日本地日期戳，格式对齐单号的日期段（测试侧独立推导，不导入生产内部实现）。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：runtime/status 下全部状态文件名（不含 .json），即当前被登记成条目的单号。
function f_statusIds(f) {
  return f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/status`).map((name) => name.replace(/\.json$/, '')).sort();
}

// 私有：读当日计数器文件 runtime/config.json 的解析结果。
function f_readConfig(f) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/config.json`));
}

// 私有：等页面发出的一次指定路径的 POST 请求拿到服务器回包。只负责等待，断言留在用例里。
function f_waitPost(f, pathname) {
  return f.page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === pathname);
}

// 私有：一个条目的只读快照——目录内全部文件名与内容，加状态文件原文，用于核对之后的读取没有改动任何东西。
function f_snapshot(f, item) {
  const directory = i_itemDirectory(item);
  const files = Object.fromEntries(f.environment.fs.listDir(directory).sort().map((name) => [name, f.environment.fs.readTextFile(`${directory}/${name}`)]));
  files['runtime/status.json'] = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${item.id}.json`);
  return files;
}

/**
 * 场景：SC-19 在看板页面用「新建」表单登记一条需求，再把类型切到 Bug 登记一条缺陷，两次都由服务器真实建单。
 * 输入：【界面】空看板；点「新建」→ 标题「页面登记的需求」、描述「页面表单里填的描述」→ 点「创建」；
 *       再点「新建」→ 类型切「Bug」、标题「页面登记的缺陷」、描述「打开列表后发生故障。」→ 点「创建」；最后刷新页面。
 * 预期：两次提交服务器都回创建成功（201）；每次提交后面板关闭、列表出现新条目；需求落盘为 REQ-<今天>-001、
 *       缺陷为 BUG-<今天>-001，状态均为待接受；需求 README 的「描述」节、缺陷 README 的「现象」节写入表单里填的文字；
 *       需求与 Bug 计数各为 1；每次创建各新增一笔只含该条目目录的留痕提交；新建请求恰好两次，
 *       刷新后仍是这两条，读取不改动任何文件。
 * 单号：REQ-20261201-012（SPEC-05-2）。
 */
test('SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表', async function test_SC_19_看板新建表单提交后需求与_Bug_均创建成功(t) {
  const f = await i_openReqBoard(t, i_boardData());
  const stamp = f_today();
  const req = { id: `REQ-${stamp}-001`, type: 'requirement', title: '页面登记的需求', desc: '页面表单里填的描述' };
  const bug = { id: `BUG-${stamp}-001`, type: 'bug', title: '页面登记的缺陷', desc: '打开列表后发生故障。' };
  // 基线：空看板，还没有发出过新建请求
  assert.deepEqual(f_statusIds(f), [], '基线：全新看板不应有任何条目');
  assert.equal(f.requests('POST', '/api/new').length, 0, '基线：打开看板不应发出新建请求');
  const commitsBefore = f.environment.git.i_log();
  // 输入：打开「新建」，填需求标题与描述，点「创建」；等服务器对这次提交的回包
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill(req.title);
  await f.page.locator(i_SEL.newDescInput).fill(req.desc);
  const reqResponded = f_waitPost(f, '/api/new');
  await f.page.locator(i_SEL.newSubmitButton).click();
  const reqResponse = await reqResponded;
  // 预期 1：服务器接受这次创建
  assert.equal(reqResponse.status(), 201, `新建需求应创建成功（服务器回包：${await reqResponse.text()}）`);
  // 预期 2：面板关闭，列表显示新需求
  await expect(f.page.locator(i_SEL.newModal), '需求创建成功后新建面板应关闭').toBeHidden();
  await expect(f.page.locator(i_SEL.reqList), `列表应显示新需求「${req.title}」`).toContainText(req.title);
  // 预期 3：需求真实落盘为待接受，文档与描述写进条目目录
  const reqState = i_readState(f, req.id);
  assert.deepEqual([reqState.type, reqState.title, reqState.status], ['requirement', req.title, 'submitted'], `需求应落盘为 ${req.id}，状态为待接受`);
  assert.deepEqual(f.environment.fs.listDir(i_itemDirectory(req)).sort(), ['README.md', 'design.md', 'test-cases.md'], '新建需求应生成 README、设计与用例三份文档');
  const reqReadme = f.environment.fs.readTextFile(`${i_itemDirectory(req)}/README.md`);
  assert.ok(reqReadme.startsWith(`# ${req.id} ${req.title}\n`), `需求 README 首行应是「# ${req.id} ${req.title}」（实际首行：${reqReadme.split('\n')[0]}）`);
  assert.ok(reqReadme.includes(`## 描述\n\n${req.desc}\n`), '需求 README 的「描述」节应写入表单里填的描述');
  // 预期 4：需求计数加 1、Bug 计数不变；新增一笔只含需求目录的留痕提交；Bug 目录仍为空
  assert.deepEqual(f_readConfig(f).counters, { requirement: 1, bug: 0 }, '创建需求后需求计数应为 1、Bug 计数应仍为 0');
  const commitsAfterReq = f.environment.git.i_log();
  assert.equal(commitsAfterReq.length, commitsBefore.length + 1, '创建需求应恰好新增一笔留痕提交');
  assert.ok(commitsAfterReq.at(-1).subject.includes(req.id), `留痕提交的主题应含单号 ${req.id}（实际主题：${commitsAfterReq.at(-1).subject}）`);
  assert.deepEqual(commitsAfterReq.at(-1).paths.slice().sort(), ['README.md', 'design.md', 'test-cases.md'].map((name) => `agent-team-board/data/requirements/${req.id}/${name}`), '留痕提交应只包含这条需求的目录');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '登记需求不应在 bugs 目录生成任何东西');
  // 输入：再次打开「新建」，类型切到 Bug，填标题与描述，点「创建」；等服务器回包
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  await f.page.locator(i_SEL.newTitleInput).fill(bug.title);
  await f.page.locator(i_SEL.newDescInput).fill(bug.desc);
  const bugResponded = f_waitPost(f, '/api/new');
  await f.page.locator(i_SEL.newSubmitButton).click();
  const bugResponse = await bugResponded;
  // 预期 5：服务器接受这次创建，面板关闭，列表同时显示需求与缺陷
  assert.equal(bugResponse.status(), 201, `新建 Bug 应创建成功（服务器回包：${await bugResponse.text()}）`);
  await expect(f.page.locator(i_SEL.newModal), 'Bug 创建成功后新建面板应关闭').toBeHidden();
  await expect(f.page.locator(i_SEL.reqList), `列表应显示新缺陷「${bug.title}」`).toContainText(bug.title);
  // 预期 6：缺陷真实落盘为待接受，目录在 bugs 下，现象描述写进 README
  const bugState = i_readState(f, bug.id);
  assert.deepEqual([bugState.type, bugState.title, bugState.status], ['bug', bug.title, 'submitted'], `缺陷应落盘为 ${bug.id}，状态为待接受`);
  assert.deepEqual(f.environment.fs.listDir(i_itemDirectory(bug)).sort(), ['README.md', 'design.md'], '新建 Bug 应生成 README 与设计两份文档');
  const bugReadme = f.environment.fs.readTextFile(`${i_itemDirectory(bug)}/README.md`);
  assert.ok(bugReadme.startsWith(`# ${bug.id} ${bug.title}\n`), `缺陷 README 首行应是「# ${bug.id} ${bug.title}」（实际首行：${bugReadme.split('\n')[0]}）`);
  assert.ok(bugReadme.includes(`## 现象\n\n${bug.desc}\n`), '缺陷 README 的「现象」节应写入表单里填的描述');
  // 预期 7：两类计数各为 1；再新增一笔只含缺陷目录的留痕提交；登记的条目恰好这两条
  assert.deepEqual(f_readConfig(f).counters, { requirement: 1, bug: 1 }, '创建 Bug 后两类计数应各为 1');
  const commitsAfterBug = f.environment.git.i_log();
  assert.equal(commitsAfterBug.length, commitsAfterReq.length + 1, '创建 Bug 应恰好再新增一笔留痕提交');
  assert.ok(commitsAfterBug.at(-1).subject.includes(bug.id), `留痕提交的主题应含单号 ${bug.id}（实际主题：${commitsAfterBug.at(-1).subject}）`);
  assert.deepEqual(commitsAfterBug.at(-1).paths.slice().sort(), ['README.md', 'design.md'].map((name) => `agent-team-board/data/bugs/${bug.id}/${name}`), '留痕提交应只包含这条缺陷的目录');
  assert.deepEqual(i_readItems(f).map((it) => it.id).sort(), [bug.id, req.id], '被登记成条目的应恰好是这一条需求和一条缺陷');
  // 预期 8：刷新后仍是这两条；新建请求恰好两次；读取不改动条目文档、状态文件和计数器
  const reqBeforeReads = f_snapshot(f, req);
  const bugBeforeReads = f_snapshot(f, bug);
  const counterBeforeReads = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/config.json`);
  await f.page.reload();
  await expect(f.page.locator(i_SEL.reqList), '刷新后列表仍显示需求').toContainText(req.title);
  await expect(f.page.locator(i_SEL.reqList), '刷新后列表仍显示缺陷').toContainText(bug.title);
  assert.deepEqual(i_readItems(f).map((it) => it.id).sort(), [bug.id, req.id], '刷新重读不应多出或丢失条目');
  assert.equal(f.requests('POST', '/api/new').length, 2, '两次提交各发一次新建请求，刷新不重复创建');
  assert.deepEqual(f_snapshot(f, req), reqBeforeReads, '读取不应改动需求的文档与状态文件');
  assert.deepEqual(f_snapshot(f, bug), bugBeforeReads, '读取不应改动缺陷的文档与状态文件');
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/config.json`), counterBeforeReads, '读取不应改动计数器');
});

/**
 * 场景：SC-20 全新项目在看板页面点「初始化」，服务器建好完整看板，页面进入可用的空看板。
 * 输入：【Git】空的 main 仓库（没有任何提交）；【界面】首页点「初始化」，之后刷新一次。
 * 预期：初始化请求成功（200）且只发出一次；初始化卡消失、「新建」按钮可用；看板目录、运行说明、计数器
 *       （当日日期、两类计数为 0）、Git 忽略规则齐全，当前分支为 dev，看板里没有条目；刷新后仍是可用看板，不重复初始化。
 * 单号：REQ-20261201-012（SPEC-05-2）。
 */
test('SC-20 全新项目页面初始化成功且看板产物完整', async function test_SC_20_全新项目页面初始化成功且看板产物完整(t) {
  const f = await i_openReqBoard(t, { git: false, uninitializedBoard: true, async setup(env) {
    assert.equal((await env.git.i_run(['init', '-b', 'main'])).status, 0, '准备：一个还没有任何提交的 main 仓库');
  } });
  const stamp = f_today();
  // 基线：项目里还没有看板，首页显示初始化卡
  await expect(f.page.locator(i_SEL.initCard), '基线：未初始化的项目首页应显示初始化卡').toBeVisible();
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/data`), false, '基线：初始化前不能已有看板数据');
  // 输入：点「初始化」，等服务器回包
  const responded = f_waitPost(f, '/api/init');
  await f.page.locator(i_SEL.initButton).click();
  const response = await responded;
  // 预期 1：服务器接受初始化
  assert.equal(response.status(), 200, `页面初始化应成功（服务器回包：${await response.text()}）`);
  // 预期 2：初始化卡消失，看板可操作
  await expect(f.page.locator(i_SEL.initCard), '初始化成功后初始化卡应消失').toBeHidden();
  await expect(f.page.locator(i_SEL.newButton), '初始化成功后应能点「新建」').toBeEnabled();
  // 预期 3：看板目录与运行说明生成，看板里没有条目
  for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
    assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/${name}`), true, `初始化应生成 ${name}`);
  }
  assert.deepEqual(f_statusIds(f), [], '刚初始化的看板不应有任何条目');
  assert.match(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/README.md`), /运行应用数据/, '初始化应写一份说明 runtime 目录用途的 README');
  // 预期 4：计数器记录当日日期，两类计数为 0
  assert.deepEqual(f_readConfig(f), { version: 1, date: stamp, counters: { requirement: 0, bug: 0 } }, '初始化应写入当日计数器，两类计数为 0');
  // 预期 5：Git 忽略规则与 dev 分支
  assert.match(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/.gitignore`), /agent-team-board\/runtime\//, '初始化应让 Git 忽略 runtime 目录');
  assert.equal((await f.environment.git.i_run(['branch', '--show-current'])).stdout.trim(), 'dev', '初始化后当前分支应为 dev');
  // 预期 6：初始化只执行一次；刷新后仍是可用看板，没有条目，不重复初始化
  assert.equal(f.requests('POST', '/api/init').length, 1, '点一次「初始化」只应发出一次初始化请求');
  await f.page.reload();
  await expect(f.page.locator(i_SEL.initCard), '刷新后不应再出现初始化卡').toBeHidden();
  await expect(f.page.locator(i_SEL.newButton), '刷新后看板仍可操作').toBeVisible();
  assert.deepEqual(f_statusIds(f), [], '刷新后看板里仍不应有任何条目');
  assert.equal(f.requests('POST', '/api/init').length, 1, '刷新不应重复初始化');
});
