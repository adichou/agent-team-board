// 文档与翻译增加 skills 文档检测（REQ-20261201-007）浏览器功能用例：真实页面 + 真实 atb 命令行 + 生产前后端，
// 环境边界全部经 litenvi-node 门面（文件走 lite-fs 内存卷，Git 走 lite-child_process 的 git 命令）。
// 技能文档一律经 seed 写进项目根 skills/（初始条件），AI 的核对结论一律经真实命令 atb skillscheck 回执产生，
// 不手写运行账本、不 Mock 任何自研业务函数。
// 覆盖面：检测清单（含「无技能」空态与非技能目录排除）、核对提示词与门禁、回执与清单展示、人工确认持久化、
// 不进总结 / 翻译、文档合并门禁、合并时应用改动并入库、原文变化时暂停。用例注释格式：用例上方「场景 / 输入 / 预期」；
// 断言按「预期 1/2/…」逐条注释。
// 修订（2026-12-14，REQ-20261208-002 授权）：已接受技能建议的应用触发点由「文档合并」改到「文档提交」——
// 点 ⑤ 提交时发布文档提交在前、技能文档提交紧随其后（相邻两笔），「文档合并」只把两笔提交重放进 main；
// 校验不过时整个提交失败（发布文档也不提交，REQ-20261208-002 接受时确认的默认做法第 1 条）；
// 提交不受技能核对门禁限制。SC-SKILL-06 / 07 / 10 / 11 的触发点改为提交（方法名不变，本单 test-cases.md
// 登记修订依据）；SC-SKILL-05 补「提交不受门禁限制」护栏断言；SC-SKILL-09 / 12 验证的是保留的门禁与
// 兜底路径（不在 dev 合并被拦、核对门禁），随 SPEC-03 保留不动。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openDocuments, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_DEFAULT_FILES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
const f_MAIN = 'skills/demo-skill/SKILL.md';
const f_GUIDE = 'skills/demo-skill/references/guide.md';
const f_OTHER = 'skills/other/SKILL.md';
// 检测清单的固定期望：技能名按字母序，技能内文档按路径字母序
const f_SKILL_PATHS = [f_MAIN, 'skills/demo-skill/examples/run.md', f_GUIDE, f_OTHER];
const f_ORIG = 'npm install demo';

// 与 build-docs-prompt 用例同口径：总结 promptBox 按复制按钮区分归属
const f_summaryBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');

// 新界面块的定位器（REQ-20261201-007 界面设计约定的 data 钩子；本单尚未实现时 count 为 0，由 node:assert 报红灯）
const f_block = (page) => page.locator('section.bld-docs-skills');
const f_rows = (page) => f_block(page).locator('.bld-skills-row');
const f_rowPaths = (page) => f_rows(page).locator('.bld-skills-path').allInnerTexts();
const f_rowStates = (page) => f_rows(page).locator('.bld-skills-status').allInnerTexts();
const f_checkBtn = (page) => page.locator('[data-pf-skillscheck]');
const f_cards = (page) => f_block(page).locator('.bld-skc-issue');
const f_cardTypes = (page) => f_cards(page).locator('.bld-skc-type').allInnerTexts();
const f_pending = (page) => f_block(page).locator('.bld-docs-skc-count').innerText();
// 与 AI 总结 / 翻译的 promptBox 同型，按复制按钮区分归属
const f_skillsBox = (f) => f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-sprompt]) textarea.bld-docs-prompt');

