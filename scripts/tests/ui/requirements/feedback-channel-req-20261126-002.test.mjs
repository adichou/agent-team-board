// REQ-20261126-002 默认模式反馈渠道浏览器黑盒红灯用例：真实页面与生产前后端（经 atb serve 启动、
// 浏览器进入首页后操作），环境边界使用 litenvi-node（lite 链）。断言看页面回显与内存卷里两个项目的
// 条目目录 / 状态文件 / 日志文件，不读产品源码、不替换业务函数。本单行为尚未实现——全部用例预期红灯，
// 红灯点统一为「反馈」入口与反馈面板缺失（短超时快速失败，不拖默认超时）。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 修订记录：2026-12-07 交回分析第 1 次（REQ-20261126-002）订正 SC-02 两处选择器键名引用
// projectSel → projectSelect（登记表既有键名，见 scripts/tests/lib/req-selectors.mjs），断言语义未变。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData, i_itemDirectory, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// 反馈渠道 UI 契约选择器（本单新行为）：开发实现按这些元素 id 提供界面（README「界面设计」节的载体）。
const f_FEEDBACK = {
  button: '#btnFeedback',
  panel: '#feedbackPanelWrap',
  banner: '#fbBanner',
  type: '#fbType',
  title: '#fbTitle',
  desc: '#fbDesc',
  logNote: '#fbLogNote',
  error: '#fbErrorText',
  titleHint: '#fbTitleHint',
  submit: '#fbSubmit',
};

// agent-team-board 项目（反馈目标）在测试世界里的项目根：满足 README SC-05 识别标准——
// 根下同时有 scripts/atb.mjs、name 为 agent-team-board 的 package.json、已初始化的 agent-team-board/data。
const f_ATB_ROOT = '/mock/atb-repo';

