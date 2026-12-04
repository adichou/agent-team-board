// 文档与翻译增加 API 文档检测（REQ-20261201-006）浏览器功能用例：真实页面 + 真实 atb 命令行 + 生产前后端，
// 环境边界全部经 litenvi-node 门面（文件走 lite-fs 内存卷，Git 走 lite-child_process 的 git 命令）。
// 项目数据（package.json、入口文件、bin 命令、scripts/tests 子目录）一律经 seed 写进项目根（初始条件），
// AI 的对比结论一律经真实命令 atb apidocs 回执产生，AI 的改稿一律经 Agent 工具写初稿文件产生，
// 不手写运行账本、不 Mock 任何自研业务函数。
// 覆盖面：页面检测清单（含「未检测到」空态与非 Node 注明）、查漏补缺提示词与不进总结、差异回执与卡片展示、
// 人工确认持久化、定稿加入发布文档（含语言变体）、随文档合并入库。用例注释格式：用例上方「场景 / 输入 / 预期」；
// 断言按「预期 1/2/…」逐条注释。本单分析阶段（业务未实现）：以下用例当前必须真实红灯——
// API 接口文档块与 atb apidocs 尚不存在，断言落在 node:assert 的决定性断言上。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openDocuments, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_DEFAULT_FILES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
const f_ID = i_VERSION.id;
const f_EXPORT_ENTRY = 'lib/index.mjs';
const f_DRAFT_DIR = path.join(i_PROJECT_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions', f_ID, 'api-docs');
// 差异回执固定样本：两条缺失 + 一条多余，全部针对 API-export.md
const f_ISSUES = [
  { file: 'API-export.md', type: '缺失', symbol: 'i_verifySpecMapping', plan: '补：入参 readme、cases 说明', note: '入参未写明' },
  { file: 'API-export.md', type: '缺失', symbol: 'i_readAnalysisDocumentsAt', plan: '补一节：读取条目分析文档', note: '整个函数未收录' },
  { file: 'API-export.md', type: '多余', symbol: 'i_oldEntry', plan: '删掉该条目整节', note: '代码里已删除' },
];

// 新界面块的定位器（REQ-20261201-006 界面设计约定的 data / class 钩子；本单尚未实现时 count 为 0，由 node:assert 报红灯）
const f_block = (page) => page.locator('section.bld-docs-api');
const f_rows = (page) => f_block(page).locator('.bld-api-row');
const f_rowNames = (page) => f_rows(page).locator('.bld-api-name').allInnerTexts();
const f_rowStates = (page) => f_rows(page).locator('.bld-api-state').allInnerTexts();
const f_startBtn = (page) => page.locator('[data-pf-apidocs]');
const f_cards = (page) => f_block(page).locator('.bld-api-issue');
const f_cardTypes = (page) => f_cards(page).locator('.bld-api-type').allInnerTexts();
const f_pending = (page) => f_block(page).locator('.bld-docs-api-count').innerText();
// 提示词预览框：与 AI 总结 / 技能核对的 promptBox 同型，按复制按钮区分归属
const f_apiBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-apiprompt]) textarea.bld-docs-prompt');
const f_summaryBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');

