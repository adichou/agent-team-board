// AI 提示词契约（发布页「文档与翻译」步骤）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。从页面发布模块入口触发 ① AI 总结 / ③ AI 校对 / ④ AI 翻译，
// 断言界面提示词展示框（总结 / 翻译 promptBox textarea）与剪贴板（校对提示词仅复制不出框）
// 中的提示词文本契约：关联范围精简、单号不外带、链接文本保持基准、图片语种一律改写、版本号
// x.y.z 同源、语言切换行随语言集、单语言免切换行、官网提示词版本号（sitePrompt 无界面展示
// 点——REQ-20260929-002 删除官网动作区——降级为 publish-plan 接口契约断言，仍为进程内生产
// 前后端链路，无外呼）。用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_VERSION, i_openDocuments, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_clipboard, i_PROJECT_ROOT, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 总结 / 翻译两个 promptBox 同类同名（details.bld-docs-prompt-box > textarea.bld-docs-prompt），
// 按复制按钮 data-pf-copy-prompt / data-pf-copy-tprompt 区分归属。
const f_summaryBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');
const f_translateBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-tprompt]) textarea.bld-docs-prompt');

// promptBox 默认折叠（details），断言前先展开摘要行。 */
async function f_expandPromptBox(box) {
  const details = box.locator('xpath=ancestor::details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  await box.waitFor({ state: 'visible' });
}

/** 输入：审查对话框中逐文件通过默认语言五份文档（LICENSE 含内），解锁 AI 翻译 / 校对提交门禁。 */
async function f_approveDefaultDocs(f, extra = []) {
  await f.page.locator('[data-pf-review]').click();
  for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md', ...extra]) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), "检查当前操作结果：f.page.locator(`[data-review-approve=\"${file}\"]`)").toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
}

/** 场景：AI 总结提示词关联范围精简——REQ 条目仅列编号行（不带标题、不带 commit 短 hash），
 * BUG 条目汇总为「修复了 N 个 bug」，保留按编号自行读取条目说明文件的路径规则。
 * 单号 BUG-20260921-005（来源 bug-20260921-005.test.mjs L1-1 页面链路段）。
 * 单号 REQ-20260929-001（来源 req-20260929-001.test.mjs）：无提交条目保留在发布文档关联范围
 *（items 读取时归一为空提交，REQ 编号行与缺陷汇总照常呈现）。 */
test('SC-BUILD-DOC-PROMPT-01 总结提示词关联范围精简', async function test_SC_BUILD_DOC_PROMPT_01_总结提示词关联范围精简(t) {
  // 输入：已合并版本关联两 REQ 一 BUG，进入文档与翻译后点 ① AI 总结
  const f = await i_openDocuments(t, { version: { items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'REQ-20261001-002' }, { itemId: 'BUG-20261001-001' }] } });
  await f.page.locator('[data-pf-summary]').click();
  // 预期 1：总结提示词展示框出现（默认折叠，展开后可见）
  await expect(f_summaryBox(f), "总结提示词展示框出现（默认折叠，展开后可见）：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const text = await f_summaryBox(f).inputValue();
  // 预期 2：REQ 仅编号行；BUG 汇总一句；路径规则在；关联范围节在
  assert.ok(text.includes('- REQ-20261001-001') && text.includes('- REQ-20261001-002'), `应仅列 REQ 编号行（实际：${text.slice(0, 400)}）`);
  assert.ok(text.includes('- 修复了 1 个 bug（BUG 条目不逐条展开）'), 'BUG 条目应汇总为一句');
  assert.ok(text.includes('agent-team-board/data/requirements/<REQ-ID>/'), '应保留按编号自行读取的路径规则');
  assert.ok(text.includes('关联范围'), '应保留关联范围节');
  // 预期 3：REQ 编号行为整行独立行（不逐条内嵌条目标题与 commit 短 hash——页面链路 items
  // 只有 itemId，标题 / hash 不入词）
  assert.ok(text.includes('- REQ-20261001-001\n') && text.includes('- REQ-20261001-002\n'), 'REQ 编号应为整行独立行（无标题内嵌）');
});

/**
 * 场景：大型发布计划和空关联范围生成总结提示词。
 * 输入：【文件】341 个长标题条目或空条目计划；【界面】打开 AI 总结提示词。
 * 预期：大型计划不逐条携带长标题；空计划不出现需求路径规则或缺陷汇总。
 * 单号：BUG-20260921-005、REQ-20261031-004。
 */
