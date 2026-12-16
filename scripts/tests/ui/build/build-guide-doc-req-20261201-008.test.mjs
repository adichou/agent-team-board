// 发布文档默认增加 GUIDE.md 教程（REQ-20261201-008）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。带教程的版本计划一律经真实入口产生——发布页「＋ 新建版本」
// 创建，不手写版本记录里的包含标记；存量计划沿用 lite-build-util 的既有种子（无标记）。
// 覆盖面：新建计划默认带 GUIDE 并随语言集展开、AI 总结 / 翻译 / 校对提示词纳入教程、审核门禁计入
// GUIDE、文档提交包含 GUIDE.md、自定义文档保留名。用例注释格式：用例上方一行「场景」；断言按
//「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openDocuments, i_openBuild, i_selectVersion, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_DEFAULT_FILES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
const f_rowNames = (page, panel) => page.locator(`#bldDocPanel_${panel} .bld-doc-row .bld-doc-fname`).allInnerTexts();

// 总结 / 翻译两个 promptBox 同类同名，按复制按钮区分归属（与 build-docs-prompt 用例同口径）。
const f_summaryBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');
const f_translateBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-tprompt]) textarea.bld-docs-prompt');

/** 输入：promptBox 默认折叠，展开摘要行后返回提示词正文。 */
async function f_promptText(box) {
  const details = box.locator('xpath=ancestor::details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  await box.waitFor({ state: 'visible' });
  return box.inputValue();
}

// 待测试条目种子（开发中且已上报）；REQ-20261210-003 起候选口径要求其关联提交已合回 dev
// REQ-20261215-003：候选口径为「已合入」独立状态——种子按 merged 播种
const f_awaiting = (number, overrides = {}) => i_item(number, { status: 'merged', agentCompletedAt: '2026-10-01T08:00:00.000Z', ...overrides });

/** 输入：一个已合入需求（候选口径见 REQ-20261210-003，helper 落 dev 归属提交；调用方自带
 * setup 时先执行调用方装配再落归属提交）、尚无版本计划。经发布页「＋ 新建版本」真实表单创建
 * 版本（带一个关联需求），选中后进入「文档与翻译」步骤，等首行 README.md 就位。返回 { f, id }；
 * id 为新计划的计划号。 */
async function f_createGuideVersion(t, provided = {}) {
  const { seed = () => {}, setup = null, ...rest } = provided;
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a], seed }), versions: [], async setup(env) {
    if (setup) await setup(env);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '需求一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${a.id}`]).status, 0, '需求一归属提交应落在 dev');
  }, ...rest });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn'), "新建版本表单就绪：f.page.locator('#bldCreateBtn')").toBeEnabled();
  await f.page.locator('#bldNewName').fill('带教程的版本');
  await f.page.locator('#bldNewVersion').fill('2.0.0');
  await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).check();
  await f.page.locator('#bldCreateBtn').click();
  await expect(f.page.locator('#bldNewName'), "创建面板收起：f.page.locator('#bldNewName')").toHaveCount(0);
  const id = f.requests('POST', '/api/build/version')[0].serverResponse.json.version.id;
  await i_selectVersion(f, id);
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').first(), "文档清单就位：首行文件名").toHaveText('README.md');
  return { f, id };
}

/** 输入：在项目根写出一组默认语言文档（正文为「# 文件名 / 原始正文」）。 */
function f_seedDocs(fs, names) {
  for (const name of names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}.md`, `# ${name}\n\n原始正文\n`);
}

/** 输入：打开审查对话框。预期：存在 GUIDE 页签（node:assert 决定性断言）。 */
async function f_assertGuideReviewTab(f) {
  await f.page.locator('[data-pf-review]').click();
  await expect(f.page.locator('#bldReviewWrap'), "审查对话框打开：#bldReviewWrap").toBeVisible();
  assert.equal(await f.page.locator('[data-review-tab="GUIDE"]').count(), 1, '审查对话框应有 GUIDE 页签');
}