/** 输入：promptBox 默认折叠，展开摘要行后返回提示词正文。 */
async function f_promptText(box) {
  const details = box.locator('xpath=ancestor::details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  await box.waitFor({ state: 'visible' });
  return box.inputValue();
}

/** 输入：项目根播种一份 Node 项目——package.json（exports + bin）、JS 入口（两个公开导出，其一无 JSDoc）、
 * 两个 bin 命令（demo 正常输出 help、demo-bad 的 help 失败）、两个检测子目录。wipe 为真时先删 package.json 的干扰不存在——内存卷全新，无需清理。 */
function f_seedApiProject(fs) {
  const write = (rel, text) => {
    fs.mkdirSync(`${i_PROJECT_ROOT}/${rel.slice(0, rel.lastIndexOf('/'))}`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, text);
  };
  write('package.json', JSON.stringify({ name: 'demo', version: '1.0.0', bin: { demo: 'bin/demo', 'demo-bad': 'bin/demo-bad' }, exports: { '.': `./${f_EXPORT_ENTRY}` } }));
  write(f_EXPORT_ENTRY, [
    '// 外部：校验规格映射。',
    'export function verifyMapping(readme, cases) { return Boolean(readme && cases); }',
    '/** 求两数之和。',
    ' * @param {number} a 加数。',
    ' * @param {number} b 被加数。',
    ' * @returns {number} 两数之和。',
    ' */',
    'export function add(a, b) { if (typeof a !== "number") throw new Error("a 必须是数字"); return a + b; }',
    '',
  ].join('\n'));
  write('bin/demo', '#!/usr/bin/env node\nif (process.argv.includes("--help")) { console.log("用法：demo <名字>\\n参数：名字 要打招呼的人\\n报错：名字为空时以退出码 2 结束"); process.exit(0); }\nconsole.log("hello");\n');
  write('bin/demo-bad', '#!/usr/bin/env node\nif (process.argv.includes("--help")) process.exit(1);\nconsole.log("bad");\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests/export`, { recursive: true });
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests/bin`, { recursive: true });
}

/** 输入：进入「文档与翻译」的版本世界。api 为 'both'（默认，播种完整 Node 项目）/ 'none'（有 package.json 无子目录）/ 'nonode'（无 package.json）。 */
async function f_openWithApi(t, api = 'both', options = {}) {
  const { seed = () => {}, ...rest } = options;
  return i_openDocuments(t, { ...rest, seed(fs) {
    if (api === 'both') f_seedApiProject(fs);
    if (api === 'none') fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0' }));
    seed(fs);
  } });
}

/** 输入：审查对话框中逐文件通过给定文件的审核（页签名 = 文件名去 .md）。 */
async function f_approve(f, files) {
  await f.page.locator('[data-pf-review]').click();
  await expect(f.page.locator('#bldReviewWrap'), "审查对话框打开：#bldReviewWrap").toBeVisible();
  for (const file of files) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), `文件审核通过：${file}`).toContainText('已审核');
  }
  await f.page.locator('[data-review-close]').first().click();
}

/** 输入：刷新页面并重进「文档与翻译」，等发布流程数据就位后返回（新界面块由调用方用 node:assert 断言）。 */
async function f_reenter(f, id) {
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), '重进 docs 步骤：发布流程数据就位').toBeEnabled();
}

/** 输入：模拟 AI 经命令行启动查漏补缺并回执差异（默认收尾）。 */
async function f_agentStartAndReport(agent, { finish = true, count = f_ISSUES.length } = {}) {
  const started = await agent.json(['apidocs', 'start', '--id', f_ID]);
  for (const issue of f_ISSUES.slice(0, count)) {
    await agent.call(['apidocs', 'issue', started.runId, '--file', issue.file, '--type', issue.type, '--symbol', issue.symbol, '--new', issue.plan, '--note', issue.note]);
  }
  if (finish) await agent.call(['apidocs', 'done', started.runId, '--summary', `发现 ${count} 处差异`]);
  return started.runId;
}

/** 输入：在项目根执行一条 git 命令并断言成功，返回去空白后的输出。 */
function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

/** 输入：装配「已合并版本 + 一个关联条目 + 语言集仅 cn + 五份默认语言文档（尚未入 Git）+ 完整 Node 项目（已在 main 基线里）」，
 * 当前分支 dev，进入文档与翻译。 */
async function f_openMergeable(t) {
  const a = i_item(1, { status: 'done' });
  return f_openWithApi(t, 'both', {
    ...i_boardData({ items: [a] }),
    version: { items: [{ itemId: a.id, commits: ['01'.repeat(20)] }], langs: ['cn'] },
    git: false,
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'base.txt', 'package.json', 'lib', 'bin', 'scripts']);
      f_git(['commit', '-m', '基线']);
      f_git(['switch', '-c', 'dev']);
    },
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线');
    },
  });
}

/** 输入：五份默认文档与接口文档全部审核后点 ⑤ 提交，等提示「文档已提交」。 */
async function f_commitDocs(f) {
  await f_approve(f, [...f_DEFAULT_FILES, 'API-export.md', 'API-bin.md']);
  await expect(f.page.locator('[data-pf-commit]'), "全部审核后提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
}

/**
 * 场景：检测出 export 与 bin 时页面出现「API 接口文档」块并列出两行；没有子目录时注明空态；非 Node 项目注明跳过；
 * API 文档不混进发布文档清单；技能文档块不受影响。
 * 输入：【文件】三个世界——完整 Node 项目 / 只有 package.json / 什么都没有；【界面】进入文档与翻译看块。
 * 预期：完整世界块标题旁检测摘要为「检测到 JS 接口与命令行接口」，两行文件名依次 API-export.md / API-bin.md，
 *      状态都是「初稿未生成」，且发布文档列表仍是五份、表头仍「文件（9 ·」，技能块照常渲染；
 *      空态世界注明「未检测到 scripts/tests/export 与 scripts/tests/bin」且无「AI 查漏补缺」按钮；
 *      非 Node 世界注明「非 Node 项目，不做接口文档检测」且无按钮。
 * 单号：REQ-20261201-006 SPEC-01、SPEC-01-1、SPEC-10、SPEC-04。
 */
test('SC-API-05 页面检测清单与空态', async function test_SC_API_05_页面检测清单与空态(t) {
  // 输入：完整 Node 项目世界，进入文档与翻译
  const f = await f_openWithApi(t, 'both');
  // 预期 1：「API 接口文档」块出现，检测摘要点名两类接口
  assert.equal(await f_block(f.page).count(), 1, '文档与翻译页应有「API 接口文档」块');
  assert.match(await f_block(f.page).locator('.bld-api-detect').innerText(), /检测到 JS 接口与命令行接口/, '检测摘要应说明检测出两类接口');
  // 预期 2：两行文件按 export → bin 排列，初始状态「初稿未生成」
  assert.deepEqual(await f_rowNames(f.page), ['API-export.md', 'API-bin.md'], '块内应恰有 API-export.md 与 API-bin.md 两行');
  assert.deepEqual(await f_rowStates(f.page), ['初稿未生成', '初稿未生成'], '未生成初稿时每行状态应为「初稿未生成」');
  // 预期 3：API 文档不混进发布文档清单——行与总数都不变（4 类 × 2 语言 + LICENSE = 9）
  assert.deepEqual(await f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').allInnerTexts(), f_DEFAULT_FILES, '中文发布文档清单不应混入接口文档');
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /文件（9 ·/, '表头文件总数不应把接口文档算进去');
  // 预期 4：技能文档块照常渲染（既有流程不变）
  assert.equal(await f.page.locator('section.bld-docs-skills').count(), 1, '技能文档块应照常存在');
  // 输入：只有 package.json、无子目录的世界
  const bare = await f_openWithApi(t, 'none');
  // 预期 5：空态注明未检测到，无查漏补缺按钮
  assert.equal(await f_block(bare.page).count(), 1, '没有子目录时也应渲染 API 接口文档块（空态说明）');
  assert.match(await f_block(bare.page).innerText(), /未检测到 scripts\/tests\/export 与 scripts\/tests\/bin/, '空态应注明未检测到子目录');
  assert.equal(await f_startBtn(bare.page).count(), 0, '空态不应出现「AI 查漏补缺」按钮');
  // 输入：没有 package.json 的世界（非 Node）
  const nonode = await f_openWithApi(t, 'nonode');
  // 预期 6：注明非 Node 项目跳过，无按钮，不报错
  assert.equal(await f_block(nonode.page).count(), 1, '非 Node 项目也应渲染 API 接口文档块（注明跳过）');
  assert.match(await f_block(nonode.page).innerText(), /非 Node 项目，不做接口文档检测/, '非 Node 项目应注明跳过原因');
  assert.equal(await f_startBtn(nonode.page).count(), 0, '非 Node 项目不应出现「AI 查漏补缺」按钮');
});

/**
 * 场景：「AI 查漏补缺」按钮生成初稿并给出与命令行同口径的提示词；初稿与接口文档不进 AI 总结提示词。
 * 输入：【界面】点「AI 查漏补缺」读预览框提示词；点「① AI 总结」读总结提示词。
 * 预期：按钮点击后预览框出现，提示词含两份初稿文件、比对范围、issue/done/fail 回执命令原文与只读对比约束；
 *      总结提示词没有任何含 API-export.md / API-bin.md 的行；项目根不出现 API-export.md / API-bin.md 文件。
 * 单号：REQ-20261201-006 SPEC-05、SPEC-04。
 */
test('SC-API-06 查漏补缺提示词与不进总结', async function test_SC_API_06_查漏补缺提示词与不进总结(t) {
  // 输入：完整 Node 项目世界，进入文档与翻译，点「AI 查漏补缺」
  const f = await f_openWithApi(t, 'both');
  const btn = f_startBtn(f.page);
  assert.equal(await btn.count(), 1, '检测到接口文档时应有「AI 查漏补缺」按钮');
  await btn.click();
  // 预期 1：预览框出现，提示词与命令行同口径
  await expect(f_apiBox(f), "查漏补缺提示词展示框出现：f_apiBox(f)").toBeAttached();
  const text = await f_promptText(f_apiBox(f));
  for (const piece of ['API-export.md', 'API-bin.md', '比对范围', 'atb apidocs issue <执行编号> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"', 'atb apidocs done <执行编号> --summary "<一两句要点>"', 'atb apidocs fail <执行编号> --reason "<短句原因>"', '只读对比：不改初稿、不改源码、不提交任何文件']) {
    assert.ok(text.includes(piece), `查漏补缺提示词应含「${piece}」`);
  }
  // 预期 2：初稿是底稿——项目根不出现接口文档文件
  assert.equal(await f.page.evaluate((p) => Promise.all(['API-export.md', 'API-bin.md'].map((n) => fetch(`/api/build/docs?id=${p}&file=${n}`).then((r) => r.status))), f_ID).then((codes) => codes.every((c) => c === 400)), true, '接口文档未定稿时不应作为发布文档可读（接口 400）');
  // 输入：点「① AI 总结」看总结提示词
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "总结提示词展示框出现：f_summaryBox(f)").toBeAttached();
  const sumText = await f_promptText(f_summaryBox(f));
  // 预期 3：总结提示词不含接口文档（初稿不进 AI 总结）
  assert.equal(sumText.split('\n').filter((line) => line.includes('API-export.md') || line.includes('API-bin.md')).length, 0, `总结提示词不应出现接口文档（实际命中：${sumText.split('\n').filter((line) => line.includes('API-')).join(' | ')}）`);
});

/**
 * 场景：Agent 经命令行启动并逐条回执差异，页面清单实时反映；收尾后不能再回执（命令行拒绝已在 CLI 用例覆盖）；
 * 中断有反馈和重试入口。
 * 输入：【Agent】start 后回执两条缺失、一条多余；【界面】刷新重进看清单；done 后刷新；新一轮 start + fail 后刷新。
 * 预期：进行中显示「已回执 3 条差异」与三张卡（类型章 缺失/缺失/多余、接口名、说明、方案原文）；计数「待确认 3 处」；
 *      行状态 API-export.md「有 3 处待确认」、API-bin.md「对比中」；done 后状态「已完成」、API-bin.md 行「无差异」；
 *      中断后显示原因与「重试 AI 查漏补缺」按钮。
 * 单号：REQ-20261201-006 SPEC-06。
 */
test('SC-API-07 差异回执与清单展示', async function test_SC_API_07_差异回执与清单展示(t) {
  // 输入：完整世界；Agent 启动并回执三条差异（先不收尾）
  const f = await f_openWithApi(t, 'both');
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const openRunId = await f_agentStartAndReport(agent, { finish: false });
  await f_reenter(f, f_ID);
  // 预期 1：进行中提示 + 已回执条数
  assert.match(await f_block(f.page).innerText(), /API 文档查漏补缺进行中[\s\S]*已回执 3 条差异/, '进行中应显示进度与已回执条数');
  // 预期 2：三张差异卡按回执顺序展示类型、接口名、说明与方案
  assert.deepEqual(await f_cardTypes(f.page), ['缺失', '缺失', '多余'], '差异卡类型应按回执顺序显示');
  const firstText = await f_cards(f.page).nth(0).innerText();
  assert.ok(firstText.includes('i_verifySpecMapping') && firstText.includes('入参未写明'), `首条差异应显示接口名与说明（实际：${firstText}）`);
  assert.ok(firstText.includes('补：入参 readme、cases 说明'), '差异卡应显示修改方案原文');
  // 预期 3：计数与行状态
  assert.match(await f_pending(f.page), /待确认 3 处/, '应显示待确认 3 处');
  assert.deepEqual(await f_rowStates(f.page), ['有 3 处待确认', '对比中'], 'API-export.md 三条未决断为「有 3 处待确认」；API-bin.md 无差异且未收尾为「对比中」');
  // 输入：Agent 收尾第一轮（SPEC-05-1 单例门禁：未收尾不允许开新一轮），再开新一轮并回执收尾
  await agent.call(['apidocs', 'done', openRunId, '--summary', '发现 3 处差异']);
  const agent2 = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_agentStartAndReport(agent2);
  await f_reenter(f, f_ID);
  // 预期 4：完成后提示，差异卡保留，API-bin.md 行为「无差异」
  assert.match(await f_block(f.page).innerText(), /API 文档查漏补缺已完成/, '收尾后应显示已完成');
  assert.equal(await f_cards(f.page).count(), 3, '完成后差异卡应保留');
  assert.deepEqual(await f_rowStates(f.page), ['有 3 处待确认', '无差异'], '收尾后无差异的行应为「无差异」');
  // 输入：新一轮被 Agent 中断
  const again = await agent2.json(['apidocs', 'start', '--id', f_ID]);
  await agent2.call(['apidocs', 'fail', again.runId, '--reason', '读取入口文件失败']);
  await f_reenter(f, f_ID);
  // 预期 5：中断显示原因与重试入口
  assert.match(await f_block(f.page).innerText(), /API 文档查漏补缺中断：读取入口文件失败/, '中断应显示原因');
  assert.equal(await f_block(f.page).locator('[data-api-retry]').count(), 1, '中断后应有「重试 AI 查漏补缺」按钮');
});

/**
 * 场景：人工逐条接受 / 拒绝差异方案，决断刷新后不丢；「全部采纳建议」一次处理剩余；非法决断被服务端拒绝。
 * 输入：【Agent】回执三条并收尾；【界面】接受第 1 条、拒绝第 2 条，刷新；点「全部采纳建议」；
 *      【接口】对越界序号、非接口文件、非法 decision 发决断请求。
 * 预期：每步后计数与状态章正确；刷新后决断保留；全部采纳后计数归零；三种非法决断都返回 400。
 * 单号：REQ-20261201-006 SPEC-07、SPEC-07-1。
 */
test('SC-API-08 人工确认与决断持久化', async function test_SC_API_08_人工确认与决断持久化(t) {
  // 输入：完整世界；Agent 回执三条并收尾
  const f = await f_openWithApi(t, 'both');
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const runId = await f_agentStartAndReport(agent);
  await f_reenter(f, f_ID);
  // 预期 1：三条都待处理，接受 / 拒绝按钮齐备
  await expect(f_cards(f.page), '差异卡就位').toHaveCount(3);
  assert.equal(await f_cards(f.page).locator('[data-api-accept]').count(), 3, '每条待处理差异都应有接受按钮');
  assert.equal(await f_cards(f.page).locator('[data-api-reject]').count(), 3, '每条待处理差异都应有拒绝按钮');
  // 输入：接受第 1 条、拒绝第 2 条
  await f.page.locator(`[data-api-accept="API-export.md|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受一条后计数：() => f_pending(f.page)" }).toContain('待确认 2 处');
  await f.page.locator(`[data-api-reject="API-export.md|1"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "拒绝一条后计数：() => f_pending(f.page)" }).toContain('待确认 1 处');
  // 预期 2：状态章与按钮——已决断的两条显示状态章且不再有按钮
  assert.match(await f_cards(f.page).nth(0).innerText(), /已接受/, '第 1 条应显示已接受');
  assert.match(await f_cards(f.page).nth(1).innerText(), /已拒绝/, '第 2 条应显示已拒绝');
  assert.equal(await f_cards(f.page).locator('[data-api-accept]').count(), 1, '已决断的差异不再有接受按钮');
  // 输入：刷新重进
  await f_reenter(f, f_ID);
  await expect(f_cards(f.page), '刷新后差异卡就位').toHaveCount(3);
  // 预期 3：决断随运行账本持久化，刷新后不丢
  assert.match(await f_pending(f.page), /待确认 1 处/, '刷新后计数应保持');
  assert.match(await f_cards(f.page).nth(0).innerText(), /已接受/, '刷新后第 1 条仍为已接受');
  assert.match(await f_cards(f.page).nth(1).innerText(), /已拒绝/, '刷新后第 2 条仍为已拒绝');
  // 输入：点「全部采纳建议」
  await f.page.locator('[data-api-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "全部采纳后计数：() => f_pending(f.page)" }).toContain('待确认 0 处');
  // 预期 4：剩余一条变为已接受
  assert.match(await f_cards(f.page).nth(2).innerText(), /已接受/, '全部采纳后剩余差异应为已接受');
  // 输入：绕过页面直接对越界序号、非接口文件、非法值发决断
  const api = await f.page.evaluate(async (run) => {
    const post = (body) => fetch('/api/build/docs-api/decision', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'BLD-20261008-001', runId: run, ...body }) })
      .then(async (r) => ({ status: r.status, body: await r.json() }));
    return {
      outOfRange: await post({ file: 'API-export.md', idx: 9, decision: 'accepted' }),
      notApi: await post({ file: 'README.md', idx: 0, decision: 'rejected' }),
      badDecision: await post({ file: 'API-export.md', idx: 0, decision: 'maybe' }),
    };
  }, runId);
  // 预期 5：三种非法决断都被服务端拒绝（400）
  assert.equal(api.outOfRange.status, 400, `越界序号应被拒绝（实际 ${api.outOfRange.status}：${JSON.stringify(api.outOfRange.body)}）`);
  assert.equal(api.notApi.status, 400, `非接口文档文件的决断应被拒绝（实际 ${api.notApi.status}：${JSON.stringify(api.notApi.body)}）`);
  assert.equal(api.badDecision.status, 400, `非法决断值应被拒绝（实际 ${api.badDecision.status}：${JSON.stringify(api.badDecision.body)}）`);
});

/**
 * 场景：全部决断后生成改稿提示词（含已确认方案清单），AI 改初稿后定稿把改后的初稿写入项目根并登记为发布文档，
 * 语言变体随语言集展开；重复定稿不重复登记。
 * 输入：【Agent】回执三条并收尾；【界面】全部采纳、点「生成改稿提示词」读提示词；【Agent】按方案改初稿文件（工具写盘）；
 *      【界面】点「定稿并加入发布文档」；看文件列表与项目根文件。
 * 预期：改稿提示词含「已确认的修改方案清单」、三条方案与「只改初稿」约束；定稿后项目根 API-export.md 含 AI 补写的方案文字
 *      且 API-bin.md 存在；发布文档列表（cn 页签）出现 API-export.md 与 API-bin.md 两行，en 页签出现 _en 变体两行；
 *      定稿按钮消失（行状态「已加入发布文档」）；再触发定稿不重复登记（列表行数不变）。
 * 单号：REQ-20261201-006 SPEC-08。
 */
test('SC-API-09 定稿加入发布文档与语言变体', async function test_SC_API_09_定稿加入发布文档与语言变体(t) {
  // 输入：完整世界（语言集 cn,en）；Agent 回执三条并收尾
  const f = await f_openWithApi(t, 'both');
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_agentStartAndReport(agent);
  await f_reenter(f, f_ID);
  // 输入：全部采纳后生成改稿提示词
  await f.page.locator('[data-api-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "全部采纳后计数：() => f_pending(f.page)" }).toContain('待确认 0 处');
  const draftPromptBtn = f.page.locator('[data-api-draft-prompt]');
  assert.equal(await draftPromptBtn.count(), 1, '有已接受差异且全部决断后应有「生成改稿提示词」按钮');
  await draftPromptBtn.click();
  await expect(f_apiBox(f), "改稿提示词展示框出现：f_apiBox(f)").toBeAttached();
  const prompt = await f_promptText(f_apiBox(f));
  // 预期 1：改稿提示词含已确认方案清单、三条方案与只改初稿约束
  assert.ok(prompt.includes('已确认的修改方案清单'), '改稿提示词应含已确认的修改方案清单');
  for (const issue of f_ISSUES) {
    assert.ok(prompt.includes(issue.symbol) && prompt.includes(issue.plan), `改稿提示词应含「${issue.symbol}」的方案「${issue.plan}」`);
  }
  assert.ok(prompt.includes('只改初稿：不修改源码，不提交任何文件'), '改稿提示词应含只改初稿约束');
  // 输入：AI 按方案改初稿（Agent 工具写初稿文件——runtime 运行目录，守卫放行；宿主 Write 先读后写）
  await agent.read(`${f_DRAFT_DIR}/API-export.md`);
  agent.write(`${f_DRAFT_DIR}/API-export.md`, '# API 参考 — JS 接口\n\n## verifyMapping\n\n补：入参 readme、cases 说明\n');
  // 输入：点「定稿并加入发布文档」
  await f.page.locator('[data-api-finalize]').click();
  await expect(f.page.locator('#toast'), "定稿完成提示：#toast").toContainText('已加入发布文档');
  // 预期 2：定稿把改后的初稿内容写入项目根，API-bin.md 一并写入
  const finalized = f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/API-export.md`);
  assert.ok(finalized.includes('补：入参 readme、cases 说明'), `定稿应写入改后的初稿内容（实际：${finalized}）`);
  assert.equal(f.environment.fs.exists(`${i_PROJECT_ROOT}/API-bin.md`), true, 'API-bin.md 应一并定稿写入项目根');
  // 预期 3：发布文档列表出现接口文档（cn 页签默认语言份 + en 页签语言变体）
  const cnNames = await f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').allInnerTexts();
  assert.ok(cnNames.includes('API-export.md') && cnNames.includes('API-bin.md'), `中文列表应含接口文档（实际：${cnNames.join('、')}）`);
  const enNames = await f.page.locator('#bldDocPanel_en .bld-doc-row .bld-doc-fname').allInnerTexts();
  assert.ok(enNames.includes('API-export_en.md') && enNames.includes('API-bin_en.md'), `英文列表应含语言变体（实际：${enNames.join('、')}）`);
  // 预期 4：定稿按钮消失，行状态「已加入发布文档」
  assert.equal(await f.page.locator('[data-api-finalize]').count(), 0, '定稿后不应再有定稿按钮');
  assert.deepEqual(await f_rowStates(f.page), ['已加入发布文档', '已加入发布文档'], '定稿后每行状态应为「已加入发布文档」');
  // 输入：重复触发定稿（接口兜底，防重复登记）
  const again = await f.page.evaluate(() => fetch('/api/build/docs-api/finalize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'BLD-20261008-001' }) }).then(async (r) => ({ status: r.status, body: await r.json() })));
  // 预期 5：重复定稿被拒（已加入发布文档），列表不重复登记
  assert.equal(again.status, 400, `重复定稿应被拒绝（实际 ${again.status}：${JSON.stringify(again.body)}）`);
  const cnAgain = await f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').allInnerTexts();
  assert.equal(cnAgain.filter((n) => n === 'API-export.md').length, 1, '重复定稿不应在列表重复登记接口文档');
});

/**
 * 场景：定稿后的接口文档按发布文档流程审核、随「文档合并」与其他发布文档一起提交并入 main。
 * 输入：【Git】main 基线、当前 dev、语言集 cn；【Agent】回执一条并收尾；【界面】采纳、AI 改初稿、定稿、审核七份并 ⑤ 提交；
 *      进「文档合并」点「文档合并入 main」。
 * 预期：main 头一笔为「docs: 发布文档 <计划号>」；main 里 API-export.md 含 AI 补写的方案文字、API-bin.md 存在；
 *      dev 工作区的两个接口文档文件同步存在；无需单独的接口文档提交。
 * 单号：REQ-20261201-006 SPEC-09、SPEC-08。
 */
test('SC-API-10 定稿后随文档合并入库', async function test_SC_API_10_定稿后随文档合并入库(t) {
  // 输入：可合并世界；Agent 回执一条并收尾
  const f = await f_openMergeable(t);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_agentStartAndReport(agent, { count: 1 });
  await f_reenter(f, f_ID);
  // 输入：采纳 → AI 改初稿 → 定稿
  await f.page.locator('[data-api-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "采纳后计数：() => f_pending(f.page)" }).toContain('待确认 0 处');
  await agent.read(`${f_DRAFT_DIR}/API-export.md`);
  agent.write(`${f_DRAFT_DIR}/API-export.md`, '# API 参考 — JS 接口\n\n补一节：读取条目分析文档\n');
  await f.page.locator('[data-api-finalize]').click();
  await expect(f.page.locator('#toast'), "定稿完成提示：#toast").toContainText('已加入发布文档');
  // 输入：审核五份默认文档与两份接口文档后提交，进文档合并执行
  await f_commitDocs(f);
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "合并完成提示：#toast").toContainText('文档已合并入 main');
  // 预期 1：dev 头一笔是发布文档提交（接口文档随同一笔，没有单独的接口文档提交）
  assert.equal(f_git(['log', 'dev', '-1', '--format=%s']), `docs: 发布文档 ${f_ID}`, 'dev 头应为发布文档提交');
  // 预期 2：main 上接口文档与其他发布文档一起入库
  const mainExport = f_git(['show', `main:API-export.md`]);
  assert.ok(mainExport.includes('补一节：读取条目分析文档'), `main 里的 API-export.md 应含改稿内容（实际：${mainExport}）`);
  assert.equal(f_git(['show', 'main:API-bin.md']).length > 0, true, 'main 里应有 API-bin.md');
  // 预期 3：dev 工作区两个接口文档文件同步存在
  assert.equal(f.environment.fs.exists(`${i_PROJECT_ROOT}/API-export.md`), true, 'dev 工作区应有 API-export.md');
  assert.equal(f.environment.fs.exists(`${i_PROJECT_ROOT}/API-bin.md`), true, 'dev 工作区应有 API-bin.md');
  // 预期 4：没有单独的「接口文档」提交
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.includes('接口文档')).length, 0, '接口文档不应有单独提交');
});