test('总结提示词在大型计划下保持精简且空范围不编造条目', async function test_总结提示词在大型计划下保持精简且空范围不编造条目(t) {
  // 输入：【文件】341 个长标题条目或空条目计划；【界面】打开 AI 总结提示词。
  const title = '长标题'.repeat(70);
  const items = Array.from({ length: 341 }, (_, i) => ({ itemId: `REQ-20261001-${String(i + 1).padStart(3, '0')}`, title }));
  const big = await i_openDocuments(t, { version: { items } });
  await big.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(big), "总结提示词在大型计划下保持精简且空范围不编造条目：f_summaryBox(big)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(big));
  const text = await f_summaryBox(big).inputValue();
  assert.ok(text.includes('REQ-20261001-341'), '提示词应包含最后一个需求编号');
  assert.ok(!text.includes(title), '提示词不能逐条携带长标题');
  assert.ok(text.length < items.length * title.length / 2, '提示词长度应显著小于原逐条标题内容');

  const empty = await i_openDocuments(t, { version: { items: [] } });
  await empty.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(empty), "总结提示词在大型计划下保持精简且空范围不编造条目：f_summaryBox(empty)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(empty));
  const emptyText = await f_summaryBox(empty).inputValue();
  assert.ok(!emptyText.includes('修复了 0 个 bug'), '空范围不应产生缺陷汇总');
  assert.ok(!emptyText.includes('agent-team-board/data/requirements/<REQ-ID>/'), '没有需求时不应出现需求路径规则');
});

/**
 * 场景：Agent 领取有需求和缺陷的发布文档任务。
 * 输入：【文件】同时关联需求与缺陷的计划；【界面】审核默认语言文档；【Agent】启动总结和翻译。
 * 预期：总结仅列需求编号并汇总缺陷；翻译不携带条目编号或关联范围。
 * 单号：BUG-20260921-005、BUG-20260923-003、REQ-20261031-004。
 */
test('Agent 文档任务按任务类型携带关联范围', async function test_Agent_文档任务按任务类型携带关联范围(t) {
  // 输入：【文件】同时关联需求与缺陷的计划；【界面】审核默认语言文档；【Agent】启动总结和翻译。
  const f = await i_openDocuments(t, { version: { items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'BUG-20261001-002' }] } });
  await f_approveDefaultDocs(f);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const summary = await agent.json(['summary', 'start', '--id', 'BLD-20261008-001']);
  assert.ok(summary.prompt.includes('- REQ-20261001-001\n'), '总结应逐项列出需求编号');
  assert.ok(summary.prompt.includes('修复了 1 个 bug'), '总结应汇总缺陷数量');
  assert.ok(!summary.prompt.includes('BUG-20261001-002'), '总结不展开缺陷编号');
  const translate = await agent.json(['translate', 'start', '--id', 'BLD-20261008-001']);
  assert.ok(!translate.prompt.includes('REQ-20261001-001') && !translate.prompt.includes('BUG-20261001-002'), '翻译不携带条目编号');
  assert.ok(!translate.prompt.includes('关联范围'), '翻译不携带关联范围');
  assert.ok(translate.prompt.includes('仅文件名加语种后缀、不改扩展名、不换基名'), 'Agent 提示词应明确图片改写规则');
  assert.ok(translate.prompt.includes('是否存在不影响引用改写'), '图片缺失不能阻断改写要求');
  assert.ok(!translate.prompt.includes('保持基准原引用'), '提示词不能保留旧的歧义规则');
});

