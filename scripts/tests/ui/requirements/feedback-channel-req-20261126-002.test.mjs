// REQ-20261126-002 默认模式反馈渠道浏览器黑盒用例：真实页面与生产前后端（经 atb serve 启动、
// 浏览器进入首页后操作），环境边界使用 litenvi-node（lite 链）。断言看页面回显与内存卷里两个项目的
// 条目目录 / 状态文件 / 日志文件，不读产品源码、不替换业务函数。SC-01～SC-07 已由第 2 轮开发实现
// （本工作区内为绿灯）；SC-09 / SC-10 尚未实现——登记用例预期红灯，红灯点统一为「复制反馈信息」
// 按钮缺失（立即取值断言快速失败，不拖默认超时）。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 修订记录：2026-12-07 交回分析第 1 次（REQ-20261126-002）订正 SC-02 两处选择器键名引用
// projectSel → projectSelect（登记表既有键名，见 scripts/tests/lib/req-selectors.mjs），断言语义未变。
// 2026-12-12 复工轮（BUG-20261211-002，run-20261212-074149-8b35）修订 SC-02：默认模式按模式过滤
// 下发列表后（BUG-20261211-002 EXPECT-03），「经选择器切到 ATB 项目再切回」的路径随选项移除而取消
// （原 selectOption 超时，红灯证据见 runtime/dispatch/runs/run-20261212-943）——SC-02 改为断言
// 默认看板反馈入口可见且选择器不含 ATB 项目选项；「ATB 自身看板隐藏入口、随切换显隐」改由 beta
// 看板覆盖（BUG-20261211-002 SC-07 testBetaFeedbackEntryVisibleAndSubmits：beta 打开 ATB 自身
// 入口隐藏、切普通项目恢复并可提交落单），业务语义未放宽。
// 2026-12-07 第 2 轮分析新增 SC-09 / SC-10 四例登记用例（用户 2026-12-07 补充「复制反馈信息自行发送」
// 能力）：目标未识别时面板提供复制按钮、文本含表单与版本与采集时间（Bug 另附两来源日志）、复制零落单
// 零请求、空标题拦截、复制失败保留输入、英文文案同步。第 2 轮开发已实现 SC-01～SC-07（工作区内已转绿，
// 领取时既有引用块按口径不再要求红灯）；SC-09 / SC-10 未实现，红灯点统一为「复制反馈信息」按钮缺失。
// 剪贴板经装配层已授予的 clipboard-read / clipboard-write 权限真实读写（lite-board.mjs open
// permissions），失败注入沿用 detail-copy-icon 的 writeText / execCommand 覆盖口径。
// 文件内另含 1 例未登记的缺位护栏（SC-09 目标可识别时不显示复制按钮）：断言「按钮不存在」在按钮本体
// 落地前恒真、无法形成有效红灯，按「护栏用例不登记」口径留在文件内，待开发实现后随验证转正式回归。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData, i_clipboard, i_itemDirectory, i_openReqBoard } from '../../lib/lite-board.mjs';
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
  copy: '#fbCopy',
};

// 剪贴板操作前基线内容：用于判断「已被重新写入」与「保持原内容」两种完成信号。
const f_CLIPBOARD_BASELINE = '复制前的内容';

// 私有：预置剪贴板基线内容（REQ-20261208-005：经剪贴板门面 t_mock 内存实现，并登记随例卸载）。
async function f_seedClipboard(t, page) {
  await liteBrowser.t_clipboard.t_mock({ text: f_CLIPBOARD_BASELINE });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  assert.equal(await i_clipboard({ page }), f_CLIPBOARD_BASELINE, '操作前剪贴板应为写入的基线内容');
}