/** 输入：审查对话框中逐文件通过给定文件的审核（页签名 = 文件名去 .md）。 */
async function f_approve(f, files) {
  await f.page.locator('[data-pf-review]').click();
  for (const file of files) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), `文件审核通过：${file}`).toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
}

/**
 * 场景：新建版本计划的文档清单默认包含教程 GUIDE.md，位置在 README 之后；随语言集展开，刷新后仍在。
 * 输入：【界面】「＋ 新建版本」创建计划；语言集由 cn,en 扩为 cn,en,ja；刷新页面重进文档步骤。
 * 预期：中文组 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、LICENSE.md；英文组 GUIDE_en.md；
 * 日文组 GUIDE_ja.md；GUIDE 行不标「自定义」；表头文件总数随之变化；刷新后清单不变。
 * 单号：REQ-20261201-008 SPEC-01。
 */
test('SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开', async function test_SC_GUIDE_01_新建版本计划默认包含_GUIDE_并随语言集展开(t) {
  // 输入：经「＋ 新建版本」创建计划并进入文档与翻译（语言集默认 cn,en）
  const { f, id } = await f_createGuideVersion(t, { seed(fs) {
    f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE']);
  } });
  // 预期 1：中文组六行，GUIDE.md 紧随 README.md，之后是 CHANGELOG / FEATURES / AGENTS / LICENSE
  assert.deepEqual(await f_rowNames(f.page, 'cn'), ['README.md', 'GUIDE.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'], '新建计划的中文文档清单应在 README 后包含 GUIDE.md');
  // 预期 2：GUIDE 是标准文档而非自定义文档——行内无「自定义」标签与「移除」按钮
  const guideRow = f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'GUIDE.md' });
  assert.equal(await guideRow.locator('.bld-doc-custom-tag, [data-doc-rm]').count(), 0, 'GUIDE 行不应标为自定义文档或带移除按钮');
  // 预期 3：英文组含 GUIDE_en.md，初始状态「未翻译」；中文 GUIDE.md 初始「未总结」
  assert.ok((await f_rowNames(f.page, 'en')).includes('GUIDE_en.md'), `英文组应含 GUIDE_en.md（实际：${JSON.stringify(await f_rowNames(f.page, 'en'))}）`);
  assert.match(await guideRow.innerText(), /未总结/, '中文 GUIDE.md 初始应为「未总结」');
  assert.match(await f.page.locator('#bldDocPanel_en .bld-doc-row').filter({ hasText: 'GUIDE_en.md' }).innerText(), /未翻译/, '英文 GUIDE_en.md 初始应为「未翻译」');
  // 预期 4：表头文件总数 11（五类 × 2 语言 + LICENSE 单文件）
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /文件（11 ·/, '表头文件总数应为 11');
  // 输入：语言集扩为 cn,en,ja 并回车
  await f.page.locator('#bldDocLangs').fill('cn,en,ja');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('[data-doc-lang="ja"]'), "日文页签展开：[data-doc-lang=\"ja\"]").toBeVisible();
  await expect(f.page.locator('#bldDocPanel_ja .bld-doc-row .bld-doc-fname').first(), "日文组清单就位：首行文件名").toHaveText('README_ja.md');
  // 预期 5：GUIDE 随语言集展开出 GUIDE_ja.md，总数 16（五类 × 3 + LICENSE）
  assert.ok((await f_rowNames(f.page, 'ja')).includes('GUIDE_ja.md'), `日文组应含 GUIDE_ja.md（实际：${JSON.stringify(await f_rowNames(f.page, 'ja'))}）`);
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /文件（16 ·/, '扩展语言集后表头文件总数应为 16');
  // 输入：刷新后重进该计划的文档步骤
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').first(), "刷新后文档清单就位：首行文件名").toHaveText('README.md');
  // 预期 6：刷新后 GUIDE 行仍在（包含标记随版本计划持久化，不靠页面内存）
  assert.deepEqual(await f_rowNames(f.page, 'cn'), ['README.md', 'GUIDE.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'], '刷新后中文清单仍应包含 GUIDE.md');
});

