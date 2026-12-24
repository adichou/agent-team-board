// REQ-20261215-004 发布模块界面形态（页面契约）：真实页面与生产前后端的黑盒用例，经 lite 链
// 装配（spawn atb serve + 共享浏览器）。覆盖：版本页签显示「版本计划编号 · 版本号」（SPEC-01）、
// 版本计划内四个页签与基本信息字段（SPEC-04 / SPEC-07）、稳定性红绿文案（SPEC-09）、
// 变更记录引用展示与「变更记录尚未生成」提示（SPEC-05 / SPEC-06）、点「发布」不再弹
// 「自动检查 → 二次确认」（SPEC-20）、发布启动在途防重复发起（SC-BUILD-PUBLISH-03 防重契约
// 携带：旧「检查在途防重与关闭保护」的弹窗形态随 SPEC-20 删除，启动在途只创建一次请求的
// 防重保障保留，与 dev 并行修订 BUG-20261216-003 的合回冲突一并解决）。
// 实现前红灯：版本页签仍显示名称、页签仍是旧的 选择条目/合并/文档/发布 五步、发布弹窗照旧出现。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 读整个构建视图文本（页签与面板文案都在其中）。
async function f_viewText(f) {
  return f.page.locator('#buildView').innerText();
}

// 等视图文本包含指定片段（点击页签后的异步渲染落定窗口）。
async function f_expectViewText(f, fragment, message) {
  await expect.poll(async () => (await f_viewText(f)).includes(fragment), { message }).toBe(true);
}

// 等详情区渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现，
// 立即读取型断言（count / evaluateAll）前必须先等就绪，否则与 loading 态竞争。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

/** 场景：版本页签直接显示「版本计划编号 · 版本号」（SPEC-01）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划（旧名称字段仍有值）；【操作】打开发布模块读版本页签文本。
 * 预期：页签文本含「版本计划编号 · 版本号」（BLD-20261008-001 · 2.0.2），不再只显示版本名称。
 * 单号：REQ-20261215-004
 */
test('SC-01 版本页签显示编号与版本号', async function testVersionTabShowsIdAndVersion(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '旧名称' }] });
  const label = await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).innerText();
  assert.ok(label.includes('· 2.0.2'), `版本页签应显示「版本计划编号 · 版本号」，实得：${label}`);
});

/** 场景：版本计划内为四个页签，基本信息含三个字段（SPEC-04 / SPEC-07）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划；【操作】打开发布模块，读页签清单并点开「基本信息」。
 * 预期：页签恰为 基本信息 / 清单对比 / 发布 / 需求和 Bug（data-step 依次 info / diff / release / items）。
 * 预期 2：基本信息区显示 创建时间 / 版本计划状态 / 版本稳定性。
 * 单号：REQ-20261215-004
 */
test('SC-02 四个页签与基本信息字段', async function testInfoTabLayoutAndFields(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }] });
  await f_waitDetailReady(f);
  // 预期 1：四个页签（红灯点：旧结构没有 info 页签）
  assert.equal(await f.page.locator('[data-step="info"]').count(), 1, '应有「基本信息」页签（data-step=info）');
  assert.deepEqual(await f.page.locator('[data-step]').evaluateAll((list) => list.map((el) => el.dataset.step)),
    ['info', 'diff', 'release', 'items'], '页签应为 基本信息/清单对比/发布/需求和 Bug 四个');
  // 预期 2：基本信息字段
  await f.page.locator('[data-step="info"]').click();
  await f_expectViewText(f, '创建时间', '基本信息应显示创建时间');
  const text = await f_viewText(f);
  assert.ok(text.includes('版本计划状态'), `基本信息应显示版本计划状态，实得：${text.slice(0, 600)}`);
  assert.ok(text.includes('版本稳定性'), `基本信息应显示版本稳定性，实得：${text.slice(0, 600)}`);
});

/** 场景：版本未稳定时显示「版本未稳定，不建议发布」（SPEC-09）。
 * 输入：【数据】看板有一条已接受条目，版本号 2.0.2；【操作】打开基本信息页签读文案。
 * 预期：页面出现「版本未稳定，不建议发布」。
 * 单号：REQ-20261215-004
 */
test('SC-03 未稳定显示不建议发布', async function testStabilityShowsUnstable(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }],
    ...i_boardData({ items: [i_item(1, { status: 'accepted' })] }),
  });
  await f_waitDetailReady(f);
  assert.equal(await f.page.locator('[data-step="info"]').count(), 1, '应有「基本信息」页签');
  await f.page.locator('[data-step="info"]').click();
  await f_expectViewText(f, '版本未稳定，不建议发布', '有进行中条目时应显示未稳定文案');
  // 预期：点击后的基本信息视图实际带上未稳定文案（结果断言，实读视图全文）
  const text = await f_viewText(f);
  assert.ok(text.includes('版本未稳定，不建议发布'), `未稳定版本的基本信息应显示「版本未稳定，不建议发布」，实得：${text.slice(0, 600)}`);
});

/** 场景：版本稳定时显示「版本稳定，可以准备发布」（SPEC-09）。
 * 输入：【数据】看板只有待接受条目（不计入未稳定），版本号 2.0.2；【操作】打开基本信息页签读文案。
 * 预期：页面出现「版本稳定，可以准备发布」。
 * 单号：REQ-20261215-004
 */
