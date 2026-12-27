// 需求页关联能力（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：待测试报告元信息与无提交标记、详情抽屉里关联 Git 提交
// 短号展示与双击复制（列表卡片自 BUG-20261129-010 起不再展示提交号）、提交查询失败就地重试、
// 存量下属 Bug 关联与抽屉导航、Markdown 文档脚本与事件属性清理、文档截图灯箱与缺失占位。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_clipboard, i_BOARD_ROOT, i_openReqBoard, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_row, i_lane, i_openItem, i_SEL, i_drawerTab, i_drawerGoto } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：待测试条目列表与详情展示报告元信息（认领者、上报时间），无关联提交时明确「未提交」。
 * 输入：【数据】待测试档条目带认领者、上报时间与存量自报覆盖率；【界面】切待测试档看列表行，
 * 打开详情看最近报告并展开提交状态。
 * 预期：列表行展示认领者；详情展示上报时间与「请人工测试」、不展示自报覆盖率；无关联提交
 * 明确「未提交」。
 * 单号：REQ-20261021-001；BUG-20261129-006（最近报告不再展示自报覆盖率）。 */
test('SC-REQ-ASSOC-01 待测试报告元信息与无提交标记', async function test_SC_REQ_ASSOC_01_待测试报告元信息与无提交标记(t) {
  // 输入：条目 REQ-20261001-001 状态 in-progress（待测试档）、认领者 codex-worker、
  // agentCompletedAt 已设、lastReport 上报时间 2026-10-07T10:00:00Z（显示为浏览器本地时间的「月-日 时:分」；存量数据带自报覆盖率 85——BUG-20261129-006 起不再展示）
  const a = i_item(1, { status: 'in-progress', owner: 'codex-worker', agentCompletedAt: '2026-10-07T10:00:00Z', lastReport: { at: '2026-10-07T10:00:00Z', coverage: 85 } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 切「待测试」档看列表行
  await i_lane(f, 'developing');
  // 预期 1：列表行展示认领者 codex
  await expect(i_row(f, a.id), "列表行展示认领者 codex：t_row(f, a.id)").toContainText('codex');
  // 输入：② 点开条目详情抽屉
  await i_openItem(f, a.id);
  // 预期 2：详情展示最近报告的上报时间与待人工测试提示（经 BUG-20261129-006 修订：不再展示 Agent 自报的覆盖率 85%）
  await expect(f.page.locator('#drawer label', { hasText: '最近报告' }).locator('xpath=..'), "详情展示最近报告时间与待人工测试提示：最近报告一行").toHaveText(/^最近报告\s*\d{2}-\d{2} \d{2}:\d{2}$/);
  await expect(f.page.locator(i_SEL.drawer), "详情展示最近报告时间与待人工测试提示：f.page.locator(t_SEL.drawer)").not.toContainText('85%');
  await expect(f.page.locator(i_SEL.drawer), "详情展示覆盖率 85% 与待人工测试提示：f.page.locator(t_SEL.drawer)").toContainText('请人工测试');
  await f.page.locator(i_SEL.drawer).getByText("提交状态", { exact: true }).click();
  // 预期 3：无关联提交时明确「未提交」
  await expect(f.page.locator(i_SEL.drawer), "无关联提交时明确「未提交」：f.page.locator(t_SEL.drawer)").toContainText('未提交');
});

/** 场景：已完成条目详情抽屉「提交状态」行展示关联 Git 提交短号（dev 到待测试自动提交与快照归因提交同链路呈现），双击短号复制完整 hash 且不离开当前条目详情；列表卡片不再展示提交号（BUG-20261129-010：只去掉卡片上的提交号，详情抽屉保留）。单号 REQ-20261021-001。 单号 BUG-20260912-003（来源 bug-commit-hash-display-20260912-003.test.mjs）。 单号 BUG-20260910-014（来源 commit-ui-20260910-014.test.mjs）。 单号 REQ-20260911-009（来源 dev-flow-20260911-009.test.mjs）。 单号 BUG-20261129-010。
 * 输入：【数据】已完成条目 + 一条主题带单号的关联提交；【界面】切已完成档看列表卡片，打开
 * 详情展开提交状态，双击提交短号。
 * 预期：列表卡片不出现提交号（关联提交主题含条目单号）；详情列提交短号（前 5 位、
 * data-copy-hash 为完整 hash）；双击复制完整 hash 且不离开当前详情。
 * 单号：REQ-20261021-001；BUG-20260912-003；BUG-20260910-014；REQ-20260911-009；BUG-20261129-010。 */
test('SC-REQ-ASSOC-02 关联 Git 提交号展示及复制', async function test_SC_REQ_ASSOC_02_关联_Git_提交号展示及复制(t) {
  // 输入：条目 REQ-20261001-001 状态 done；内存仓库 init main 后提交一次（主题 feat: 需求提交
  // REQ-…，仅该条目 README）
  const a = i_item(1, { status: 'done' });
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    environment.git.i_run(['init', '-b', 'main']);
    environment.git.i_run(['commit', '--only', '-m', `feat: 需求提交 ${a.id}`, '--', `agent-team-board/data/requirements/${a.id}/README.md`]);
  } }));
  // 输入：① 切「已完成」档看列表卡片
  await i_lane(f, 'done');
  const hash = f.environment.git.i_log()[0].hash;
  const card = i_row(f, a.id);
  // 等列表按取回的提交状态重绘完成（名下有提交后「未提交」徽标消失），再判定
  await expect(card.locator('.commit-badge'), "列表按取回的提交状态重绘：card.locator('.commit-badge')").toHaveCount(0);
  // 预期 1（BUG-20261129-010）：列表卡片不再出现提交号
  const cardHashes = await card.locator(i_SEL.commitHashBadge).count();
  assert.equal(cardHashes, 0, `列表卡片不应出现提交号（实得 ${cardHashes} 个）`);
  // 预期 1b：关联提交主题含条目单号（开发到待测试自动 commit 的条目/提交索引口径）
  assert.match(f.environment.git.i_log()[0].subject, new RegExp(a.id), '关联提交主题含条目单号（开发到待测试自动 commit 的条目/提交索引口径）');
  // 输入：② 点开条目，在详情抽屉「提交状态」行看提交短号
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.drawer).getByText("提交状态", { exact: true }).click();
  // 预期 2：详情「提交状态」行列出提交短号——显示前 5 位，data-copy-hash 等于真实提交 hash
  await expect(f.page.locator('#drawer .commit-status-cell-wide'), "详情列出「提交状态」行：f.page.locator('#drawer .commit-status-cell-wide')").toContainText('提交状态');
  await expect(f.page.locator('#drawer .commit-hash'), "详情提交短号显示前 5 位：f.page.locator('#drawer .commit-hash')").toHaveText(hash.slice(0, 5));
  await expect(f.page.locator('#drawer .commit-hash'), "详情短号 data-copy-hash 等于真实提交 hash：f.page.locator('#drawer .commit-hash')").toHaveAttribute('data-copy-hash', hash);
  // 输入：③ 双击详情里的短号复制完整 hash
  await f.page.locator('#drawer .commit-hash').dblclick();
  // 预期 3：双击后剪贴板为完整 hash
  await expect.poll(() => i_clipboard(f), { message: "双击后剪贴板为完整 hash：() => t_clipboard(f)" }).toBe(hash);
  // 预期 4：双击复制不离开当前条目的详情
  await expect(f.page.locator(i_SEL.drawerTitle), "双击复制不离开当前条目详情：f.page.locator(t_SEL.drawerTitle)").toHaveText(a.title);
  await expect(f.page.locator(i_SEL.drawerItemId).first(), "双击复制不离开当前条目详情：f.page.locator(t_SEL.drawerItemId)").toHaveText(a.id);
});