/** 输入：promptBox 默认折叠，展开摘要行后返回提示词正文。 */
async function f_promptText(box) {
  const details = box.locator('xpath=ancestor::details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  await box.waitFor({ state: 'visible' });
  return box.inputValue();
}

/** 输入：项目根写出一组技能文档——两个真技能（demo-skill 含子目录与一份非 .md 资源；other 只有入口文档），
 * 加上三种不该被当成技能的东西：skills/ 根下散落的 README.md、没有 SKILL.md 的目录、更深的笔记目录。 */
function f_seedSkills(fs) {
  const write = (rel, text) => {
    fs.mkdirSync(`${i_PROJECT_ROOT}/${rel.slice(0, rel.lastIndexOf('/'))}`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, text);
  };
  write(f_MAIN, `# demo 技能\n\n## 安装\n\n${f_ORIG}\n\n## 上报\n`);
  write(f_GUIDE, '# 指南\n\n旧步骤\n');
  write('skills/demo-skill/examples/run.md', '# 示例\n');
  write('skills/demo-skill/assets/logo.png', 'png');
  write(f_OTHER, '# other 技能\n\n旧说明\n');
  write('skills/README.md', '# 技能目录说明\n');
  write('skills/notes/foo.md', '# 笔记\n');
  write('skills/empty/a.md', '# 空技能目录\n');
}

/** 输入：已合并版本 + 五份默认语言文档 + 项目根 skills/，进入「文档与翻译」步骤。version 可覆写版本记录；
 * skills=false 时不种 skills/（无技能世界）。 */
async function f_openSkillDocs(t, options = {}) {
  const { seed = () => {}, version = {}, skills = true, ...rest } = options;
  return i_openDocuments(t, { ...rest, version, seed(fs) {
    if (skills) f_seedSkills(fs);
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

/** 输入：刷新页面并重进指定计划的某个步骤，等该步骤既有控件就位后返回（新界面块由调用方用 node:assert 断言）。 */
async function f_reenter(f, id, step) {
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${id}"]`).click();
  await f.page.locator(`[data-step="${step}"]`).click();
  // 文档与翻译：语言集输入框在加载态就已渲染（disabled），要等到可用才算数据就位；文档合并：按钮只在数据加载后才渲染
  if (step === 'docs') await expect(f.page.locator('#bldDocLangs'), '重进 docs 步骤：发布流程数据就位').toBeEnabled();
  else await expect(f.page.locator('[data-docs-merge]'), '重进 docmerge 步骤：文档合并按钮就位').toBeAttached();
}

/** 输入：模拟 AI 经命令行回执三条建议（SKILL.md 一条过时 + 一条缺失，guide.md 一条过时）后收尾。 */
async function f_agentReport(agent, runId, { finish = true } = {}) {
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo', '--note', '安装命令已改名']);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '缺失', '--at', '## 上报', '--orig', '', '--new', '运行 atb report 回执进度。', '--note', '本版新增上报说明']);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_GUIDE, '--type', '过时', '--at', '第 3 行', '--orig', '旧步骤', '--new', '新步骤']);
  if (finish) await agent.call(['skillscheck', 'done', runId, '--summary', '发现 3 处问题']);
}

/** 输入：在项目根执行一条 git 命令并断言成功，返回去空白后的输出。 */
function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

/** 输入：装配「已合并版本 + 一个关联条目 + 语言集仅 cn + 五份默认语言文档（尚未入 Git）+ skills/（已在 main 基线里）」，
 * 当前分支 dev，进入文档与翻译。skills=false 时不建 skills/。 */
async function f_openMergeable(t, { skills = true } = {}) {
  const a = i_item(1, { status: 'done' });
  return f_openSkillDocs(t, {
    ...i_boardData({ items: [a] }),
    version: { items: [{ itemId: a.id, commits: ['01'.repeat(20)] }], langs: ['cn'] },
    git: false,
    skills,
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'base.txt', ...(skills ? ['skills'] : [])]);
      f_git(['commit', '-m', '基线']);
      f_git(['switch', '-c', 'dev']);
    },
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线');
    },
  });
}

/** 输入：五份默认文档全部审核后点 ⑤ 提交，等提示「文档已提交」。 */
async function f_commitDocs(f) {
  await f_approve(f, f_DEFAULT_FILES);
  await expect(f.page.locator('[data-pf-commit]'), "全部审核后提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
}

/**
 * 场景：项目根有 skills/ 时，文档与翻译页在文档列表下方列出技能及配套文档；没有技能时显示空态；技能文档不混进发布文档清单与总结提示词。
 * 输入：【文件】两个真技能 + 三种不该算技能的文件 / 目录；另一个世界不建 skills/；【界面】点 ① AI 总结看提示词。
 * 预期：块标题「共 2 个技能 · 4 份文档」；四份文档按技能名、路径字母序列出，状态「未核对」；发布文档清单行数与总数不变；
 * 总结提示词不含任何 skills/ 路径；无技能世界显示「未检测到技能文档」且没有核对按钮。
 * 单号：REQ-20261201-007 SPEC-01、SPEC-01-1、SPEC-01-2、SPEC-05。
 */
test('SC-SKILL-01 检测并列出技能及配套文档', async function test_SC_SKILL_01_检测并列出技能及配套文档(t) {
  // 输入：有技能的世界，进入文档与翻译
  const f = await f_openSkillDocs(t);
  // 预期 1：文档列表下方有「技能及配套文档」块，标题计数为 2 个技能 · 4 份文档
  assert.equal(await f_block(f.page).count(), 1, '文档列表下方应有「技能及配套文档」块');
  assert.match(await f_block(f.page).locator('.bld-skills-head').innerText(), /共 2 个技能 · 4 份文档/, '块标题应显示 2 个技能 · 4 份文档');
  // 预期 2：只列真技能目录下的 .md（含子目录与未被链接的文档），技能名与路径各按字母序；散落 README、无 SKILL.md 目录、非 .md 资源都不算
  assert.deepEqual(await f_rowPaths(f.page), f_SKILL_PATHS, '技能文档清单应恰为四份真技能文档');
  assert.deepEqual(await f_block(f.page).locator('.bld-skills-skill').allInnerTexts(), ['demo-skill', 'demo-skill', 'demo-skill', 'other'], '每份文档应标注所属技能');
  // 预期 3：尚未核对时每行状态「未核对」
  assert.deepEqual(await f_rowStates(f.page), ['未核对', '未核对', '未核对', '未核对'], '未核对时每行状态应为「未核对」');
  // 预期 4：技能文档不混进发布文档清单——行与总数都不变（本工作区 4 类 × 2 语言 + LICENSE = 9；
  // REQ-20261201-008 加入 GUIDE.md 后是 11，届时由 008 同步本断言）
  assert.deepEqual(await f.page.locator('#bldDocPanel_cn .bld-doc-row .bld-doc-fname').allInnerTexts(), f_DEFAULT_FILES, '中文发布文档清单不应混入技能文档');
  assert.match(await f.page.locator('.bld-docs-files-head').innerText(), /文件（9 ·/, '表头文件总数不应把技能文档算进去');
  // 输入：点 ① AI 总结看提示词
  await f.page.locator('[data-pf-summary]').click();
  await expect(f_summaryBox(f), "总结提示词展示框出现：f_summaryBox(f)").toBeAttached();
  const sumText = await f_promptText(f_summaryBox(f));
  // 预期 5：总结提示词不含任何 skills/ 路径（技能文档核对是独立一轮，不并入总结）
  assert.equal(sumText.split('\n').filter((line) => line.includes('skills/')).length, 0, `总结提示词不应出现技能文档（实际：${sumText.split('\n').filter((line) => line.includes('skills/')).join(' | ')}）`);
  // 输入：另一个世界没有 skills/
  const bare = await i_openDocuments(t);
  // 预期 6：显示「未检测到技能文档」，没有核对按钮，不报错
  assert.equal(await f_block(bare.page).count(), 1, '没有技能时也应渲染技能文档块（空态说明）');
  assert.match(await f_block(bare.page).innerText(), /未检测到技能文档/, '无技能时应注明「未检测到技能文档」');
  assert.equal(await f_checkBtn(bare.page).count(), 0, '无技能时不应出现「AI 技能核对」按钮');
});

/**
 * 场景：「AI 技能核对」是独立一轮——默认语言发布文档全部审核后才可启动；页面与 Agent 命令行拿到同一份提示词，
 * 里面列出技能及配套文档清单、已审核发布文档清单、回执命令与只读约束；没有技能时启动被拒绝；技能文档不进翻译提示词。
 * 输入：【界面】未审核时看按钮；审核五份后点「AI 技能核对」、点「④ AI 翻译」；【Agent】atb skillscheck start（有技能 / 无技能两个世界）。
 * 预期：未审核时按钮禁用且提示点名缺口；提示词含清单行、回执命令、约束原文；翻译提示词不含 skills/；无技能启动失败并提示「未检测到技能文档」。
 * 单号：REQ-20261201-007 SPEC-02、SPEC-02-1、SPEC-02-2、SPEC-05。
 */
test('SC-SKILL-02 技能核对提示词与启动门禁', async function test_SC_SKILL_02_技能核对提示词与启动门禁(t) {
  // 输入：有技能，默认语言尚未审核
  const f = await f_openSkillDocs(t);
  // 预期 1：核对按钮存在但禁用，提示点名未审核的文件
  const btn = f_checkBtn(f.page);
  assert.equal(await btn.count(), 1, '文档与翻译页应有「AI 技能核对」按钮');
  assert.equal(await btn.getAttribute('aria-disabled'), 'true', '默认语言未全部审核时核对按钮应禁用');
  assert.match(await btn.getAttribute('title'), /README\.md/, `禁用提示应点名缺口文件（实际：${await btn.getAttribute('title')}）`);
  // 输入：逐文件审核五份默认文档
  await f_approve(f, f_DEFAULT_FILES);
  // 预期 2：审核后按钮解锁
  await expect.poll(() => btn.getAttribute('aria-disabled'), { message: "默认语言全审后核对按钮解锁：() => btn.getAttribute('aria-disabled')" }).toBeNull();
  // 输入：点「AI 技能核对」看提示词
  await btn.click();
  await expect(f_skillsBox(f), "技能核对提示词展示框出现：f_skillsBox(f)").toBeAttached();
  const text = await f_promptText(f_skillsBox(f));
  // 预期 3：提示词列出技能及配套文档清单（每行路径 + 所属技能）
  for (const line of [`${f_MAIN}（demo-skill）`, `${f_GUIDE}（demo-skill）`, `${f_OTHER}（other）`]) {
    assert.ok(text.includes(`- ${line}`), `技能核对提示词清单应含「${line}」（实际清单：${text.split('\n').filter((l) => l.startsWith('- ')).join(' | ')}）`);
  }
  // 预期 4：提示词以已审核发布文档为口径依据
  assert.ok(text.includes('已审核的发布文档清单') && text.includes('- README.md'), '技能核对提示词应列出已审核的发布文档作为口径依据');
  // 预期 5：回执命令与只读约束原文
  for (const s of [
    'atb skillscheck issue <执行编号> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"',
    'atb skillscheck done <执行编号> --summary "<一两句要点>"',
    'atb skillscheck fail <执行编号> --reason "<短句原因>"',
    '只读核对：不修改、不保存、不提交任何技能文档',
  ]) {
    assert.ok(text.includes(s), `技能核对提示词应含「${s}」`);
  }
  // 输入：点 ④ AI 翻译看提示词
  await f.page.locator('[data-pf-translate]').click();
  const trBox = f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-tprompt]) textarea.bld-docs-prompt');
  await expect(trBox, "翻译提示词展示框出现：翻译 promptBox").toBeAttached();
  const trText = await f_promptText(trBox);
  // 预期 6：翻译提示词不含技能文档（技能文档不翻译）
  assert.equal(trText.split('\n').filter((line) => line.includes('skills/')).length, 0, `翻译提示词不应出现技能文档（实际：${trText.split('\n').filter((line) => line.includes('skills/')).join(' | ')}）`);
  // 输入：Agent 在另一个有技能的世界经命令行领取核对任务；再在无技能世界启动
  const agentWorld = await f_openSkillDocs(t);
  await f_approve(agentWorld, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const started = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  // 预期 7：Agent 提示词与页面同口径
  assert.ok(started.prompt.includes(`- ${f_MAIN}（demo-skill）`), 'Agent 技能核对提示词清单应含技能文档');
  assert.ok(started.prompt.includes('只读核对：不修改、不保存、不提交任何技能文档'), 'Agent 技能核对提示词应含只读约束');
  const bare = await i_openDocuments(t);
  await f_approve(bare, f_DEFAULT_FILES);
  const refused = await agent.run(['skillscheck', 'start', '--id', i_VERSION.id]);
  // 预期 8：无技能时启动被拒绝并说明原因
  assert.notEqual(refused.code, 0, '没有技能文档时不应启动核对');
  assert.match(`${refused.out}${refused.err}`, /未检测到技能文档/, '无技能启动的拒绝原因应是「未检测到技能文档」');
});

/**
 * 场景：AI 经命令行逐条回执建议并收尾，页面清单实时反映；非法回执被拒绝；中断有反馈和重试入口。
 * 输入：【Agent】重复启动；回执三条建议；回执非技能文件、非法类型；done 后再回执；新一轮 fail。【界面】每一步后刷新看清单。
 * 预期：重复启动被拒；进行中显示进度与三条建议卡（类型 / 位置 / 说明 / 修改前后差异）；每行状态计数正确；非法回执报对应错误；收尾后不能再回执；中断显示原因与重试按钮。
 * 单号：REQ-20261201-007 SPEC-03、SPEC-03-1、SPEC-03-2。
 */
test('SC-SKILL-03 核对回执与清单展示', async function test_SC_SKILL_03_核对回执与清单展示(t) {
  // 输入：有技能且默认语言全审；Agent 经命令行启动核对
  const f = await f_openSkillDocs(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  // 预期 1：同一时间只允许一轮，重复启动被拒
  const dup = await agent.run(['skillscheck', 'start', '--id', i_VERSION.id]);
  assert.notEqual(dup.code, 0, '已有进行中的核对时不应再启动一轮');
  assert.match(`${dup.out}${dup.err}`, /已有进行中的 AI 技能核对/, '重复启动的拒绝原因应说明已有进行中的核对');
  // 输入：回执三条建议（先不收尾）
  await f_agentReport(agent, runId, { finish: false });
  // 输入：回执非技能文件与非法类型
  const notSkill = await agent.run(['skillscheck', 'issue', runId, '--file', 'skills/README.md', '--type', '过时', '--at', '第 1 行', '--orig', 'a', '--new', 'b']);
  const badType = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '随便', '--at', '第 1 行', '--orig', 'a', '--new', 'b']);
  // 预期 2：非技能文档与非法类型都被拒绝，原因可定位
  assert.notEqual(notSkill.code, 0, '不在检测清单里的文件不应被回执');
  assert.match(`${notSkill.out}${notSkill.err}`, /非技能文档文件/, '回执非技能文件应提示「非技能文档文件」');
  assert.notEqual(badType.code, 0, '类型不是 过时 / 缺失 时不应被回执');
  assert.match(`${badType.out}${badType.err}`, /--type/, '非法类型的拒绝原因应指向 --type');
  // 输入：刷新看进行中的清单
  await f_reenter(f, i_VERSION.id, 'docs');
  // 预期 3：进行中提示 + 已回执条数
  assert.match(await f_block(f.page).innerText(), /AI 技能核对进行中[\s\S]*已回执 3 条建议/, '进行中应显示进度与已回执条数');
  // 预期 4：三条建议卡按回执顺序展示类型、位置、说明与修改前后差异
  assert.deepEqual(await f_cardTypes(f.page), ['过时', '缺失', '过时'], '建议卡类型应按回执顺序显示');
  const first = f_cards(f.page).nth(0);
  const firstText = await first.innerText();
  assert.ok(firstText.includes('## 安装') && firstText.includes('安装命令已改名'), `首条建议应显示位置与说明（实际：${firstText}）`);
  assert.ok(firstText.includes(f_ORIG) && firstText.includes('npm i demo'), '首条建议应显示修改前后差异');
  assert.match(await f_cards(f.page).nth(1).innerText(), /本版新增上报说明/, '缺失建议应显示说明');
  assert.ok((await f_cards(f.page).nth(2).innerText()).includes(f_GUIDE), '建议卡应标明目标文件');
  // 预期 5：待处理计数与每行状态
  assert.match(await f_pending(f.page), /待处理 3 项/, '进行中应显示待处理 3 项');
  assert.deepEqual(await f_rowStates(f.page), ['有 2 处待确认', '未核对', '有 1 处待确认', '未核对'], '每行状态应按该文件的建议数显示');
  // 输入：收尾
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 3 处问题']);
  const late = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '第 1 行', '--orig', 'a', '--new', 'b']);
  // 预期 6：收尾后不能再回执
  assert.notEqual(late.code, 0, '收尾后不应再接受回执');
  assert.match(`${late.out}${late.err}`, /已收尾/, '收尾后回执的拒绝原因应说明已收尾');
  await f_reenter(f, i_VERSION.id, 'docs');
  // 预期 7：完成后提示，建议卡保留
  assert.match(await f_block(f.page).innerText(), /AI 技能核对已完成/, '收尾后应显示核对已完成');
  assert.equal(await f_cards(f.page).count(), 3, '完成后建议卡应保留');
  // 输入：新一轮被 Agent 中断
  const again = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'fail', again.runId, '--reason', '读取技能目录失败']);
  await f_reenter(f, i_VERSION.id, 'docs');
  // 预期 8：中断显示原因与重试入口
  assert.match(await f_block(f.page).innerText(), /AI 技能核对中断：读取技能目录失败/, '中断应显示原因');
  assert.equal(await f_block(f.page).locator('[data-skc-retry]').count(), 1, '中断后应有重试按钮');
});