/**
 * 场景：带教程计划的 AI 总结提示词把 GUIDE.md 列入待写清单，并写明教程写法与 README 互链要求；
 * Agent 经命令行领取总结任务拿到同样的约束。
 * 输入：【界面】点 ① AI 总结；【Agent】atb summary start。
 * 预期：提示词含 GUIDE.md 清单行、「安装 → 第一次使用 → 常见任务」顺序、每步写做什么 / 命令 / 结果、
 * 以本版实际合入功能为准且不写成功能列表；README 链接行增加 GUIDE.md。
 * 单号：REQ-20261201-008 SPEC-02、SPEC-04。
 */
test('SC-GUIDE-02 总结提示词纳入教程写法与 README 互链', async function test_SC_GUIDE_02_总结提示词纳入教程写法与_README_互链(t) {
  // 输入：带教程计划点 ① AI 总结
  const seedDocs = (fs) => f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE']);
  const { f } = await f_createGuideVersion(t, { seed: seedDocs });
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "总结提示词展示框出现：f_summaryBox(f)").toBeAttached();
  const text = await f_promptText(f_summaryBox(f));
  // 预期 1：GUIDE.md 在默认语言待写文档清单中
  assert.ok(text.includes('- GUIDE.md（中文 / GUIDE）'), `总结提示词清单应含 GUIDE.md（实际清单：${text.split('\n').filter(l => l.startsWith('- ') && l.includes('.md')).join(' | ')}）`);
  // 预期 2：README 链接行增加同语言 GUIDE
  assert.ok(text.includes('README.md → CHANGELOG.md / FEATURES.md / GUIDE.md'), 'README 链接要求应增加 GUIDE.md');
  // 预期 3：教程写法四项约束
  for (const s of ['安装 → 第一次使用 → 常见任务', '每一步写明做什么、敲什么命令、看到什么结果', '本版实际合入的功能', '不写成功能列表']) {
    assert.ok(text.includes(s), `总结提示词应含教程要求「${s}」`);
  }
  // 输入：另一世界的同样新建计划（同一时间只允许一轮总结在途），Agent 经命令行领取总结任务
  const agentWorld = await f_createGuideVersion(t, { seed: seedDocs });
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const summary = await agent.json(['summary', 'start', '--id', agentWorld.id]);
  // 预期 4：Agent 提示词与页面同口径
  assert.ok(summary.prompt.includes('- GUIDE.md（中文 / GUIDE）'), 'Agent 总结提示词清单应含 GUIDE.md');
  assert.ok(summary.prompt.includes('安装 → 第一次使用 → 常见任务') && summary.prompt.includes('不写成功能列表'), 'Agent 总结提示词应含教程写法');
  assert.ok(summary.prompt.includes('README.md → CHANGELOG.md / FEATURES.md / GUIDE.md'), 'Agent 总结提示词 README 链接要求应含 GUIDE.md');
});

/**
 * 场景：GUIDE 计入审核门禁——默认语言其余文档已审核而 GUIDE.md 未审核时，AI 翻译与提交保持禁用，
 * 缺口点名 GUIDE.md；审核 GUIDE.md 后解锁。
 * 输入：【界面】审查对话框逐文件审核五份默认文档（不含 GUIDE），查看翻译 / 提交按钮；再审核 GUIDE.md。
 * 预期：审核前翻译与提交 aria-disabled 且 title 含 GUIDE.md；审查对话框有 GUIDE 页签；审核后翻译解锁。
 * 单号：REQ-20261201-008 SPEC-03。
 */