/**
 * 场景：中断后点「重试 AI 查漏补缺」开新一轮——提示词重新给出，上一轮的差异与已接受的决断不带入。
 * 输入：【Agent】第一轮回执三条并收尾；【界面】全部采纳（决断入账）；
 *      【Agent】新一轮 start 后 fail 中断；【界面】刷新重进、点重试按钮。
 * 预期：中断态显示重试按钮；点重试后查漏补缺提示词展示框出现，块内回到进行中且「已回执 0 条差异」，
 *      旧差异卡全部消失、计数从「待确认 0 处」重新开始（旧决断不带入）。
 * 单号：REQ-20261201-006 SPEC-05-1。
 */
test('SC-API-14 中断后重试开新一轮且旧决断不带入', async function test_SC_API_14_中断后重试开新一轮且旧决断不带入(t) {
  // 输入：完整世界；第一轮回执三条并收尾，人工全部采纳
  const f = await f_openWithApi(t, 'both');
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_agentStartAndReport(agent);
  await f_reenter(f, f_ID);
  await f.page.locator('[data-api-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "全部采纳后计数：() => f_pending(f.page)" }).toContain('待确认 0 处');
  // 输入：Agent 开新一轮并中断
  const again = await agent.json(['apidocs', 'start', '--id', f_ID]);
  await agent.call(['apidocs', 'fail', again.runId, '--reason', '读取入口文件失败']);
  await f_reenter(f, f_ID);
  // 预期 1：中断态显示重试按钮
  assert.equal(await f_block(f.page).locator('[data-api-retry]').count(), 1, '中断后应有「重试 AI 查漏补缺」按钮');
  // 输入：点重试
  await f_block(f.page).locator('[data-api-retry]').click();
  // 预期 2：新一轮启动，查漏补缺提示词展示框出现
  await expect(f_apiBox(f), "重试后提示词展示框出现：f_apiBox(f)").toBeAttached();
  // 预期 3：新一轮覆盖旧结论——旧差异卡与已接受决断不带入
  await expect(f_block(f.page), "新一轮应显示进行中且 0 条差异").toContainText('已回执 0 条差异');
  assert.equal(await f_cards(f.page).count(), 0, '新一轮不应保留上一轮差异卡');
  assert.match(await f_pending(f.page), /待确认 0 处/, '上一轮的决断不应带入新一轮计数');
});

/**
 * 场景：全部差异都被拒绝（没有已接受差异）时不出现「生成改稿提示词」，直接出现「定稿并加入发布文档」，
 * 定稿仍把初稿写入项目根并登记为发布文档。
 * 输入：【Agent】回执三条并收尾；【界面】逐条点「拒绝」直到计数归零；看按钮形态；点定稿。
 * 预期：全部拒绝后「生成改稿提示词」按钮不存在、「定稿并加入发布文档」按钮存在；定稿后项目根出现
 *      API-export.md 与 API-bin.md，行状态为「已加入发布文档」。
 * 单号：REQ-20261201-006 SPEC-07、SPEC-08。
 */
test('SC-API-15 全部拒绝时直接定稿', async function test_SC_API_15_全部拒绝时直接定稿(t) {
  // 输入：完整世界；Agent 回执三条并收尾
  const f = await f_openWithApi(t, 'both');
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_agentStartAndReport(agent);
  await f_reenter(f, f_ID);
  // 输入：逐条拒绝全部三条差异
  for (let i = 0; i < f_ISSUES.length; i++) {
    await f.page.locator(`[data-api-reject="API-export.md|${i}"]`).click();
    await expect.poll(() => f_pending(f.page), { message: `拒绝第 ${i + 1} 条后计数：() => f_pending(f.page)` }).toContain(`待确认 ${f_ISSUES.length - i - 1} 处`);
  }
  // 预期 1：没有已接受差异——不出现改稿提示词按钮，直接出现定稿按钮
  assert.equal(await f.page.locator('[data-api-draft-prompt]').count(), 0, '全部拒绝时不应有「生成改稿提示词」按钮');
  assert.equal(await f.page.locator('[data-api-finalize]').count(), 1, '全部拒绝时应直接出现「定稿并加入发布文档」按钮');
  // 输入：点定稿
  await f.page.locator('[data-api-finalize]').click();
  await expect(f.page.locator('#toast'), "定稿完成提示：#toast").toContainText('已加入发布文档');
  // 预期 2：定稿把初稿写入项目根并更新行状态
  assert.equal(f.environment.fs.exists(`${i_PROJECT_ROOT}/API-export.md`), true, '定稿应把 API-export.md 写入项目根');
  assert.equal(f.environment.fs.exists(`${i_PROJECT_ROOT}/API-bin.md`), true, '定稿应把 API-bin.md 写入项目根');
  assert.deepEqual(await f_rowStates(f.page), ['已加入发布文档', '已加入发布文档'], '定稿后每行状态应为「已加入发布文档」');
});