/**
 * 场景：人工逐条接受 / 拒绝建议，决断刷新后不丢；「全部采纳建议」一次处理剩余；越界与非法文件的决断被服务端拒绝。
 * 输入：【界面】接受第 1 条、拒绝第 2 条，刷新；点「全部采纳建议」；【接口】对越界序号与非技能文件发决断。
 * 预期：每步后待处理计数与状态章正确；刷新后决断保留；全部采纳后剩余建议均为已接受；非法决断返回 400。
 * 单号：REQ-20261201-007 SPEC-04、SPEC-04-1。
 */
test('SC-SKILL-04 人工确认与决断持久化', async function test_SC_SKILL_04_人工确认与决断持久化(t) {
  // 输入：有技能且默认语言全审；Agent 回执三条并收尾
  const f = await f_openSkillDocs(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await f_agentReport(agent, runId);
  await f_reenter(f, i_VERSION.id, 'docs');
  // 预期 1：三条都待处理，接受 / 拒绝按钮齐备
  await expect(f_cards(f.page), '建议卡就位').toHaveCount(3);
  assert.equal(await f_cards(f.page).locator('[data-skc-accept]').count(), 3, '每条待处理建议都应有接受按钮');
  assert.equal(await f_cards(f.page).locator('[data-skc-reject]').count(), 3, '每条待处理建议都应有拒绝按钮');
  // 输入：接受 SKILL.md 第 1 条，拒绝 SKILL.md 第 2 条
  const key = `${f_MAIN}|`;
  await f.page.locator(`[data-skc-accept="${key}0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受一条后待处理计数：() => f_pending(f.page)" }).toContain('待处理 2 项');
  await f.page.locator(`[data-skc-reject="${key}1"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "拒绝一条后待处理计数：() => f_pending(f.page)" }).toContain('待处理 1 项');
  // 预期 2：状态章与行状态——SKILL.md 两条都已决断 →「已处理 2 处」（SPEC-03：全部决断为「已处理 n 处」）
  assert.match(await f_cards(f.page).nth(0).innerText(), /已接受/, '第 1 条应显示已接受');
  assert.match(await f_cards(f.page).nth(1).innerText(), /已拒绝/, '第 2 条应显示已拒绝');
  assert.equal(await f_cards(f.page).locator('[data-skc-accept]').count(), 1, '已决断的建议不再有接受按钮');
  assert.deepEqual(await f_rowStates(f.page), ['已处理 2 处', '无问题', '有 1 处待确认', '无问题'], 'SKILL.md 两条都决断后应为「已处理 2 处」；guide.md 一条未决断；没有建议的文件收尾后为「无问题」');
  // 输入：刷新页面重进
  await f_reenter(f, i_VERSION.id, 'docs');
  await expect(f_cards(f.page), '刷新后建议卡就位').toHaveCount(3);
  // 预期 3：决断随运行账本持久化，刷新后不丢
  assert.match(await f_pending(f.page), /待处理 1 项/, '刷新后待处理计数应保持');
  assert.match(await f_cards(f.page).nth(0).innerText(), /已接受/, '刷新后第 1 条仍为已接受');
  assert.match(await f_cards(f.page).nth(1).innerText(), /已拒绝/, '刷新后第 2 条仍为已拒绝');
  assert.deepEqual(await f_rowStates(f.page), ['已处理 2 处', '无问题', '有 1 处待确认', '无问题'], '刷新后每行状态应保持');
  // 输入：点「全部采纳建议」
  await f.page.locator('[data-skc-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "全部采纳后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 预期 4：剩余一条（guide.md）变为已接受，guide.md 行为「已处理 1 处」
  assert.match(await f_cards(f.page).nth(2).innerText(), /已接受/, '全部采纳后剩余建议应为已接受');
  assert.deepEqual(await f_rowStates(f.page), ['已处理 2 处', '无问题', '已处理 1 处', '无问题'], '全部采纳后三份有建议的文档都应是「已处理 n 处」');
  // 输入：绕过页面直接对越界序号、非技能文件发决断（loopback 直调，不在 evaluate 里发写请求）
  const post = (body) => f.environment.http.request('POST', '/api/build/docs-skills/decision', { id: 'BLD-20261008-001', runId, ...body });
  const api = {
    outOfRange: await post({ file: 'skills/demo-skill/SKILL.md', idx: 9, decision: 'accepted' }),
    notSkill: await post({ file: 'skills/README.md', idx: 0, decision: 'rejected' }),
    badDecision: await post({ file: 'skills/demo-skill/SKILL.md', idx: 0, decision: 'maybe' }),
  };
  // 预期 5：三种非法决断都被服务端拒绝（400）
  assert.equal(api.outOfRange.status, 400, `越界序号应被拒绝（实际 ${api.outOfRange.status}：${JSON.stringify(api.outOfRange.json)}）`);
  assert.equal(api.notSkill.status, 400, `非技能文件的决断应被拒绝（实际 ${api.notSkill.status}：${JSON.stringify(api.notSkill.body)}）`);
  assert.equal(api.badDecision.status, 400, `非法决断值应被拒绝（实际 ${api.badDecision.status}：${JSON.stringify(api.badDecision.json)}）`);
});

/**
 * 场景：文档合并前核对技能文档——没核对、核对进行中、还有待确认建议时不允许合并；全部决断后放行；没有技能的项目不设这道门禁。
 * 输入：【界面】提交文档后进「文档合并」看按钮；【Agent】启动核对、回执一条并收尾；【界面】拒绝该建议；另一个无技能世界提交文档后看按钮。【接口】POST /api/build/docs/merge。
 * 预期：三个阶段的禁用提示分别是「尚未进行 AI 技能核对」「AI 技能核对进行中」「还有 1 条建议待确认」，接口同步返回 400；拒绝后按钮解锁；无技能世界按钮不因技能文档被禁用。
 * 单号：REQ-20261201-007 SPEC-07、SPEC-07-1、SPEC-07-2、SPEC-07-3、SPEC-01-1。
 */
test('SC-SKILL-05 文档合并前的技能核对门禁', async function test_SC_SKILL_05_文档合并前的技能核对门禁(t) {
  // 输入：有技能、可合并的世界；五份默认文档审核并提交；进入文档合并
  const f = await f_openMergeable(t);
  await f_commitDocs(f);
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  const mergeBtn = f.page.locator('[data-docs-merge]');
  // 预期 1：尚未核对——按钮禁用并说明原因
  assert.equal(await mergeBtn.getAttribute('aria-disabled'), 'true', '尚未进行技能核对时文档合并应禁用');
  assert.match(await mergeBtn.getAttribute('title'), /尚未进行 AI 技能核对/, `禁用原因应为尚未核对（实际：${await mergeBtn.getAttribute('title')}）`);
  // 预期 1b：绕过页面直接调接口同样被拒（loopback 直调，不在 evaluate 里发写请求）
  const refusedBefore = await f.environment.http.request('POST', '/api/build/docs/merge', { id: 'BLD-20261008-001' });
  assert.equal(refusedBefore.status, 400, `尚未核对时合并接口应返回 400（实际：${JSON.stringify(refusedBefore)}）`);
  assert.match(String(refusedBefore.json?.error || ''), /尚未进行 AI 技能核对/, '合并接口的拒绝原因应为尚未核对');
  // 输入：Agent 启动核对（不收尾）
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await f_reenter(f, i_VERSION.id, 'docmerge');
  // 预期 2：核对进行中仍禁止合并
  assert.equal(await mergeBtn.getAttribute('aria-disabled'), 'true', '核对进行中时文档合并应禁用');
  assert.match(await mergeBtn.getAttribute('title'), /AI 技能核对进行中/, `禁用原因应为核对进行中（实际：${await mergeBtn.getAttribute('title')}）`);
  // 输入：回执一条并收尾
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  await f_reenter(f, i_VERSION.id, 'docmerge');
  // 预期 3：还有待确认建议时禁止合并，提示带条数；接口同步拒绝
  assert.equal(await mergeBtn.getAttribute('aria-disabled'), 'true', '还有待确认建议时文档合并应禁用');
  assert.match(await mergeBtn.getAttribute('title'), /还有 1 条建议待确认/, `禁用原因应带待确认条数（实际：${await mergeBtn.getAttribute('title')}）`);
  const refusedPending = await f.environment.http.request('POST', '/api/build/docs/merge', { id: 'BLD-20261008-001' });
  assert.equal(refusedPending.status, 400, `还有待确认建议时合并接口应返回 400（实际：${JSON.stringify(refusedPending)}）`);
  // 预期 3b（REQ-20261208-002 SPEC-01-1 护栏）：提交不受技能核对门禁限制——还有待确认建议时提交接口照常可用（200），
  // 且不应用技能文档（待确认建议不是已接受建议）
  const commitDuringPending = await f.environment.http.request('POST', '/api/build/docs/commit', { id: 'BLD-20261008-001' });
  assert.equal(commitDuringPending.status, 200, `还有待确认建议时文档提交不应被拦（实际 ${commitDuringPending.status}：${JSON.stringify(commitDuringPending.json)}）`);
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '有待确认建议时提交不应应用技能文档');
  // 输入：回到文档与翻译，拒绝这条建议
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), "回到文档与翻译：#bldDocLangs").toBeAttached();
  assert.equal(await f_cards(f.page).count(), 1, '核对完成后文档与翻译页应显示这一条建议');
  await f.page.locator(`[data-skc-reject="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "拒绝后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  await f.page.locator('[data-step="docmerge"]').click();
  // 预期 4：全部决断（本例全部拒绝，无改动可应用）后合并不再被技能文档门禁拦住
  assert.notEqual(await mergeBtn.getAttribute('aria-disabled'), 'true', `建议全部决断后文档合并不应再被禁用（实际提示：${await mergeBtn.getAttribute('title')}）`);
  // 输入：另一个世界没有 skills/，同样提交文档后进文档合并
  const bare = await f_openMergeable(t, { skills: false });
  await f_commitDocs(bare);
  await bare.page.locator('[data-step="docmerge"]').click();
  await expect(bare.page.locator('[data-docs-merge]'), "无技能世界文档合并按钮就位：[data-docs-merge]").toBeAttached();
  // 预期 5：没有技能文档的项目不设技能核对门禁
  assert.notEqual(await bare.page.locator('[data-docs-merge]').getAttribute('aria-disabled'), 'true', `无技能项目不应因技能核对被禁用合并（实际提示：${await bare.page.locator('[data-docs-merge]').getAttribute('title')}）`);
});

/**
 * 场景：已接受建议的技能文档在「文档提交」时应用——点 ⑤ 提交先产生发布文档提交、紧接单独产生技能文档提交（相邻两笔），
 * 文件当场写入；被拒绝的建议与范围外文件不动；之后的「文档合并」只把两笔提交重放进 main，不再改写技能文档、不新增技能文档提交；
 * 发布文档先提交、核对后收尾的旧顺序仍由合并兜底应用（REQ-20261208-002 SPEC-01 / SPEC-03）。
 * 输入：【Git】main 基线、当前 dev；【Agent】回执两条（SKILL.md 一条、other 一条）并收尾；【界面】接受第一条、拒绝第二条、点 ⑤ 提交；
 * 进「文档合并」执行并重试；另一个世界先提交后核对再合并（兜底）。
 * 预期：提交后 dev 头两笔依次为技能文档提交与发布文档提交；SKILL.md 已替换、other 与散落 README 未变；合并前 main 仍是基线；
 * 合并后 main 头两笔为两笔提交的重放且内容与 dev 一致；重试不新增提交；兜底世界合并时先产生技能文档提交再重放。
 * 单号：REQ-20261208-002 SPEC-01、SPEC-03。
 */
test('SC-SKILL-06 提交时应用已接受的技能文档修改', async function test_SC_SKILL_06_文档合并时应用已接受的技能文档修改(t) {
  // ---- 世界 A：提交时应用（REQ-20261208-002 新流程） ----
  // 输入：有技能、可合并的世界；文档全部审核后 Agent 回执两条并收尾
  const f = await f_openMergeable(t);
  const otherBefore = f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_OTHER}`);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo', '--note', '安装命令已改名']);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_OTHER, '--type', '过时', '--at', '第 3 行', '--orig', '旧说明', '--new', '新说明']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 2 处问题']);
  await f_reenter(f, i_VERSION.id, 'docs');
  // 输入：接受第一条（SKILL.md），拒绝第二条（other）
  assert.equal(await f_cards(f.page).count(), 2, '应显示两条建议');
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 1 项');
  await f.page.locator(`[data-skc-reject="${f_OTHER}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "拒绝后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 预期 1：决断只是记录，提交前磁盘上的技能文档还没有被改
  assert.ok(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`).includes(f_ORIG), '提交前不应改写技能文档');
  // 输入：点 ⑤ 提交（发布文档与技能文档一起落地）
  await expect(f.page.locator('[data-pf-commit]'), "全部审核后提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
  // 预期 2：dev 头两笔相邻提交——发布文档在前、技能文档紧随其后
  assert.deepEqual(f_git(['log', 'dev', '-2', '--format=%s']).split('\n'), [`docs: 技能文档 ${i_VERSION.id}`, `docs: 发布文档 ${i_VERSION.id}`], '提交后 dev 头两笔应为技能文档提交与发布文档提交（相邻、发布在前）');
  // 预期 3：接受的 SKILL.md 已替换；被拒绝的 other 与范围外的散落 README 未动
  const devSkill = f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`);
  assert.ok(devSkill.includes('npm i demo') && !devSkill.includes(f_ORIG), `提交后 dev 工作区的 SKILL.md 应已替换（实际：${devSkill}）`);
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_OTHER}`), otherBefore, '被拒绝的建议不应改动 other 的 SKILL.md');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/skills/README.md`), '# 技能目录说明\n', '不在建议范围内的技能目录文件不应变化（期望值与 seed 写入内容全等，含尾换行）');
  // 预期 4：合并前 main 仍是基线，没有新提交
  assert.equal(f_git(['log', 'main', '-1', '--format=%s']), '基线', '合并前 main 不应产生新提交');
  // 输入：进入文档合并并执行（只重放，不再应用）
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "合并完成提示：#toast").toContainText('文档已合并入 main');
  // 预期 5：main 头两笔为两笔提交的重放；main 内容与 dev 一致
  assert.deepEqual(f_git(['log', 'main', '-2', '--format=%s']).split('\n'), [`docs: 技能文档 ${i_VERSION.id}`, `docs: 发布文档 ${i_VERSION.id}`], 'main 头两笔应为技能文档提交与发布文档提交的重放');
  const mainSkill = f_git(['show', `main:${f_MAIN}`]);
  assert.ok(mainSkill.includes('npm i demo') && !mainSkill.includes(f_ORIG), `main 里的 SKILL.md 应已替换（实际：${mainSkill}）`);
  assert.equal(f_git(['show', `main:${f_OTHER}`]), otherBefore.trim(), '被拒绝的建议不应改动 main 里 other 的 SKILL.md');
  assert.equal(f_git(['show', 'main:skills/README.md']), '# 技能目录说明', '不在建议范围内的文件在 main 也不应变化');
  // 输入：重进文档合并，重试一次（幂等）
  await f_reenter(f, i_VERSION.id, 'docmerge');
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "重试合并提示：#toast").toContainText('不重复执行');
  // 预期 6：合并与其重试都不新增技能文档提交
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 1, '合并不应在 dev 新增技能文档提交');
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 1, '合并重试不应重复产生技能文档提交');

  // ---- 世界 B：发布文档先提交、核对后收尾——合并兜底应用（REQ-20261208-002 SPEC-03，行为与改动前一致） ----
  const late = await f_openMergeable(t);
  await f_commitDocs(late);
  const lateAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const lateRun = await lateAgent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await lateAgent.call(['skillscheck', 'issue', lateRun.runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  await lateAgent.call(['skillscheck', 'done', lateRun.runId, '--summary', '发现 1 处问题']);
  await f_reenter(late, i_VERSION.id, 'docs');
  await late.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(late.page), { message: "兜底世界接受后待处理计数：() => f_pending(late.page)" }).toContain('待处理 0 项');
  // 预期 7：提交发生在核对收尾之前——此时 dev 只有发布文档提交、没有技能文档提交
  assert.equal(f_git(['log', 'dev', '-1', '--format=%s']), `docs: 发布文档 ${i_VERSION.id}`, '兜底世界提交时 dev 头应为发布文档提交');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '兜底世界提交时不应有技能文档提交');
  await late.page.locator('[data-step="docmerge"]').click();
  await expect(late.page.locator('[data-docs-merge]'), "兜底世界文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await late.page.locator('[data-docs-merge]').click();
  await expect(late.page.locator('#toast'), "兜底世界合并完成提示：#toast").toContainText('文档已合并入 main');
  // 预期 8：合并时先应用——dev 头为技能文档提交，main 头两笔为重放，SKILL.md 已替换
  assert.equal(f_git(['log', 'dev', '-1', '--format=%s']), `docs: 技能文档 ${i_VERSION.id}`, '兜底世界合并应在 dev 产生技能文档提交');
  assert.deepEqual(f_git(['log', 'main', '-2', '--format=%s']).split('\n'), [`docs: 技能文档 ${i_VERSION.id}`, `docs: 发布文档 ${i_VERSION.id}`], '兜底世界 main 头两笔应为技能文档提交与发布文档提交');
  assert.ok(f_git(['show', `main:${f_MAIN}`]).includes('npm i demo'), '兜底世界 main 里的 SKILL.md 应已替换');
});

/**
 * 场景：已接受建议的原文在提交时对不上——「提交」整体失败：发布文档也不提交、技能文档不写不提交，
 * 建议标为过期并提示重新核对，处理后可重新提交（REQ-20261208-002 SPEC-02；默认做法第 1 条：不产生半完成状态）。
 * 输入：【Agent】回执一条；【文件】人工改写 SKILL.md 使原文片段消失；【Agent】收尾；【界面】接受该建议后点 ⑤ 提交。
 * 预期：提交失败提示含「原文已变化」、目标文件与「重新核对」；SKILL.md 保持人工修改后的内容；
 * dev 上既没有发布文档提交也没有技能文档提交；建议卡状态「过期」。
 * 单号：REQ-20261208-002 SPEC-02。
 */
test('SC-SKILL-07 原文已变化时提交整体暂停', async function test_SC_SKILL_07_原文已变化时暂停应用(t) {
  // 输入：有技能、可合并的世界；文档全部审核；Agent 回执一条
  const f = await f_openMergeable(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  // 输入：人工在外部把 SKILL.md 改掉（原文片段不复存在），核对随后收尾
  const edited = `# demo 技能\n\n## 安装\n\nnpm install @demo/cli\n`;
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`, edited);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  await f_reenter(f, i_VERSION.id, 'docs');
  assert.equal(await f_cards(f.page).count(), 1, '应显示一条建议');
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：点 ⑤ 提交
  await expect(f.page.locator('[data-pf-commit]'), "提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交结果提示：#toast").toBeVisible();
  const toastText = await f.page.locator('#toast').innerText();
  // 预期 1：整体失败——提示含「原文已变化」、点名文件并要求重新核对
  assert.ok(toastText.includes('原文已变化'), `原文校验失败时提交应整体失败并提示原文已变化（实际提示：${toastText}）`);
  assert.ok(toastText.includes(f_MAIN), `暂停提示应点名原文变化的文件（实际提示：${toastText}）`);
  assert.match(toastText, /重新核对/, `暂停提示应要求重新核对（实际提示：${toastText}）`);
  // 预期 2：发布文档也不提交（默认做法第 1 条：校验不过连发布文档一起拦下）
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 发布文档')).length, 0, '技能校验失败时发布文档也不应提交');
  // 预期 3：文件保持人工修改后的内容，dev / main 都没有技能文档提交
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`), edited, '原文变化时不应覆盖人工修改');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '暂停时 dev 不应有技能文档提交');
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '暂停时 main 不应有技能文档提交');
  // 预期 4：建议卡标为过期
  await f_reenter(f, i_VERSION.id, 'docs');
  assert.match(await f_cards(f.page).nth(0).innerText(), /过期/, '原文变化的建议应标为过期');
});