/** 场景：提交状态查询失败就地显示重试徽标，重试后恢复真实「未提交」状态。
 * 输入：【数据】已完成条目无 Git 仓库；【接口】提交状态查询首回 503 故障；【界面】切已完成档，
 * 点行内重试徽标。
 * 预期：失败时显示重试徽标；重试后恢复真实「未提交」状态、重试入口消失。
 * 单号：REQ-20261021-001；BUG-20260910-014（来源 commit-ui-20260910-014.test.mjs）。 */
test('SC-REQ-ASSOC-03 提交查询失败可就地重试', async function test_SC_REQ_ASSOC_03_提交查询失败可就地重试(t) {
  // 输入：条目 REQ-20261001-001 状态 done，无 Git 仓库（真实结果为无提交）；① 提交状态查询
  // 首次注入 503「提交查询故障」
  const a = i_item(1, { status: 'done' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], faults: [{ method: 'GET', path: '/api/commit/item-status', status: 503, body: { error: '提交查询故障' }, once: true }] }));
  await i_lane(f, 'done');
  // 预期 1：失败时显示重试徽标
  await expect(i_row(f, a.id).locator(i_SEL.commitRetryBadge), "失败时显示重试徽标：t_row(f, a.id).locator(t_SEL.commitRetryBadge)").toBeVisible();
  // 输入：② 点行内重试徽标
  await i_row(f, a.id).locator(i_SEL.commitRetryBadge).click();
  // 预期 2：重试后恢复真实「未提交」状态，重试入口消失
  await expect(i_row(f, a.id), "重试后恢复真实「未提交」状态，重试入口消失：t_row(f, a.id)").toContainText('未提交');
  await expect(i_row(f, a.id).locator(i_SEL.commitRetryBadge), "重试后恢复真实「未提交」状态，重试入口消失：t_row(f, a.id).locator(t_SEL.commitRetryBadge)").toHaveCount(0);
});

