// AI 提示词契约（发布页「文档与翻译」步骤）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。从页面发布模块入口触发 ① AI 总结 / ③ AI 校对 / ④ AI 翻译，
// 断言界面提示词展示框（总结 / 翻译 promptBox textarea）与剪贴板（校对提示词仅复制不出框）
// 中的提示词文本契约：关联范围精简、单号不外带、链接文本保持基准、图片语种一律改写、版本号
// x.y.z 同源、语言切换行随语言集、单语言免切换行、官网提示词版本号（sitePrompt 无界面展示
// 点——REQ-20260929-002 删除官网动作区——降级为 publish-plan 接口契约断言，仍为进程内生产
// 前后端链路，无外呼）。用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openDocuments } from './lite-build-util.mjs';
import { clipboard, PROJECT_ROOT, seedHomepageData } from '../lite-board.mjs';

// 总结 / 翻译两个 promptBox 同类同名（details.bld-docs-prompt-box > textarea.bld-docs-prompt），
// 按复制按钮 data-pf-copy-prompt / data-pf-copy-tprompt 区分归属。
const summaryBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');
const translateBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-tprompt]) textarea.bld-docs-prompt');

// promptBox 默认折叠（details），断言前先展开摘要行。 */
async function expandPromptBox(box) {
  const details = box.locator('xpath=ancestor::details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  await box.waitFor({ state: 'visible' });
}

/** 输入：审查对话框中逐文件通过默认语言五份文档（LICENSE 含内），解锁 AI 翻译 / 校对提交门禁。 */
async function approveDefaultDocs(f) {
  await f.page.locator('[data-pf-review]').click();
  for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md']) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`)).toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
}

/** 场景：AI 总结提示词关联范围精简——REQ 条目仅列编号行（不带标题、不带 commit 短 hash），
 * BUG 条目汇总为「修复了 N 个 bug」，保留按编号自行读取条目说明文件的路径规则。
 * 单号 BUG-20260921-005（来源 bug-20260921-005.test.mjs L1-1 页面链路段）。 */
test('SC-BUILD-DOC-PROMPT-01 总结提示词关联范围精简', async t => {
  // 输入：已合并版本关联两 REQ 一 BUG，进入文档与翻译后点 ① AI 总结
  const f = await openDocuments(t, { version: { items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'REQ-20261001-002' }, { itemId: 'BUG-20261001-001' }] } });
  await f.page.locator('[data-pf-summary]').click();
  // 预期 1：总结提示词展示框出现（默认折叠，展开后可见）
  await expect(summaryBox(f)).toBeAttached();
  await expandPromptBox(summaryBox(f));
  const text = await summaryBox(f).inputValue();
  // 预期 2：REQ 仅编号行；BUG 汇总一句；路径规则在；关联范围节在
  assert.ok(text.includes('- REQ-20261001-001') && text.includes('- REQ-20261001-002'), `应仅列 REQ 编号行（实际：${text.slice(0, 400)}）`);
  assert.ok(text.includes('- 修复了 1 个 bug（BUG 条目不逐条展开）'), 'BUG 条目应汇总为一句');
  assert.ok(text.includes('agent-team-board/data/requirements/<REQ-ID>/'), '应保留按编号自行读取的路径规则');
  assert.ok(text.includes('关联范围'), '应保留关联范围节');
  // 预期 3：REQ 编号行为整行独立行（不逐条内嵌条目标题与 commit 短 hash——页面链路 items
  // 只有 itemId，标题 / hash 不入词）
  assert.ok(text.includes('- REQ-20261001-001\n') && text.includes('- REQ-20261001-002\n'), 'REQ 编号应为整行独立行（无标题内嵌）');
});

