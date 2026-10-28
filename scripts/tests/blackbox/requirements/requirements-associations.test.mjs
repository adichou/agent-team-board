// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard, BOARD_ROOT, openReqBoard, itemDirectory } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerTab, drawerGoto } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-ASSOC-01
 * 场景：待测试报告元信息与无提交标记。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：状态 in-progress（待测试档）、认领者 codex-worker、
 *   agentCompletedAt 已设、lastReport 上报覆盖率 85%。
 * 【界面】① 切「待测试」档看列表行；② 点开条目详情抽屉。
 * 预期：列表行与详情展示认领者、覆盖率 85%、待人工测试提示；无关联提交时明确「未提交」。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-01 待测试报告元信息与无提交标记', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex-worker', agentCompletedAt: '2026-10-07T10:00:00Z', lastReport: { at: '2026-10-07T10:00:00Z', coverage: 85 } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await expect(row(f, a.id)).toContainText('codex');
  await openItem(f, a.id);
  await expect(f.page.locator(SEL.drawer)).toContainText('85%');
  await expect(f.page.locator(SEL.drawer)).toContainText('请人工测试');
  await expect(f.page.locator(SEL.drawer)).toContainText('未提交');
});

/**
 * 编号：SC-REQ-ASSOC-02
 * 场景：关联 Git 提交号展示及复制。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：状态 done。
 * 【Git】内存仓库 init main 后提交一次，主题含单号（feat: 需求提交 REQ-…，仅该条目 README）。
 * 【界面】① 切「已完成」档看列表行的提交徽标；② 双击徽标复制完整 hash。
 * 预期：徽标 data-copy-hash 等于真实提交 hash；双击后剪贴板为完整 hash；不误打开详情抽屉。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-02 关联 Git 提交号展示及复制', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openReqBoard(t, boardData({ items: [a], setup(environment) {
    environment.git.run(['init', '-b', 'main']);
    environment.git.run(['commit', '--only', '-m', `feat: 需求提交 ${a.id}`, '--', `agent-team-board/data/requirements/${a.id}/README.md`]);
  } }));
  await lane(f, 'done');
  const hash = f.environment.git.log()[0].hash;
  await expect(row(f, a.id).locator(SEL.commitHashBadge)).toHaveAttribute('data-copy-hash', hash);
  await row(f, a.id).locator(SEL.commitHashBadge).dblclick();
  await expect.poll(() => clipboard(f)).toBe(hash);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-ASSOC-03
 * 场景：提交查询失败可就地重试。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：状态 done；无 Git 仓库（真实结果为无提交）。
 * 【界面】① 切「已完成」档——提交状态查询首次注入 503（提交查询故障）；② 点行内重试徽标。
 * 预期：失败时显示重试徽标；重试后恢复真实「未提交」状态，重试入口消失。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-03 提交查询失败可就地重试', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openReqBoard(t, boardData({ items: [a], faults: [{ method: 'GET', path: '/api/commit/item-status', status: 503, body: { error: '提交查询故障' }, once: true }] }));
  await lane(f, 'done');
  await expect(row(f, a.id).locator(SEL.commitRetryBadge)).toBeVisible();
  await row(f, a.id).locator(SEL.commitRetryBadge).click();
  await expect(row(f, a.id)).toContainText('未提交');
  await expect(row(f, a.id).locator(SEL.commitRetryBadge)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-ASSOC-04
 * 场景：存量下属 Bug 关联与导航。
 * 输入：
 * 【文件】需求 REQ-20261001-001；历史嵌套 Bug BUG-20261001-002「历史下属缺陷」——直接构造
 *   需求目录下 bugs/BUG-…/README.md 与 runtime/status 状态文件，parent 指向该需求
 *   （模拟存量数据，不经创建流程）。
 * 【界面】① 看需求列表行的 Bug 计数；② 打开需求详情抽屉看下属 Bug 列表；③ 点击 Bug 行跳转。
 * 预期：列表行显示 Bug 数量 1；详情子列表含 Bug 标题；点击后抽屉切换为该 Bug 内容。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-04 存量下属 Bug 关联与导航', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { id: 'BUG-20261001-002', type: 'bug', parent: a.id, title: '历史下属缺陷' });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    const directory = `${itemDirectory(a)}/bugs/${b.id}`;
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/README.md`, `# ${b.id}\n\n## 现象\n\n历史缺陷正文`);
    fs.writeFileSync(`${BOARD_ROOT}/runtime/status/${b.id}.json`, JSON.stringify(b));
  } }));
  await expect(row(f, a.id)).toContainText('1');
  await openItem(f, a.id);
  await expect(f.page.locator(SEL.drawerBugList)).toContainText(b.title);
  await f.page.locator(drawerGoto(b.id)).click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(b.title);
});

/**
 * 编号：SC-REQ-ASSOC-05
 * 场景：Markdown 文档移除脚本和事件属性。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，其 README.md 含 <script> 标签与 <p onclick=…> 段落。
 * 【界面】① 打开条目详情抽屉；② 切到 README.md 文档页签。
 * 预期：安全正文正常展示；脚本与事件属性被清理（DOM 中无 script/[onclick]，
 *   body 未被执行副作用标记）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-05 Markdown 文档移除脚本和事件属性', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 安全文档\n\n<script>document.body.dataset.unsafe="1"</script>\n\n<p onclick="document.body.dataset.unsafe=1">安全正文</p>' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.docView)).toContainText('安全正文');
  await expect(f.page.locator('#docView script, #docView [onclick]')).toHaveCount(0);
  assert.equal(await f.page.locator('body').getAttribute('data-unsafe'), null);
});

/**
 * 编号：SC-REQ-ASSOC-06
 * 场景：文档截图灯箱与失效占位。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，README.md 引用两张截图：attachments/good.svg（种子已
 *   构造的合法 SVG）与 attachments/missing.svg（文件不存在）。
 * 【界面】① 打开详情抽屉切到 README.md 页签；② 点击合法截图；③ 按 Escape 关闭灯箱。
 * 预期：缺失截图显示「无法加载」占位；合法截图点击进入灯箱放大、Escape 关闭。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ASSOC-06 文档截图灯箱与失效占位', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 截图\n\n![合法](attachments/good.svg)\n\n![缺失](attachments/missing.svg)' } });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${itemDirectory(a)}/attachments`, { recursive: true });
    fs.writeFileSync(`${itemDirectory(a)}/attachments/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>');
  } }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.docView)).toContainText('missing.svg 无法加载');
  await f.page.locator(SEL.docImage).click();
  await expect(f.page.locator(SEL.lightbox)).toBeVisible();
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(SEL.lightbox)).toBeHidden();
});