// 私有：只令门面写入失败（页面生产代码经门面写剪贴板，触发页面既定 execCommand 降级）与备用
// copy 命令失败（沿用 detail-copy-icon 用例的注入口径），返回恢复函数。
async function f_breakClipboard(page) {
  await liteBrowser.t_clipboard.t_mock({ text: f_CLIPBOARD_BASELINE, writeError: new Error('剪贴板权限被拒绝') });
  const restore = await page.evaluateHandle(() => {
    const ownExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = document.execCommand.bind(document);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (command, ...args) => command === 'copy' ? false : execCommand(command, ...args),
    });
    return () => {
      if (ownExecCommand) Object.defineProperty(document, 'execCommand', ownExecCommand);
      else delete document.execCommand;
    };
  });
  return async () => {
    await restore.evaluate((reset) => reset());
    await restore.dispose();
  };
}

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
 * 场景：SC-02 非默认看板反馈入口基线与项目选择器的模式过滤——非 ATB 项目看板显示反馈按钮；默认模式
 *       下发列表已按模式过滤（BUG-20261211-002 EXPECT-03），选择器不再出现 ATB 项目选项，「ATB 自身
 *       看板隐藏入口、随切换显隐」改由 beta 看板覆盖（BUG-20261211-002 SC-07：beta 打开 ATB 自身
 *       看板入口隐藏、切普通项目恢复）。
 * 输入：【文件】注册表登记两个项目；【界面】打开非 ATB 项目看板，读反馈按钮与项目选择器全部选项。
 * 预期：1 非 ATB 项目看板反馈按钮可见；2 选择器选项含普通项目、不含 agent-team-board 项目（默认
 *       模式过滤，原「切到 ATB 项目再切回」路径随选项移除取消，业务语义不放宽）。
 * 单号：REQ-20261126-002（SC-02，经 BUG-20261211-002 复工轮修订验证路径）。
 */