/** 场景：提示词版本号同源——VERSION 带 x.y.z version 字段时总结 / 翻译 / 校对三提示词均取
 * x.y.z，不出现计划编号派生号；无 version 字段的存量计划回退派生号。 单号 BUG-20260928-007（来源 bug-20260928-007.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退', async t => {
  // 输入：VERSION 带 version 1.0.0；点 ① 总结
  const f = await openDocuments(t, { version: { version: '1.0.0' } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(summaryBox(f)).toBeAttached();
  await expandPromptBox(summaryBox(f));
  const sumText = await summaryBox(f).inputValue();
  // 预期 1：总结提示词取 x.y.z，无派生号
  assert.ok(sumText.includes('发布计划号：BLD-20261008-001（版本号 1.0.0）'), '总结提示词应取计划 x.y.z 版本号');
  assert.ok(!sumText.includes('版本号 20261008-001'), '不得回退派生号');
  // 输入：过审后点 ④ 翻译、③ 校对
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const trText = await translateBox(f).inputValue();
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => clipboard(f)).toContain('发布计划号：BLD-20261008-001（版本号 1.0.0）');
  // 预期 2：翻译提示词首行取 x.y.z；校对剪贴板同源；均无派生号
  assert.ok(trText.startsWith(`你是发布文档 AI 翻译任务的派发协调者，负责「BLD-20261008-001」（版本号 1.0.0）的翻译派发`), '翻译提示词首行应取 x.y.z');
  assert.ok(!trText.includes('版本号 20261008-001'), '翻译提示词不得回退派生号');
  const proofText = await clipboard(f);
  assert.ok(!proofText.includes('版本号 20261008-001'), '校对提示词不得回退派生号');
  // 输入：新世界 VERSION 不带 version 字段（存量计划口径）
  const f2 = await openDocuments(t);
  await f2.page.locator('[data-pf-summary]').click();
  await expect(summaryBox(f2)).toBeAttached();
  await expandPromptBox(summaryBox(f2));
  // 预期 3：回退计划编号派生号
  const text2 = await summaryBox(f2).inputValue();
  assert.ok(text2.includes('（版本号 20261008-001）'), '无 version 字段应回退计划编号派生号');
});

/** 场景：AI 翻译提示词不携带条目单号——无 REQ-/BUG- 编号、无「修复了」汇总、无关联范围节、
 * 无条目说明路径规则；基准全文不内嵌，只给基准 → 目标对应清单并引导自行读盘。
 * 单号 BUG-20260923-003（来源 bug-20260923-003.test.mjs 页面链路段）。 */
test('SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号', async t => {
  // 输入：版本关联 REQ/BUG 条目，默认语言过审后点 ④ AI 翻译
  const f = await openDocuments(t, { version: { items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'BUG-20261001-002' }] } });
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const text = await translateBox(f).inputValue();
  // 预期 1：无任何条目单号与关联范围痕迹
  assert.ok(!text.includes('REQ-20261001') && !text.includes('BUG-20261001'), '翻译提示词不得携带条目单号');
  assert.ok(!text.includes('修复了') && !text.includes('关联范围'), '不得携带 BUG 汇总与关联范围节');
  assert.ok(!text.includes('data/requirements/'), '不得携带条目说明路径规则');
  // 预期 2：只给对应清单 + 自行读取 + 回执链，不内嵌基准全文
  assert.ok(text.includes('- README.md → README_en.md'), '应有基准 → 目标对应清单');
  assert.ok(text.includes('自行读取'), '应引导子代理自行读盘');
  assert.ok(text.includes('atb translate file') && text.includes('atb translate done'), '应携带逐文件回执链');
  assert.ok(!text.includes('====='), '基准全文不得内嵌');
  assert.ok(text.includes('不得编造'), '应保留不编造约束');
});

/** 场景：AI 翻译文内链接只改目标不改文本——可见链接文本保持基准原文，不把带语言后缀的
 * 文件名写进链接文本（示例随首个剩余语言）。 单号 BUG-20260923-004（来源 bug-20260923-004.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准', async t => {
  // 输入：默认语言过审后点 ④ AI 翻译（语言集 cn,en，示例语言 en）
  const f = await openDocuments(t);
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const text = await translateBox(f).inputValue();
  // 预期：链接目标 + 链接文本双约束在位，示例为 [AGENTS.md](./AGENTS_en.md)
  assert.ok(text.includes('只改链接目标'), '应保留「只改链接目标」约束');
  assert.ok(text.includes('可见链接文本保持基准原文'), '应保留链接文本保持基准原文约束');
  assert.ok(text.includes('[AGENTS.md](./AGENTS_en.md)'), '应携带首剩余语言的链接示例');
  assert.ok(text.includes('不得把带语言后缀的文件名写进链接文本'), '应保留禁句');
});

/** 场景：图片引用语种对齐进翻译与校对提示词——目标一律改写为 <name>_<目标语言>.png 语种
 * 变体；校对核查默认语言图片语种一致性并显式提示交用户确认。 单号 BUG-20260928-003（来源 bug-20260928-003.test.mjs L1 段）。 */
