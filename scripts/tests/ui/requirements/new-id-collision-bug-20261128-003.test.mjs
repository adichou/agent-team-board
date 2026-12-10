// BUG-20261128-003 看板新建表单不复用已有条目单号的浏览器黑盒用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。计数器文件丢失后从页面新建 Bug，新条目应顺延单号，已有条目的文档原样保留。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';
import { i_BOARD_ROOT, i_openReqBoard, i_readItems, i_readState, i_itemDirectory } from '../../lib/lite-board.mjs';

// 私有：当日本地日期戳，格式对齐单号的日期段（测试侧独立推导，不导入生产内部实现）。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：runtime/status 下全部状态文件名（不含 .json），即当前被登记成条目的单号。
function f_statusIds() {
  return liteFs.readdirSync(`${i_BOARD_ROOT}/runtime/status`).map((name) => name.replace(/\.json$/, '')).sort();
}

/**
 * 场景：计数器文件丢失后，从看板新建表单创建 Bug，新条目顺延单号且已有条目原样保留。
 * 输入：【界面】先建 Bug「甲」；【文件】在甲的 design.md 末尾追加保留标记并删除 runtime/config.json；【界面】刷新后再建 Bug「乙」。
 * 预期：乙拿到 BUG-<今天>-002；甲的 design.md、README 与状态文件逐字不变；刷新后列表里甲乙都在。
 * 单号：BUG-20261128-003。
 */
test('SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖', async function testBoardNewSkipsExistingId(t) {
  const f = await i_openReqBoard(t);
  const stamp = f_today();
  // 输入：从页面新建 Bug「甲」
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  await f.page.locator(i_SEL.newTitleInput).fill('甲：第一个条目');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "面板关闭表示甲已创建：f.page.locator(i_SEL.newModal)").toBeHidden();
  const firstId = `BUG-${stamp}-001`;
  // 基线：甲落盘为 001
  assert.equal(i_readState(f, firstId).title, '甲：第一个条目', `基线：甲应是 ${firstId}`);
  const firstDir = i_itemDirectory({ id: firstId, type: 'bug' });
  const mark = '【保留标记】已有条目自己写的内容。\n';
  liteFs.appendFileSync(`${firstDir}/design.md`, mark);
  const before = Object.fromEntries(['README.md', 'design.md'].map((name) => [name, liteFs.readFileSync(`${firstDir}/${name}`, 'utf8')]));
  const statusBefore = liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/status/${firstId}.json`, 'utf8');
  assert.ok(before['design.md'].endsWith(mark), '基线：保留标记已写入甲的 design.md');
  // 输入：删除计数器文件，刷新页面后再建 Bug「乙」
  liteFs.rmSync(`${i_BOARD_ROOT}/runtime/config.json`);
  await f.page.reload();
  await expect(f.page.locator(i_SEL.newButton), "刷新后看板可用：f.page.locator(i_SEL.newButton)").toBeVisible();
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  await f.page.locator(i_SEL.newTitleInput).fill('乙：第二个条目');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "面板关闭表示乙已创建：f.page.locator(i_SEL.newModal)").toBeHidden();
  // 预期 1：乙拿到 002，页面列表可见乙
  const secondId = `BUG-${stamp}-002`;
  assert.ok(f_statusIds().includes(secondId), `乙应落盘为 ${secondId}（实际的状态文件：${f_statusIds().join(', ') || '无'}）`);
  assert.equal(i_readState(f, secondId).title, '乙：第二个条目', `乙应落盘为 ${secondId}`);
  await expect(f.page.locator(i_SEL.reqList), `列表应显示 ${secondId}：f.page.locator(i_SEL.reqList)`).toContainText(secondId);
  // 预期 2：甲的两份文档与状态文件逐字不变
  for (const name of ['README.md', 'design.md']) {
    assert.equal(liteFs.readFileSync(`${firstDir}/${name}`, 'utf8'), before[name], `甲的 ${name} 应逐字保留`);
  }
  assert.equal(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/status/${firstId}.json`, 'utf8'), statusBefore, '甲的状态文件不应被替换');
  // 预期 3：状态文件恰好两条，刷新后列表里甲乙都在
  assert.deepEqual(i_readItems(f).map((it) => it.id).sort(), [firstId, secondId], '应恰有甲、乙两条');
  await f.page.reload();
  await expect(f.page.locator(i_SEL.reqList), "刷新后列表显示甲：f.page.locator(i_SEL.reqList)").toContainText('甲：第一个条目');
  await expect(f.page.locator(i_SEL.reqList), "刷新后列表显示乙：f.page.locator(i_SEL.reqList)").toContainText('乙：第二个条目');
  assert.equal(f.requests('POST', '/api/new').length, 2, '两次主动新建各发一次 POST，刷新重读不能重复创建');
});