/** 场景：提示词版本号同源——VERSION 带 x.y.z version 字段时总结 / 翻译 / 校对三提示词均取
 * x.y.z，不出现计划编号派生号；无 version 字段的存量计划回退派生号。 单号 BUG-20260928-007（来源 bug-20260928-007.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退', async function test_SC_BUILD_DOC_PROMPT_02_三提示词版本号同源与回退(t) {
  // 输入：VERSION 带 version 1.0.0；点 ① 总结
  const f = await i_openDocuments(t, { version: { version: '1.0.0' } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const sumText = await f_summaryBox(f).inputValue();
  // 预期 1：总结提示词取 x.y.z，无派生号
  assert.ok(sumText.includes('发布计划号：BLD-20261008-001（版本号 1.0.0）'), '总结提示词应取计划 x.y.z 版本号');
  assert.ok(!sumText.includes('版本号 20261008-001'), '不得回退派生号');
  // 输入：过审后点 ④ 翻译、③ 校对
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "总结提示词取 x.y.z，无派生号：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const trText = await f_translateBox(f).inputValue();
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => i_clipboard(f), { message: "总结提示词取 x.y.z，无派生号：() => t_clipboard(f)" }).toContain('发布计划号：BLD-20261008-001（版本号 1.0.0）');
  // 预期 2：翻译提示词首行取 x.y.z；校对剪贴板同源；均无派生号
  assert.ok(trText.startsWith(`你是发布文档 AI 翻译任务的派发协调者，负责「BLD-20261008-001」（版本号 1.0.0）的翻译派发`), '翻译提示词首行应取 x.y.z');
  assert.ok(!trText.includes('版本号 20261008-001'), '翻译提示词不得回退派生号');
  const proofText = await i_clipboard(f);
  assert.ok(!proofText.includes('版本号 20261008-001'), '校对提示词不得回退派生号');
  // 输入：新世界 VERSION 不带 version 字段（存量计划口径）
  const f2 = await i_openDocuments(t);
  await f2.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f2), "翻译提示词首行取 x.y.z；校对剪贴板同源；均无派生号：f_summaryBox(f2)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f2));
  // 预期 3：回退计划编号派生号
  const text2 = await f_summaryBox(f2).inputValue();
  assert.ok(text2.includes('（版本号 20261008-001）'), '无 version 字段应回退计划编号派生号');
});

/**
 * 场景：Agent 通过命令领取发布文档总结、翻译和校对任务。
 * 输入：【文件】带发行版本号和不带版本号的已合并计划；【界面】审核默认语言文档；【Agent】启动文档任务。
 * 预期：带发行号的计划使用发行版本号，存量计划回退计划编号派生号。
 * 单号：BUG-20260928-007、REQ-20261031-004。
 */
test('Agent 领取三类文档任务时提示词使用发行版本号', async function test_Agent_领取三类文档任务时提示词使用发行版本号(t) {
  // 输入：【文件】带发行版本号和不带版本号的已合并计划；【界面】审核默认语言文档；【Agent】启动文档任务。
  const f = await i_openDocuments(t, { version: { version: '1.2.3' } });
  await f_approveDefaultDocs(f);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  for (const command of ['summary', 'translate', 'docscheck']) {
    const result = await agent.json([command, 'start', '--id', 'BLD-20261008-001']);
    assert.ok(result.prompt.includes('版本号 1.2.3'), `${command} 提示词应包含发行版本号`);
    assert.ok(!result.prompt.includes('版本号 20261008-001'), `${command} 提示词不应使用派生版本号`);
  }
  await i_openDocuments(t);
  const legacy = await agent.json(['summary', 'start', '--id', 'BLD-20261008-001']);
  assert.ok(legacy.prompt.includes('版本号 20261008-001'), '存量计划应回退计划编号派生号');
});

/** 场景：AI 翻译提示词不携带条目单号——无 REQ-/BUG- 编号、无「修复了」汇总、无关联范围节、
 * 无条目说明路径规则；基准全文不内嵌，只给基准 → 目标对应清单并引导自行读盘。
 * 单号 BUG-20260923-003（来源 bug-20260923-003.test.mjs 页面链路段）。 */
test('SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号', async function test_SC_BUILD_DOC_PROMPT_03_翻译提示词不带单号(t) {
  // 输入：版本关联 REQ/BUG 条目，默认语言过审后点 ④ AI 翻译
  const f = await i_openDocuments(t, { version: { items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'BUG-20261001-002' }] } });
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const text = await f_translateBox(f).inputValue();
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
test('SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准', async function test_SC_BUILD_DOC_PROMPT_04_翻译链接文本保持基准(t) {
  // 输入：默认语言过审后点 ④ AI 翻译（语言集 cn,en，示例语言 en）
  const f = await i_openDocuments(t);
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const text = await f_translateBox(f).inputValue();
  // 预期：链接目标 + 链接文本双约束在位，示例为 [AGENTS.md](./AGENTS_en.md)
  assert.ok(text.includes('只改链接目标'), '应保留「只改链接目标」约束');
  assert.ok(text.includes('可见链接文本保持基准原文'), '应保留链接文本保持基准原文约束');
  assert.ok(text.includes('[AGENTS.md](./AGENTS_en.md)'), '应携带首剩余语言的链接示例');
  assert.ok(text.includes('不得把带语言后缀的文件名写进链接文本'), '应保留禁句');
});