/**
 * 场景：回执时省略 --orig 或 --new（缺失类也不可省略）、--new 只有空白、过时类给空原文——都被拒绝且不写入任何建议；
 * 核对未收尾时决断接口也被拒绝。
 * 输入：【Agent】启动核对后分别用缺 --orig、缺 --new、空 --new、过时空 --orig 四种非法参数回执；
 * 【接口】在运行进行中直接 POST /api/build/docs-skills/decision。
 * 预期：四种回执退出码非 0，原因分别点名 --orig / --new；页面上没有产生任何建议卡（已回执 0 条）；
 * 进行中的决断接口返回 400 并说明未收尾。
 * 单号：REQ-20261201-007 SPEC-03-1（缺 --orig / --new 补分支）、SPEC-04（未收尾不可决断）。
 */
test('SC-SKILL-08 缺失原文或替换文字的回执被拒', async function test_SC_SKILL_08_缺失原文或替换文字的回执被拒(t) {
  // 输入：有技能且默认语言全审；Agent 启动核对（不回执、不收尾）
  const f = await f_openSkillDocs(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  // 输入：过时类给空串 --orig
  const emptyOrig = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', '', '--new', 'npm i demo']);
  // 预期 1：过时类空原文被拒，原因点名 --orig
  assert.notEqual(emptyOrig.code, 0, '过时类建议空 --orig 不应被回执');
  assert.match(`${emptyOrig.out}${emptyOrig.err}`, /--orig/, '过时空原文的拒绝原因应指向 --orig');
  // 输入：省略 --new
  const noNew = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG]);
  // 预期 2：缺 --new 被拒，原因点名 --new
  assert.notEqual(noNew.code, 0, '省略 --new 不应被回执');
  assert.match(`${noNew.out}${noNew.err}`, /--new/, '缺 --new 的拒绝原因应指向 --new');
  // 输入：缺失类省略 --orig（缺失类 --orig 可为空串，但不可省略）
  const noOrig = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '缺失', '--at', '## 上报', '--new', '补充说明']);
  // 预期 3：缺失类省略 --orig 同样被拒
  assert.notEqual(noOrig.code, 0, '缺失类省略 --orig 不应被回执');
  assert.match(`${noOrig.out}${noOrig.err}`, /--orig/, '缺失类缺 --orig 的拒绝原因应指向 --orig');
  // 输入：--new 只有空白字符
  const blankNew = await agent.run(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '缺失', '--at', '## 上报', '--orig', '', '--new', '   ']);
  // 预期 4：空白替换文字被拒，原因指向 --new
  assert.notEqual(blankNew.code, 0, '空白的 --new 不应被回执');
  assert.match(`${blankNew.out}${blankNew.err}`, /--new/, '空白 --new 的拒绝原因应指向 --new');
  // 输入：刷新看清单
  await f_reenter(f, i_VERSION.id, 'docs');
  // 预期 5：非法回执都没有写入——仍显示进行中且已回执 0 条，没有任何建议卡
  assert.match(await f_block(f.page).innerText(), /AI 技能核对进行中[\s\S]*已回执 0 条建议/, '非法回执不应产生建议（应显示已回执 0 条）');
  assert.equal(await f_cards(f.page).count(), 0, '非法回执后不应出现建议卡');
  // 输入：核对未收尾时直接调决断接口（loopback 直调，不在 evaluate 里发写请求）
  const running = await f.environment.http.request('POST', '/api/build/docs-skills/decision', { id: 'BLD-20261008-001', runId, file: 'skills/demo-skill/SKILL.md', idx: 0, decision: 'accepted' });
  // 预期 6：运行中决断返回 400 并说明未收尾
  assert.equal(running.status, 400, `运行未收尾时决断应被拒绝（实际 ${running.status}：${JSON.stringify(running.json)}）`);
  assert.match(String(running.json?.error || ''), /未收尾/, '运行中决断的拒绝原因应说明未收尾');
});

