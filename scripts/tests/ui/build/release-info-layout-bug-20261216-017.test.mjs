// BUG-20261216-017 版本计划基本信息页签布局优化：真实页面与生产前后端的黑盒用例，经 lite 链
// 装配（spawn atb serve + 共享浏览器）。覆盖：删除与页签名重复的「基本信息」区块标题（EXPECT-01）、
// 三个字段改条目详情页 meta-grid 同款网格布局（EXPECT-02）、创建时间带「（本地时间）」标注
// （EXPECT-03）、已发布版本的版本稳定性固定显示稳定（EXPECT-04）。
// 修订（BUG-20261218-014）：SC-04 的已发布稳定性文案口径随人工答复改为「版本稳定」，不再带
// 「可以准备发布」的发布前措辞（修订依据与红灯见 BUG-20261218-014 的 test-cases.md）。
// 实现前红灯：基本信息区仍有重复 h4 标题、字段容器无网格布局、创建时间为裸值无时区标注、
// 已发布版本稳定性显示「—」兜底（断言均用 node:assert，红灯形态为 ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';

// 真实形状的版本记录时间（取自引发本 Bug 的 BLD-20261211-001 · 2.0.1 版本记录，ISO UTC）。
const SEED_CREATED_AT = '2026-12-11T04:49:05.030Z';

// 按浏览器本地时区换算的「YYYY-MM-DD HH:mm」期望值（标准库 Date 语义，即 EXPECT-03 的时间值口径）。
function f_expectedLocalMinute(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 等详情区与基本信息字段渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现，
// 立即读取型断言前必须先等就绪，否则与 loading 态竞争。
async function f_waitInfoReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('#buildView [data-step="info"]').click();
  await f.page.locator('#buildView .rel-detail').getByText('创建时间').waitFor();
}

/** 场景：基本信息页签正文不再重复与页签名相同的「基本信息」区块标题（EXPECT-01）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划；【操作】打开发布模块，进入基本信息页签，数同文案标题。
 * 预期：详情区内与「基本信息」逐字相同的 heading 元素数量为 0（页签导航按钮不是 heading，不受影响；
 * 「变更记录」区块标题保留）。当前实现有 <h4>基本信息</h4>，数量为 1，红灯。
 * 单号：BUG-20261216-017
 */
test('SC-01 基本信息页签不再重复区块标题', async function testInfoPaneHasNoDuplicateHeading(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }] });
  await f_waitInfoReady(f);
  // 预期：与页签名重复的「基本信息」区块标题不再渲染（heading 语义定位，与页签按钮、其他区块标题区分）
  const dupHeadings = f.page.locator('#buildView .rel-detail').getByRole('heading', { name: '基本信息', exact: true });
  assert.equal(await dupHeadings.count(), 0, '基本信息页签正文不应再有与页签名重复的「基本信息」区块标题');
  // 护栏：字段与变更记录区块仍在（只删标题，不删内容）
  const text = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(text.includes('创建时间'), '删除标题后创建时间字段应保留');
  assert.ok(text.includes('版本计划状态'), '删除标题后版本计划状态字段应保留');
  assert.ok(text.includes('版本稳定性'), '删除标题后版本稳定性字段应保留');
  assert.ok(text.includes('变更记录'), '变更记录区块应保留');
});

/** 场景：三个字段按条目详情页 meta-grid 同款网格布局展示（EXPECT-02）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划；【操作】进入基本信息页签，读字段容器计算样式与标签/值盒模型。
 * 预期：创建时间的标签元素所在格的父容器为 grid 布局且解析出 3 列（meta-grid 形态），标签盒在值盒上方
 * （标签在上、值在下）。当前实现容器无任何样式（display: block、字段同行堆叠），红灯。
 * 单号：BUG-20261216-017
 */