test('SC-04 稳定显示可以准备发布', async function testStabilityShowsStable(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }],
    ...i_boardData({ items: [i_item(1, { status: 'submitted' })] }),
  });
  await f_waitDetailReady(f);
  assert.equal(await f.page.locator('[data-step="info"]').count(), 1, '应有「基本信息」页签');
  await f.page.locator('[data-step="info"]').click();
  await f_expectViewText(f, '版本稳定，可以准备发布', '无进行中条目时应显示稳定文案');
  // 预期：点击后的基本信息视图实际带上稳定文案（结果断言，实读视图全文）
  const text = await f_viewText(f);
  assert.ok(text.includes('版本稳定，可以准备发布'), `稳定版本的基本信息应显示「版本稳定，可以准备发布」，实得：${text.slice(0, 600)}`);
});

/** 场景：变更记录按版本号引用展示，缺失时提示尚未生成（SPEC-05 / SPEC-06）。
 * 输入：【数据】项目根 CHANGELOG.md 含 2.0.2 段；版本计划 2.0.2 与 9.9.9 各一条；
 * 【操作】分别打开两条版本的基本信息页签。
 * 预期：2.0.2 页签显示 CHANGELOG 该段内容（引用展示）。
 * 预期 2：9.9.9 页签显示「变更记录尚未生成」且不显示任何变更内容。
 * 单号：REQ-20261215-004
 */
test('SC-05 变更记录引用展示与未生成提示', async function testChangelogQuotedAndMissingHint(t) {
  const f = await i_openBuild(t, {
    versions: [
      { ...i_VERSION, version: '2.0.2', name: '示例版本' },
      { ...i_VERSION, id: 'BLD-20261008-002', version: '9.9.9', name: '未来版本' },
    ],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 2.0.2 示例版本\n\n- 本版修复了示例问题\n\n## 2.0.1 旧版本\n\n- 旧内容\n');
    },
  });
  await f_waitDetailReady(f);
  // 预期 1：2.0.2 引用展示对应段
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  assert.equal(await f.page.locator('[data-step="info"]').count(), 1, '应有「基本信息」页签');
  await f.page.locator('[data-step="info"]').click();
  await f_expectViewText(f, '本版修复了示例问题', '变更记录应引用 CHANGELOG 的 2.0.2 段');
  // 预期 2：9.9.9 无对应段时提示尚未生成
  await f.page.locator('[data-ver-id="BLD-20261008-002"]').click();
  await f_expectViewText(f, '变更记录尚未生成', '找不到版本号时应提示尚未生成');
  const text2 = await f_viewText(f);
  assert.ok(!text2.includes('本版修复了示例问题'), '未生成时不得显示其他版本的变更内容');
});

/** 场景：发布启动在途防重复发起——点「发布」后 from-build 响应在途时发布按钮禁用、请求只
 * 创建一次；失败回收后按钮恢复、不误启动（旧「检查在途防重与关闭保护」的弹窗形态随 SPEC-20
 * 删除，其防重契约随新流程携带，合回冲突修订 BUG-20261216-003 的有效行为在新位置钉住）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划；from-build 响应被闸门挂起、放行后回 500；
 * 【操作】进入发布页签点「发布」，在途窗口核对按钮形态与请求账目，放行后核对失败展示与账目不变。
 * 预期：在途时发布按钮禁用并显示「启动中…」，from-build 请求恰好创建 1 次（防重复发起）。
 * 预期 2：放行（500）后错误条展示失败原因，按钮恢复可点、文案回「发布」，from-build 仍 1 次
 * 且未发起任何 start（失败即停，不误启动）。
 * 单号：REQ-20261215-004（携带 BUG-20261216-003 防重契约）
 */
test('SC-06 发布启动在途防重复发起', async function testPublishStartBusyGuard(t) {
  // 输入：from-build 的响应被闸门挂起（放行后回 500，失败即停，避免真实启动十三步）
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }],
    faults: [{ method: 'POST', path: '/api/build-publish/from-build', phase: 'response', wait: gate, once: true, status: 500, error: '闸门注入的发布启动失败' }],
  });
  t.after(release);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f_waitDetailReady(f);
  await f.page.locator('[data-step="release"]').click();
  const start = f.page.locator(`[data-rel-start="${i_VERSION.id}"]`);
  // 基线：发布按钮可点且文案为「发布」
  await expect(start, '基线：发布按钮应可点且文案为「发布」').toBeEnabled();
  await expect(start, '基线：发布按钮应可点且文案为「发布」').toHaveText('发布');
  // 输入：点击发布（启动在途）
  await start.click();
  // 预期 1：在途按钮禁用显示启动中、请求只创建一次（先等过渡态呈现，再断言账目）
  await expect(start, '启动在途发布按钮应禁用（防重复发起）').toBeDisabled();
  await expect(start, '启动在途发布按钮应显示「启动中…」').toHaveText('启动中…');
  await expect.poll(() => f.requests('POST', '/api/build-publish/from-build').length, { message: '启动在途 from-build 请求应只创建一次' }).toBe(1);
  // 输入：放行响应（500）
  release();
  // 预期 2：失败原因展示、按钮恢复、请求账目不变且未误启动
  await expect(f.page.locator('.rel-form-err'), '启动失败应展示失败原因').toContainText('闸门注入的发布启动失败');
  await expect(start, '失败回收后发布按钮应恢复可点').toBeEnabled();
  await expect(start, '失败回收后发布按钮文案应回到「发布」').toHaveText('发布');
  assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 1, '失败回收后 from-build 请求账目应仍只有一次');
  assert.equal(f.requests('POST', /\/start$/).length, 0, '启动失败后不得发起任何 start 请求');
});