test('SC-GUIDE-03 审核门禁计入 GUIDE', async function test_SC_GUIDE_03_审核门禁计入_GUIDE(t) {
  // 输入：带教程计划，五份默认文档在盘、GUIDE.md 尚未写出
  const { f } = await f_createGuideVersion(t, { seed(fs) {
    f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE', 'GUIDE']);
  } });
  // 预期 1：审查对话框有 GUIDE 页签
  await f_assertGuideReviewTab(f);
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
  // 输入：只审核五份默认文档
  await f_approve(f, f_DEFAULT_FILES);
  // 预期 2：GUIDE.md 未审核——翻译与提交仍禁用，缺口点名 GUIDE.md
  const translateBtn = f.page.locator('[data-pf-translate]');
  const commitBtn = f.page.locator('[data-pf-commit]');
  await expect(translateBtn, "五份审核后翻译按钮状态稳定：[data-pf-translate]").toHaveAttribute('aria-disabled', 'true');
  assert.match(await translateBtn.getAttribute('title'), /GUIDE\.md/, `翻译缺口提示应点名 GUIDE.md（实际：${await translateBtn.getAttribute('title')}）`);
  assert.equal(await commitBtn.getAttribute('aria-disabled'), 'true', 'GUIDE 未审核时提交应禁用');
  // 输入：审核 GUIDE.md
  await f_approve(f, ['GUIDE.md']);
  // 预期 3：翻译解锁（默认语言 6/6 已审核）
  await expect(translateBtn, "GUIDE 审核后翻译解锁：[data-pf-translate]").not.toHaveAttribute('aria-disabled', 'true');
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /默认语言 6\/6 已审核/, '默认语言审核计数应为 6/6');
});

/**
 * 场景：带教程计划的 AI 翻译与校对提示词纳入 GUIDE 语言份；Agent 经命令行领取翻译 / 校对任务同口径。
 * 输入：【界面】默认语言六份审核后点 ④ AI 翻译；【Agent】atb translate start、atb docscheck start。
 * 预期：翻译提示词目标清单含 GUIDE_en.md、基准为 GUIDE.md，README_en 链接行增加 GUIDE_en.md；
 * 校对提示词清单含 GUIDE.md。
 * 单号：REQ-20261201-008 SPEC-03、SPEC-04。
 */
test('SC-GUIDE-04 翻译与校对提示词纳入 GUIDE', async function test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE(t) {
  // 输入：带教程计划，六份默认文档在盘并全部审核
  const seedGuide = (fs) => f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE', 'GUIDE']);
  const { f } = await f_createGuideVersion(t, { seed: seedGuide });
  // 预期 1：审查对话框有 GUIDE 页签， GUIDE.md 可审核
  await f_assertGuideReviewTab(f);
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
  await f_approve(f, [...f_DEFAULT_FILES, 'GUIDE.md']);
  await f.page.locator('[data-pf-translate]').click();
  await expect(f_translateBox(f), "翻译提示词展示框出现：f_translateBox(f)").toBeAttached();
  const trText = await f_promptText(f_translateBox(f));
  // 预期 2：页面翻译提示词含「GUIDE.md → GUIDE_en.md」目标与 README 互链
  assert.ok(trText.includes('- GUIDE.md → GUIDE_en.md（English / GUIDE）'), `翻译提示词应按文件派发 GUIDE_en.md（实际目标行：${trText.split('\n').filter(l => l.startsWith('- ') && l.includes('→')).join(' | ')}）`);
  assert.ok(trText.includes('README_en.md → CHANGELOG_en.md / FEATURES_en.md / GUIDE_en.md'), '翻译提示词 README 链接要求应含 GUIDE_en.md');
  // 输入：另一世界的同样新建计划（翻译任务同一时间只允许一轮在途），Agent 经命令行领取翻译与校对任务
  const agentWorld = await f_createGuideVersion(t, { seed: seedGuide });
  await f_approve(agentWorld.f, [...f_DEFAULT_FILES, 'GUIDE.md']);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const translate = await agent.json(['translate', 'start', '--id', agentWorld.id]);
  const proof = await agent.json(['docscheck', 'start', '--id', agentWorld.id]);
  // 预期 3：Agent 翻译提示词按文件派发 GUIDE_en.md，基准 GUIDE.md
  assert.ok(translate.prompt.includes('- GUIDE.md → GUIDE_en.md（English / GUIDE）'), 'Agent 翻译提示词应按文件派发 GUIDE_en.md');
  // 预期 4：Agent 校对提示词清单含 GUIDE.md
  assert.ok(proof.prompt.includes('- GUIDE.md（中文 / GUIDE）'), `Agent 校对提示词清单应含 GUIDE.md（实际清单：${proof.prompt.split('\n').filter(l => l.startsWith('- ') && l.includes('.md')).join(' | ')}）`);
});