/**
 * 场景：多语言计划包含自定义文档，用户生成翻译提示词。
 * 输入：【文件】中文基准、自定义文档，目标语言为法语和英语；【界面】审核并生成提示词；【Agent】领取翻译任务。
 * 预期：两个入口均包含自定义目标文件，按文件并行派发，链接文本规则使用首个目标语言。
 * 单号：BUG-20260923-003、BUG-20260923-004、REQ-20261031-004。
 */
test('多语言自定义文档翻译提示词按文件派发', async function test_多语言自定义文档翻译提示词按文件派发(t) {
  // 输入：【文件】中文基准、自定义文档，目标语言为法语和英语；【界面】审核并生成提示词；【Agent】领取翻译任务。
  const f = await i_openDocuments(t, { version: { customDocs: ['MIGRATION'], langs: ['cn', 'fr', 'en'] }, seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/MIGRATION.md`, '# MIGRATION\n');
  } });
  await f_approveDefaultDocs(f, ['MIGRATION.md']);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "多语言自定义文档翻译提示词按文件派发：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const text = await f_translateBox(f).inputValue();
  assert.ok(text.includes('每个目标文件各派发一个子代理') && text.includes('全部并行'), '应按目标文件并行派发');
  assert.ok(text.includes('只负责翻译自己名下的一个文件'), '子代理应限定单个目标文件');
  assert.ok(text.includes('MIGRATION.md → MIGRATION_fr.md') && text.includes('MIGRATION.md → MIGRATION_en.md'), '自定义文档应包含两个目标语言');
  assert.ok(text.includes('[AGENTS.md](./AGENTS_fr.md)'), '链接目标示例使用首个目标语言并保留链接文字');
  assert.ok(!text.includes('LICENSE'), '许可证不属于翻译目标');
  const second = await i_openDocuments(t, { version: { customDocs: ['MIGRATION'], langs: ['cn', 'fr', 'en'] }, seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/MIGRATION.md`, '# MIGRATION\n');
  } });
  await f_approveDefaultDocs(second, ['MIGRATION.md']);
  const result = await i_createMockAgent({ projectRoot: i_PROJECT_ROOT }).json(['translate', 'start', '--id', 'BLD-20261008-001']);
  assert.ok(result.prompt.includes('MIGRATION.md → MIGRATION_fr.md') && result.prompt.includes('MIGRATION.md → MIGRATION_en.md'), 'Agent 提示词应包含两个自定义翻译目标');
  assert.ok(result.prompt.includes('[AGENTS.md](./AGENTS_fr.md)') && result.prompt.includes('全部并行'), 'Agent 提示词应保留首语言链接示例和并行规则');
  assert.ok(result.prompt.includes('[中文](./README.md) | [Français](./README_fr.md) | [English](./README_en.md)'), 'Agent 翻译提示词应包含完整语言切换行');
});

/** 场景：图片引用语种对齐进翻译与校对提示词——目标一律改写为 <name>_<目标语言>.png 语种
 * 变体；校对核查默认语言图片语种一致性并显式提示交用户确认。 单号 BUG-20260928-003（来源 bug-20260928-003.test.mjs L1 段）。 */
test('SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对', async function test_SC_BUILD_DOC_PROMPT_05_图片语种进翻译与校对(t) {
  // 输入：默认语言过审后点 ④ 翻译与 ③ 校对
  const f = await i_openDocuments(t);
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const trText = await f_translateBox(f).inputValue();
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => i_clipboard(f), { message: "SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对：() => t_clipboard(f)" }).toContain('图片语种核查');
  // 预期 1：翻译提示词图片改写约束在位
  assert.ok(trText.includes('一律改写为 image/foo_<目标语言>.png'), '翻译应携带图片语种改写约束');
  assert.ok(trText.includes('不阻塞、不强求'), '图片缺失不应阻塞');
  assert.ok(trText.includes('不得虚构图片文件'), '应保留不虚构约束');
  // 预期 2：校对剪贴板图片语种核查在位（显式提示 + 用户确认 + 只读核查）
  const proofText = await i_clipboard(f);
  assert.ok(proofText.includes('显式提示'), '校对应显式提示语种不一致');
  assert.ok(proofText.includes('交由用户确认处理'), '应交由用户确认处理');
  assert.ok(proofText.includes('只读核查'), '应保持只读核查口径');
});