test('SC-02 字段改用条目详情页同款网格布局', async function testInfoFieldsUseMetaGridLayout(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }] });
  await f_waitInfoReady(f);
  // 输入：从「创建时间」标签出发找字段格与字段区容器，读计算样式与盒模型（不锚定具体类名，锚定布局形态）
  const layout = await f.page.locator('#buildView .rel-detail').evaluate((detail) => {
    const label = Array.from(detail.querySelectorAll('*'))
      .find((el) => el.children.length === 0 && el.textContent.trim() === '创建时间');
    if (!label) return { found: false };
    const cell = label.parentElement; // 字段格：标签 + 值
    const container = cell ? cell.parentElement : null; // 字段区容器
    if (!cell || !container) return { found: true, display: null, cols: 0, labelAboveValue: false };
    const cs = globalThis.getComputedStyle(container); // 页面上下文执行（经 globalThis 引用浏览器全局）
    const cols = cs.display === 'grid'
      ? cs.gridTemplateColumns.split(' ').filter((part) => part && part !== 'none').length
      : 0;
    const value = Array.from(cell.children).find((el) => el !== label) || null;
    return {
      found: true,
      display: cs.display,
      cols,
      labelAboveValue: value ? label.getBoundingClientRect().top < value.getBoundingClientRect().top : false,
    };
  });
  // 预期 1：字段区容器为 grid 布局且三列（条目详情页 meta-grid 形态）
  assert.equal(layout.found, true, '应能定位到「创建时间」字段标签');
  assert.equal(layout.display, 'grid', `字段区容器应为 grid 布局（条目详情页 meta-grid 形态），实得：${layout.display}`);
  assert.equal(layout.cols, 3, `网格应为三列（与条目详情页 meta-grid 一致），实得：${layout.cols} 列`);
  // 预期 2：标签在上、值在下（当前实现标签与值同行堆叠，红灯）
  assert.equal(layout.labelAboveValue, true, '字段格应标签在上、值在下（meta-grid 形态）');
});

/** 场景：创建时间按本地时区显示并带「（本地时间）」标注（EXPECT-03）。
 * 输入：【数据】一条 createdAt 为 2026-12-11T04:49:05.030Z（真实版本记录时间）的版本计划；
 * 【操作】进入基本信息页签，读创建时间的展示文本。
 * 预期：页面包含「<本地时区换算值>（本地时间）」——时间值按浏览器本地时区换算（YYYY-MM-DD HH:mm），
 * 且紧跟明确的本地时间标注。当前实现只显示裸时间值、无标注，红灯。
 * 单号：BUG-20261216-017
 */
test('SC-03 创建时间带本地时间标注', async function testCreatedAtMarkedLocalTime(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本', createdAt: SEED_CREATED_AT }] });
  await f_waitInfoReady(f);
  // 预期：本地时区换算值 + 「（本地时间）」标注同时出现（期望值由测试用标准库换算，不导入业务函数）
  const expected = `${f_expectedLocalMinute(SEED_CREATED_AT)}（本地时间）`;
  const text = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(text.includes(expected), `创建时间应显示「${expected}」（本地时区值 + 明确标注），实得片段：${text.slice(0, 300)}`);
});

/** 场景：已发布版本的版本稳定性固定显示稳定，不再显示「—」兜底（BUG-20261216-017 EXPECT-04；
 * 展示文案口径随 BUG-20261218-014 修订：已发布版本显示「版本稳定」，不再带「可以准备发布」
 * 这类隐含下一步动作的发布前措辞）。
 * 输入：【数据】一条已发布（release.confirmedAt 落账）且无 stability 字段的版本计划，复现存量已发布版本形态；
 * 【操作】打开发布模块，核对状态徽标基线后读版本稳定性的展示文本。
 * 预期：状态徽标为「已发布」时，版本稳定性给出稳定结论「版本稳定」，不含「可以准备发布」，不显示「—」。
 * 当前实现显示「版本稳定，可以准备发布」，红灯。
 * 单号：BUG-20261218-014（修订 BUG-20261216-017 SC-04 的预期文案）
 */
test('SC-04 已发布版本稳定性固定显示稳定', async function testReleasedVersionStabilityPinnedStable(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本', release: { confirmedAt: '2026-12-14T23:39:46.284Z' } }],
  });
  await f_waitInfoReady(f);
  // 基线：版本处于已发布形态（状态徽标），确认红灯点确实落在稳定性展示上
  const text = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(text.includes('已发布'), `基线：版本应为已发布形态，实得片段：${text.slice(0, 300)}`);
  // 预期 1（BUG-20261216-017）：已发布版本的版本稳定性给出稳定结论，不出现「—」兜底
  assert.ok(text.includes('版本稳定'), `已发布版本的版本稳定性应显示稳定结论，实得片段：${text.slice(0, 300)}`);
  // 预期 2（BUG-20261218-014）：文案不再含「可以准备发布」这类发布前的下一步措辞
  assert.ok(!text.includes('可以准备发布'), `已发布版本的稳定性文案不应再含「可以准备发布」，实得片段：${text.slice(0, 300)}`);
});