test('SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对', async t => {
  // 输入：默认语言过审后点 ④ 翻译与 ③ 校对
  const f = await openDocuments(t);
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const trText = await translateBox(f).inputValue();
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => clipboard(f)).toContain('图片语种核查');
  // 预期 1：翻译提示词图片改写约束在位
  assert.ok(trText.includes('一律改写为 image/foo_<目标语言>.png'), '翻译应携带图片语种改写约束');
  assert.ok(trText.includes('不阻塞、不强求'), '图片缺失不应阻塞');
  assert.ok(trText.includes('不得虚构图片文件'), '应保留不虚构约束');
  // 预期 2：校对剪贴板图片语种核查在位（显式提示 + 用户确认 + 只读核查）
  const proofText = await clipboard(f);
  assert.ok(proofText.includes('显式提示'), '校对应显式提示语种不一致');
  assert.ok(proofText.includes('交由用户确认处理'), '应交由用户确认处理');
  assert.ok(proofText.includes('只读核查'), '应保持只读核查口径');
});

/** 场景：图片改写措辞消歧——「一律改写」明确口径（仅文件名加语种后缀、不改扩展名、不换基名，
 * 存在与否不影响引用改写），旧措辞「不存在则保持基准原引用」不再出现。 单号 BUG-20260928-008（来源 bug-20260928-008.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧', async t => {
  // 输入：默认语言过审后点 ④ 翻译
  const f = await openDocuments(t);
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const text = await translateBox(f).inputValue();
  // 预期 1：消歧后的完整口径在位
  assert.ok(text.includes('仅文件名加语种后缀、不改扩展名、不换基名'), '应明确仅文件名加后缀');
  assert.ok(text.includes('是否存在不影响引用改写'), '应明确存在与否不影响改写');
  // 预期 2：歧义旧措辞不再出现
  assert.ok(!text.includes('保持基准原引用') && !text.includes('不存在则保持'), '旧歧义措辞不得残留');
});

/** 场景：多语言（cn,en,ja）语言切换行进三提示词——总结约束生成 / 保留、翻译镜像不改写、
 * 校对核查缺失必报，切换行示例随语言集完整互链。 单号 BUG-20260928-009（来源 bug-20260928-009.test.mjs 三提示词段）。 */