/**
 * 场景：全部文档审核后提交，GUIDE.md 随发布文档一起进入提交。
 * 输入：【Git】main 基线后切到 dev；【文件】六份默认语言文档（语言集仅 cn）；【界面】逐文件审核后 ⑤ 提交。
 * 预期：提示「文档已提交」，HEAD 树含 GUIDE.md。
 * 单号：REQ-20261201-008 SPEC-03。
 */
test('SC-GUIDE-05 文档提交包含 GUIDE.md', async function test_SC_GUIDE_05_文档提交包含_GUIDE_md(t) {
  // 输入：内存 Git 仓库（main 基线后切 dev），经真实表单创建带教程计划，语言集改为仅 cn
  const f_git = (args) => {
    const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
    assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
    return result.stdout.trim();
  };
  const { f } = await f_createGuideVersion(t, { git: false, setup() {
    f_git(['init', '-b', 'main']);
    f_git(['add', '--', 'base.txt']);
    f_git(['commit', '-m', '基线']);
    f_git(['switch', '-c', 'dev']);
  }, seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线');
    f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE', 'GUIDE']);
  } });
  // 预期 1：审查对话框有 GUIDE 页签，GUIDE.md 可审核
  await f_assertGuideReviewTab(f);
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
  await f.page.locator('#bldDocLangs').fill('cn');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('[data-doc-lang="en"]'), "英文页签随语言集收起：[data-doc-lang=\"en\"]").toHaveCount(0);
  await f_approve(f, [...f_DEFAULT_FILES, 'GUIDE.md']);
  const commitBtn = f.page.locator('[data-pf-commit]');
  await expect(commitBtn, "全部审核后提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await commitBtn.click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
  // 预期 2：提交树含 GUIDE.md，且不夹带源码目录
  const paths = f_git(['ls-tree', '-r', '--name-only', 'HEAD']).split('\n');
  assert.ok(paths.includes('GUIDE.md'), `文档提交应包含 GUIDE.md（实际：${paths.join(', ')}）`);
  assert.ok(paths.includes('README.md') && !paths.some((p) => p.startsWith('scripts/')), '提交应含发布文档且不夹带源码');
});

/**
 * 场景：GUIDE 是保留名——语言后缀形态（GUIDE_en）在存量计划被拒；已含 GUIDE 的计划再把 GUIDE 当自定义
 * 文档添加也被拒；绕过页面直接调接口同样被服务端拒绝，清单不变。
 * 输入：【界面】添加文档输入 GUIDE_en.md、guide.md；【接口】POST /api/build/docs/custom name=GUIDE。
 * 预期：前端提示「保留名」且零写请求；服务端返回 400 且文案含保留名；customDocs 不变。
 * 单号：REQ-20261201-008 SPEC-06。
 */
