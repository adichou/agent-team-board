// REQ-20261208-006 请求体上限可在测试环境调小的黑盒用例（分析阶段红灯：上限旋钮未实现）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）。服务端请求体上限现在写死
// 12 MiB（scripts/server.mjs BODY_MAX_BYTES）；本文件在装配服务前把旋钮环境变量
// ATB_BODY_LIMIT_BYTES 设为 1000 字节——实现后服务端按旋钮拒收超限请求，未实现时旋钮被
// 忽略、小体积请求照常创建（红灯断言落点）。
// 断言口径与既有 body-limit 用例一致：页面显示「请求体过大」、草稿保留、不创建条目；
// 未超限的提交照常成功并持久化。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_readItems } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// 上限旋钮：服务端原生环境变量（装配服务前写入，仅本文件进程生效；收尾恢复原值）。
const f_originalLimit = process.env.ATB_BODY_LIMIT_BYTES;
after(() => {
  if (f_originalLimit === undefined) delete process.env.ATB_BODY_LIMIT_BYTES; else process.env.ATB_BODY_LIMIT_BYTES = f_originalLimit;
});
process.env.ATB_BODY_LIMIT_BYTES = '1000';

const f_svgFile = (name, size) => {
  const head = '<svg xmlns="http://www.w3.org/2000/svg"><!--';
  const tail = '--></svg>';
  return { name, mimeType: 'image/svg+xml', buffer: Buffer.from(head + 'x'.repeat(size - head.length - tail.length) + tail) };
};

/**
 * 场景：上限旋钮调到 1000 字节后，超过旋钮但远小于默认 12 MiB 的请求被拒（SPEC-03）；
 * 同一页面未超旋钮的提交照常创建（旋钮只收紧上限、不破坏正常流程）。
 * 输入：【环境】ATB_BODY_LIMIT_BYTES=1000（模块加载期写入）；【页面】空看板，先提交一张
 *       约 2 KiB 的 SVG 截图（内嵌 JSON 后超过旋钮），再提交一条只带短标题的普通需求。
 * 预期：超旋钮提交显示「请求体过大」并保留草稿、不创建条目；未超旋钮提交成功且条目持久化。
 * 单号：REQ-20261208-006（SPEC-03；现状红灯：旋钮被忽略，约 2 KiB 请求照常创建成功）。
 */
test('上限旋钮调小后超限请求被拒且未超限提交照常', async function testBodyLimitKnobRejectsSmallOverLimit(t) {
  // 输入：空看板（装配服务时进程环境已带上限旋钮 1000 字节）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  assert.equal(i_readItems(f).length, 1, '基线：看板只有种子条目');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('小上限超限需求');
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(f_svgFile('small.svg', 2 * 1024));
  await expect(f.page.locator(i_SEL.shotCount), '截图应挂到草稿').toHaveText('1 / 9');

  // 输入：提交超过旋钮的请求（约 2 KiB 截图内嵌后 >1000 字节，远小于默认 12 MiB）
  await f.page.locator(i_SEL.newSubmitButton).click();
  const outcome = { rejected: false, accepted: false };
  await expect.poll(async () => {
    const toast = await f.page.locator(i_SEL.toast).innerText().catch(() => '');
    if (toast.includes('请求体过大')) outcome.rejected = true;
    if (await f.page.locator(i_SEL.newModal).isHidden()) outcome.accepted = true;
    return outcome.rejected || outcome.accepted;
  }, { timeout: 30_000, message: '提交应有明确结果（超限提示或创建成功）' }).toBe(true);

  // 预期 1：超过旋钮的请求被拒——页面显示「请求体过大」、草稿保留、不创建条目
  // （标题草稿读当前值用 toHaveValue：fill 只写输入框 property，getAttribute('value') 读 HTML
  //   value 属性恒为 null——REQ-20261208-006 第 3 次分析按开发交回证据修订观察方式，预期值不变）
  assert.equal(outcome.rejected, true, '超过旋钮上限的请求应显示「请求体过大」（旋钮未实现时被忽略、创建成功）');
  await expect(f.page.locator(i_SEL.newTitleInput), '超限应保留标题草稿').toHaveValue('小上限超限需求');
  assert.equal(await f.page.locator(i_SEL.shotCount).innerText(), '1 / 9', '超限应保留截图草稿');
  assert.equal(i_readItems(f).length, 1, '超限不能创建条目');

  // 预期 2：未超旋钮的提交照常成功——移除截图后只带短标题创建
  await f.page.getByRole('button', { name: '移除 small.svg', exact: true }).click();
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), '未超限提交应创建成功').toBeHidden({ timeout: 30_000 });
  const items = i_readItems(f);
  assert.equal(items.length, 2, '未超旋钮的提交应恰好创建一条需求');
  assert.equal(items[1].title, '小上限超限需求', '创建的需求应带提交的标题');
});