test('SC-02 默认看板反馈入口可见且项目选择器不出现 ATB 项目', async function test_SC_02_默认看板反馈入口可见且项目选择器不出现_ATB_项目(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 预期 1：非 ATB 项目看板反馈按钮存在且可见（立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮（SC-02）');
  // 预期 2：项目选择器含普通项目选项、不含 agent-team-board 项目选项（BUG-20261211-002 EXPECT-03
  // 默认模式过滤——原「经选择器切到 ATB 项目再切回」的显隐路径随选项移除而取消；ATB 自身隐藏与
  // 随切换显隐由 BUG-20261211-002 beta 用例 testBetaFeedbackEntryVisibleAndSubmits 覆盖）
  const optionValues = await f.page.locator(`${i_SEL.projectSelect} option`).evaluateAll((els) => els.map((el) => el.value));
  assert.ok(optionValues.includes(i_PROJECT_ROOT), `预期 2：项目选择器应含普通项目选项，实际 ${JSON.stringify(optionValues)}`);
  assert.ok(!optionValues.includes(f_ATB_ROOT), `预期 2：默认模式项目选择器不应出现 agent-team-board 项目选项（BUG-20261211-002 过滤），实际 ${JSON.stringify(optionValues)}`);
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

/**
 * 场景：SC-09 反馈目标未识别时面板提供「复制反馈信息」按钮，需求类型复制文本含类型、标题、描述、
 * 版本号与采集时间，不附日志，复制零落单零请求，面板与已填内容保持不变。
 * 输入：【文件】注册表只登记 /mock/project（无 ATB 项目）；【界面】点「反馈」→ 填标题与描述 →
 *       点「复制反馈信息」；剪贴板先写基线内容。
 * 预期：1 反馈入口可见并打开面板；2 目标项目条为未识别警示；3 未识别状态显示复制按钮（红灯点）；
 *       4 剪贴板被重新写入；5 文本含反馈头与类型「需求」；6 含标题与描述原文；7 含版本号标注与版本号；
 *       8 含采集时间标注与当前年份；9 不含日志小节；10 成功提示完整文案；11 面板不关闭且标题、描述保留；
 *       12 零 POST 请求；13 当前项目 requirements、bugs 均无新条目。
 * 单号：REQ-20261126-002（SC-09）。
 */
test('SC-09 目标未识别时复制反馈信息（需求类型，零落单）', async function test_SC_09_目标未识别时复制反馈信息_需求类型零落单(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedRegistry(fs, [i_PROJECT_ROOT]);
  } }));
  await f_seedClipboard(t, f.page);
  // 预期 1：目标不可识别时入口照常显示并打开面板（入口已实现，立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：目标不可识别时非 ATB 项目看板仍应有「反馈」按钮');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 预期 2：目标项目条处于「未识别」警示状态
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 2：目标项目条应显示未找到 agent-team-board 项目的警示').toContainText('未找到 agent-team-board 项目', { timeout: 2000 });
  // 输入：类型「需求」，填标题与描述
  await f.page.locator(f_FEEDBACK.title).fill('希望看板支持夜间模式');
  await f.page.locator(f_FEEDBACK.desc).fill('深色环境下看板太刺眼。');
  // 预期 3（红灯点）：未识别状态面板应显示「复制反馈信息」按钮
  assert.equal(await f.page.locator(f_FEEDBACK.copy).count(), 1, '预期 3：目标未识别时反馈面板应提供「复制反馈信息」按钮（SC-09 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：点「复制反馈信息」
  await f.page.locator(f_FEEDBACK.copy).click();
  // 预期 4：剪贴板被重新写入（完成信号）
  await expect.poll(() => i_clipboard(f), { message: '点复制后剪贴板应被重新写入' }).not.toBe(f_CLIPBOARD_BASELINE);
  const text = await i_clipboard(f);
  // 预期 5：文本以反馈头开始并含类型「需求」
  assert.ok(text.includes('【agent-team-board 反馈】'), `预期 5：复制文本应含反馈头「【agent-team-board 反馈】」，实际：${text}`);
  assert.ok(text.includes('需求'), `预期 5：复制文本应含类型「需求」，实际：${text}`);
  // 预期 6：文本含标题与描述原文
  assert.ok(text.includes('希望看板支持夜间模式'), `预期 6：复制文本应含标题原文，实际：${text}`);
  assert.ok(text.includes('深色环境下看板太刺眼。'), `预期 6：复制文本应含描述原文，实际：${text}`);
  // 预期 7：文本含版本号标注与版本号（x.y.z 形态；具体版本随安装变化，按格式核）
  assert.ok(text.includes('版本') && /\d+\.\d+\.\d+/.test(text), `预期 7：复制文本应含 agent-team-board 版本号标注与版本号，实际：${text}`);
  // 预期 8：文本含采集时间标注与当前年份
  assert.ok(text.includes('采集时间') && text.includes(String(new Date().getFullYear())), `预期 8：复制文本应含采集时间标注与采集当天年份，实际：${text}`);
  // 预期 9：需求类型不附日志小节
  assert.ok(!text.includes('日志'), `预期 9：需求类型复制文本不应含日志小节，实际：${text}`);
  // 预期 10：成功提示为完整文案。负载加固（EXPECT-08）：复制流程以预期 4 的剪贴板写入完成
  // （expect.poll 可观察信号）为闸门，toast 提示紧随流程尾部；等待阈值不再用本文件最短的
  // 固定 2 秒，放宽到与提交成功提示一致的 4 秒口径，消除全量负载下提示渲染略慢的偶发。
  await expect(f.page.locator(i_SEL.toast), '预期 10：复制成功应提示「已复制，请粘贴发给 agent-team-board 开发者」').toContainText('已复制，请粘贴发给 agent-team-board 开发者', { timeout: 4000 });
  // 预期 11：面板不关闭，标题与描述保留可再次复制
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 11：复制后面板应保持打开').toBeVisible({ timeout: 2000 });
  assert.equal(await f.page.locator(f_FEEDBACK.title).inputValue(), '希望看板支持夜间模式', '预期 11：复制后标题应保留');
  assert.equal(await f.page.locator(f_FEEDBACK.desc).inputValue(), '深色环境下看板太刺眼。', '预期 11：复制后描述应保留');
  // 预期 12：复制不发出创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 12：复制反馈信息不应发出任何 POST 请求');
  // 预期 13：任何项目目录都不产生条目
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 13：复制后当前项目 requirements 目录不应产生条目');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 13：复制后当前项目 bugs 目录不应产生条目');
});

/**
 * 场景：SC-09 目标未识别时复制 Bug 类型反馈信息，文本附带与 SC-04 同口径的两来源日志末尾内容，
 * 采集只读，复制零落单零请求。
 * 输入：【文件】注册表只登记 /mock/project；预置服务日志与当前项目 perf 日志已知内容；【界面】
 *       点「反馈」→ 类型切「Bug」→ 填标题 → 点「复制反馈信息」。
 * 预期：1 反馈入口可见并打开面板；2 目标项目条为未识别警示；3 未识别状态显示复制按钮（红灯点）；
 *       4 剪贴板被重新写入；5 文本含类型「Bug」与日志小节；6 标注服务日志路径；7 抄录预置服务日志行；
 *       8 抄录预置 perf 日志内容；9 两份原日志内容不变；10 零 POST 请求；11 当前项目零落单。
 * 单号：REQ-20261126-002（SC-09）。
 */