test('SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词', async t => {
  const switchLine = '[中文](./README.md) | [English](./README_en.md) | [日本語](./README_ja.md)';
  // 输入：语言集 cn,en,ja；点 ① 总结
  const f = await openDocuments(t, { version: { langs: ['cn', 'en', 'ja'] } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(summaryBox(f)).toBeAttached();
  await expandPromptBox(summaryBox(f));
  const sumText = await summaryBox(f).inputValue();
  // 预期 1：总结提示词切换行约束与完整示例在位
  assert.ok(sumText.includes('语言切换行：每个文档在首行一级标题下加一行语言切换行'), '总结应携带切换行生成约束');
  assert.ok(sumText.includes(switchLine), `总结应携带完整切换行示例（实际含：${sumText.includes('[中文](./README.md)')}）`);
  assert.ok(sumText.includes('重写 / 总结既有文档时保留该行'), '应保留跨轮保留约束');
  // 输入：默认语言过审后点 ④ 翻译
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(translateBox(f)).toBeAttached();
  await expandPromptBox(translateBox(f));
  const trText = await translateBox(f).inputValue();
  // 预期 2：翻译镜像约束与同一示例在位
  assert.ok(trText.includes('属固定结构') && trText.includes('直接镜像基准行、不改写链接文本'), '翻译应携带镜像不改写约束');
  assert.ok(trText.includes(switchLine), '翻译应携带同一切换行示例');
  // 输入：点 ③ 校对
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => clipboard(f)).toContain('语言切换行核查');
  // 预期 3：校对核查约束与示例在位（缺失 / 不全必报）
  const proofText = await clipboard(f);
  assert.ok(proofText.includes('该行缺失、语言集不全或链接目标不正确的必须'), '校对应缺失必报');
  assert.ok(proofText.includes(switchLine), '校对应携带同一切换行示例');
});

/** 场景：单语言（cn）发布不生成语言切换行——总结不添加并移除旧行、校对免除存在性要求只提示
 * 人工确认移除，旧切换行示例不再出现。 单号 BUG-20260929-002（来源 bug-20260929-002.test.mjs 单语言段）。 */
test('SC-BUILD-DOC-PROMPT-08 单语言免切换行', async t => {
  // 输入：语言集仅 cn；点 ① 总结
  const f = await openDocuments(t, { version: { langs: ['cn'] } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(summaryBox(f)).toBeAttached();
  await expect(summaryBox(f)).toBeAttached();
  await expandPromptBox(summaryBox(f));
  const sumText = await summaryBox(f).inputValue();
  // 预期 1：总结单语言分态约束在位，无切换行示例与其余语言阶段说明
  assert.ok(sumText.includes('单语言发布：不添加语言切换行'), '总结应声明不添加切换行');
  assert.ok(sumText.includes('移除旧语言切换行'), '重写时应移除旧切换行');
  assert.ok(!sumText.includes('[中文](./README.md) |'), '不得出现切换行示例');
  assert.ok(!sumText.includes('其余语言文档待默认语言全部人工审核'), '不得出现其余语言翻译阶段说明');
  // 输入：默认语言过审（校对门禁）后点 ③ 校对
  await approveDefaultDocs(f);
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => clipboard(f)).toContain('单语言发布不要求语言切换行');
  // 预期 2：校对免除存在性要求，旧行只提示人工确认移除
  const proofText = await clipboard(f);
  assert.ok(proofText.includes('提示用户确认移除'), '旧切换行应提示人工确认移除');
  assert.ok(!proofText.includes('该行缺失、语言集不全'), '单语言不得要求切换行存在性');
});

/** 场景：官网资料提示词版本号同源——sitePrompt 无界面展示点（REQ-20260929-002 已删除官网
 * 动作区），经真实页面装载文档步骤自然发起的 publish-plan 请求观测账本断言装配产物
 *（黑盒护栏口径：不直接调用业务 API，读的是页面请求的观测回包）。
 * 单号 BUG-20260928-006（来源 bug-20260928-006.test.mjs L1 段）。 */
test('SC-BUILD-DOC-PROMPT-09 官网提示词版本号同源', async t => {
  // 输入：官网配置就绪（homepageRepoRoot），版本带 x.y.z；进入文档步骤触发页面自然装载
  const f = await openDocuments(t, { seed: seedHomepageData, version: { version: '1.2.3' } });
  // 预期 1：页面自身发起的 publish-plan 装配返回 sitePrompt（配置就绪口径）
  const req = f.environment.http.requests.find(r => r.path.startsWith('/api/build/publish-plan') && r.serverResponse?.json);
  assert.ok(req, '文档步骤装载应发起 publish-plan 请求');
  const site = req.serverResponse.json.sitePrompt;
  assert.ok(typeof site === 'string' && site.length > 0, '配置就绪时 sitePrompt 应非空');
  // 预期 2：版本号取 x.y.z（≥2 处：句内与计划号行），不回退派生号，完整计划号保留
  const count = site.split('版本号 1.2.3').length - 1;
  assert.ok(count >= 2, `版本号 1.2.3 应出现 ≥2 处（实际 ${count} 处）`);
  assert.ok(!site.includes('版本号 20261008-001'), '不得回退计划编号派生号');
  assert.ok(site.includes('BLD-20261008-001'), '完整计划号应保留');
  assert.ok(site.includes('只读取项目仓库已发布版本'), '官网读取范围约束应保留');
});
