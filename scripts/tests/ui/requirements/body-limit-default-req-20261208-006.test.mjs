// REQ-20261208-006 默认请求体上限（12 MiB）边界证明的黑盒护栏用例（design.md 第 4 节定案的
// 默认值证明方案：上限检查在读取请求体时进行，无法只用头部触发——用「不设环境变量时
// 12 MiB+1 被拒、12 MiB−1 受理」证明默认上限恰为 12 MiB）。
// 既有 body-limit.test.mjs 的三条用例迁移到上限旋钮（ATB_BODY_LIMIT_BYTES=2000 小体积输入）
// 后，默认口径不再由它们守护，本文件进程不设该环境变量（默认 12 MiB）补上这道护栏。
// 环境边界使用 litenvi-node（lite 链）：真实页面提交经 lite 回包账本读取请求体字节长度，
// 信封大小（标题 / 类型等固定字段）由首次提交实测得出，±1 字节边界据此精确构造。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_itemDirectory, i_openReqBoard, i_readItems } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

const f_MiB = 1024 * 1024;
const f_LIMIT = 12 * f_MiB; // 默认上限（不设 ATB_BODY_LIMIT_BYTES 时 12 MiB）
// 全 ASCII 标题与描述：回包账本的 body 是 UTF-8 文本，ASCII 下字符串长度即字节长度，
// ±1 字节边界才能按字符串长度精确构造。
const f_BASELINE_TITLE = 'default-limit-baseline';
const f_BASELINE_DESC = 'base';

/**
 * 场景：不设上限旋钮（默认 12 MiB）时，请求体恰超一字节被拒、恰少一字节受理（SPEC-03 默认口径）。
 * 输入：【环境】不设 ATB_BODY_LIMIT_BYTES（默认 12 MiB）；【页面】先提交一条小体积需求，
 *       从回包账本实测信封字节数（标题 / 类型等固定字段），再分别构造恰为 12 MiB+1 与
 *       12 MiB−1 字节的创建请求（全 ASCII 描述，正文长度 = 上限 ±1 − 信封）。
 * 预期：恰超一字节显示「请求体过大」、草稿保留、不创建条目；恰少一字节创建成功且描述持久化。
 * 单号：REQ-20261208-006（SPEC-03 默认 12 MiB 口径护栏，design.md 第 4 节证明方案）。
 */
test('默认上限 12 MiB 边界：恰超一字节被拒恰少一字节受理', { timeout: 180000 }, async function testDefaultBodyLimitBoundaryRejectsPlusOneAndAcceptsMinusOne(t) {
  // 输入：小体积基线提交（全 ASCII），实测信封字节数
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill(f_BASELINE_TITLE);
  await f.page.locator(i_SEL.newDescInput).fill(f_BASELINE_DESC);
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), '基线提交应创建成功').toBeHidden({ timeout: 60_000 });
  const baselineBody = f.requests('POST', '/api/new').at(-1).body;
  assert.equal(typeof baselineBody, 'string', '回包账本应记录请求体文本');
  const descBytes = Buffer.byteLength(f_BASELINE_DESC, 'utf8');
  const envelope = baselineBody.length - descBytes; // 标题 / 类型 / 结构等固定字段的字节总量
  assert.ok(envelope > 0 && envelope < f_LIMIT, `信封字节数应为正且远小于上限（实测 ${envelope}）`);

  // 输入：恰超一字节的创建请求（描述字节数 = 上限 − 信封 + 1）
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill(f_BASELINE_TITLE);
  const overCount = f_LIMIT - envelope + 1;
  await f.page.locator(i_SEL.newDescInput).evaluate((el, count) => {
    el.value = 'a'.repeat(count);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, overCount);
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：恰超上限一字节被拒——「请求体过大」、草稿保留、不创建条目
  await expect(f.page.locator(i_SEL.toast), '恰超一字节应显示请求体过大').toContainText('请求体过大', { timeout: 60_000 });
  await expect(f.page.locator(i_SEL.newModal), '超限应保留新建面板').toBeVisible();
  assert.equal(await f.page.locator(i_SEL.newDescInput).evaluate((el) => el.value.length), overCount, '超限应保留描述草稿');
  assert.equal(i_readItems(f).length, 1, '超限不能创建条目（基线条目之外无新增）');

  // 输入：恰少一字节的创建请求（描述字节数 = 上限 − 信封 − 1）
  const underCount = f_LIMIT - envelope - 1;
  await f.page.locator(i_SEL.newDescInput).evaluate((el, count) => {
    el.value = 'a'.repeat(count);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, underCount);
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 2：恰少一字节受理——创建成功且描述持久化
  await expect(f.page.locator(i_SEL.newModal), '恰少一字节应创建成功').toBeHidden({ timeout: 60_000 });
  const items = i_readItems(f);
  assert.equal(items.length, 2, '恰少一字节的提交应恰好创建一条需求');
  const readme = f.environment.fs.readTextFile(`${i_itemDirectory(items[1])}/README.md`);
  assert.ok(readme.includes('a'.repeat(200)), '创建的需求应持久化超长描述');
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
});
