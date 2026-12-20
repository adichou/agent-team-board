// BUG-20261220-017 设置页「上架目标」说明仍写「版本计划变为六步」：黑盒回归用例（分析阶段红灯登记，
// 修复前应失败、修复后转绿）。核心行为：设置页上架目标分区的说明文案与 2.0.2 发布模块一致——
// 折叠区「各目标的具体影响」三段说明（SC-01）与三个单选项描述（SC-02）不再引用已删除的五步 / 六步
// 流程、内测页签、上架区域、「ASC 上架状态」检测项；保存成功提示不再声称「版本计划页签与发布检查
// 按新目标即时生效」且保存落盘行为不变（SC-03）；英文界面词条同步更新、不残留旧表述与中文原文（SC-04）。
// 入口：ui 分区——经 i_openSettings 装配 lite 链驱动生产前后端（真实页面 + /api/build-publish/config）。
// 等待用 locator.waitFor 纯等待原语等可观察完成信号；结果一律 node assert——红灯即有效断言红灯
//（ERR_ASSERTION）。断言匹配稳定关键词（旧机制字样与目标名），不绑定整句新文案，措辞微调不打断用例。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_CONFIG_FILE, i_INITIAL_CONFIG, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 已删除机制的旧表述关键词（2.0.2 的 REQ-20261215-004 已删除五步 / 六步流程、内测页签、上架区域
// 与「ASC 上架状态」检测项）：修复后这些字样不得再出现在上架目标分区的说明里。
const f_STALE_ZH = ['六步', '五步', '内测', '上架区域', 'ASC 上架状态'];
const f_STALE_EN = ['six steps', 'five-step', 'store-setup', 'ASC release status', 'TestFlight'];

// 可观察完成信号：上架目标面板离开「正在读取上架目标…」加载骨架（读取终态已落定）。
function f_waitReleasePanelSettled(f) {
  return f.page.locator('.release-target > p[role="status"]').waitFor({ state: 'detached', timeout: 20_000 });
}

// 可观察完成信号：面板底部工具条状态文案包含指定片段（保存反馈已重绘）。
function f_waitStatusText(f, fragment) {
  return f.page.locator('.release-target .dep-toolbar [role="status"]', { hasText: fragment }).waitFor({ state: 'visible', timeout: 20_000 });
}

const f_foldText = async (f) => f.page.locator('.release-target .settings-fold').textContent();
const f_optsText = async (f) => f.page.locator('.release-target .rt-opts').textContent();

/** 场景：EXPECT-01 打开设置页上架目标面板并展开「各目标的具体影响」，三段说明须与 2.0.2 发布模块一致。
 * 输入：【文件】默认配置（当前项目不涉及）；【界面】展开折叠区读取三段说明。
 * 预期：三段说明保留「App Store：」「NPM：」「不涉及：」目标名开头结构；不含「六步」「五步」「内测」
 * 「上架区域」「ASC 上架状态」等已删除机制表述。单号：BUG-20261220-017。 */
test('SC-01 各目标影响说明不再引用已删除机制', async function test_SC01_各目标影响说明不再引用已删除机制(t) {
  // 输入：默认配置；打开设置页上架目标面板并等读取落定
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 输入：展开「各目标的具体影响」折叠区（用户实际阅读路径）
  await f.page.locator('.release-target .settings-fold summary').click();
  const foldText = await f_foldText(f);
  // 预期 1：三段说明保留目标名开头结构、三段齐全
  for (const name of ['App Store：', 'NPM：', '不涉及：']) {
    assert.ok(foldText.includes(name), `SC-01 结构：折叠区应保留「${name}」开头的说明段，实际折叠区文案：${foldText}`);
  }
  // 预期 2：不含已删除机制表述（当前文案写「版本计划变为六步（…插入「内测」）…上架区域…ASC 上架状态」，红灯）
  for (const stale of f_STALE_ZH) {
    assert.ok(!foldText.includes(stale), `SC-01 旧表述：折叠区说明不得再出现已删除机制的「${stale}」字样，实际折叠区文案：${foldText}`);
  }
});

/** 场景：EXPECT-02 三个单选项描述非空且不再引用已删除机制。
 * 输入：【文件】默认配置；【界面】读取上架目标面板的单选项描述。
 * 预期：三个选项（App Store / NPM / 不涉及）与描述仍在且描述非空；描述不含「五步」「内测」字样。
 * 单号：BUG-20261220-017。 */
test('SC-02 单选项描述非空且不含五步内测表述', async function test_SC02_单选项描述非空且不含五步内测表述(t) {
  // 输入：默认配置；打开设置页上架目标面板并等读取落定
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  const optsText = await f_optsText(f);
  // 预期 1：三个选项仍在
  for (const name of ['App Store', 'NPM', '不涉及']) {
    assert.ok(optsText.includes(name), `SC-02 结构：选项区应保留「${name}」选项，实际选项区文案：${optsText}`);
  }
  // 预期 2：描述非空——三个单选各带非空描述文本
  const descs = await f.page.locator('.rt-opt .rt-opt-body span.muted').allTextContents();
  assert.equal(descs.length, 3, `SC-02 结构：应有三个选项描述，实际 ${descs.length} 个：${JSON.stringify(descs)}`);
  for (const desc of descs) {
    assert.ok(desc.trim().length > 0, `SC-02 结构：选项描述不得为空，实际描述清单：${JSON.stringify(descs)}`);
  }
  // 预期 3：描述不含已删除机制表述（当前「保持五步版本计划（默认）」「启用内测与上架检查流程」，红灯）
  for (const stale of ['五步', '内测']) {
    assert.ok(!optsText.includes(stale), `SC-02 旧表述：选项描述不得再出现已删除机制的「${stale}」字样，实际选项区文案：${optsText}`);
  }
});