/** 场景：图片改写措辞消歧——「一律改写」明确口径（仅文件名加语种后缀、不改扩展名、不换基名，
 * 存在与否不影响引用改写），旧措辞「不存在则保持基准原引用」不再出现。 单号 BUG-20260928-008（来源 bug-20260928-008.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧', async function test_SC_BUILD_DOC_PROMPT_06_图片改写措辞消歧(t) {
  // 输入：默认语言过审后点 ④ 翻译
  const f = await i_openDocuments(t);
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const text = await f_translateBox(f).inputValue();
  // 预期 1：消歧后的完整口径在位
  assert.ok(text.includes('仅文件名加语种后缀、不改扩展名、不换基名'), '应明确仅文件名加后缀');
  assert.ok(text.includes('是否存在不影响引用改写'), '应明确存在与否不影响改写');
  // 预期 2：歧义旧措辞不再出现
  assert.ok(!text.includes('保持基准原引用') && !text.includes('不存在则保持'), '旧歧义措辞不得残留');
});

/** 场景：多语言（cn,en,ja）语言切换行进三提示词——总结约束生成 / 保留、翻译镜像不改写、
 * 校对核查缺失必报，切换行示例随语言集完整互链。 单号 BUG-20260928-009（来源 bug-20260928-009.test.mjs 三提示词段）。 */
test('SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词', async function test_SC_BUILD_DOC_PROMPT_07_多语言切换行进三提示词(t) {
  const switchLine = '[中文](./README.md) | [English](./README_en.md) | [日本語](./README_ja.md)';
  // 输入：语言集 cn,en,ja；点 ① 总结
  const f = await i_openDocuments(t, { version: { langs: ['cn', 'en', 'ja'] } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const sumText = await f_summaryBox(f).inputValue();
  // 预期 1：总结提示词切换行约束与完整示例在位
  assert.ok(sumText.includes('语言切换行：每个文档在首行一级标题下加一行语言切换行'), '总结应携带切换行生成约束');
  assert.ok(sumText.includes(switchLine), `总结应携带完整切换行示例（实际含：${sumText.includes('[中文](./README.md)')}）`);
  assert.ok(sumText.includes('重写 / 总结既有文档时保留该行'), '应保留跨轮保留约束');
  // 输入：默认语言过审后点 ④ 翻译
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "总结提示词切换行约束与完整示例在位：f_translateBox(f)").toBeAttached();
  await f_expandPromptBox(f_translateBox(f));
  const trText = await f_translateBox(f).inputValue();
  // 预期 2：翻译镜像约束与同一示例在位
  assert.ok(trText.includes('属固定结构') && trText.includes('直接镜像基准行、不改写链接文本'), '翻译应携带镜像不改写约束');
  assert.ok(trText.includes(switchLine), '翻译应携带同一切换行示例');
  // 输入：点 ③ 校对
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => i_clipboard(f), { message: "翻译镜像约束与同一示例在位：() => t_clipboard(f)" }).toContain('语言切换行核查');
  // 预期 3：校对核查约束与示例在位（缺失 / 不全必报）
  const proofText = await i_clipboard(f);
  assert.ok(proofText.includes('该行缺失、语言集不全或链接目标不正确的必须'), '校对应缺失必报');
  assert.ok(proofText.includes(switchLine), '校对应携带同一切换行示例');
});

/** 场景：单语言（cn）发布不生成语言切换行——总结不添加并移除旧行、校对免除存在性要求只提示
 * 人工确认移除，旧切换行示例不再出现。 单号 BUG-20260929-002（来源 bug-20260929-002.test.mjs 单语言段）。 */