/** 场景：存量下属 Bug 计入需求列表行计数与详情子列表，点击 Bug 行可导航到该 Bug。
 * 输入：【数据】需求目录下直构存量下属 Bug（bugs/ 子目录 README + 状态文件）；【界面】看需求
 * 列表行计数，打开详情子列表并点击 Bug 行。
 * 预期：列表行显示 Bug 计数 1；详情子列表含 Bug 标题；点击后抽屉切换为该 Bug 内容。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ASSOC-04 存量下属 Bug 关联与导航', async function test_SC_REQ_ASSOC_04_存量下属_Bug_关联与导航(t) {
  // 输入：需求 REQ-20261001-001；历史嵌套 Bug BUG-20261001-002「历史下属缺陷」parent 指向该需求
  const a = i_item(1), b = i_item(2, { id: 'BUG-20261001-002', type: 'bug', parent: a.id, title: '历史下属缺陷' });
  // 输入：直接构造需求目录下 bugs/BUG-…/README.md 与 runtime/status 状态文件（模拟存量数据，不经创建流程）
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    const directory = `${i_itemDirectory(a)}/bugs/${b.id}`;
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/README.md`, `# ${b.id}\n\n## 现象\n\n历史缺陷正文`);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${b.id}.json`, JSON.stringify(b));
  } }));
  // 输入：① 看需求列表行的 Bug 计数
  // 预期 1：列表行显示 Bug 数量 1
  await expect(i_row(f, a.id), "列表行显示 Bug 数量 1：t_row(f, a.id)").toContainText('1');
  // 输入：② 打开需求详情抽屉看下属 Bug 列表
  await i_openItem(f, a.id);
  // 预期 2：详情子列表含 Bug 标题
  await expect(f.page.locator(i_SEL.drawerBugList), "详情子列表含 Bug 标题：f.page.locator(t_SEL.drawerBugList)").toContainText(b.title);
  // 输入：③ 点击 Bug 行跳转
  await f.page.locator(i_drawerGoto(b.id)).click();
  // 预期 3：点击后抽屉切换为该 Bug 内容
  await expect(f.page.locator(i_SEL.drawerTitle), "点击后抽屉切换为该 Bug 内容：f.page.locator(t_SEL.drawerTitle)").toHaveText(b.title);
});

/** 场景：Markdown 文档渲染清理脚本与事件属性，安全正文正常展示。
 * 输入：【数据】条目 README 含 <script> 标签与 <p onclick=…> 段落；【界面】打开详情切说明页签。
 * 预期：安全正文正常展示；脚本与事件属性被清理（DOM 无 script/[onclick]）；脚本未产生执行
 * 副作用。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ASSOC-05 Markdown 文档移除脚本和事件属性', async function test_SC_REQ_ASSOC_05_Markdown_文档移除脚本和事件属性(t) {
  // 输入：条目 REQ-20261001-001，其 README.md 含 <script> 标签与 <p onclick=…> 段落
  const a = i_item(1, { docs: { 'README.md': '# 安全文档\n\n<script>document.body.dataset.unsafe="1"</script>\n\n<p onclick="document.body.dataset.unsafe=1">安全正文</p>' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 打开条目详情抽屉；② 切到 README.md 文档页签
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 1：安全正文正常展示
  await expect(f.page.locator(i_SEL.docView), "安全正文正常展示：f.page.locator(t_SEL.docView)").toContainText('安全正文');
  // 预期 2：脚本与事件属性被清理（DOM 中无 script/[onclick]）
  await expect(f.page.locator('#docView script, #docView [onclick]'), "脚本与事件属性被清理（DOM 中无 script/[onclick]）：f.page.locator('#docView script, #docView [onclick]')").toHaveCount(0);
  // 预期 3：脚本未执行副作用（body 未被打上 data-unsafe 标记）
  assert.equal(await f.page.locator('body').getAttribute('data-unsafe'), null, '脚本未执行副作用（body 未被打上 data-unsafe 标记）');
});

/** 场景：文档缺失截图显示「无法加载」占位，合法截图点击进入灯箱并可 Escape 关闭。
 * 输入：【数据】条目 README 引用合法与缺失两张截图（合法 SVG 已播种）；【界面】打开详情切
 * 说明页签，点合法截图后按 Escape。
 * 预期：缺失截图显示「无法加载」占位；合法截图点击进入灯箱放大；Escape 关闭灯箱。
 * 单号：REQ-20261021-001；REQ-20260909-009（来源 item-shot-ui.test.mjs）。 */