/**
 * 场景：核对中断后「文档合并」按中断门禁拦下；点「重试 AI 技能核对」开新一轮（旧建议与旧决断不带入），
 * 新一轮收尾后合并不再被旧一轮的决断或中断拦住。
 * 输入：【Agent】回执一条并 done；【界面】拒绝该建议；【Agent】再启动一轮并 fail；【界面】文档合并看按钮 →
 * 文档与翻译点「重试 AI 文档核对」→ 看清单 → 文档合并看按钮；【Agent】新一轮直接 done。
 * 预期：中断时合并按钮禁用且提示「AI 技能核对中断」；重试后出现提示词预览、块显示进行中、旧建议卡消失、
 * 每行状态回到「未核对」；合并按钮提示变为「进行中」；新一轮收尾后按钮解锁（旧决断不带入）。
 * 单号：REQ-20261201-007 SPEC-03-2（重试按钮与决断不带入补分支）、SPEC-07（中断门禁）。
 */
test('SC-SKILL-09 中断门禁与重试新一轮不带入旧决断', async function test_SC_SKILL_09_中断门禁与重试新一轮不带入旧决断(t) {
  // 输入：可合并世界；文档提交；Agent 回执一条并收尾；人工拒绝
  const f = await f_openMergeable(t);
  await f_commitDocs(f);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  await f_reenter(f, i_VERSION.id, 'docs');
  await f.page.locator(`[data-skc-reject="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "旧一轮拒绝后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：第二轮被 Agent 中断
  const again = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'fail', again.runId, '--reason', '读取技能目录失败']);
  await f_reenter(f, i_VERSION.id, 'docmerge');
  const mergeBtn = f.page.locator('[data-docs-merge]');
  // 预期 1：中断后合并按钮禁用，禁用原因说明中断
  assert.equal(await mergeBtn.getAttribute('aria-disabled'), 'true', '上一轮核对中断时文档合并应禁用');
  assert.match(await mergeBtn.getAttribute('title'), /AI 技能核对中断/, `禁用原因应为核对中断（实际：${await mergeBtn.getAttribute('title')}）`);
  // 输入：回文档与翻译点「重试 AI 技能核对」
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), "回到文档与翻译：#bldDocLangs").toBeAttached();
  await f.page.locator('[data-skc-retry]').click();
  await expect(f_skillsBox(f), "重试后提示词展示框出现：f_skillsBox(f)").toBeAttached();
  // 预期 2：新一轮进行中——旧建议卡消失，每行状态回到「未核对」，待处理计数清零
  assert.match(await f_block(f.page).innerText(), /AI 技能核对进行中[\s\S]*已回执 0 条建议/, '重试后应显示新一轮进行中');
  assert.equal(await f_cards(f.page).count(), 0, '新一轮不应带入上一轮的建议卡');
  assert.deepEqual(await f_rowStates(f.page), ['未核对', '未核对', '未核对', '未核对'], '新一轮每行状态应回到「未核对」');
  assert.match(await f_pending(f.page), /待处理 0 项/, '新一轮待处理计数应从零开始');
  // 输入：取新一轮执行编号（来自页面提示词预览——Agent 实际可见的权威来源），Agent 随即收尾这轮空核对
  const promptText = await f_skillsBox(f).inputValue();
  const newRunId = (promptText.match(/skc-\d{8}-\d{6}-[0-9a-f]{4,}/) || [])[0];
  assert.ok(newRunId, `重试提示词应带新一轮执行编号（实际：${promptText.split('\n').find((l) => l.includes('skc-')) || promptText.slice(0, 200)}）`);
  // 输入：看合并按钮（新一轮仍在进行中）
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "重试后文档合并按钮就位：[data-docs-merge]").toBeAttached();
  assert.match(await mergeBtn.getAttribute('title'), /AI 技能核对进行中/, `新一轮进行中禁用原因应变为进行中（实际：${await mergeBtn.getAttribute('title')}）`);
  // 输入：Agent 收尾这轮空核对
  await agent.call(['skillscheck', 'done', newRunId, '--summary', '未发现问题']);
  await f_reenter(f, i_VERSION.id, 'docmerge');
  // 预期 3：新一轮收尾后合并解锁——旧一轮的决断与中断都不带入
  assert.notEqual(await mergeBtn.getAttribute('aria-disabled'), 'true', `新一轮收尾后文档合并应解锁（实际提示：${await mergeBtn.getAttribute('title')}）`);
});

/**
 * 场景：原文片段在文件里出现不止一次时无法定位替换处——「提交」整批停下（REQ-20261208-002 SPEC-02）：
 * 发布文档也不提交、不写任何文件、不产生提交，建议标为过期。
 * 输入：【文件】把 SKILL.md 改成原文出现两次；【界面】全部审核；【Agent】回执一条该原文的过时建议并收尾；
 * 【界面】接受后点 ⑤ 提交。
 * 预期：提示含「原文已变化」、目标文件与「重新核对」；SKILL.md 保持两处原文不被改写；dev 无发布文档与技能文档提交；
 * main 无技能文档提交；建议卡「过期」。
 * 单号：REQ-20261208-002 SPEC-02（原文出现多次补分支）。
 */
test('SC-SKILL-10 原文片段出现多次时提交整体暂停', async function test_SC_SKILL_10_原文片段出现多次时暂停应用(t) {
  // 输入：可合并世界；先人工把 SKILL.md 改成原文出现两次
  const f = await f_openMergeable(t);
  const edited = `# demo 技能\n\n## 安装\n\n${f_ORIG}\n\n## 校验\n\n${f_ORIG}\n`;
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`, edited);
  // 输入：全部审核；Agent 回执一条以该原文为片段的建议并收尾
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  await f_reenter(f, i_VERSION.id, 'docs');
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：点 ⑤ 提交
  await expect(f.page.locator('[data-pf-commit]'), "提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交结果提示：#toast").toBeVisible();
  const toastText = await f.page.locator('#toast').innerText();
  // 预期 1：整批停下——提示含「原文已变化」、点名文件并要求重新核对
  assert.ok(toastText.includes('原文已变化'), `原文出现多次时提交应整批停下并提示原文已变化（实际提示：${toastText}）`);
  assert.ok(toastText.includes(f_MAIN), `暂停提示应点名原文出现多次的文件（实际提示：${toastText}）`);
  assert.match(toastText, /重新核对/, `暂停提示应要求重新核对（实际提示：${toastText}）`);
  // 预期 2：两处原文都保持原样，dev 没有发布文档与技能文档提交，main 没有技能文档提交
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`), edited, '原文出现多次时不应改写文件');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 发布文档')).length, 0, '技能校验失败时发布文档也不应提交');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '暂停时 dev 不应有技能文档提交');
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '暂停时 main 不应有技能文档提交');
  // 预期 3：建议卡标为过期
  await f_reenter(f, i_VERSION.id, 'docs');
  assert.match(await f_cards(f.page).nth(0).innerText(), /过期/, '原文出现多次的建议应标为过期');
});

