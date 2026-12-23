// 条目 REQ-20260916-001 自带 ui-demo.html 演示页浏览器功能用例：真实浏览器按 file:// 打开
// 真实条目演示工件（单文件、纯本地状态），覆盖 AI 开发任务概括阻塞展示与人工确认链路——
// 概况五态、按条目去重计数与逐轮列表、blocker 五态只读侧栏与重试、逐项作答/草稿/差异预览、
// 分阶段失败重试、确认成功态、键盘语义、窄屏布局，以及条目 README 界面展示节在需求抽屉的
// 页面承接。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」
// 逐条注释。单号 REQ-20260916-001（来源 req-20260916-001.test.mjs）。
import assert from 'node:assert/strict';
import liteFs from 'litenvi-node/lite-fs.mjs';
const { readFileSync } = liteFs;
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_SEL } from '../../lib/req-selectors.mjs';

const f_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_DEMO_FILE = path.join(f_REPO_ROOT, 'agent-team-board', 'data', 'requirements', 'REQ-20260916-001', 'ui-demo.html');
const f_demoUrl = () => pathToFileURL(f_DEMO_FILE).href;

// 演示页交互入口（真实 DOM 锚点）
const f_sceneBtn = (page, name) => page.locator(`#segScene [data-scene="${name}"]`);
const f_blkBtn = (page, name) => page.locator(`#segBlocker [data-blk="${name}"]`);
const f_flowBtn = (page, name) => page.locator(`#segFlow [data-flow="${name}"]`);

async function f_openDemo(t) {
  const f = await i_openBoard(t);
  await f.page.goto(f_demoUrl());
  return f;
}

// 展开阻塞列表并打开信息缺失条目的侧栏（blocker / 人工确认）
async function f_expandList(page) {
  await page.locator('#statBlk').click();
  await expect(page.locator('#blockList'), "检查当前操作结果：page.locator('#blockList')").toBeVisible();
}

