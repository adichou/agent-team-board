// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard, BOARD_ROOT } from '../utils.mjs';
import { row, lane, openItem, itemDirectory } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-ASSOC-01
 * 场景：待测试报告元信息与无提交标记。
 * 输入：带认领者和上报覆盖率的条目。
 * 预期：待测试档及详情展示上报信息、覆盖率、认领者，无关联提交时明确未提交。
 * 单号：REQ-20261021-001
 * 方法：app.itemPresentation、app.js renderDrawer/commitBadgeHtml。
 */
test('SC-REQ-ASSOC-01 待测试报告元信息与无提交标记', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex-worker', agentCompletedAt: '2026-10-07T10:00:00Z', lastReport: { at: '2026-10-07T10:00:00Z', coverage: 85 } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await expect(row(f, a.id)).toContainText('codex');
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer')).toContainText('85%');
  await expect(f.page.locator('#drawer')).toContainText('请人工测试');
  await expect(f.page.locator('#drawer')).toContainText('未提交');
});

/**
 * 编号：SC-REQ-ASSOC-02
 * 场景：关联 Git 提交号展示及复制。
 * 输入：已完成条目的 README 在内存 Git 中有带单号提交。
 * 预期：展示短 hash，双击复制完整 hash，不误打开详情。
 * 单号：REQ-20261021-001
 * 方法：git.refreshCommitStatus、gitFlow.itemCommitStatusIndex、app.js bindCommitWidgets。
 */
test('SC-REQ-ASSOC-02 关联 Git 提交号展示及复制', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openBoard(t, boardData({ items: [a], setup(environment) {
    environment.git.run(['init', '-b', 'main']);
    environment.git.run(['commit', '--only', '-m', `feat: 需求提交 ${a.id}`, '--', `agent-team-board/data/requirements/${a.id}/README.md`]);
  } }));
  await lane(f, 'done');
  const hash = f.environment.git.log()[0].hash;
  await expect(row(f, a.id).locator('[data-copy-hash]')).toHaveAttribute('data-copy-hash', hash);
  await row(f, a.id).locator('[data-copy-hash]').dblclick();
  await expect.poll(() => clipboard(f)).toBe(hash);
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-ASSOC-03
 * 场景：提交查询失败可就地重试。
 * 输入：提交状态 GET 首次 503，已完成条目。
 * 预期：显示失败徽标，重试恢复真实无提交状态。
 * 单号：REQ-20261021-001
 * 方法：git.refreshCommitStatus、app.js commitBadgeHtml/bindCommitWidgets。
 */
test('SC-REQ-ASSOC-03 提交查询失败可就地重试', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openBoard(t, boardData({ items: [a], faults: [{ method: 'GET', path: '/api/commit/item-status', status: 503, body: { error: '提交查询故障' }, once: true }] }));
  await lane(f, 'done');
  await expect(row(f, a.id).locator('[data-commit-retry]')).toBeVisible();
  await row(f, a.id).locator('[data-commit-retry]').click();
  await expect(row(f, a.id)).toContainText('未提交');
  await expect(row(f, a.id).locator('[data-commit-retry]')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-ASSOC-04
 * 场景：存量下属 Bug 关联与导航。
 * 输入：需求目录包含历史嵌套 Bug，Bug 的 parent 指向该需求。
 * 预期：父条目显示 Bug 数量与子列表，点击可查看对应 Bug。
 * 单号：REQ-20261021-001
 * 方法：core.buildBoard/itemDetail、app.js renderDrawer。
 */
test('SC-REQ-ASSOC-04 存量下属 Bug 关联与导航', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { id: 'BUG-20261001-002', type: 'bug', parent: a.id, title: '历史下属缺陷' });
  const f = await openBoard(t, boardData({ items: [a], seed(fs) {
    const directory = `${itemDirectory(a)}/bugs/${b.id}`;
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/README.md`, `# ${b.id}\n\n## 现象\n\n历史缺陷正文`);
    fs.writeFileSync(`${BOARD_ROOT}/runtime/status/${b.id}.json`, JSON.stringify(b));
  } }));
  await expect(row(f, a.id)).toContainText('1');
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer .bug-list')).toContainText(b.title);
  await f.page.locator(`#drawer [data-goto="${b.id}"]`).click();
  await expect(f.page.locator('#drawer h2')).toHaveText(b.title);
});

/**
 * 编号：SC-REQ-ASSOC-05
 * 场景：Markdown 文档移除脚本和事件属性。
 * 输入：说明文档包含 script 和 onclick 标签。
 * 预期：正常段落展示，脚本及事件属性不进入文档 DOM。
 * 单号：REQ-20261021-001
 * 方法：app.js renderMd/sanitizeHtml。
 */
test('SC-REQ-ASSOC-05 Markdown 文档移除脚本和事件属性', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 安全文档\n\n<script>document.body.dataset.unsafe="1"</script>\n\n<p onclick="document.body.dataset.unsafe=1">安全正文</p>' } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#docView')).toContainText('安全正文');
  await expect(f.page.locator('#docView script, #docView [onclick]')).toHaveCount(0);
  assert.equal(await f.page.locator('body').getAttribute('data-unsafe'), null);
});

/**
 * 编号：SC-REQ-ASSOC-06
 * 场景：文档截图灯箱与失效占位。
 * 输入：说明包含一个合法 SVG 和一个缺失截图。
 * 预期：合法截图点击可放大并关闭，缺失截图显示错误占位。
 * 单号：REQ-20261021-001
 * 方法：doc-view.linkupDocImages、oncall lightbox。
 */
test('SC-REQ-ASSOC-06 文档截图灯箱与失效占位', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 截图\n\n![合法](attachments/good.svg)\n\n![缺失](attachments/missing.svg)' } });
  const f = await openBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${itemDirectory(a)}/attachments`, { recursive: true });
    fs.writeFileSync(`${itemDirectory(a)}/attachments/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>');
  } }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#docView')).toContainText('missing.svg 无法加载');
  await f.page.locator('#docView img').click();
  await expect(f.page.locator('#oncallLightbox')).toBeVisible();
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#oncallLightbox')).toBeHidden();
});