test('SC-09 目标未识别时复制反馈信息（Bug 类型附带日志）', async function test_SC_09_目标未识别时复制反馈信息_Bug_类型附带日志(t) {
  const serviceLog = '2026-12-07T11:00:00 服务日志预置行：GET /api/board 200\n2026-12-07T11:00:05 服务日志预置行：创建条目校验失败 AtbError\n';
  const perfLog = '{"at":"2026-12-07T11:00:00Z","kind":"request","path":"/api/board"}\n';
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedRegistry(fs, [i_PROJECT_ROOT]);
    fs.writeFileSync('/tmp/agent-team-board.log', serviceLog);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/logs/perf.log`, perfLog);
  } }));
  await f_seedClipboard(t, f.page);
  // 预期 1：目标不可识别时入口照常显示并打开面板（入口已实现，立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：目标不可识别时非 ATB 项目看板仍应有「反馈」按钮');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 预期 2：目标项目条处于「未识别」警示状态
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 2：目标项目条应显示未找到 agent-team-board 项目的警示').toContainText('未找到 agent-team-board 项目', { timeout: 2000 });
  // 输入：类型切「Bug」，填标题
  await f.page.locator(f_FEEDBACK.type).selectOption('bug');
  await f.page.locator(f_FEEDBACK.title).fill('看板在项目切换时偶发白屏');
  // 预期 3：未识别状态面板应显示「复制反馈信息」按钮
  assert.equal(await f.page.locator(f_FEEDBACK.copy).count(), 1, '预期 3：目标未识别时反馈面板应提供「复制反馈信息」按钮（SC-09 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：点「复制反馈信息」
  await f.page.locator(f_FEEDBACK.copy).click();
  // 预期 4：剪贴板被重新写入（完成信号）
  await expect.poll(() => i_clipboard(f), { message: '点复制后剪贴板应被重新写入' }).not.toBe(f_CLIPBOARD_BASELINE);
  const text = await i_clipboard(f);
  // 预期 5：文本含类型「Bug」与日志小节
  assert.ok(text.includes('Bug'), `预期 5：复制文本应含类型「Bug」，实际：${text}`);
  assert.ok(text.includes('日志'), `预期 5：Bug 类型复制文本应含日志小节，实际：${text}`);
  // 预期 6/7/8：日志小节标注服务日志路径并抄录两来源预置内容（与 SC-04 附件同口径）
  assert.ok(text.includes('/tmp/agent-team-board.log'), `预期 6：复制文本应标注看板服务日志路径，实际：${text}`);
  assert.ok(text.includes('服务日志预置行：GET /api/board 200'), `预期 7：复制文本应抄录预置服务日志内容，实际：${text}`);
  assert.ok(text.includes('"path":"/api/board"'), `预期 8：复制文本应抄录当前项目 perf 日志内容，实际：${text}`);
  // 预期 9：采集只读——两份原日志内容与复制前逐字一致
  assert.equal(f.environment.fs.readTextFile('/tmp/agent-team-board.log'), serviceLog, '预期 9：复制采集不应改动服务日志原文');
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/logs/perf.log`), perfLog, '预期 9：复制采集不应改动 perf 日志原文');
  // 预期 10：复制不发出创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 10：复制反馈信息不应发出任何 POST 请求');
  // 预期 11：任何项目目录都不产生条目
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 11：复制后当前项目 requirements 目录不应产生条目');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 11：复制后当前项目 bugs 目录不应产生条目');
});

/**
 * 场景：SC-09 复制反馈信息的防呆——标题为空时拦截并提示必填；剪贴板写入失败时提示「复制失败」，
 * 面板与已填内容保持不变、剪贴板保持原内容，可重试。
 * 输入：【文件】注册表只登记 /mock/project；【界面】操作一：标题留空点「复制反馈信息」；
 *       操作二：填好标题描述并注入剪贴板写入失败后点击。
 * 预期：1 反馈入口可见并打开面板；2 未识别警示；3 未识别状态显示复制按钮（红灯点）；
 *       4 空标题复制不发请求且必填提示可见；5 空标题复制不改剪贴板；6 注入失败后复制提示「复制失败」；
 *       7 面板保持打开且标题、描述保留；8 失败后剪贴板保持原内容。
 * 单号：REQ-20261126-002（SC-09）。
 */
