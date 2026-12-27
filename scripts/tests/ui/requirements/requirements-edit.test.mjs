// 需求页编辑删除（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：编辑回填/取消、无变化与空标题前端校验、标题描述保存
// 与详情刷新、读取失败重试、缺描述节防伪空表单、保存失败保留草稿、保存中禁止关闭与重复写
// 入、删除取消/确认与 Git 留痕、删除失败保留原条目、非待接受状态无编辑删除入口。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_row, i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';
import { i_openReqBoard, i_readState, i_readItems, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：编辑入口回填种子标题描述且不误开详情，编辑面板为右侧侧拉面板（与「＋ 新建」同形态），取消后面板关闭且零写入。
 * 输入：【数据】一个待接受条目；【界面】点卡片「编辑」打开面板核对形态与同宽，改标题后点
 * 「取消」，再开一次核对回填。
 * 预期：编辑面板停靠右侧且与新建面板同宽；表单回填种子标题/描述、不误开详情抽屉；取消后面板
 * 关闭、状态与 content POST 均无变化。
 * 单号：REQ-20261021-001；REQ-20260908-011（来源 edit-content.test.mjs）；REQ-20260911-001
 * （来源 edit-side-panel-20260911-001.test.mjs）。 */
test('SC-REQ-EDIT-01 编辑初始值与取消', async function test_SC_REQ_EDIT_01_编辑初始值与取消(t) {
  // 输入：一个待接受条目 REQ-20261001-001（默认标题与描述）
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 点卡片「编辑」按钮（回填表单）
  await i_row(f, a.id).getByRole('button', { name: `编辑 ${a.id} 标题与描述`, exact: true }).click();
  // 预期 1：编辑面板为右侧侧拉面板（side-panel 形态，与「＋ 新建」面板同宽停靠右侧）
  await expect(f.page.locator(i_SEL.editModal), "编辑面板为右侧侧拉面板（side-panel 形态，与「＋ 新建」面板同宽停靠右侧）：f.page.locator(t_SEL.editModal)").toHaveClass(/side-panel/);
  const editBox = await f.page.locator(i_SEL.editModal).boundingBox();
  assert.ok(editBox.x > 720, `编辑面板应停靠右侧：x ${editBox.x}`);
  await f.page.locator(i_SEL.editCancelButton).click();
  await f.page.locator(i_SEL.newButton).click();
  const newBox = await f.page.locator(i_SEL.newModal).boundingBox();
  assert.ok(Math.abs(editBox.width - newBox.width) < 2, `编辑面板应与新建面板同宽：${editBox.width} vs ${newBox.width}`);
  await f.page.locator(i_SEL.newCancelButton).click();
  // 输入：② 再点卡片「编辑」按钮回填表单
  await i_row(f, a.id).getByRole('button', { name: `编辑 ${a.id} 标题与描述`, exact: true }).click();
  // 预期 2：表单正确回填种子标题/描述，编辑入口不误开详情抽屉
  await expect(f.page.locator(i_SEL.editTitleInput), "表单正确回填种子标题/描述，编辑入口不误开详情抽屉：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  await expect(f.page.locator(i_SEL.editDescInput), "表单正确回填种子标题/描述，编辑入口不误开详情抽屉：f.page.locator(t_SEL.editDescInput)").toHaveValue(a.description);
  await expect(f.page.locator(i_SEL.drawerTitle), "表单正确回填种子标题/描述，编辑入口不误开详情抽屉：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：② 改标题为「取消的修改」；③ 点「取消」
  await f.page.locator(i_SEL.editTitleInput).fill('取消的修改');
  await f.page.locator(i_SEL.editCancelButton).click();
  // 预期 3：取消后面板关闭、状态与 content POST 均无变化
  await expect(f.page.locator(i_SEL.editModal), "取消后面板关闭、状态与 content POST 均无变化：f.page.locator(t_SEL.editModal)").toBeHidden();
  assert.equal(i_readState(f, a.id).title, a.title, '编辑初始值与取消');
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0, '编辑初始值与取消');
});

/** 场景：无变化与空白标题两种提交均被前端拦截提示，不发出 content 请求。
 * 输入：【界面】打开编辑表单不改值直接保存；再清空标题（仅空白）保存。
 * 预期：分别提示「标题与描述均无变化」与「标题不能为空」（焦点回标题框）；两种提交均不发
 * content POST。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-EDIT-02 编辑无变化与空标题校验', async function test_SC_REQ_EDIT_02_编辑无变化与空标题校验(t) {
  // 输入：一个待接受条目 REQ-20261001-001
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 打开编辑表单（值未动）直接保存
  await i_row(f, a.id).locator(i_SEL.renameButton).click();
  await expect(f.page.locator(i_SEL.editTitleInput), "SC-REQ-EDIT-02 编辑无变化与空标题校验：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  await f.page.locator(i_SEL.editSaveButton).click();
  // 预期 1：提示「标题与描述均无变化」
  await expect(f.page.locator(i_SEL.editMessage), "提示「标题与描述均无变化」：f.page.locator(t_SEL.editMessage)").toHaveText('标题与描述均无变化');
  // 输入：② 清空标题（仅空白）再保存
  await f.page.locator(i_SEL.editTitleInput).fill('   ');
  await f.page.locator(i_SEL.editSaveButton).click();
  // 预期 2：提示「标题不能为空」且焦点回标题框，两种提交均不发 content POST
  await expect(f.page.locator(i_SEL.editMessage), "提示「标题不能为空」且焦点回标题框，两种提交均不发 content POST：f.page.locator(t_SEL.editMessage)").toHaveText('标题不能为空');
  await expect(f.page.locator(i_SEL.editTitleInput), "提示「标题不能为空」且焦点回标题框，两种提交均不发 content POST：f.page.locator(t_SEL.editTitleInput)").toBeFocused();
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0, '编辑无变化与空标题校验');
});

/** 场景：详情内编辑保存后标题去空格落盘，README 描述节整体替换且验收标准节保留，抽屉刷新。
 * 输入：【界面】详情内打开编辑，标题填带空格的新值、描述填两行改动后保存。
 * 预期：标题去空格落盘、详情抽屉保持打开并刷新标题、列表行同步；README 描述节整体替换且验收
 * 标准节保留；条目数量不变。
 * 单号：REQ-20261021-001；REQ-20260908-011（来源 edit-content.test.mjs）；REQ-20260907-011
 * （来源 rename-reject.test.mjs）。 */
test('SC-REQ-EDIT-03 编辑标题描述并刷新详情', async function test_SC_REQ_EDIT_03_编辑标题描述并刷新详情(t) {
  // 输入：一个待接受条目 REQ-20261001-001，详情抽屉已打开；① 从详情打开编辑
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.drawerRenameButton).click();
  await expect(f.page.locator(i_SEL.editTitleInput), "SC-REQ-EDIT-03 编辑标题描述并刷新详情：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  // 输入：② 标题填「  更新后的标题  」、描述填两行改动，保存
  await f.page.locator(i_SEL.editTitleInput).fill('  更新后的标题  ');
  await f.page.locator(i_SEL.editDescInput).fill('第一行改动\n第二行改动');
  await f.page.locator(i_SEL.editSaveButton).click();
  // 预期 1：标题去空格落盘，详情抽屉保持打开并刷新标题，列表行同步
  await expect(f.page.locator(i_SEL.editModal), "标题去空格落盘，详情抽屉保持打开并刷新标题，列表行同步：f.page.locator(t_SEL.editModal)").toBeHidden();
  await expect(f.page.locator(i_SEL.drawerTitle), "标题去空格落盘，详情抽屉保持打开并刷新标题，列表行同步：f.page.locator(t_SEL.drawerTitle)").toHaveText('更新后的标题');
  await expect(i_row(f, a.id), "标题去空格落盘，详情抽屉保持打开并刷新标题，列表行同步：t_row(f, a.id)").toContainText('更新后的标题');
  assert.equal(i_readState(f, a.id).title, '更新后的标题', '编辑标题描述并刷新详情');
  // 预期 2：README 描述节整体替换为两行改动且验收标准节保留，条目数量不变
  const readme = f.environment.fs.readTextFile(`${i_itemDirectory(a)}/README.md`);
  assert.match(readme, /第一行改动\n第二行改动/, '编辑标题描述并刷新详情');
  assert.match(readme, /## 验收标准/, '编辑标题描述并刷新详情');
  assert.equal(i_readItems(f).length, 1, '编辑标题描述并刷新详情');
});

/** 场景：编辑表单读取失败显示错误并隐藏表单，重试后正确回填种子值。
 * 输入：【接口】README GET 注入一次性 503 故障；【界面】点卡片「编辑」（读取失败）后点重试。
 * 预期：失败时错误可见、表单隐藏；重试后正确回填种子标题与描述。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-EDIT-04 编辑读取失败重试', async function test_SC_REQ_EDIT_04_编辑读取失败重试(t) {
  // 输入：一个待接受条目 REQ-20261001-001；① 注入一次性故障（README GET 返回 503「说明暂不可读」）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '说明暂不可读' }, once: true });
  // 输入：② 点卡片「编辑」（读取失败）
  await i_row(f, a.id).locator(i_SEL.renameButton).click();
  // 预期 1：失败时错误可见、表单隐藏
  await expect(f.page.locator(i_SEL.editError), "失败时错误可见、表单隐藏：f.page.locator(t_SEL.editError)").toContainText('说明暂不可读');
  await expect(f.page.locator(i_SEL.editForm), "失败时错误可见、表单隐藏：f.page.locator(t_SEL.editForm)").toBeHidden();
  // 输入：③ 点重试
  await f.page.locator(i_SEL.editRetryButton).click();
  // 预期 2：重试后正确回填种子标题与描述
  await expect(f.page.locator(i_SEL.editTitleInput), "重试后正确回填种子标题与描述：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  await expect(f.page.locator(i_SEL.editDescInput), "重试后正确回填种子标题与描述：f.page.locator(t_SEL.editDescInput)").toHaveValue(a.description);
});

/** 场景：README 缺描述节时拒绝打开伪空编辑表单，原始文档逐字保留。
 * 输入：【数据】README 被手工替换为只有一行标题（无描述节）的条目；【界面】点卡片「编辑」。
 * 预期：明确提示缺少描述节、保存表单不可见；原始 README 逐字保留不被覆盖。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-EDIT-05 README 缺描述节拒绝伪空表单', async function test_SC_REQ_EDIT_05_README_缺描述节拒绝伪空表单(t) {
  // 输入：一个待接受条目 REQ-20261001-001，其 README 被手工替换为只有一行标题「# 缺少描述节」
  //（无描述节，防伪空表单场景）
  const a = i_item(1, { docs: { 'README.md': '# 缺少描述节\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：点卡片「编辑」尝试打开编辑面板
  await i_row(f, a.id).locator(i_SEL.renameButton).click();
  // 预期 1：明确提示缺少描述节，保存表单不可见
  await expect(f.page.locator(i_SEL.editError), "明确提示缺少描述节，保存表单不可见：f.page.locator(t_SEL.editError)").toContainText('缺少');
  await expect(f.page.locator(i_SEL.editForm), "明确提示缺少描述节，保存表单不可见：f.page.locator(t_SEL.editForm)").toBeHidden();
  // 预期 2：原始 README 逐字保留不被覆盖
  assert.equal(f.environment.fs.readTextFile(`${i_itemDirectory(a)}/README.md`), '# 缺少描述节\n', '原始 README 逐字保留不被覆盖');
});

/** 场景：content 保存失败保留编辑草稿且状态文件不变，重试后标题落盘。
 * 输入：【接口】content POST 首次注入 503 故障；【界面】打开编辑改标题保存（失败）后再保存
 * 重试。
 * 预期：失败时错误可见、草稿保留、状态文件不变；重试后面板关闭、标题落盘。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-EDIT-06 保存失败保留编辑草稿', async function test_SC_REQ_EDIT_06_保存失败保留编辑草稿(t) {
  // 输入：一个待接受条目 REQ-20261001-001；① 注入一次性故障（content POST 返回 503「编辑暂不可保存」）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, status: 503, body: { error: '编辑暂不可保存' }, once: true });
  // 输入：② 打开编辑，标题改「保留我的草稿」保存（失败）
  await i_row(f, a.id).locator(i_SEL.renameButton).click();
  await expect(f.page.locator(i_SEL.editTitleInput), "SC-REQ-EDIT-06 保存失败保留编辑草稿：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  await f.page.locator(i_SEL.editTitleInput).fill('保留我的草稿');
  await f.page.locator(i_SEL.editSaveButton).click();
  // 预期 1：失败时错误可见、草稿保留、状态文件不变
  await expect(f.page.locator(i_SEL.editMessage), "失败时错误可见、草稿保留、状态文件不变：f.page.locator(t_SEL.editMessage)").toContainText('编辑暂不可保存');
  await expect(f.page.locator(i_SEL.editTitleInput), "失败时错误可见、草稿保留、状态文件不变：f.page.locator(t_SEL.editTitleInput)").toHaveValue('保留我的草稿');
  assert.equal(i_readState(f, a.id).title, a.title, '保存失败保留编辑草稿');
  // 输入：③ 再次保存重试
  await f.page.locator(i_SEL.editSaveButton).click();
  // 预期 2：重试后面板关闭、标题落盘
  await expect(f.page.locator(i_SEL.editModal), "重试后面板关闭、标题落盘：f.page.locator(t_SEL.editModal)").toBeHidden();
  assert.equal(i_readState(f, a.id).title, '保留我的草稿', '保存失败保留编辑草稿');
});

/** 场景：保存中面板不可用 Escape 关闭、重复提交不产生第二个请求，放行后保存落盘。
 * 输入：【接口】content POST 被闸门挂起；【界面】改标题保存（保存中），按 Escape、强制再提交
 * 表单，放行闸门。
 * 预期：保存按钮禁用；保存中面板不可关闭；重复提交不产生第二个 POST；放行后保存成功落盘。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-EDIT-07 编辑保存中禁止关闭与重复写入', async function test_SC_REQ_EDIT_07_编辑保存中禁止关闭与重复写入(t) {
  // 输入：一个待接受条目 REQ-20261001-001；标题改「保存中的标题」后，content POST 被闸门挂起
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_row(f, a.id).locator(i_SEL.renameButton).click();
  await expect(f.page.locator(i_SEL.editTitleInput), "SC-REQ-EDIT-07 编辑保存中禁止关闭与重复写入：f.page.locator(t_SEL.editTitleInput)").toHaveValue(a.title);
  await f.page.locator(i_SEL.editTitleInput).fill('保存中的标题');
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, wait: gate.promise, once: true });
  try {
    // 输入：① 点保存（进入保存中，按钮禁用）
    await f.page.locator(i_SEL.editSaveButton).click();
    // 预期 1：保存按钮禁用
    await expect(f.page.locator(i_SEL.editSaveButton), "保存按钮禁用：f.page.locator(t_SEL.editSaveButton)").toBeDisabled();
    // 输入：② 按 Escape 尝试关闭
    await f.page.keyboard.press('Escape');
    // 预期 2：保存中面板不可关闭（保持可见）
    await expect(f.page.locator(i_SEL.editModal), "保存中面板不可关闭（保持可见）：f.page.locator(t_SEL.editModal)").toBeVisible();
    // 输入：③ dispatchEvent 强制再提交一次表单
    await f.page.locator(i_SEL.editForm).dispatchEvent('submit');
    // 预期 3：重复提交不产生第二个 POST
    await expect.poll(() => f.requests('POST', `/api/item/${a.id}/content`).length, { message: "重复提交不产生第二个 POST：() => f.requests('POST', `/api/item/${a.id}/content`).length" }).toBe(1);
    // 输入：④ 释放闸门
  } finally { gate.resolve(); }
  // 预期 4：放行后保存成功落盘
  await expect(f.page.locator(i_SEL.editModal), "放行后保存成功落盘：f.page.locator(t_SEL.editModal)").toBeHidden();
  assert.equal(i_readState(f, a.id).title, '保存中的标题', '编辑保存中禁止关闭与重复写入');
});

/** 场景：删除确认框取消零请求保留条目，确认后目录与状态移除并生成含单号的删除留痕。
 * 输入：【界面】详情内点「删除」在确认框先取消，再点「删除」确认。
 * 预期：取消路径条目保留、零 DELETE 请求；确认路径列表行消失、状态与整个条目目录移除、详情
 * 关闭；生成含单号的删除留痕提交。
 * 单号：REQ-20261021-001；REQ-20260908-003（来源 item-delete.test.mjs）；REQ-20260923-004
 * （来源 req-20260923-004.test.mjs）。 */
test('SC-REQ-EDIT-08 删除取消与确认删除', async function test_SC_REQ_EDIT_08_删除取消与确认删除(t) {
  // 输入：一个待接受条目 REQ-20261001-001，详情抽屉已打开
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 输入：① 点详情「删除」→ 确认框点「取消」
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 1：取消路径条目保留、零 DELETE 请求
  assert.equal(i_readItems(f).length, 1, '取消路径条目保留、零 DELETE 请求');
  assert.equal(f.requests('DELETE', `/api/item/${a.id}`).length, 0, '删除取消与确认删除');
  // 输入：② 再点「删除」→ 确认框点「删除」
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  // 预期 2：确认路径列表行消失、状态与整个条目目录移除、详情关闭
  await expect(i_row(f, a.id), "确认路径列表行消失、状态与整个条目目录移除、详情关闭：t_row(f, a.id)").toHaveCount(0);
  await expect.poll(() => i_readItems(f).length, { message: "确认路径列表行消失、状态与整个条目目录移除、详情关闭：() => t_readItems(f).length" }).toBe(0);
  await expect.poll(() => f.environment.fs.exists(i_itemDirectory(a)), { message: "确认路径列表行消失、状态与整个条目目录移除、详情关闭：() => f.environment.fs.exists(t_itemDirectory(a))" }).toBe(false);
  await expect(f.page.locator(i_SEL.drawerTitle), "确认路径列表行消失、状态与整个条目目录移除、详情关闭：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 预期 3：内存 Git 生成含单号的删除留痕提交
  await expect.poll(() => f.environment.git.i_log().some(entry => entry.subject.includes(a.id)), { message: "内存 Git 生成含单号的删除留痕提交：() => f.environment.git.t_log().some(entry => entry.subject.includes(a.id))" }).toBe(true);
});

/** 场景：DELETE 失败 toast 明确且条目目录保留，重试删除成功。
 * 输入：【接口】DELETE 首次注入 503 故障；【界面】点删除确认（失败）后再删除确认重试。
 * 预期：失败 toast 可见、条目目录保留；重试后列表行消失（删除成功）。
 * 单号：REQ-20261021-001；REQ-20260908-003（来源 item-delete.test.mjs）。 */
test('SC-REQ-EDIT-09 删除失败保留原条目', async function test_SC_REQ_EDIT_09_删除失败保留原条目(t) {
  // 输入：一个待接受条目 REQ-20261001-001；① 注入一次性故障（DELETE 返回 503「删除暂不可用」）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'DELETE', path: `/api/item/${a.id}`, status: 503, body: { error: '删除暂不可用' }, once: true });
  // 输入：② 点删除并确认（失败）
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  // 预期 1：失败时 toast 可见、条目目录保留
  await expect(f.page.locator(i_SEL.toast), "失败时 toast 可见、条目目录保留：f.page.locator(t_SEL.toast)").toContainText('删除暂不可用');
  assert.ok(f.environment.fs.exists(i_itemDirectory(a)), '删除失败保留原条目');
  // 输入：③ 再点删除并确认重试
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  // 预期 2：重试后列表行消失（删除成功）
  await expect(i_row(f, a.id), "重试后列表行消失（删除成功）：t_row(f, a.id)").toHaveCount(0);
});

/** 场景：已接受/已计划/开发中/已完成各档的列表行与详情抽屉均无编辑删除入口。
 * 输入：【数据】四个条目分属已接受/已计划/开发中/已完成四档；【界面】逐档切档看列表行并打开
 * 详情看操作区。
 * 预期：各档列表行与详情抽屉均无编辑/删除入口（编辑删除能力不对非待接受状态开放）。
 * 单号：REQ-20261021-001；REQ-20260908-011（来源 edit-content.test.mjs）。 */
test('SC-REQ-EDIT-10 非待接受条目没有编辑删除入口', async function test_SC_REQ_EDIT_10_非待接受条目没有编辑删除入口(t) {
  // 输入：四个条目分属四档：已接受、已计划、开发中、已完成（编辑/删除仅限待接受）
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'planned' }), i_item(3, { status: 'in-progress' }), i_item(4, { status: 'done' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 逐档切档看列表行；② 每档打开条目详情看操作区
  for (const [key, it] of [['accepted', items[0]], ['planned', items[1]], ['developing', items[2]], ['done', items[3]]]) {
    await i_lane(f, key);
    // 预期：列表行与详情抽屉均无编辑/删除入口（编辑删除能力不对非待接受状态开放）
    await expect(i_row(f, it.id).locator('[data-rename-id], [data-delete-id]'), "列表行与详情抽屉均无编辑/删除入口（编辑删除能力不对非待接受状态开放）：t_row(f, it.id).locator('[data-rename-id], [data-delete-id]')").toHaveCount(0);
    await i_openItem(f, it.id);
    await expect(f.page.locator('#drawer [data-rename-id], #drawer [data-delete-id]'), "列表行与详情抽屉均无编辑/删除入口（编辑删除能力不对非待接受状态开放）：f.page.locator('#drawer [data-rename-id], #drawer [data-delete-id]')").toHaveCount(0);
  }
});