test('SC-BUILD-DOC-PROMPT-08 单语言免切换行', async function test_SC_BUILD_DOC_PROMPT_08_单语言免切换行(t) {
  // 输入：语言集仅 cn；点 ① 总结
  const f = await i_openDocuments(t, { version: { langs: ['cn'] } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "SC-BUILD-DOC-PROMPT-08 单语言免切换行：f_summaryBox(f)").toBeAttached();
  await expect(f_summaryBox(f), "SC-BUILD-DOC-PROMPT-08 单语言免切换行：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const sumText = await f_summaryBox(f).inputValue();
  // 预期 1：总结单语言分态约束在位，无切换行示例与其余语言阶段说明
  assert.ok(sumText.includes('单语言发布：不添加语言切换行'), '总结应声明不添加切换行');
  assert.ok(sumText.includes('移除旧语言切换行'), '重写时应移除旧切换行');
  assert.ok(!sumText.includes('[中文](./README.md) |'), '不得出现切换行示例');
  assert.ok(!sumText.includes('其余语言文档待默认语言全部人工审核'), '不得出现其余语言翻译阶段说明');
  // 输入：默认语言过审（校对门禁）后点 ③ 校对
  await f_approveDefaultDocs(f);
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => i_clipboard(f), { message: "总结单语言分态约束在位，无切换行示例与其余语言阶段说明：() => t_clipboard(f)" }).toContain('单语言发布不要求语言切换行');
  // 预期 2：校对免除存在性要求，旧行只提示人工确认移除
  const proofText = await i_clipboard(f);
  assert.ok(proofText.includes('提示用户确认移除'), '旧切换行应提示人工确认移除');
  assert.ok(!proofText.includes('该行缺失、语言集不全'), '单语言不得要求切换行存在性');
});

// BUG-20261209-010 装配输入：本文件 i_openDocuments 播种的五份默认语言文档与自定义文档正文。
// 预置审核 hash 必须与种子内容一致（内容再变化会回退待审核；build-docs.test.mjs SC-BUILD-DOC-11 同口径）。
const f_seedBody = (name) => `# ${name}\n\n原始正文\n`;
const f_sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');

// 私有：预置「默认语言文档已审核」版本记录片段（review.files，hash 按种子内容计算；无后缀
// 文件名恒为默认语言份，与语言顺序无关，五组共用一份）。这是页面校对启动门禁的装配层等价
// 铺设（播种输入，不是预置被测结果）；页面上的逐文件人工审核交互由 SC-BUILD-DOC-11、审核
// 忙态等既有用例继续守护（BUG-20261209-010：本用例不再逐个点击审核）。
function f_presetReview() {
  const at = '2026-10-08T03:00:00.000Z';
  return { files: Object.fromEntries([
    ...['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE'].map((name) => [`${name}.md`, { hash: f_sha256(f_seedBody(name)), at }]),
    ['MIGRATION.md', { hash: f_sha256('# MIGRATION\n'), at }],
  ]) };
}

// 私有：同一世界内覆写版本记录语言集（customDocs 与预置审核不动）——Agent 命令每次读盘，
// 覆写即对下一组生效，省去每组重复装配世界（BUG-20261209-010 页面动作收敛）。
function f_rewindVersionLangs(langs) {
  const record = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  record.langs = langs;
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(record));
}

/**
 * 场景：用户和 Agent 分别为单语言及多语言发布计划生成总结、校对提示词。
 * 输入：【文件】不同语言顺序的版本和自定义文档；【Agent】同一世界按语言顺序覆写版本记录后逐组启动总结与校对；【界面】多语言且目标语言优先的组合走页面链路与 Agent 对照（BUG-20261209-010：预置审核记录替代逐文件点击，语言组合清单与断言集不删改）。
 * 预期：单语言提示移除旧切换行，多语言提示包含按语言顺序指向实际文件名的切换行。
 * 单号：BUG-20260929-002、REQ-20261031-004、BUG-20261209-010。
 */