test('SC-09 空标题拦截复制与复制失败保留输入', async function test_SC_09_空标题拦截复制与复制失败保留输入(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedRegistry(fs, [i_PROJECT_ROOT]);
  } }));
  await f_seedClipboard(t, f.page);
  // 预期 1：目标不可识别时入口照常显示并打开面板（入口已实现，立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：目标不可识别时非 ATB 项目看板仍应有「反馈」按钮');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 预期 2：目标项目条处于「未识别」警示状态
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 2：目标项目条应显示未找到 agent-team-board 项目的警示').toContainText('未找到 agent-team-board 项目', { timeout: 2000 });
  // 预期 3（红灯点）：未识别状态面板应显示「复制反馈信息」按钮
  assert.equal(await f.page.locator(f_FEEDBACK.copy).count(), 1, '预期 3：目标未识别时反馈面板应提供「复制反馈信息」按钮（SC-09 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 操作一：标题留空直接点「复制反馈信息」
  await f.page.locator(f_FEEDBACK.copy).click();
  // 预期 4：不发任何请求，标题输入框旁必填提示可见
  assert.equal(f.requests('POST').length, postsBefore, '预期 4：空标题复制不应发出任何 POST 请求');
  await expect(f.page.locator(f_FEEDBACK.titleHint), '预期 4：空标题复制应显示必填提示').toBeVisible({ timeout: 2000 });
  // 预期 5：空标题复制不改剪贴板
  assert.equal(await i_clipboard(f), f_CLIPBOARD_BASELINE, '预期 5：空标题复制不应改写剪贴板');
  // 操作二：填好标题与描述，注入剪贴板写入失败后点击
  await f.page.locator(f_FEEDBACK.title).fill('看板在项目切换时偶发白屏');
  await f.page.locator(f_FEEDBACK.desc).fill('切到另一个项目后偶发整页白屏，刷新恢复。');
  const restore = await f_breakClipboard(f.page);
  try {
    await f.page.locator(f_FEEDBACK.copy).click();
    // 预期 6：复制失败提示可见
    await expect(f.page.locator(i_SEL.toast), '预期 6：剪贴板写入失败应提示「复制失败」（SC-09 未实现，预期红灯）').toContainText('复制失败', { timeout: 2000 });
  } finally {
    await restore();
  }
  // 预期 7：失败后面板保持打开，标题与描述保留可重试
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 7：复制失败后面板应保持打开').toBeVisible({ timeout: 2000 });
  assert.equal(await f.page.locator(f_FEEDBACK.title).inputValue(), '看板在项目切换时偶发白屏', '预期 7：复制失败后标题应保留');
  assert.equal(await f.page.locator(f_FEEDBACK.desc).inputValue(), '切到另一个项目后偶发整页白屏，刷新恢复。', '预期 7：复制失败后描述应保留');
  // 预期 8：失败不改剪贴板，复制全程不发创建请求
  assert.equal(await i_clipboard(f), f_CLIPBOARD_BASELINE, '预期 8：复制失败后剪贴板应保持原内容');
  assert.equal(f.requests('POST').length, postsBefore, '预期 8：复制全程不应发出任何 POST 请求');
});

/**
 * 场景：SC-09 反馈目标可识别（注册表里存在满足识别标准的 ATB 项目）时，面板不显示「复制反馈信息」
 * 按钮——此时直接提交即可。未登记护栏：断言「按钮不存在」在按钮本体落地前恒真、无法形成有效红灯，
 * 不登记进条目用例（护栏用例不登记口径）；开发实现复制按钮后本例即为防「按钮常显」的正式回归。
 * 输入：【文件】注册表登记 /mock/project 与 /mock/atb-repo（满足识别标准）；【界面】点「反馈」打开面板。
 * 预期：1 反馈按钮可见并打开面板；2 目标项目条为可识别正常态；3 面板内没有复制按钮；
 *       4 提交按钮仍在（直接提交通道保持）。
 * 单号：REQ-20261126-002（SC-09，未登记护栏）。
 */