test('SC-GUIDE-06 GUIDE 保留名拒绝自定义文档', async function test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档(t) {
  // 输入：存量计划（无 GUIDE）添加 GUIDE_en.md / guide.md / GUIDE（人工第 1 轮作答 B：旧计划不能补 GUIDE，GUIDE 是纯保留名）
  const legacy = await i_openDocuments(t);
  const before = JSON.parse(legacy.environment.fs.readTextFile(i_versionFile('BLD-20261008-001'))).customDocs ?? [];
  await legacy.page.locator('[data-doc-add-open]').click();
  for (const input of ['GUIDE_en.md', 'guide.md', 'GUIDE']) {
    await legacy.page.locator('#bldDocAdd').fill(input);
    await legacy.page.locator('[data-doc-add-confirm]').click();
    // 预期 1：保留名提示点名 GUIDE，前端拦截（前端镜像校验同步生效，点击返回即可断言）
    const err = legacy.page.locator('.bld-docs-addrow-err');
    assert.equal(await err.count(), 1, `${input} 应被前端拒绝并显示错误`);
    assert.match(await err.innerText(), /保留名/, `${input} 应提示保留名`);
    assert.match(await err.innerText(), /GUIDE/, `${input} 的保留名提示应点名 GUIDE`);
  }
  await legacy.page.locator('[data-doc-add-cancel]').click();
  assert.equal(legacy.requests('POST', '/api/build/docs/custom').length, 0, '保留名应在前端拒绝，零写请求');
  // 预期 1b：存量计划输入 GUIDE 本身不会被当成「补教程」，清单里仍没有 GUIDE 行
  assert.equal(await legacy.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'GUIDE.md' }).count(), 0, '存量计划不能通过添加文档补上 GUIDE');
  // 输入：绕过页面直接调接口给存量计划添加自定义文档 GUIDE（loopback 直调，不在 evaluate 里发写请求）
  const api = await legacy.environment.http.request('POST', '/api/build/docs/custom', { op: 'add', id: 'BLD-20261008-001', name: 'GUIDE' });
  // 预期 2：服务端拒绝（400），文案含保留名；清单不变
  assert.equal(api.status, 400, `服务端应拒绝保留名 GUIDE（实际状态 ${api.status}：${JSON.stringify(api.json)}）`);
  assert.match(String(api.json.error || ''), /保留名/, `服务端文案应含保留名（实际：${JSON.stringify(api.json)}）`);
  const after = JSON.parse(legacy.environment.fs.readTextFile(i_versionFile('BLD-20261008-001'))).customDocs ?? [];
  assert.deepEqual(after, before, '被拒绝的保留名不能改写自定义文档清单');

  // 输入：已含 GUIDE 的新计划再把 GUIDE 当自定义文档添加
  const { f } = await f_createGuideVersion(t);
  const record = JSON.parse(f.environment.fs.readTextFile(i_versionFile(f.requests('POST', '/api/build/version')[0].serverResponse.json.version.id)));
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('GUIDE');
  await f.page.locator('[data-doc-add-confirm]').click();
  // 预期 3：不产生第二份 GUIDE，零写请求（前端镜像校验同步生效）
  assert.match(await f.page.locator('.bld-docs-addrow-err').innerText(), /GUIDE/, '已含 GUIDE 的计划再添加 GUIDE 应提示错误');
  assert.equal(await f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'GUIDE.md' }).count(), 1, '已含 GUIDE 的计划不能再添加一份 GUIDE');
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 0, '已含 GUIDE 时前端应拒绝添加');
  assert.ok(!(record.customDocs ?? []).includes('GUIDE'), '新建计划的 GUIDE 不应以自定义文档身份登记');
});

/**
 * 场景：带教程计划里绕过页面直接调接口把 GUIDE（含语言后缀形态）当自定义文档添加，服务端兜底拒绝。
 * 输入：【接口】对带教程的新建计划 POST /api/build/docs/custom，name 分别为 GUIDE、GUIDE_en。
 * 预期：两次都返回 400 且文案含「保留名」并点名 GUIDE；customDocs 前后一致（始终为空）；
 * 清单里仍只有一份 GUIDE.md、不出现 GUIDE_en.md。
 * 单号：REQ-20261201-008 SPEC-06-3（带教程计划的服务端兜底——SC-GUIDE-06 只覆盖了存量计划接口面）。
 */
