// 条目创建留痕提交页面黑盒：页面创建真实触发生产创建留痕链，git 账本断言创建提交的
// subject 与 pathspec——只含新条目目录（需求 / Bug 同口径），预置的范围外脏改动不入提交
// 且原样保留（REQ-20260927-001 C1/C2/C3 的页面等价面；列表行提交徽标为用户可见面）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openBoard, i_boardData, i_item, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_SEL, i_row } from '../../lib/req-selectors.mjs';

/** 场景：页面创建需求 / Bug 的留痕提交范围——范围外预置脏改动（他条目文档改动 + 板外文件）
 * 不入创建提交且原样留在工作区；创建提交 subject 带条目编号、pathspec 仅新条目目录，列表行
 * 出现提交徽标。
 * 输入：【数据】预置一个既有条目（其文档将被改脏）与板外脏文件 docs/notes.md；【界面】经创建
 * 表单依次创建一个需求与一个 Bug。
 * 预期：需求与 Bug 各恰产生一次创建提交，subject 带「doc: 创建条目 <单号>」、pathspec 仅该新
 * 条目目录，范围外脏改动原样留在工作区。
 * 单号：REQ-20260927-001（来源 req-20260927-001.test.mjs）。 */
test('SC-REQ-TRACE-01 创建留痕提交范围与徽标', async function test_SC_REQ_TRACE_01_创建留痕提交范围与徽标(t) {
  // 输入：一个既有条目（其文档将被改脏）+ 板外脏文件预置；通过初始文件变更列出全部预置脏文件
  const existing = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [existing], seed(fs) {
    fs.writeFileSync(`${i_itemDirectory(existing)}/README.md`, `# ${existing.id} 被改脏的既有条目\n`);
    fs.mkdirSync('/mock/project/docs', { recursive: true });
    fs.writeFileSync('/mock/project/docs/notes.md', '板外零散笔记\n');
  }, gitChanges: [
    ` M agent-team-board/data/requirements/${existing.id}/README.md`,
    '?? docs/notes.md',
  ] }));
  const before = f.environment.git.i_log().length;
  // 输入：页面创建一个新需求
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('留痕验证需求');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.toast), "SC-REQ-TRACE-01 创建留痕提交范围与徽标：f.page.locator(t_SEL.toast)").toContainText('已创建');
  const reqId = (await f.page.locator(i_SEL.toast).innerText()).match(/(REQ-\d{8}-\d{3})/)[1];
  await expect(i_row(f, reqId), "SC-REQ-TRACE-01 创建留痕提交范围与徽标：t_row(f, reqId)").toBeVisible();
  // 预期 1：恰一次新提交，subject 为「doc: 创建条目 <单号> 标题」形态且带单号
  const log = f.environment.git.i_log();
  assert.equal(log.length, before + 1, `创建应恰产生一次提交（前 ${before}，现 ${log.length}）`);
  const creation = log.at(-1);
  assert.match(creation.subject, new RegExp(`^doc: 创建条目 ${reqId}`), `创建提交主题应带单号：${creation.subject}`);
  // 预期 2：pathspec 仅新条目目录——范围外脏改动（他条目 README 与板外 docs/notes.md）不入提交
  for (const p of creation.paths) {
    assert.ok(p.startsWith(`agent-team-board/data/requirements/${reqId}`), `创建提交不应包含条目目录外路径：${p}`);
  }
  assert.ok(creation.paths.length >= 1, '创建提交应包含条目目录 pathspec');
  // 输入：切换类型创建 Bug（等 BUG 行出现后再取账本，创建 toast 可能复用旧文案）
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  await f.page.locator(i_SEL.newTitleInput).fill('留痕验证缺陷');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator('#reqList .req-row[data-id^="BUG-"]').first(), "pathspec 仅新条目目录——范围外脏改动（他条目 README 与板外 docs/notes.md）不入提交：f.page.locator('#reqList .req-row[data-id^=\"BUG-\"]').first()").toBeVisible();
  const bugCreation = f.environment.git.i_log().at(-1);
  const bugId = bugCreation.subject.match(/(BUG-\d{8}-\d{3})/)[1];
  await expect(i_row(f, bugId), "pathspec 仅新条目目录——范围外脏改动（他条目 README 与板外 docs/notes.md）不入提交：t_row(f, bugId)").toBeVisible();
  // 预期 3：Bug 创建同口径——新提交 subject 带单号，pathspec 仅 bugs 条目目录
  assert.match(bugCreation.subject, new RegExp(`^doc: 创建条目 ${bugId}`), `Bug 创建提交主题应带单号：${bugCreation.subject}`);
  for (const p of bugCreation.paths) {
    assert.ok(p.startsWith(`agent-team-board/data/bugs/${bugId}`), `Bug 创建提交不应包含条目目录外路径：${p}`);
  }
  // 预期 4：范围外脏改动原样留在工作区（porcelain 仍见，未被卷入创建提交）
  const porcelain = f.environment.git.i_run(['status', '--porcelain']).stdout;
  assert.match(porcelain, new RegExp(`${existing.id}/README\\.md`), '他条目脏改动应保留在工作区');
  assert.match(porcelain, /docs\/notes\.md/, '板外脏文件应保留在工作区');
  assert.ok(f.environment.fs.exists(`${i_BOARD_ROOT}/data/requirements/${reqId}/README.md`), '新条目文档应落盘');
});