test('不同语言顺序的总结和校对提示覆盖页面与 Agent', async function test_不同语言顺序的总结和校对提示覆盖页面与_Agent(t) {
  // 输入：【文件】不同语言顺序的版本和自定义文档；【Agent】同一世界按语言顺序覆写版本记录后逐组启动总结与校对；【界面】多语言且目标语言优先的组合走页面链路与 Agent 对照。
  const cases = [
    { langs: ['cn'] }, { langs: ['en'] }, { langs: ['ja'] },
    { langs: ['cn', 'en'], line: '[中文](./README.md) | [English](./README_en.md)' },
    { langs: ['en', 'ja', 'cn'], line: '[English](./README.md) | [日本語](./README_ja.md) | [中文](./README_cn.md)' },
  ];
  const check = (summary, proof, sample) => {
    assert.ok(summary.includes('MIGRATION.md'), '总结应包含自定义文档');
    if (sample.line) {
      assert.ok(summary.includes(sample.line), '多语言总结应包含正确的语言切换行');
      assert.ok(proof.includes(sample.line), '多语言校对应包含相同的语言切换行');
    } else {
      assert.ok(summary.includes('单语言发布：不添加语言切换行') && summary.includes('移除旧语言切换行'), '单语言总结应要求移除旧切换行');
      assert.ok(proof.includes('单语言发布不要求语言切换行') && proof.includes('提示用户确认移除'), '单语言校对应提示确认移除旧行');
      assert.ok(!summary.includes('](./README_en.md)'), '单语言不能包含语言切换目标');
    }
  };
  // 世界：只装配一次——按代表性组合（末组 en,ja,cn：多语言且目标语言优先，切换行语言顺序
  // 敏感的最严格形态）打开，version 覆写预置默认语言文档已审核记录；单语言页面侧行为由
  // SC-BUILD-DOC-PROMPT-08（仅 cn）继续覆盖（BUG-20261209-010，EXPECT-03 减动作不减覆盖）。
  const f = await i_openDocuments(t, {
    version: { langs: cases[cases.length - 1].langs, customDocs: ['MIGRATION'], review: f_presetReview() },
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/MIGRATION.md`, '# MIGRATION\n'); },
  });
  // Agent 链路：五组语言顺序逐组走 Agent 命令（同一世界覆写语言集，省 4 次世界装配；
  // done 回执释放 summary / docscheck 独立锁，下一组才能再启动）——五组提示词契约断言逐组原样保留
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  for (const sample of cases) {
    f_rewindVersionLangs(sample.langs);
    const agentSummary = await agent.json(['summary', 'start', '--id', 'BLD-20261008-001']);
    const agentProof = await agent.json(['docscheck', 'start', '--id', 'BLD-20261008-001']);
    check(agentSummary.prompt, agentProof.prompt, sample);
    await agent.call(['summary', 'done', agentSummary.runId, '--summary', '完成']);
    await agent.call(['docscheck', 'done', agentProof.runId, '--summary', '完成']);
  }
  // 页面链路：仅保留代表性组合与 Agent 命令同组合对照（两入口结论一致）——覆写后语言集
  // 已回到该组合；总结展示框与校对剪贴板契约断言原样保留（BUG-20261209-010）
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "不同语言顺序的总结和校对提示覆盖页面与 Agent：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const summary = await f_summaryBox(f).inputValue();
  await f.page.locator('[data-pf-proofstep]').click();
  await expect.poll(() => i_clipboard(f), { message: "不同语言顺序的总结和校对提示覆盖页面与 Agent：() => i_clipboard(f)" }).toContain('校对');
  check(summary, await i_clipboard(f), cases[cases.length - 1]);
});

/** 场景：官网资料提示词版本号同源——sitePrompt 无界面展示点（REQ-20260929-002 已删除官网
 * 动作区），经真实页面装载文档步骤自然发起的 publish-plan 请求观测账本断言装配产物
 *（黑盒护栏口径：不直接调用业务 API，读的是页面请求的观测回包）。
 * 单号 BUG-20260928-006（来源 bug-20260928-006.test.mjs L1 段）。 */
test('SC-BUILD-DOC-PROMPT-09 官网提示词版本号同源', async function test_SC_BUILD_DOC_PROMPT_09_官网提示词版本号同源(t) {
  // 输入：官网配置就绪（homepageRepoRoot），版本带 x.y.z；进入文档步骤触发页面自然装载
  const f = await i_openDocuments(t, { seed: i_seedHomepageData, version: { version: '1.2.3' } });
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

/** 场景：AI 总结提示词静态前缀契约——「运行参数（」标记之前为稳定静态前缀：不同执行编号、
 * 版本号与关联范围两次启动前缀逐字一致；计划号/版本号/执行编号/项目路径/条目编号只出现在
 * 运行参数区；回执命令段（占位符形态）与核心写作约束位于静态前缀。（req-20260921-006 T5/T8）
 * 单号 REQ-20260921-006（来源 req-20260921-006.test.mjs）。 */
test('SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约', async function test_SC_BUILD_DOC_PROMPT_10_总结提示词静态前缀契约(t) {
  const prefixOf = (text) => {
    const i = text.indexOf('运行参数（');
    assert.ok(i > 0, '提示词应含「运行参数（」运行参数区标记');
    return text.slice(0, i);
  };
  // 输入：版本 A（1.0.0，关联一 REQ 一 BUG）启动 AI 总结
  const f = await i_openDocuments(t, { version: { version: '1.0.0', items: [{ itemId: 'REQ-20261001-001' }, { itemId: 'BUG-20261001-001' }] } });
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约：f_summaryBox(f)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f));
  const first = await f_summaryBox(f).inputValue();
  const firstPrefix = prefixOf(first);
  const firstTail = first.slice(firstPrefix.length);
  // 预期 1：计划号/版本号/执行编号/项目路径/条目编号只在运行参数区
  for (const dyn of ['BLD-20261008-001', 'sum-', '/mock/project', 'REQ-20261001-001', 'BUG-20261001-001']) {
    assert.ok(!firstPrefix.includes(dyn), `静态前缀不得含动态值「${dyn}」`);
  }
  for (const dyn of ['BLD-20261008-001', 'sum-', '/mock/project', 'REQ-20261001-001', '（版本号 1.0.0）']) {
    assert.ok(firstTail.includes(dyn), `运行参数区应绑定「${dyn}」`);
  }
  // 预期 2：恒定回执命令段（占位符形态）与核心写作约束在静态前缀
  for (const s of ['atb summary file <执行编号>', 'atb summary done <执行编号>', 'atb summary fail <执行编号>', '不得编造已实现能力', 'README.md → CHANGELOG.md / FEATURES.md']) {
    assert.ok(firstPrefix.includes(s), `静态前缀应含恒定命令/约束「${s}」`);
  }
  // 输入：新世界版本 B（2.0.0，只关联另一 REQ）再启动 AI 总结
  const f2 = await i_openDocuments(t, { version: { version: '2.0.0', items: [{ itemId: 'REQ-20261001-002' }] } });
  await f2.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f2), "恒定回执命令段（占位符形态）与核心写作约束在静态前缀：f_summaryBox(f2)").toBeAttached();
  await f_expandPromptBox(f_summaryBox(f2));
  const second = await f_summaryBox(f2).inputValue();
  // 预期 3：执行编号/版本号/关联范围不同而静态前缀逐字一致
  assert.notEqual(second, first, '两次启动的运行参数区应随版本与关联范围变化');
  assert.equal(prefixOf(second), firstPrefix, '不同执行编号与关联范围的静态前缀应逐字一致');
});

/**
 * 场景：慢用例耗时门禁——「不同语言顺序的总结和校对提示覆盖页面与 Agent」单独运行须 5 秒内
 * 完成且保持通过。外层先经 i_openDocuments 打开发布页文档与翻译步（本文件统一的真实页面入口，
 * 同一世界装配），随后在 mock 世界内经虚拟 node --test 于独立 Worker 单独运行该用例：
 * 真实执行生产页面链路（真实浏览器与前后端），产出真实 TAP 与逐用例耗时。
 * 输入：--test-name-pattern 单独运行「不同语言顺序」用例，45 秒看门狗。
 * 预期：该用例单独运行结果为 ok（覆盖不减的回归面——优化后现版断言仍全部通过），
 *       且其 duration_ms 低于 5000（当前基线约 15000：414 个页面动作里 185 次点击占 10.8 秒）。
 * 单号：BUG-20261209-010
 */
test('SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过', async function test_SC_BUILD_DOC_PROMPT_11_慢用例单独运行5秒内且保持通过(t) {
  // 输入：本文件 ui 分区入口——打开发布页文档与翻译步（世界装配：真实页面 + 内存后端）
  await i_openDocuments(t);
  // 输入：mock 世界内经虚拟 node 命令集单独运行目标用例（独立 Worker、真实执行）
  const target = fileURLToPath(new URL('./build-docs-prompt.test.mjs', import.meta.url));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
  const child = liteChildProcess.spawn('node', ['--test', '--test-name-pattern=不同语言顺序', target], { cwd: i_PROJECT_ROOT, env, timeout: 45000, killSignal: 'SIGKILL' });
  let tap = '';
  child.stdout.on('data', chunk => { tap += chunk; });
  child.stderr.on('data', chunk => { tap += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  // 预期 1：该用例单独运行应通过——覆盖不减的回归面（优化不得破坏现版逐组断言）
  assert.equal(closed.code, 0, `「不同语言顺序」用例单独运行应通过（退出码 ${closed.code}、signal ${closed.signal}）：${tap.slice(0, 600)}`);
  assert.ok(/^ok 1 - .*不同语言顺序/m.test(tap), `内层 TAP 应恰好执行「不同语言顺序」用例并报告 ok：${tap.slice(0, 600)}`);
  const duration = Number(/duration_ms: ([\d.]+)/.exec(tap)?.[1]);
  // 预期 2：单独运行耗时低于 5 秒（EXPECT-02；当前约 15 秒，页面动作过多）
  assert.ok(duration > 0 && duration < 5000, `该用例单独运行耗时应低于 5000ms（实际 ${duration}ms）：${tap.slice(0, 600)}`);
});