test('SC-GUIDE-07 带教程计划服务端兜底拒绝保留名 GUIDE', async function test_SC_GUIDE_07_带教程计划服务端兜底拒绝保留名_GUIDE(t) {
  // 输入：经「＋ 新建版本」创建带教程计划（无需根目录文档，只验证添加接口与清单）
  const { f, id } = await f_createGuideVersion(t);
  const before = JSON.parse(f.environment.fs.readTextFile(i_versionFile(id))).customDocs ?? [];
  // 输入：绕过页面直接调接口，name 分别为 GUIDE 与 GUIDE_en（loopback 直调，不在 evaluate 里发写请求）
  for (const name of ['GUIDE', 'GUIDE_en']) {
    const api = await f.environment.http.request('POST', '/api/build/docs/custom', { op: 'add', id, name });
    // 预期 1：服务端兜底返回 400，文案含「保留名」且点名 GUIDE
    assert.equal(api.status, 400, `带教程计划接口添加 ${name} 应被拒绝（实际状态 ${api.status}：${JSON.stringify(api.json)}）`);
    assert.match(String(api.json.error || ''), /保留名/, `接口错误文案应含保留名（实际：${JSON.stringify(api.json)}）`);
    assert.match(String(api.json.error || ''), /GUIDE/, `接口错误文案应点名 GUIDE（实际：${JSON.stringify(api.json)}）`);
  }
  // 预期 2：被拒绝的保留名不能改写自定义文档清单
  const after = JSON.parse(f.environment.fs.readTextFile(i_versionFile(id))).customDocs ?? [];
  assert.deepEqual(after, before, '接口拒绝后 customDocs 应保持不变');
  // 预期 3：清单里仍只有标准 GUIDE.md 一份，不出现自定义形态的 GUIDE_en.md
  assert.equal(await f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'GUIDE.md' }).count(), 1, '清单里应仍只有一份标准 GUIDE.md');
  assert.equal(await f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'GUIDE_en.md' }).count(), 0, '默认语言清单不应出现 GUIDE_en.md');
});

/**
 * 场景：带教程计划里自定义文档与教程共存，GUIDE 随语言集扩缩往返后行集合与 customDocs 保持一致。
 * 输入：【界面】添加自定义文档 MIGRATION；语言集 cn,en → cn,en,ja → 缩回 cn,en。
 * 预期：MIGRATION 以自定义身份入清单并登记进 customDocs（GUIDE 不入）；扩出 GUIDE_ja.md；
 * 缩回后 GUIDE_ja.md 消失而 GUIDE.md / GUIDE_en.md / MIGRATION.md 仍在，表头总数随之变化。
 * 单号：REQ-20261201-008 SPEC-01（教程与自定义文档共存、语言集往返）。
 */
test('SC-GUIDE-08 自定义文档与教程共存且语言集往返后清单一致', async function test_SC_GUIDE_08_自定义文档与教程共存且语言集往返后清单一致(t) {
  // 输入：带教程计划（默认 cn,en），添加自定义文档 MIGRATION
  const { f, id } = await f_createGuideVersion(t);
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('MIGRATION');
  await f.page.locator('[data-doc-add-confirm]').click();
  // 预期 1：MIGRATION.md 入中文清单且带自定义标识，customDocs 只登记 MIGRATION、不含 GUIDE
  await expect(f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'MIGRATION.md' }), '自定义文档应入清单').toBeVisible();
  assert.ok(await f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'MIGRATION.md' }).locator('.bld-doc-custom-tag, [data-doc-rm]').count() >= 1, 'MIGRATION 行应带自定义标识或移除按钮');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(id))).customDocs, ['MIGRATION'], 'customDocs 应只登记 MIGRATION');
  // 预期 2：语言集扩为 cn,en,ja 后 GUIDE_ja.md 与 MIGRATION_ja.md 都展开（非激活面板 hidden，按行文本断言）
  await f.page.locator('#bldDocLangs').fill('cn,en,ja');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('[data-doc-lang="ja"]'), '日文页签展开').toBeVisible();
  assert.ok((await f_rowNames(f.page, 'ja')).includes('GUIDE_ja.md'), `日文组应展开 GUIDE_ja.md（实际：${JSON.stringify(await f_rowNames(f.page, 'ja'))}）`);
  assert.ok((await f_rowNames(f.page, 'ja')).includes('MIGRATION_ja.md'), '日文组应展开 MIGRATION_ja.md');
  // 输入：语言集缩回 cn,en
  await f.page.locator('#bldDocLangs').fill('cn,en');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('[data-doc-lang="ja"]'), '日文页签随缩回收起').toHaveCount(0);
  // 预期 3：缩回后 GUIDE_ja.md 随组收起，而 GUIDE.md / GUIDE_en.md / MIGRATION.md 均保持
  assert.deepEqual(await f_rowNames(f.page, 'cn'), ['README.md', 'GUIDE.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md', 'MIGRATION.md'], '缩回语言集后中文清单应保持 README 后 GUIDE 再接标准类与自定义文档');
  assert.ok((await f_rowNames(f.page, 'en')).includes('GUIDE_en.md'), '缩回后英文组应保留 GUIDE_en.md');
  assert.ok((await f_rowNames(f.page, 'en')).includes('MIGRATION_en.md'), '缩回后英文组应保留 MIGRATION_en.md');
  // 预期 4：往返后 customDocs 仍只含 MIGRATION，表头总数 13（中文 7 + 英文 6）
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(id))).customDocs, ['MIGRATION'], '语言集往返不得改动 customDocs');
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /文件（13 ·/, '往返后表头文件总数应为 13');
});