/**
 * 场景：缺失类建议在「文档提交」时落盘——--at 指定的行恰好出现一次时插入其后；--at 为空时追加到文末；
 * 随后的「文档合并」只重放，不再改写（REQ-20261208-002 SPEC-01 缺失类分支）。
 * 输入：【界面】全部审核；【Agent】回执两条缺失建议（一条 --at「## 上报」、一条 --at 为空）并收尾；
 * 【界面】全部采纳后点 ⑤ 提交；进「文档合并」执行。
 * 预期：提交后 dev 工作区与 dev 头两笔提交就位（技能文档在前一笔是发布文档）；合并后 main 与 dev 内容一致、
 * 头两笔为重放；合并不新增技能文档提交。
 * 单号：REQ-20261208-002 SPEC-01（缺失类建议落盘补分支）。
 */
test('SC-SKILL-11 缺失类建议提交时按位置插入或追加', async function test_SC_SKILL_11_缺失类建议合并时按位置插入或追加(t) {
  // 输入：可合并世界；全部审核；Agent 回执两条缺失建议（一条带位置、一条不带）并收尾
  const f = await f_openMergeable(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '缺失', '--at', '## 上报', '--orig', '', '--new', '运行 atb report 回执进度。', '--note', '本版新增上报说明']);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '缺失', '--at', '', '--orig', '', '--new', '文末补充：联系看板管理员。']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 2 处缺失']);
  await f_reenter(f, i_VERSION.id, 'docs');
  // 输入：全部采纳后点 ⑤ 提交
  await f.page.locator('[data-skc-accept-all]').click();
  await expect.poll(() => f_pending(f.page), { message: "全部采纳后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  await expect(f.page.locator('[data-pf-commit]'), "提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
  // 预期 1：dev 工作区文件——「## 上报」行后插入第一条；原文「npm install demo」不受影响；第二条追加到文末
  const expected = `# demo 技能\n\n## 安装\n\n${f_ORIG}\n\n## 上报\n运行 atb report 回执进度。\n文末补充：联系看板管理员。\n`;
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`), expected, '缺失类建议应在提交时按 --at 插入其后、--at 为空追加文末');
  // 预期 2：dev 头两笔为技能文档提交与发布文档提交（相邻、发布在前）
  assert.deepEqual(f_git(['log', 'dev', '-2', '--format=%s']).split('\n'), [`docs: 技能文档 ${i_VERSION.id}`, `docs: 发布文档 ${i_VERSION.id}`], '提交后 dev 头两笔应为技能文档提交与发布文档提交');
  // 输入：执行文档合并（只重放）
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "合并完成提示：#toast").toContainText('文档已合并入 main');
  // 预期 3：main 里的文件与 dev 工作区一致，头两笔为重放；合并不在 dev 新增技能文档提交
  assert.equal(f_git(['show', `main:${f_MAIN}`]), expected.trim(), 'main 里的 SKILL.md 应带同样的插入与追加结果');
  assert.deepEqual(f_git(['log', 'main', '-2', '--format=%s']).split('\n'), [`docs: 技能文档 ${i_VERSION.id}`, `docs: 发布文档 ${i_VERSION.id}`], 'main 头两笔应为技能文档提交与发布文档提交的重放');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 1, '合并不应在 dev 新增技能文档提交');
});

/**
 * 场景：有已接受建议但当前分支不是 dev——合并在写任何文件前被拦下，提示切回 dev 且不自动切分支。
 * 输入：【Git】文档提交后把当前分支切到 feature-x；【界面】接受一条建议后点「文档合并入 main」。
 * 预期：提示含「不在 dev」并点名当前分支；SKILL.md 保持原文；dev / main 都没有技能文档提交（无部分落盘，可切回 dev 重试）。
 * 单号：REQ-20261201-007 SPEC-06-4；REQ-20261208-002 完善轮核对：本例提交发生在核对收尾之前，合并走的是
 * 保留的兜底应用路径（REQ-20261208-002 SPEC-03），不在 dev 分支的拦截继续成立，用例保留不动。
 */
test('SC-SKILL-12 不在 dev 分支时合并被拦', async function test_SC_SKILL_12_不在dev分支时合并被拦(t) {
  // 输入：可合并世界；文档提交；Agent 回执一条并收尾；人工接受
  const f = await f_openMergeable(t);
  await f_commitDocs(f);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  await f_reenter(f, i_VERSION.id, 'docs');
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：把当前分支切离 dev（发布文档已提交，文件内容不变）
  f_git(['switch', '-c', 'feature-x']);
  // 输入：执行文档合并
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "合并被拦提示：#toast").toContainText('不在 dev');
  // 预期 1：提示点名当前分支且不自动切分支
  assert.match(await f.page.locator('#toast').innerText(), /feature-x/, '拦截提示应点名当前分支');
  assert.equal(f_git(['branch', '--show-current']), 'feature-x', '看板不应自动切分支');
  // 预期 2：没有任何文件被改写、dev / main 都没有技能文档提交（可切回 dev 重试）
  assert.ok(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`).includes(f_ORIG), '非 dev 分支时不应改写技能文档');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '被拦时 dev 不应有技能文档提交');
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 0, '被拦时 main 不应有技能文档提交');
});