/**
 * 场景：SC-05 与下一号同名的目录被人预先放好（里面只有一份手工文件、没有状态文件）时，从看板新建表单创建 Bug。
 * 输入：【文件】在 data/bugs/BUG-<今天>-001 下预放「手工留下的文件.txt」；【界面】新建 Bug「丁：跳过预放目录」。
 * 预期：丁拿到 BUG-<今天>-002；预放目录里仍只有那份手工文件且内容逐字不变；列表与状态文件里只有丁一条。
 * 单号：BUG-20261128-003。
 */
test('SC-05 看板新建时跳过预放的同号目录且预放内容不变', async function testBoardNewSkipsPreplacedDirectory(t) {
  const f = await i_openReqBoard(t);
  const stamp = f_today();
  // 输入：预放与下一号同名的目录和一份手工文件
  const preId = `BUG-${stamp}-001`;
  const preDir = i_itemDirectory({ id: preId, type: 'bug' });
  const preName = '手工留下的文件.txt';
  const preContent = '【预放内容】这份文件不属于任何条目，不能被新建条目改动。\n';
  liteFs.mkdirSync(preDir, { recursive: true });
  liteFs.writeFileSync(`${preDir}/${preName}`, preContent);
  assert.deepEqual(liteFs.readdirSync(preDir), [preName], '基线：预放目录里应只有手工文件');
  assert.deepEqual(f_statusIds(), [], '基线：预放目录不应被登记成条目');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  await f.page.locator(i_SEL.newTitleInput).fill('丁：跳过预放目录');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "面板关闭表示丁已创建：f.page.locator(i_SEL.newModal)").toBeHidden();
  // 预期 1：丁拿到 002（跳过预放的 001），页面列表可见
  const createdId = `BUG-${stamp}-002`;
  assert.ok(f_statusIds().includes(createdId), `丁应落盘为 ${createdId}（实际的状态文件：${f_statusIds().join(', ') || '无'}）`);
  assert.equal(i_readState(f, createdId).title, '丁：跳过预放目录', `丁应落盘为 ${createdId}`);
  await expect(f.page.locator(i_SEL.reqList), `列表应显示 ${createdId}：f.page.locator(i_SEL.reqList)`).toContainText(createdId);
  // 预期 2：预放目录里仍只有那份手工文件，内容逐字不变
  assert.deepEqual(liteFs.readdirSync(preDir), [preName], '预放目录里不应多出条目文档');
  assert.equal(liteFs.readFileSync(`${preDir}/${preName}`, 'utf8'), preContent, '预放的手工文件内容应逐字保留');
  // 预期 3：被登记成条目的只有丁；再刷新仍是丁，没有重复创建
  assert.deepEqual(f_statusIds(), [createdId], '应只有丁一条条目');
  await f.page.reload();
  await expect(f.page.locator(i_SEL.reqList), "刷新后列表显示丁：f.page.locator(i_SEL.reqList)").toContainText('丁：跳过预放目录');
  assert.equal(f.requests('POST', '/api/new').length, 1, '刷新重读不能重复创建');
});