/**
 * 场景：审核进度随版本计划持久化——只审五份默认文档后刷新，GUIDE 缺口与 5/6 计数保持；
 * 审核 GUIDE 后 6/6 且翻译解锁，无需重审其它文档。
 * 输入：【界面】审核五份默认文档（不审 GUIDE）→ 刷新重进 → 审核 GUIDE.md。
 * 预期：刷新后表头「默认语言 5/6 已审核」、翻译 / 提交仍禁用且 title 点名 GUIDE.md；
 * 审核 GUIDE 后表头 6/6、翻译解锁。
 * 单号：REQ-20261201-008 SPEC-03-1（审核计数与缺口持久化——SC-GUIDE-03 未覆盖刷新路径）。
 */
test('SC-GUIDE-09 审核缺口与计数刷新后保持', async function test_SC_GUIDE_09_审核缺口与计数刷新后保持(t) {
  // 输入：带教程计划，六份默认文档在盘；只审核五份默认文档（不审 GUIDE）
  const { f, id } = await f_createGuideVersion(t, { seed(fs) {
    f_seedDocs(fs, ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE', 'GUIDE']);
  } });
  await f_approve(f, f_DEFAULT_FILES);
  // 输入：刷新页面重进该计划文档步骤
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').first(), '刷新后文档清单就位').toHaveText('README.md');
  // 预期 1：刷新后审核进度保持——表头 5/6，翻译 / 提交仍禁用且缺口点名 GUIDE.md
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /默认语言 5\/6 已审核/, '刷新后表头应显示默认语言 5/6 已审核');
  const translateBtn = f.page.locator('[data-pf-translate]');
  await expect(translateBtn, '刷新后翻译按钮仍禁用').toHaveAttribute('aria-disabled', 'true');
  assert.equal(await f.page.locator('[data-pf-commit]').getAttribute('aria-disabled'), 'true', '刷新后提交按钮仍禁用');
  assert.match(await translateBtn.getAttribute('title'), /GUIDE\.md/, `刷新后缺口提示应仍点名 GUIDE.md（实际：${await translateBtn.getAttribute('title')}）`);
  // 输入：审核 GUIDE.md
  await f_approve(f, ['GUIDE.md']);
  // 预期 2：审核 GUIDE 后表头 6/6、翻译解锁，其它文档无需重审
  await expect(translateBtn, '审核 GUIDE 后翻译解锁').not.toHaveAttribute('aria-disabled', 'true');
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /默认语言 6\/6 已审核/, '审核 GUIDE 后表头应为默认语言 6/6 已审核');
});