// 私有：当日本地日期戳（单号日期段），测试侧独立推导，不导入生产实现。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：播种一个满足识别标准的 agent-team-board 项目（反馈目标），看板骨架与计数器可承接落单。
function f_seedAtbRepo(filesystem) {
  filesystem.writeFileSync(`${f_ATB_ROOT}/package.json`, JSON.stringify({ name: 'agent-team-board' }));
  filesystem.writeFileSync(`${f_ATB_ROOT}/scripts/atb.mjs`, '// agent-team-board CLI 入口（测试夹具）\n');
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) filesystem.mkdirSync(`${f_ATB_ROOT}/agent-team-board/${dir}`);
  filesystem.writeFileSync(`${f_ATB_ROOT}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
}

// 私有：播种注册表（lite 口径 REGISTRY_FILE，与生产解析同源）。
function f_seedRegistry(filesystem, projects) {
  filesystem.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects }));
}

// 私有：读 ATB 项目某条目的状态文件（独立观测面，不经看板 API）。
function f_readAtbState(f, id) {
  return JSON.parse(f.environment.fs.readTextFile(`${f_ATB_ROOT}/agent-team-board/runtime/status/${id}.json`));
}

/**
 * 场景：SC-01 默认模式下打开非 agent-team-board 项目的看板，顶栏「反馈」按钮可见可点，点击打开右侧反馈面板。
 * 输入：【文件】注册表登记 /mock/project 与 /mock/atb-repo（满足识别标准）；【界面】看板加载后点「反馈」。
 * 预期：1 反馈按钮可见（当前未实现——红灯点）；2 点击后反馈面板打开；3 目标项目条含 agent-team-board；
 *       4 类型、5 标题、6 描述字段均可见。
 * 单号：REQ-20261126-002（SC-01）。
 */
test('SC-01 默认模式非 ATB 项目看板显示反馈入口并可打开面板', async function test_SC_01_默认模式非_ATB_项目看板显示反馈入口并可打开面板(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 基线：当前项目为 /mock/project（非 ATB 项目），看板列表已加载
  await expect(f.page.locator(i_SEL.reqList), '基线：非 ATB 项目看板应加载完成').toBeVisible();
  // 输入：核点顶栏「反馈」按钮存在并可见（立即取值断言，未实现时快速红灯；可见性经 evaluate 独立核对）
  const feedbackButton = f.page.locator(f_FEEDBACK.button);
  assert.equal(await feedbackButton.count(), 1, '预期 1：非 ATB 项目看板顶栏应有「反馈」按钮（SC-01 未实现，预期红灯）');
  assert.equal(await feedbackButton.evaluate((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0), true, '预期 1：「反馈」按钮应在页面上可见（SC-01 未实现，预期红灯）');
  await f.page.locator(f_FEEDBACK.button).click();
  // 预期 2：点击后反馈面板打开
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 2：点击反馈按钮应打开右侧反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 3：面板常驻目标项目条，标注提交目标 agent-team-board
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 3：反馈面板应常驻显示提交目标 agent-team-board 的目标项目条').toContainText('agent-team-board', { timeout: 2000 });
  // 预期 4/5/6：类型、标题、描述字段可见
  await expect(f.page.locator(f_FEEDBACK.type), '预期 4：反馈面板应有类型字段').toBeVisible({ timeout: 2000 });
  await expect(f.page.locator(f_FEEDBACK.title), '预期 5：反馈面板应有标题字段').toBeVisible({ timeout: 2000 });
  await expect(f.page.locator(f_FEEDBACK.desc), '预期 6：反馈面板应有描述字段').toBeVisible({ timeout: 2000 });
});

/**
 * 场景：SC-02 当前项目就是 agent-team-board 项目时顶栏没有「反馈」按钮；经项目选择器往返切换显隐正确。
 * 输入：【文件】注册表登记两个项目；【界面】非 ATB 项目看板 → 选择器切 ATB 项目 → 再切回。
 * 预期：1 非 ATB 项目看板反馈按钮可见（红灯点）；2 切到 ATB 项目后按钮隐藏；3 切回后按钮恢复显示。
 * 单号：REQ-20261126-002（SC-02）。
 */
test('SC-02 ATB 项目自身看板不显示反馈入口且随切换显隐', async function test_SC_02_ATB_项目自身看板不显示反馈入口且随切换显隐(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 预期 1（红灯点）：非 ATB 项目看板反馈按钮存在且可见（立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮（SC-02 未实现，预期红灯）');
  // 输入：经顶栏项目选择器切到 agent-team-board 项目
  await f.page.locator(i_SEL.projectSelect).selectOption(f_ATB_ROOT);
  // 预期 2：ATB 项目自身看板反馈按钮隐藏
  await expect(f.page.locator(f_FEEDBACK.button), '预期 2：切到 ATB 项目自身看板后反馈按钮应隐藏（SC-02）').toBeHidden({ timeout: 2000 });
  // 输入：切回非 ATB 项目
  await f.page.locator(i_SEL.projectSelect).selectOption(i_PROJECT_ROOT);
  // 预期 3：反馈按钮恢复显示
  await expect(f.page.locator(f_FEEDBACK.button), '预期 3：切回非 ATB 项目后反馈按钮应恢复显示（SC-02）').toBeVisible({ timeout: 2000 });
});

/**
 * 场景：SC-03 反馈面板类型选「需求」提交，条目以 REQ 编号创建在 agent-team-board 项目，当前项目零落单。
 * 输入：【界面】点「反馈」→ 填标题与描述 → 点「提交反馈」；【文件】两个项目的数据目录与注册表已就绪。
 * 预期：1 反馈按钮可见（红灯点）；2 成功提示含新单号 REQ-<今天>-001；3 面板关闭；4 ATB 项目状态文件落盘
 *       为 requirement、待接受；5 ATB 项目需求 README 写入表单描述；6/7 当前项目 requirements、bugs 均无新条目；
 *       8 反馈提交恰好发出一次 POST 请求。
 * 单号：REQ-20261126-002（SC-03）。
 */
test('SC-03 需求反馈创建到 agent-team-board 项目', async function test_SC_03_需求反馈创建到_agent_team_board_项目(t) {
  const stamp = f_today();
  const reqId = `REQ-${stamp}-001`;
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 预期 1（红灯点）：反馈按钮存在并打开面板（立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮（SC-03 未实现，预期红灯）');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 输入：类型保持「需求」，填标题与描述
  await f.page.locator(f_FEEDBACK.title).fill('希望看板支持批量导出');
  await f.page.locator(f_FEEDBACK.desc).fill('在批量流转时希望能一键导出当前筛选结果。');
  const postsBefore = f.requests('POST').length;
  // 输入：点「提交反馈」，等提交完成（toast 或面板关闭）
  await f.page.locator(f_FEEDBACK.submit).click();
  // 预期 2：成功提示含新单号
  await expect(f.page.locator(i_SEL.toast), `预期 2：应显示含新单号 ${reqId} 的成功提示`).toContainText(reqId, { timeout: 4000 });
  // 预期 3：提交成功后反馈面板关闭
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 3：提交成功后反馈面板应关闭').toBeHidden({ timeout: 2000 });
  // 预期 4：ATB 项目状态文件独立观测——requirement、标题一致、状态待接受
  const atbState = f_readAtbState(f, reqId);
  assert.deepEqual([atbState.type, atbState.title, atbState.status], ['requirement', '希望看板支持批量导出', 'submitted'],
    `预期 4：${reqId} 应落盘在 ATB 项目（type/title/status = requirement/原文/submitted）`);
  // 预期 5：ATB 项目需求 README 写入表单描述
  const atbReadme = f.environment.fs.readTextFile(`${i_itemDirectory({ id: reqId, type: 'requirement' }, f_ATB_ROOT)}/README.md`);
  assert.ok(atbReadme.includes('在批量流转时希望能一键导出当前筛选结果。'), `预期 5：ATB 项目 ${reqId} 的 README 应写入表单描述`);
  // 预期 6/7：当前项目零落单
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 6：当前项目 requirements 目录不应产生任何条目');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 7：当前项目 bugs 目录不应产生任何条目');
  // 预期 8：反馈提交恰好一次 POST 请求
  assert.equal(f.requests('POST').length, postsBefore + 1, '预期 8：反馈提交应恰好发出一次 POST 请求');
});

/**
 * 场景：SC-04 反馈面板类型选「Bug」提交，条目创建在 agent-team-board 项目且 logs/ 自动附带可定位日志。
 * 输入：【文件】预置服务日志 /tmp/agent-team-board.log 与当前项目 perf 日志已知内容；【界面】点「反馈」→
 *       类型切「Bug」→ 填标题 → 提交。
 * 预期：1 反馈按钮可见（红灯点）；2 成功提示含 BUG-<今天>-001；3 ATB 项目状态文件落盘为 bug、待接受；
 *       4 条目目录 logs/ 下有恰好一个日志附件；5 附件标注来源；6 标注服务日志路径；7/8 抄录预置服务日志与
 *       perf 日志内容；9 当前项目 bugs 目录无新条目；10 采集只读，两份原日志内容不变；11 需求反馈不采集日志
 *       的口径由 SC-04 规格「需求反馈不附带日志」约束（此处以 Bug 分支行为为准）。
 * 单号：REQ-20261126-002（SC-04）。
 */
test('SC-04 Bug 反馈自动附带可定位日志', async function test_SC_04_Bug_反馈自动附带可定位日志(t) {
  const stamp = f_today();
  const bugId = `BUG-${stamp}-001`;
  const serviceLog = '2026-12-07T10:00:00 服务日志预置行：GET /api/board 200\n2026-12-07T10:00:05 服务日志预置行：创建条目校验失败 AtbError\n';
  const perfLog = '{"at":"2026-12-07T10:00:00Z","kind":"request","path":"/api/board"}\n';
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
    fs.writeFileSync('/tmp/agent-team-board.log', serviceLog);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/logs/perf.log`, perfLog);
  } }));
  // 预期 1（红灯点）：反馈按钮存在并打开面板（立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮（SC-04 未实现，预期红灯）');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 输入：类型切「Bug」，填标题，提交
  await f.page.locator(f_FEEDBACK.type).selectOption('bug');
  await expect(f.page.locator(f_FEEDBACK.logNote), '预期 1：Bug 类型应显示自动附带日志说明行').toBeVisible({ timeout: 2000 });
  await f.page.locator(f_FEEDBACK.title).fill('看板在批量流转时偶发报错');
  const postsBefore = f.requests('POST').length;
  await f.page.locator(f_FEEDBACK.submit).click();
  // 预期 2：成功提示含新单号
  await expect(f.page.locator(i_SEL.toast), `预期 2：应显示含新单号 ${bugId} 的成功提示`).toContainText(bugId, { timeout: 4000 });
  // 预期 3：ATB 项目状态文件独立观测——bug、状态待接受
  const atbState = f_readAtbState(f, bugId);
  assert.deepEqual([atbState.type, atbState.title, atbState.status], ['bug', '看板在批量流转时偶发报错', 'submitted'],
    `预期 3：${bugId} 应落盘在 ATB 项目（type/title/status = bug/原文/submitted）`);
  // 预期 4：条目目录 logs/ 下恰好一个日志附件
  const logsDir = `${i_itemDirectory({ id: bugId, type: 'bug' }, f_ATB_ROOT)}/logs`;
  const logFiles = f.environment.fs.listDir(logsDir).filter((name) => name.endsWith('.log'));
  assert.equal(logFiles.length, 1, `预期 4：${bugId} 条目 logs/ 下应有恰好一个日志附件（实际：${JSON.stringify(logFiles)}）`);
  const logContent = f.environment.fs.readTextFile(`${logsDir}/${logFiles[0]}`);
  // 预期 5/6：附件标注来源与服务日志路径
  assert.ok(logContent.includes('来源'), `预期 5：日志附件应标注来源（实际开头：${logContent.slice(0, 200)}）`);
  assert.ok(logContent.includes('/tmp/agent-team-board.log'), '预期 6：日志附件应标注看板服务日志路径 /tmp/agent-team-board.log');
  // 预期 7/8：附件抄录预置服务日志与 perf 日志内容（可定位）
  assert.ok(logContent.includes('服务日志预置行：GET /api/board 200'), '预期 7：日志附件应抄录预置服务日志内容');
  assert.ok(logContent.includes('"path":"/api/board"'), '预期 8：日志附件应抄录当前项目 perf 日志内容');
  // 预期 9：当前项目零落单
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 9：当前项目 bugs 目录不应产生任何条目');
  // 预期 10：采集只读——两份原日志内容与提交前一致，且反馈恰好一次 POST 请求
  assert.equal(f.environment.fs.readTextFile('/tmp/agent-team-board.log'), serviceLog, '预期 10：采集不应改动服务日志原文');
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/logs/perf.log`), perfLog, '预期 10：采集不应改动 perf 日志原文');
  assert.equal(f.requests('POST').length, postsBefore + 1, '预期 10：反馈提交应恰好发出一次 POST 请求');
});

/**
 * 场景：SC-05 注册表里没有满足识别标准的 agent-team-board 项目时提交反馈，服务端明确拒绝且不落单。
 * 输入：【文件】注册表只登记 /mock/project（无 ATB 项目）；【界面】点「反馈」→ 填标题 → 提交。
 * 预期：1 反馈按钮可见（红灯点）；2 面板错误行展示含 agent-team-board 的明确错误文案；3 已填标题保留可重试；
 *       4 当前项目 requirements、bugs 均无新条目。
 * 单号：REQ-20261126-002（SC-05）。
 */
test('SC-05 反馈目标不可识别时明确拒绝且不落单', async function test_SC_05_反馈目标不可识别时明确拒绝且不落单(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedRegistry(fs, [i_PROJECT_ROOT]);
  } }));
  // 预期 1（红灯点）：目标不可识别时入口照常显示（立即取值断言；可见性不依赖目标识别）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：目标不可识别时非 ATB 项目看板仍应有「反馈」按钮（SC-05 未实现，预期红灯）');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 输入：填标题并提交
  await f.page.locator(f_FEEDBACK.title).fill('随便一条反馈');
  await f.page.locator(f_FEEDBACK.submit).click();
  // 预期 2：面板错误行展示明确错误（含 agent-team-board 指引）
  await expect(f.page.locator(f_FEEDBACK.error), '预期 2：面板应展示含 agent-team-board 的明确错误文案（SC-05 未实现，预期红灯）').toContainText('agent-team-board', { timeout: 4000 });
  // 预期 3：已填标题保留，可直接重试
  assert.equal(await f.page.locator(f_FEEDBACK.title).inputValue(), '随便一条反馈', '预期 3：提交被拒后标题输入应保留');
  // 预期 4：当前项目零落单
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 4：被拒后当前项目 requirements 目录不应产生任何条目');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 4：被拒后当前项目 bugs 目录不应产生任何条目');
});

/**
 * 场景：SC-06 反馈面板标题为空时点「提交反馈」，前端拦截不发创建请求并提示必填。
 * 输入：【界面】点「反馈」→ 标题留空直接点「提交反馈」。
 * 预期：1 反馈按钮可见（红灯点）；2 提交前后 POST 请求计数不变；3 必填提示可见。
 * 单号：REQ-20261126-002（SC-06）。
 */
test('SC-06 反馈表单标题必填校验', async function test_SC_06_反馈表单标题必填校验(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 预期 1（红灯点）：反馈按钮存在并打开面板（立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮（SC-06 未实现，预期红灯）');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 输入：标题留空直接点「提交反馈」
  const postsBefore = f.requests('POST').length;
  await f.page.locator(f_FEEDBACK.submit).click();
  // 预期 2：不发出任何创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 2：空标题提交不应发出任何 POST 请求（SC-06）');
  // 预期 3：标题输入框旁必填提示可见
  await expect(f.page.locator(f_FEEDBACK.titleHint), '预期 3：空标题提交应显示必填提示（SC-06 未实现，预期红灯）').toBeVisible({ timeout: 2000 });
});

/**
 * 场景：SC-07 看板切换英文后，反馈入口按钮、面板标题与提交按钮显示英文文案。
 * 输入：【界面】点顶栏语言切换按钮切英文 → 确认按钮文案 → 打开反馈面板确认标题与提交按钮文案。
 * 预期：1 反馈按钮显示 Feedback（红灯点）；2 面板标题显示 Feedback to agent-team-board；3 提交按钮显示 Submit feedback。
 * 单号：REQ-20261126-002（SC-07）。
 */
test('SC-07 反馈界面文案中英同步', async function test_SC_07_反馈界面文案中英同步(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 输入：点顶栏语言切换按钮（中文 ⇄ English，初始中文 → 切英文）
  await f.page.locator('#btnLang').click();
  // 预期 1（红灯点）：英文界面反馈按钮存在且文案为 Feedback（立即取值断言）
  const feedbackButton = f.page.locator(f_FEEDBACK.button);
  assert.equal(await feedbackButton.count(), 1, '预期 1：英文界面应有「反馈」按钮（SC-07 未实现，预期红灯）');
  assert.equal((await feedbackButton.textContent())?.trim(), 'Feedback', '预期 1：英文界面反馈按钮应显示 Feedback（SC-07 未实现，预期红灯）');
  // 输入：打开反馈面板
  await f.page.locator(f_FEEDBACK.button).click();
  // 预期 2：面板标题显示英文
  await expect(f.page.locator(`${f_FEEDBACK.panel} h3`), '预期 2：英文面板标题应显示 Feedback to agent-team-board').toHaveText('Feedback to agent-team-board', { timeout: 2000 });
  // 预期 3：提交按钮显示英文
  await expect(f.page.locator(f_FEEDBACK.submit), '预期 3：英文提交按钮应显示 Submit feedback').toHaveText('Submit feedback', { timeout: 2000 });
});