/** 场景：EXPECT-03 选择 App Store 保存成功后，提示仍确认已保存、不再声称版本计划页签与发布检查按目标变化，配置真实落盘。
 * 输入：【文件】默认配置（当前项目不涉及）；【界面】选择 App Store 点保存，读状态区提示与配置文件。
 * 预期：状态区含「已保存」且不含「版本计划页签」「发布检查」；配置文件当前项目键真实更新为 app-store
 *（文案修订不改保存行为）。单号：BUG-20261220-017。 */
test('SC-03 保存成功提示不再声称页签与检查按目标变化', async function test_SC03_保存成功提示不再声称页签与检查按目标变化(t) {
  // 输入：默认配置；打开设置页上架目标面板并等读取落定
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 输入：选择 App Store 并保存（保存交互本身不在本单改动范围，行为应保持）
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  const statusText = await f.page.locator('.release-target .dep-toolbar [role="status"]').textContent();
  // 预期 1：仍以「已保存」确认成功
  assert.ok(statusText.includes('已保存'), `SC-03 成功确认：保存成功后状态区应显示已保存，实际状态文案：${statusText}`);
  // 预期 2：不再声称「版本计划页签」与「发布检查」按目标变化（当前文案「已保存。版本计划页签与发布检查按新目标即时生效。」，红灯）
  assert.ok(!statusText.includes('版本计划页签'), `SC-03 旧表述：保存提示不得再声称版本计划页签按目标变化，实际状态文案：${statusText}`);
  assert.ok(!statusText.includes('发布检查'), `SC-03 旧表述：保存提示不得再声称发布检查按目标变化，实际状态文案：${statusText}`);
  // 预期 3（独立落盘事实）：保存行为不变——配置文件当前项目键真实更新为 app-store
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.equal(saved.releaseTargets.project, 'app-store', `SC-03 持久化：保存后配置文件当前项目键应为 app-store（文案修订不改保存行为），实际：${JSON.stringify(saved.releaseTargets)}（种子基线：${JSON.stringify(i_INITIAL_CONFIG.releaseTargets)}）`);
});

/** 场景：EXPECT-04 切换英文界面后，上架目标说明同步使用新词条——不残留旧表述、不残留中文原文，选项仍齐全。
 * 输入：【文件】默认配置；【界面】打开上架目标面板后点顶栏语言按钮切到英文，读选项区与折叠区文案。
 * 预期：选项区仍显示 App Store / NPM；折叠区与选项区不含 "six steps" 等旧机制英文表述，也不残留中文原文
 *（词典整段命中替换）。单号：BUG-20261220-017。 */
test('SC-04 英文界面说明同步更新不出现旧机制表述', async function test_SC04_英文界面说明同步更新不出现旧机制表述(t) {
  // 输入：默认配置；打开设置页上架目标面板并等读取落定
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 输入：点顶栏语言按钮切换到英文
  await f.page.locator('#btnLang').click();
  // 可观察完成信号：折叠区摘要译出英文词条「Impact of each target」（静态词典命中即整页重翻已落定）
  await f.page.locator('.release-target .settings-fold summary', { hasText: 'Impact of each target' }).waitFor({ state: 'visible', timeout: 20_000 });
  const foldText = await f_foldText(f);
  const optsText = await f_optsText(f);
  // 预期 1：英文界面仍显示三个选项（词典替换而非整段丢失）
  for (const name of ['App Store', 'NPM']) {
    assert.ok(optsText.includes(name), `SC-04 结构：英文界面应保留「${name}」选项，实际选项区文案：${optsText}`);
  }
  // 预期 2：不再出现旧机制英文表述（当前词条 "…the release plan becomes six steps…" "Keep the five-step release plan (default)" 等，红灯）
  for (const stale of f_STALE_EN) {
    assert.ok(!foldText.includes(stale), `SC-04 旧表述：英文折叠区不得再出现旧机制表述「${stale}」，实际折叠区文案：${foldText}`);
    assert.ok(!optsText.includes(stale), `SC-04 旧表述：英文选项描述不得再出现旧机制表述「${stale}」，实际选项区文案：${optsText}`);
  }
  // 预期 3：词典整段命中——英文界面下折叠区与选项区不得残留中文原文（修订后的中文句子必须有对应新词条）
  assert.ok(!/[\u4e00-\u9fff]/.test(foldText), `SC-04 翻译覆盖：英文界面折叠区说明应整段译出（不得残留中文原文），实际折叠区文案：${foldText}`);
  assert.ok(!/[\u4e00-\u9fff]/.test(optsText), `SC-04 翻译覆盖：英文界面选项描述应整段译出（不得残留中文原文），实际选项区文案：${optsText}`);
});