test('SC-09 目标可识别时反馈面板不显示复制按钮', async function test_SC_09_目标可识别时反馈面板不显示复制按钮(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 预期 1：反馈按钮存在并打开面板（入口已实现，立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：非 ATB 项目看板应有「反馈」按钮');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 预期 2：目标项目条为可识别正常态
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 2：目标项目条应显示提交目标 agent-team-board').toContainText('提交目标：agent-team-board', { timeout: 2000 });
  // 预期 3：目标可识别时不显示「复制反馈信息」按钮
  assert.equal(await f.page.locator(f_FEEDBACK.copy).count(), 0, '预期 3：目标可识别时反馈面板不应显示「复制反馈信息」按钮');
  // 预期 4：直接提交通道保持——提交按钮可见
  await expect(f.page.locator(f_FEEDBACK.submit), '预期 4：目标可识别时提交按钮应可见').toBeVisible({ timeout: 2000 });
});

/**
 * 场景：SC-10 看板切换英文后，「复制反馈信息」按钮与复制成功提示同步显示英文文案。
 * 输入：【文件】注册表只登记 /mock/project（未识别状态，按钮可见）；【界面】点语言切换按钮切英文 →
 *       打开面板 → 填标题 → 点复制按钮；剪贴板先写基线内容。
 * 预期：1 英文界面反馈按钮可见；2 目标项目条为未识别警示（英文）；3 复制按钮显示 Copy feedback info
 *       （红灯点）；4 剪贴板被重新写入；5 成功提示显示 Copied. Paste it and send it to the
 *       agent-team-board developers.；6 零 POST 请求、当前项目零落单。
 * 单号：REQ-20261126-002（SC-10）。
 */
test('SC-10 英文界面复制按钮与成功提示文案', async function test_SC_10_英文界面复制按钮与成功提示文案(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedRegistry(fs, [i_PROJECT_ROOT]);
  } }));
  await f_seedClipboard(t, f.page);
  // 输入：点顶栏语言切换按钮（中文 ⇄ English，初始中文 → 切英文）
  await f.page.locator('#btnLang').click();
  // 预期 1：英文界面反馈按钮存在（入口已实现，立即取值断言）
  assert.equal(await f.page.locator(f_FEEDBACK.button).count(), 1, '预期 1：英文界面应有「反馈」按钮');
  await f.page.locator(f_FEEDBACK.button).click();
  await expect(f.page.locator(f_FEEDBACK.panel), '预期 1：反馈面板应打开').toBeVisible({ timeout: 2000 });
  // 预期 2：目标项目条处于「未识别」警示状态（英文界面下警示同步为英文文案，按钮显示前提）
  await expect(f.page.locator(f_FEEDBACK.banner), '预期 2：目标项目条应显示未识别警示（英文）').toContainText('No agent-team-board project found', { timeout: 2000 });
  // 输入：填标题
  await f.page.locator(f_FEEDBACK.title).fill('Night mode request');
  // 预期 3（红灯点）：英文界面复制按钮显示 Copy feedback info
  assert.equal(await f.page.locator(f_FEEDBACK.copy).count(), 1, '预期 3：目标未识别时面板应显示复制按钮（SC-10 未实现，预期红灯）');
  assert.equal((await f.page.locator(f_FEEDBACK.copy).textContent())?.trim(), 'Copy feedback info', '预期 3：英文复制按钮应显示 Copy feedback info（SC-10 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：点复制按钮
  await f.page.locator(f_FEEDBACK.copy).click();
  // 预期 4：剪贴板被重新写入（复制完成的可观测信号）
  await expect.poll(() => i_clipboard(f), { message: '英文界面点复制后剪贴板应被重新写入' }).not.toBe(f_CLIPBOARD_BASELINE);
  // 预期 5：成功提示为英文完整文案
  await expect(f.page.locator(i_SEL.toast), '预期 5：复制成功提示应显示 Copied. Paste it and send it to the agent-team-board developers.').toContainText('Copied. Paste it and send it to the agent-team-board developers.', { timeout: 2000 });
  // 预期 6：复制零请求、当前项目零落单（切换语言不改任何项目数据）
  assert.equal(f.requests('POST').length, postsBefore, '预期 6：复制反馈信息不应发出任何 POST 请求');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 6：复制后当前项目 requirements 目录不应产生条目');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 6：复制后当前项目 bugs 目录不应产生条目');
});