/** 场景：概况五态独立反馈——运行中有阻塞、已结束仍有阻塞、无阻塞 0 项、加载中骨架、读取失败
 * 可重试；读取失败不当作「阻塞 0 项」，重试后恢复运行态。真实点击演示控制台切换场景。
 * 输入：【界面】打开演示控制台，依次点击五个场景按钮并执行重试。
 * 预期：五态反馈各自独立——运行中 chip 同排计数；结束有阻塞给警示；零阻塞固定展示且无待确认
 * 计数；加载中骨架不可操作；读取失败不当「阻塞 0 项」并可重试恢复运行态。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-01 概况五态独立反馈', async function test_SC_REQ_AIBLK_01_概况五态独立反馈(t) {
  const { page } = await f_openDemo(t);
  // 预期 1：默认运行中——运行 chip、阻塞计数与待确认计数同排
  await expect(page.locator('.chip.run'), "默认运行中——运行 chip、阻塞计数与待确认计数同排：page.locator('.chip.run')").toHaveText('运行中');
  await expect(page.locator('#statBlk'), "默认运行中——运行 chip、阻塞计数与待确认计数同排：page.locator('#statBlk')").toHaveText(/⛔ 阻塞 2 项/);
  await expect(page.locator('#statAsk'), "默认运行中——运行 chip、阻塞计数与待确认计数同排：page.locator('#statAsk')").toHaveText(/❓ 待人工确认 1 项/);
  // 输入：切「已结束 · 仍有阻塞」
  await f_sceneBtn(page, 'finished').click();
  // 预期 2：结束但有阻塞 chip + 明确提示批次结束不等于阻塞解除
  await expect(page.locator('.chip.done-warn'), "结束但有阻塞 chip + 明确提示批次结束不等于阻塞解除：page.locator('.chip.done-warn')").toContainText('已结束 · 仍有 2 项阻塞');
  await expect(page.locator('.notice.warn'), "结束但有阻塞 chip + 明确提示批次结束不等于阻塞解除：page.locator('.notice.warn')").toContainText('批次结束不等于阻塞解除');
  // 输入：切「已结束 · 无阻塞」
  await f_sceneBtn(page, 'none').click();
  // 预期 3：零阻塞固定展示「阻塞 0 项」，无待确认计数、无可展开计数按钮
  await expect(page.locator('.blk-stat.zero'), "零阻塞固定展示「阻塞 0 项」，无待确认计数、无可展开计数按钮：page.locator('.blk-stat.zero')").toHaveText('阻塞 0 项');
  await expect(page.locator('#statBlk'), "零阻塞固定展示「阻塞 0 项」，无待确认计数、无可展开计数按钮：page.locator('#statBlk')").toHaveCount(0);
  await expect(page.locator('#statAsk'), "零阻塞固定展示「阻塞 0 项」，无待确认计数、无可展开计数按钮：page.locator('#statAsk')").toHaveCount(0);
  // 输入：切「加载中」
  await f_sceneBtn(page, 'loading').click();
  // 预期 4：骨架加载态有独立文案，计数与列表不可操作
  await expect(page.locator('#summaryArea'), "骨架加载态有独立文案，计数与列表不可操作：page.locator('#summaryArea')").toContainText('概况加载中');
  await expect(page.locator('#blockList'), "骨架加载态有独立文案，计数与列表不可操作：page.locator('#blockList')").toBeHidden();
  // 输入：切「读取失败」
  await f_sceneBtn(page, 'error').click();
  // 预期 5：读取失败独立反馈，明确不能当作「阻塞 0 项」，并提供重试入口
  await expect(page.locator('.chip'), "读取失败独立反馈，明确不能当作「阻塞 0 项」，并提供重试入口：page.locator('.chip')").toHaveText('概况读取失败');
  await expect(page.locator('.notice.err'), "读取失败独立反馈，明确不能当作「阻塞 0 项」，并提供重试入口：page.locator('.notice.err')").toContainText('不能当作「阻塞 0 项」展示');
  await expect(page.locator('#sumRetry'), "读取失败独立反馈，明确不能当作「阻塞 0 项」，并提供重试入口：page.locator('#sumRetry')").toBeVisible();
  // 输入：点击重试读取概况
  await page.locator('#sumRetry').click();
  // 预期 6：重试后恢复运行态与阻塞统计
  await expect(page.locator('.chip.run'), "重试后恢复运行态与阻塞统计：page.locator('.chip.run')").toHaveText('运行中');
  await expect(page.locator('#statBlk'), "重试后恢复运行态与阻塞统计：page.locator('#statBlk')").toBeVisible();
});

/** 场景：阻塞计数按条目去重计 1，展开列表逐轮展示历史轮次；决策类与依赖类状态标签分明，
 * 依赖类无人工确认入口。
 * 输入：【界面】点「⛔ 阻塞 2 项」展开阻塞列表。
 * 预期：计数按条目去重（同条目两轮整条计 1）、展开列表逐轮展示历史轮次；决策类与依赖类状态
 * 标签分明；依赖类人工确认入口禁用并说明无入口。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-02 去重计数与逐轮列表', async function test_SC_REQ_AIBLK_02_去重计数与逐轮列表(t) {
  const { page } = await f_openDemo(t);
  // 输入：点击「⛔ 阻塞 2 项」展开
  await f_expandList(page);
  // 预期 1：标题按条目去重口径，展开态写入 aria-expanded
  await expect(page.locator('#statBlk'), "标题按条目去重口径，展开态写入 aria-expanded：page.locator('#statBlk')").toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#blockList h3'), "标题按条目去重口径，展开态写入 aria-expanded：page.locator('#blockList h3')").toContainText('按条目去重，展开保留各轮次');
  // 预期 2：同条目两轮逐轮可见且整条只计 1 项（第 1 轮历史轮保留）
  const first = page.locator('.blk-item').first();
  await expect(first, "同条目两轮逐轮可见且整条只计 1 项（第 1 轮历史轮保留）：first").toContainText('轮次（共 2 轮 · 按条目去重计 1 项）');
  await expect(first, "同条目两轮逐轮可见且整条只计 1 项（第 1 轮历史轮保留）：first").toContainText('第 1 轮 run-20260916-3971');
  await expect(first, "同条目两轮逐轮可见且整条只计 1 项（第 1 轮历史轮保留）：first").toContainText('第 2 轮 run-20260916-4012');
  // 预期 3：单轮条目轮次数如实
  await expect(page.locator('.blk-item').nth(1), "单轮条目轮次数如实：page.locator('.blk-item').nth(1)").toContainText('轮次（共 1 轮 · 按条目去重计 1 项）');
  // 预期 4：决策类「待人工确认」、依赖类「等待依赖完成」且确认入口禁用并说明原因
  await expect(first.locator('span.st'), "决策类「待人工确认」、依赖类「等待依赖完成」且确认入口禁用并说明原因：first.locator('span.st')").toContainText('未解决 · 待人工确认');
  const dep = page.locator('.blk-item').nth(1);
  await expect(dep.locator('span.st'), "决策类「待人工确认」、依赖类「等待依赖完成」且确认入口禁用并说明原因：dep.locator('span.st')").toContainText('未解决 · 等待依赖完成');
  const depBtn = dep.locator('.acts button', { hasText: '人工确认' });
  await expect(depBtn, "决策类「待人工确认」、依赖类「等待依赖完成」且确认入口禁用并说明原因：depBtn").toBeDisabled();
  await expect(depBtn, "决策类「待人工确认」、依赖类「等待依赖完成」且确认入口禁用并说明原因：depBtn").toHaveAttribute('title', /依赖类阻塞无人工确认入口/);
});

/** 场景：blocker 只读侧栏五种读取结果——正常回执、文件缺失、读取失败、无权访问、路径越界拒绝；
 * 失败态均有原因与重试，不把失败当作无阻塞，重试成功后恢复正文。侧栏打开时控制台被遮罩
 * 覆盖，切态须先关闭侧栏。
 * 输入：【界面】展开列表后依次打开各读取形态的 blocker 侧栏（正常 / 文件缺失 / 读取失败 / 无权
 * 访问 / 路径越界），失败态点重试；侧栏打开时先关闭再切态。
 * 预期：侧栏 dialog 语义、运行号与只读正文（保留历史轮次）；失败态各有原因与重试、不当作无
 * 阻塞；路径越界说明服务端校验；重试成功恢复正文且控制台回「正常」。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-03 blocker 侧栏五态与重试', async function test_SC_REQ_AIBLK_03_blocker_侧栏五态与重试(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  const side = page.locator('#blockerSide');
  // 输入：打开第 1 条 blocker（正常态）
  await page.locator('[data-open-blocker="0"]').click();
  // 预期 1：dialog 语义、对应运行号、正文只读渲染且保留历史轮次
  await expect(side, "dialog 语义、对应运行号、正文只读渲染且保留历史轮次：side").toHaveAttribute('role', 'dialog');
  await expect(side, "dialog 语义、对应运行号、正文只读渲染且保留历史轮次：side").toHaveAttribute('aria-modal', 'true');
  await expect(page.locator('#blkSideRun'), "dialog 语义、对应运行号、正文只读渲染且保留历史轮次：page.locator('#blkSideRun')").toHaveText('run-20260916-4012');
  await expect(side.locator('pre.ro'), "dialog 语义、对应运行号、正文只读渲染且保留历史轮次：side.locator('pre.ro')").toContainText('历史轮次（同条目去重计 1 项阻塞）');
  // 输入：关闭侧栏 → 切「文件缺失」→ 再打开（侧栏开着时遮罩盖住控制台，不可切态）
  await page.locator('#blkSideClose').click();
  await expect(side, "dialog 语义、对应运行号、正文只读渲染且保留历史轮次：side").toBeHidden();
  await f_blkBtn(page, 'missing').click();
  await page.locator('[data-open-blocker="0"]').click();
  // 预期 2：缺失按「无法查看详情」反馈并提供重试
  await expect(side.locator('.notice'), "缺失按「无法查看详情」反馈并提供重试：side.locator('.notice')").toContainText('blocker 不存在');
  await expect(side.locator('#blkRetry'), "缺失按「无法查看详情」反馈并提供重试：side.locator('#blkRetry')").toBeVisible();
  // 输入：关闭后依次切「读取失败」「无权访问」「路径越界」逐态核对
  for (const [state, text] of [['readFail', '读取失败：文件系统 I/O 错误'], ['noAccess', '无权访问'], ['escape', '已拒绝：路径越界']]) {
    await page.locator('#blkSideClose').click();
    await f_blkBtn(page, state).click();
    await page.locator('[data-open-blocker="0"]').click();
    await expect(side.locator('.notice'), "缺失按「无法查看详情」反馈并提供重试：side.locator('.notice')").toContainText(text);
  }
  // 预期 3：路径越界说明服务端校验（拒绝 ../ 穿越与越界访问）
  await expect(side, "路径越界说明服务端校验（拒绝 ../ 穿越与越界访问）：side").toContainText('拒绝 ../ 穿越与符号链接越界');
  // 输入：失败态点击重试读取
  await page.locator('#blkRetry').click();
  // 预期 4：重试后恢复只读正文，控制台同步回「正常」态
  await expect(side.locator('pre.ro'), "重试后恢复只读正文，控制台同步回「正常」态：side.locator('pre.ro')").toBeVisible();
  await expect(f_blkBtn(page, 'ok'), "重试后恢复只读正文，控制台同步回「正常」态：f_blkBtn(page, 'ok')").toHaveClass(/on/);
  await expect(page.locator('.toast').last(), "重试后恢复只读正文，控制台同步回「正常」态：page.locator('.toast').last()").toContainText('重试成功');
});

/** 场景：人工确认逐项作答——缺答案不能提交（按钮禁用 + 缺项指明）、保存草稿有反馈且阶段
 * 变为草稿、取消保留答案与草稿、重开侧栏恢复。
 * 输入：【界面】打开人工确认侧栏逐项作答——先只答第 1 问存草稿，补齐第 2 问后取消，再重开侧栏。
 * 预期：缺答案确认禁用并指明缺项；草稿保存有反馈且阶段变「草稿」；取消提示答案与草稿保留；
 * 重开侧栏答案与草稿状态恢复。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-04 逐项作答、草稿与取消保留', async function test_SC_REQ_AIBLK_04_逐项作答_草稿与取消保留(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  // 输入：打开人工确认侧栏
  await page.locator('[data-open-confirm="0"]').click();
  const side = page.locator('#confirmSide');
  // 预期 1：dialog 语义、初始阶段「待确认」、两问逐项输入
  await expect(side, "dialog 语义、初始阶段「待确认」、两问逐项输入：side").toHaveAttribute('role', 'dialog');
  await expect(page.locator('#cfPhase'), "dialog 语义、初始阶段「待确认」、两问逐项输入：page.locator('#cfPhase')").toHaveText('待确认');
  const q1 = side.locator('textarea[data-q="q1"]');
  const q2 = side.locator('textarea[data-q="q2"]');
  await expect(q1, "dialog 语义、初始阶段「待确认」、两问逐项输入：q1").toHaveAttribute('placeholder', '输入决策答案…');
  await expect(q2, "dialog 语义、初始阶段「待确认」、两问逐项输入：q2").toHaveAttribute('placeholder', '输入决策答案…');
  // 预期 2：缺答案时确认按钮禁用并指明缺失项
  const go = page.locator('#cfGo');
  await expect(go, "缺答案时确认按钮禁用并指明缺失项：go").toBeDisabled();
  await expect(go, "缺答案时确认按钮禁用并指明缺失项：go").toHaveAttribute('title', /未答完整不能提交确认/);
  // 输入：只答第 1 问并保存草稿
  await q1.fill('iOS 与 iPadOS');
  await expect(go, "缺答案时确认按钮禁用并指明缺失项：go").toBeDisabled();
  await page.locator('#cfDraft').click();
  // 预期 3：草稿保存有反馈、阶段徽标变「草稿」
  await expect(page.locator('.toast').last(), "草稿保存有反馈、阶段徽标变「草稿」：page.locator('.toast').last()").toContainText('草稿已保存');
  await expect(page.locator('#cfPhase'), "草稿保存有反馈、阶段徽标变「草稿」：page.locator('#cfPhase')").toHaveText('草稿');
  // 输入：补齐第 2 问后取消
  await q2.fill('分支覆盖，阈值 65%');
  await expect(go, "草稿保存有反馈、阶段徽标变「草稿」：go").toBeEnabled();
  await page.locator('#cfCancel').click();
  // 预期 4：取消提示答案与草稿保留，侧栏关闭
  await expect(page.locator('.toast').last(), "取消提示答案与草稿保留，侧栏关闭：page.locator('.toast').last()").toContainText('答案与草稿保留');
  await expect(side, "取消提示答案与草稿保留，侧栏关闭：side").toBeHidden();
  // 输入：重新打开侧栏
  await page.locator('[data-open-confirm="0"]').click();
  // 预期 5：答案与草稿状态恢复（不清空）
  await expect(q1, "答案与草稿状态恢复（不清空）：q1").toHaveValue('iOS 与 iPadOS');
  await expect(q2, "答案与草稿状态恢复（不清空）：q2").toHaveValue('分支覆盖，阈值 65%');
  await expect(page.locator('#cfPhase'), "答案与草稿状态恢复（不清空）：page.locator('#cfPhase')").toHaveText('草稿');
});

/** 场景：差异预览按草稿实时生成——只刷新预览不重渲输入（保持焦点）、含待写文档三件的
 * 新增/删除行与白名单说明。
 * 输入：【界面】打开人工确认侧栏，在第 1 问输入答案并继续追加字符。
 * 预期：差异预览实时生成——含删除行与新增行、待写文档三件与白名单说明；预览随输入同步且不重
 * 渲输入（焦点保持在原 textarea）。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-05 差异预览实时生成', async function test_SC_REQ_AIBLK_05_差异预览实时生成(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  await page.locator('[data-open-confirm="0"]').click();
  const side = page.locator('#confirmSide');
  const q1 = side.locator('textarea[data-q="q1"]');
  // 输入：输入第 1 问答案
  await q1.fill('iOS / macOS');
  // 预期 1：预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，
  // decisions.md 留痕，白名单说明仅 3 个文档路径
  const diff = page.locator('#cfDiff');
  await expect(diff, "预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，：diff").toContainText('平台范围与覆盖率口径：待确认（阻塞实施）');
  await expect(diff, "预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，：diff").toContainText('1. 首批支持平台：iOS / macOS');
  await expect(diff, "预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，：diff").toContainText('design.md（不存在时创建）');
  await expect(diff, "预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，：diff").toContainText('decisions.md');
  await expect(side, "预览含删除行（原待决段落）与新增行（答案原文），design.md 标注不存在时创建，：side").toContainText('提交文件白名单');
  // 输入：继续输入（追加字符），验证实时刷新且焦点不丢
  await q1.press('End');
  await q1.type('（含 iPhone）');
  // 预期 2：预览同步为最新答案原文，输入焦点保持在原 textarea
  await expect(diff, "预览同步为最新答案原文，输入焦点保持在原 textarea：diff").toContainText('首批支持平台：iOS / macOS（含 iPhone）');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.q), 'q1', '输入不应被重渲打断焦点');
});

/** 场景：确认链路分阶段失败反馈——保存失败停在保存阶段（按钮变「重试保存并继续」），
 * 提交失败明确文档已落盘（按钮变「重试提交（文档已落盘）」，只重试提交不重复写决策），
 * 忙态期间输入与操作全部禁用防重复。切链路须先关侧栏（遮罩覆盖控制台）。
 * 输入：【界面】切「保存失败」链路打开侧栏作答提交；再切「提交失败（文档已落盘）」链路重开
 * 侧栏重试。
 * 预期：保存失败停在保存阶段（按钮变「重试保存并继续」）；提交失败明确文档已落盘、只重试提交
 * 不重复写决策；忙态期间输入与操作全部禁用。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复', async function test_SC_REQ_AIBLK_06_分阶段失败重试与忙态防重复(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  // 输入：先切「保存失败」链路再打开人工确认侧栏并作答提交
  await f_flowBtn(page, 'saveFail').click();
  await page.locator('[data-open-confirm="0"]').click();
  const side = page.locator('#confirmSide');
  await side.locator('textarea[data-q="q1"]').fill('iOS');
  await side.locator('textarea[data-q="q2"]').fill('行覆盖 60%');
  await page.locator('#cfGo').click();
  // 预期 1：忙态期间输入与按钮禁用（防重复操作）
  await expect(side.locator('textarea[data-q="q1"]'), "忙态期间输入与按钮禁用（防重复操作）：side.locator('textarea[data-q=\"q1\"]')").toBeDisabled();
  await expect(page.locator('#cfDraft'), "忙态期间输入与按钮禁用（防重复操作）：page.locator('#cfDraft')").toBeDisabled();
  // 预期 2：保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast
  await expect(page.locator('#cfPhase'), "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：page.locator('#cfPhase')").toHaveText('保存失败');
  await expect(page.locator('#cfPhase'), "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：page.locator('#cfPhase')").toHaveClass(/err/);
  await expect(page.locator('#cfGo'), "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：page.locator('#cfGo')").toHaveText('重试保存并继续');
  await expect(page.locator('.toast').last(), "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：page.locator('.toast').last()").toContainText('保存失败');
  // 输入：关侧栏切「提交失败（文档已落盘）」，重开侧栏再点重试（阶段状态保留）
  await page.keyboard.press('Escape');
  await expect(side, "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：side").toBeHidden();
  await f_flowBtn(page, 'commitFail').click();
  await page.locator('[data-open-confirm="0"]').click();
  await expect(page.locator('#cfPhase'), "保存失败徽标 + 重试按钮停在保存阶段 + 明确 toast：page.locator('#cfPhase')").toHaveText('保存失败');
  await page.locator('#cfGo').click();
  // 预期 3：提交失败徽标明确「文档已落盘」，重试只处理提交阶段（不重复写决策）
  await expect(page.locator('#cfPhase'), "提交失败徽标明确「文档已落盘」，重试只处理提交阶段（不重复写决策）：page.locator('#cfPhase')").toHaveText('提交失败 · 文档已落盘');
  await expect(page.locator('#cfGo'), "提交失败徽标明确「文档已落盘」，重试只处理提交阶段（不重复写决策）：page.locator('#cfGo')").toHaveText('重试提交（文档已落盘）');
  await expect(page.locator('.toast').last(), "提交失败徽标明确「文档已落盘」，重试只处理提交阶段（不重复写决策）：page.locator('.toast').last()").toContainText('文档已落盘');
  await expect(page.locator('.toast').last(), "提交失败徽标明确「文档已落盘」，重试只处理提交阶段（不重复写决策）：page.locator('.toast').last()").toContainText('不重复写决策');
});

/** 场景：确认成功后——阶段「已提交（短提交号）」、提交文件清单白名单、不自动 push、
 * 阻塞计数保持（含待复工 1）、待确认清零、确认动作不自动重启实施、依赖类仍无确认入口。
 * 输入：【界面】全部成功链路打开人工确认侧栏作答并提交确认。
 * 预期：提交成功徽标带短提交号、清单仅 3 个文档、声明不自动 push；待确认清零、阻塞计数保持且
 * 标注含待复工、不自动重启实施；完成态输入与提交禁用；依赖类仍无确认入口；底栏旁注不触碰人工
 * 专属状态。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-07 确认成功态与计数口径', async function test_SC_REQ_AIBLK_07_确认成功态与计数口径(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  await page.locator('[data-open-confirm="0"]').click();
  await page.locator('#confirmSide textarea[data-q="q1"]').fill('全平台');
  await page.locator('#confirmSide textarea[data-q="q2"]').fill('分支覆盖 70%');
  // 输入：全部成功链路提交
  await page.locator('#cfGo').click();
  // 预期 1：提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界
  await expect(page.locator('#cfPhase'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('#cfPhase')").toHaveText('已提交（a1b2c3d）');
  await expect(page.locator('#cfPhase'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('#cfPhase')").toHaveClass(/ok/);
  await expect(page.locator('#confirmSide'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('#confirmSide')").toContainText('不自动 push');
  await expect(page.locator('.commit-files li'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('.commit-files li')").toHaveCount(3);
  await expect(page.locator('#confirmSide'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('#confirmSide')").toContainText('不含业务源码、状态文件、执行账本或其他条目');
  await expect(page.locator('#confirmSide'), "提交成功徽标带短提交号，成功清单仅 3 个文档，声明不自动 push 与白名单边界：page.locator('#confirmSide')").toContainText('人工复工');
  // 预期 2：完成态输入与提交禁用（不重复确认）
  await expect(page.locator('#cfGo'), "完成态输入与提交禁用（不重复确认）：page.locator('#cfGo')").toBeDisabled();
  await expect(page.locator('#confirmSide textarea[data-q="q1"]'), "完成态输入与提交禁用（不重复确认）：page.locator('#confirmSide textarea[data-q=\"q1\"]')").toBeDisabled();
  // 预期 3：概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行
  await expect(page.locator('#statAsk'), "概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行：page.locator('#statAsk')").toHaveCount(0);
  await expect(page.locator('#statBlk'), "概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行：page.locator('#statBlk')").toHaveText(/⛔ 阻塞 2 项/);
  await expect(page.locator('.notice.info'), "概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行：page.locator('.notice.info')").toContainText('决策已确认 · 待人工复工');
  await expect(page.locator('.notice.info'), "概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行：page.locator('.notice.info')").toContainText('确认动作不自动重启执行');
  await expect(page.locator('.stats-line'), "概况侧——待确认清零、阻塞计数保持且标注含待复工、声明不自动重启执行：page.locator('.stats-line')").toContainText('含待复工 1');
  // 预期 4：决策类条目确认入口禁用（待复工无需再确认），依赖类依旧无入口
  await expect(page.locator('.blk-item').first().locator('.acts button', { hasText: '人工确认' }), "决策类条目确认入口禁用（待复工无需再确认），依赖类依旧无入口：page.locator('.blk-item').first().locator('.acts button', { hasText: '人工确认' })").toBeDisabled();
  // 预期 5：底栏旁注仅确认实施边界，不触碰人工专属状态
  await expect(page.locator('#cfFoot'), "底栏旁注仅确认实施边界，不触碰人工专属状态：page.locator('#cfFoot')").toContainText('不自动接受 / 置计划 / 认领 / 确认完成 / 重启执行');
});

/** 场景：键盘与语义——Esc 关闭侧栏、遮罩点击关闭、按钮键盘焦点可见（:focus-visible）。
 * 输入：【界面】打开人工确认侧栏按 Esc；打开 blocker 侧栏点遮罩；Tab 键移动焦点。
 * 预期：Esc 与遮罩点击都能关闭侧栏；键盘焦点可见（outline 非 0 solid）且可聚焦场景切换按钮。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-08 Esc 关闭与键盘焦点', async function test_SC_REQ_AIBLK_08_Esc_关闭与键盘焦点(t) {
  const { page } = await f_openDemo(t);
  await f_expandList(page);
  // 输入：打开人工确认侧栏后按 Esc
  await page.locator('[data-open-confirm="0"]').click();
  await expect(page.locator('#confirmSide'), "SC-REQ-AIBLK-08 Esc 关闭与键盘焦点：page.locator('#confirmSide')").toBeVisible();
  await page.keyboard.press('Escape');
  // 预期 1：Esc 关闭确认侧栏
  await expect(page.locator('#confirmSide'), "Esc 关闭确认侧栏：page.locator('#confirmSide')").toBeHidden();
  // 输入：打开 blocker 侧栏后点击遮罩（侧栏左侧空白处）
  await page.locator('[data-open-blocker="0"]').click();
  await expect(page.locator('#blockerSide'), "Esc 关闭确认侧栏：page.locator('#blockerSide')").toBeVisible();
  await page.locator('#backdrop').click({ position: { x: 40, y: 300 } });
  // 预期 2：遮罩点击关闭侧栏
  await expect(page.locator('#blockerSide'), "遮罩点击关闭侧栏：page.locator('#blockerSide')").toBeHidden();
  // 输入：Tab 键盘移动焦点到演示控制台场景按钮
  let focused = null;
  for (let i = 0; i < 8 && focused === null; i++) {
    await page.keyboard.press('Tab');
    focused = await page.evaluate(() => (document.activeElement?.dataset?.scene ? document.activeElement : null));
  }
  assert.ok(focused, 'Tab 应能聚焦到场景切换按钮');
  // 预期 3：键盘焦点有可见 outline（:focus-visible）
  const outline = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return { style: cs.outlineStyle, width: cs.outlineWidth };
  });
  assert.equal(outline.style, 'solid', '键盘焦点应有 outline');
  assert.notEqual(outline.width, '0px', 'outline 宽度不得为 0');
});

/** 场景：窄屏（≤720px）侧栏全宽、阻塞列表纵向单列布局。
 * 输入：【界面】视口收窄到 640px，展开列表并打开 blocker 侧栏后关闭。
 * 预期：侧栏全宽（640px）；阻塞列表条目纵向单列（无多轨道网格）。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-09 窄屏布局', async function test_SC_REQ_AIBLK_09_窄屏布局(t) {
  const { page } = await f_openDemo(t);
  // 输入：视口收窄到 640px，展开列表并打开 blocker 侧栏
  await page.setViewportSize({ width: 640, height: 900 });
  await f_expandList(page);
  await page.locator('[data-open-blocker="0"]').click();
  await expect(page.locator('#blockerSide'), "SC-REQ-AIBLK-09 窄屏布局：page.locator('#blockerSide')").toBeVisible();
  // 预期 1：侧栏全宽（100vw → 640px）
  const sideWidth = await page.locator('#blockerSide').evaluate((el) => el.getBoundingClientRect().width);
  assert.equal(Math.round(sideWidth), 640, '窄屏侧栏应全宽');
  // 输入：关闭侧栏，读取窄屏阻塞列表条目的网格列数
  await page.keyboard.press('Escape');
  const narrowCols = await page.locator('.blk-item').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  // 预期 2：窄屏单列（无多轨道空格分隔）
  assert.ok(!narrowCols.includes(' '), `窄屏阻塞条目应纵向单列，实得 ${narrowCols}`);
});

/** 场景：条目 README 界面展示节在需求抽屉的页面承接——说明页签渲染出 ./ui-demo.html 链接、
 * 布局/交互/状态反馈三节说明与验收标准条目。README 内容运行时读真实条目文件。
 * 输入：【数据】以真实条目 README（含界面展示节）播种条目；【界面】打开详情切说明页签。
 * 预期：说明正文渲染出 ui-demo.html 链接与布局/交互/状态反馈三节说明、验收标准条目。
 * 单号：REQ-20260916-001（来源 req-20260916-001.test.mjs）。 */