test('SC-REQ-ASSOC-06 文档截图灯箱与失效占位', async function test_SC_REQ_ASSOC_06_文档截图灯箱与失效占位(t) {
  // 输入：条目 REQ-20261001-001，README.md 引用两张截图：attachments/good.svg 与
  // attachments/missing.svg（文件不存在）
  const a = i_item(1, { docs: { 'README.md': '# 截图\n\n![合法](attachments/good.svg)\n\n![缺失](attachments/missing.svg)' } });
  // 输入：种子已构造合法 SVG attachments/good.svg
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_itemDirectory(a)}/attachments`, { recursive: true });
    fs.writeFileSync(`${i_itemDirectory(a)}/attachments/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>');
  } }));
  // 输入：① 打开详情抽屉切到 README.md 页签
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 1：缺失截图显示「无法加载」占位
  await expect(f.page.locator(i_SEL.docView), "缺失截图显示「无法加载」占位：f.page.locator(t_SEL.docView)").toContainText('missing.svg 无法加载');
  // 输入：② 点击合法截图
  await f.page.locator(i_SEL.docImage).click();
  // 预期 2：合法截图点击进入灯箱放大
  await expect(f.page.locator(i_SEL.lightbox), "合法截图点击进入灯箱放大：f.page.locator(t_SEL.lightbox)").toBeVisible();
  // 输入：③ 按 Escape 关闭灯箱
  await f.page.keyboard.press('Escape');
  // 预期 3：Escape 关闭灯箱
  await expect(f.page.locator(i_SEL.lightbox), "Escape 关闭灯箱：f.page.locator(t_SEL.lightbox)").toBeHidden();
});