test('SC-REQ-AIBLK-10 README 界面展示节抽屉承接', async function test_SC_REQ_AIBLK_10_README_界面展示节抽屉承接(t) {
  const readme = readFileSync(path.join(f_REPO_ROOT, 'agent-team-board', 'data', 'requirements', 'REQ-20260916-001', 'README.md'), 'utf8');
  // 输入：以真实 README 内容播种条目并打开看板详情
  const it = i_item(1, { id: 'REQ-20260916-001', title: 'AI 开发任务概括展示阻塞并集成人工确认与文档自动提交', docs: { 'README.md': readme } });
  const f = await i_openBoard(t, i_boardData({ items: [it] }));
  await i_openItem(f, it.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const doc = f.page.locator(i_SEL.docView);
  // 预期 1：界面展示节渲染出 ui-demo.html 链接（相对链接可达演示工件）
  await expect(doc.locator('a[href*="ui-demo.html"]').first(), "界面展示节渲染出 ui-demo.html 链接（相对链接可达演示工件）：doc.locator('a[href*=\"ui-demo.html\"]').first()").toBeVisible();
  // 预期 2：三节文字说明与验收标准条目随正文渲染
  for (const kw of ['界面展示', '界面布局', '交互行为', '状态反馈', '验收标准']) {
    await expect(doc, "三节文字说明与验收标准条目随正文渲染：doc").toContainText(kw);
  }
  await expect(doc, "三节文字说明与验收标准条目随正文渲染：doc").toContainText('ui-demo.html');
});
