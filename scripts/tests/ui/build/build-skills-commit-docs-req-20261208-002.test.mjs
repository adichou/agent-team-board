// 已接受的技能文档建议改为在「文档提交」时应用并提交（REQ-20261208-002）浏览器功能用例：
// 真实页面 + 真实 atb 命令行 + 生产前后端，环境边界全部经 litenvi-node 门面
//（文件走 lite-fs 内存卷，Git 走 lite-child_process 的 git 命令）。技能文档一律经 seed 写进项目根
// skills/（初始条件），AI 的核对结论一律经真实命令 atb skillscheck 回执产生；不手写运行账本、
// 不 Mock 任何自研业务函数。
// 本单分析阶段登记的红灯用例（实现前应真实跑红）：SC-01 防重复应用（SPEC-04）、SC-02 新一轮核对随
// 重新提交应用（SPEC-05）、SC-03 界面如实反馈（SPEC-06）、SC-04 文案中英文同步（SPEC-07）。
// 提交时应用的主路径、整批停下与兜底（SPEC-01 / 02 / 03）由修订后的
// build-skills-doc-req-20261201-007.test.mjs（SC-SKILL-06 / 07 / 10 / 11）覆盖，登记见本单 test-cases.md。
// 用例注释格式：用例上方「场景 / 输入 / 预期」；断言按「预期 1/2/…」逐条注释；红灯断言一律用
// node:assert 直接断当前事实（不靠等待超时报红）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openDocuments, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_DEFAULT_FILES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
const f_MAIN = 'skills/demo-skill/SKILL.md';
const f_ORIG = 'npm install demo';

// 技能块与其说明行（说明行是 REQ-20261208-002 界面设计约定的类名钩子，本单尚未实现时 count 为 0，由 node:assert 报红灯）
const f_block = (page) => page.locator('section.bld-docs-skills');
const f_cards = (page) => f_block(page).locator('.bld-skc-issue');
const f_pending = (page) => f_block(page).locator('.bld-docs-skc-count').innerText();
const f_applyNote = (page) => f_block(page).locator('.bld-skills-apply-note');
// 英文模式下界面文案不得残留的字符集（与 build-i18n-bug-20261208-001 同口径）：汉字、CJK 标点与全角标点
const f_HAS_CJK = /[\u4e00-\u9fff\u3000-\u303f\uff01-\uff5f]/;

/** 输入：项目根写出一组技能文档（demo-skill 一个真技能 + 散落 README 噪声）。 */
function f_seedSkills(fs) {
  const write = (rel, text) => {
    fs.mkdirSync(`${i_PROJECT_ROOT}/${rel.slice(0, rel.lastIndexOf('/'))}`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, text);
  };
  write(f_MAIN, `# demo 技能\n\n## 安装\n\n${f_ORIG}\n\n## 上报\n`);
  write('skills/README.md', '# 技能目录说明\n');
}

/** 输入：已合并版本 + 五份默认语言文档 + 项目根 skills/，进入「文档与翻译」步骤。skills=false 时不种 skills/。 */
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

/** 输入：刷新页面并重进指定步骤（docs 默认），等该步骤既有控件就位后返回。 */
async function f_reenter(f, id, step = 'docs') {
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${id}"]`).click();
  await f.page.locator(`[data-step="${step}"]`).click();
  // 文档与翻译：语言集输入框在加载态就已渲染（disabled），要等到可用才算数据就位；文档合并：按钮只在数据加载后才渲染
  if (step === 'docs') await expect(f.page.locator('#bldDocLangs'), '重进 docs 步骤：发布流程数据就位').toBeEnabled();
  else await expect(f.page.locator('[data-docs-merge]'), '重进 docmerge 步骤：文档合并按钮就位').toBeAttached();
}

/** 输入：Agent 回执一条 SKILL.md 过时建议并收尾，返回 runId。 */
async function f_checkOne(f, agent) {
  const { runId } = await agent.json(['skillscheck', 'start', '--id', i_VERSION.id]);
  await agent.call(['skillscheck', 'issue', runId, '--file', f_MAIN, '--type', '过时', '--at', '## 安装', '--orig', f_ORIG, '--new', 'npm i demo', '--note', '安装命令已改名']);
  await agent.call(['skillscheck', 'done', runId, '--summary', '发现 1 处问题']);
  return runId;
}

/** 输入：在项目根执行一条 git 命令并断言成功，返回去空白后的输出。 */
function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

/** 输入：dev 上「docs: 技能文档」主题的提交笔数。 */
function f_devSkillCommits() {
  return f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length;
}

/** 输入：装配「已合并版本 + 一个关联条目 + 语言集仅 cn + 五份默认语言文档（尚未入 Git）+ skills/（已在 main 基线里）」，
 * 当前分支 dev，进入文档与翻译。 */
async function f_openMergeable(t) {
  const a = i_item(1, { status: 'done' });
  return f_openSkillDocs(t, {
    ...i_boardData({ items: [a] }),
    version: { items: [{ itemId: a.id, commits: ['01'.repeat(20)] }], langs: ['cn'] },
    git: false,
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'base.txt', 'skills']);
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

/** 输入：点顶栏语言按钮切到英文；预期：语言按钮变为「中」（英文态标志，词典既有行为）。 */
async function f_toEnglish(page) {
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言按钮应切到英文态（按钮显示「中」）').toHaveText('中');
}

/**
 * 场景：同一轮核对只应用一次——提交时应用后，再次「重新提交」（发布文档无变化 → 空操作）与「文档合并入 main」
 * 及其幂等重试都不再应用、不再产生新的技能文档提交，合并只重放既有那笔（REQ-20261208-002 SPEC-04）。
 * 输入：【Git】main 基线、当前 dev；【Agent】回执一条并收尾；【界面】接受后点 ⑤ 提交；
 * 【接口】再 POST /api/build/docs/commit 一次（重新提交语义）；【界面】合并并重试。
 * 预期：首次提交后 dev 恰有一笔技能文档提交；重新提交返回 200 且不新增提交、头提交不变；
 * 合并后 main 恰有一笔重放；重试合并不新增任何提交。
 * 单号：REQ-20261208-002 SPEC-04。
 */
test('SC-REQ-20261208-002-01 已应用轮次重新提交与合并不重复应用', async function test_SC_REQ_20261208_002_01_已应用轮次不重复应用(t) {
  // 输入：可合并世界；全部审核；Agent 回执一条并收尾；界面接受
  const f = await f_openMergeable(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_checkOne(f, agent);
  await f_reenter(f, i_VERSION.id);
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：点 ⑤ 提交（应用）
  await expect(f.page.locator('[data-pf-commit]'), "提交按钮就位：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
  // 预期 1：首次提交后 dev 恰有一笔技能文档提交（与发布文档相邻两笔）
  assert.equal(f_devSkillCommits(), 1, `提交应恰好产生一笔技能文档提交（实际：${f_git(['log', 'dev', '--format=%s'])}）`);
  assert.equal(f_git(['log', 'dev', '-1', '--format=%s']), `docs: 技能文档 ${i_VERSION.id}`, 'dev 头应为技能文档提交');
  const appliedHash = f_git(['log', 'dev', '-1', '--format=%H']);
  // 输入：重新提交（接口直调，等价「重新提交」语义；发布文档无变化）
  const again = await f.environment.http.request('POST', '/api/build/docs/commit', { id: i_VERSION.id });
  assert.equal(again.status, 200, `重新提交应成功（实际 ${again.status}：${JSON.stringify(again.json)}）`);
  // 预期 2：不重复应用——dev 上技能文档提交仍是同一笔，发布文档也没有新提交
  assert.equal(f_devSkillCommits(), 1, '重新提交不应重复应用技能文档');
  assert.equal(f_git(['log', 'dev', '-1', '--format=%H']), appliedHash, '重新提交后 dev 头应仍是原技能文档提交');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 发布文档')).length, 1, '重新提交（发布文档无变化）不应新增发布文档提交');
  // 输入：文档合并
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "合并完成提示：#toast").toContainText('文档已合并入 main');
  // 预期 3：合并只重放——main 恰有一笔技能文档提交，dev 不新增
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 1, '合并后 main 应恰有一笔技能文档提交（重放）');
  assert.equal(f_devSkillCommits(), 1, '合并不应在 dev 新增技能文档提交');
  // 输入：重试合并（幂等）
  await f_reenter(f, i_VERSION.id, 'docmerge');
  await f.page.locator('[data-docs-merge]').click();
  await expect(f.page.locator('#toast'), "重试合并提示：#toast").toContainText('不重复执行');
  // 预期 4：重试合并不新增任何技能文档提交
  assert.equal(f_git(['log', 'main', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 技能文档')).length, 1, '重试合并不应重复产生技能文档提交');
  assert.equal(f_devSkillCommits(), 1, '重试合并不应在 dev 新增技能文档提交');
});

/**
 * 场景：提交后又做了一轮技能核对并接受新建议——点「提交」重新提交时应用这一轮；发布文档没有变化
 * （重新提交是空操作）也照常应用并单独提交；界面不得被「已提交」拦下（按钮不进入「⑤ 已提交 ✓」禁用态、
 * 提示不是「满足「合并入 main」前置」的短路口径）（REQ-20261208-002 SPEC-05）。
 * 输入：【界面】先提交一笔（还没有核对）；【Agent】新一轮回执一条并收尾；【界面】接受后点 ⑤ 提交（重新提交）。
 * 预期：提交按钮保持可点；重新提交的提示不再是短路口径；dev 上发布文档提交仍一笔（空操作）、
 * 技能文档提交一笔（本轮应用）；SKILL.md 已写入；建议卡显示「已应用」与提交短号。
 * 单号：REQ-20261208-002 SPEC-05、SPEC-06。
 */
test('SC-REQ-20261208-002-02 新一轮已接受建议随重新提交应用', async function test_SC_REQ_20261208_002_02_新一轮建议随重新提交应用(t) {
  // 输入：可合并世界；还没有核对时先提交一笔（只有发布文档）
  const f = await f_openMergeable(t);
  await f_commitDocs(f);
  assert.equal(f_devSkillCommits(), 0, '还没有核对时提交不应产生技能文档提交');
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 发布文档')).length, 1, '首次提交应有一笔发布文档提交');
  // 输入：新一轮核对并接受
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_checkOne(f, agent);
  await f_reenter(f, i_VERSION.id);
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  // 输入：点 ⑤ 提交（重新提交；发布文档无变化）
  // 预期 1：不得被「已提交」拦下——存在未应用的已接受建议时，提交按钮不得进入「⑤ 已提交 ✓」禁用态
  const commitBtn = f.page.locator('[data-pf-commit]');
  const btnText = await commitBtn.innerText();
  assert.equal(btnText.includes('已提交 ✓'), false, `有未应用的已接受建议时提交按钮应保持可点，不应进入已提交禁用态（实际：${btnText}）`);
  await expect(commitBtn, "重新提交按钮可点：[data-pf-commit]").not.toHaveAttribute('aria-disabled', 'true');
  await commitBtn.click();
  await expect(f.page.locator('#toast'), "重新提交结果提示：#toast").toBeVisible();
  const toastText = await f.page.locator('#toast').innerText();
  // 预期 2：提示不应再出现「满足「合并入 main」前置」的短路口径
  assert.equal(toastText.includes('满足「合并入 main」前置'), false, `重新提交不应被已提交短路提示挡下（实际提示：${toastText}）`);
  // 预期 3：发布文档无变化 → 不新增发布文档提交；技能文档应用并单独提交一笔
  await expect.poll(() => f_devSkillCommits(), { timeout: 10_000, message: '重新提交应应用新一轮技能文档' }).toBe(1);
  assert.equal(f_git(['log', 'dev', '--format=%s']).split('\n').filter((s) => s.startsWith('docs: 发布文档')).length, 1, '发布文档无变化时重新提交不应新增发布文档提交');
  assert.ok(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MAIN}`).includes('npm i demo'), '重新提交后技能文档应已写入');
  // 预期 4：建议卡显示「已应用」与技能文档提交短号
  const shortHash = f_git(['log', 'dev', '-1', '--format=%h']);
  await f_reenter(f, i_VERSION.id);
  const cardText = await f_cards(f.page).nth(0).innerText();
  assert.match(cardText, /已应用/, `提交后建议卡应显示已应用（实际：${cardText}）`);
  assert.ok(cardText.includes(shortHash), `建议卡应带提交短号 ${shortHash}（实际：${cardText}）`);
});

/**
 * 场景：界面如实反馈（REQ-20261208-002 SPEC-06）——技能块提交前显示「将在点『提交』时写入文件并提交」的说明、
 * 核对与决断按钮的悬浮提示改为提交时口径；提交成功后建议卡状态章升级为「已应用」并带提交短号；合并页说明只讲合并。
 * 输入：【界面】有技能、核对收尾、一条建议待决断的世界看说明与按钮提示；接受并提交后看建议卡；进文档合并页看说明。
 * 预期：说明行存在且不再写「文档合并」；「接受」「AI 技能核对」按钮提示含「提交」不含「文档合并」时应用口径；
 * 提交后建议卡含「已应用」与短号；合并页说明不再提「应用」。
 * 单号：REQ-20261208-002 SPEC-06。
 */
test('SC-REQ-20261208-002-03 提交前后技能块反馈与应用状态', async function test_SC_REQ_20261208_002_03_提交前后技能块反馈与应用状态(t) {
  // 输入：可合并世界；全部审核；Agent 回执一条并收尾（建议待决断）
  const f = await f_openMergeable(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_checkOne(f, agent);
  await f_reenter(f, i_VERSION.id);
  // 预期 1：技能块提交前显示应用说明，且说明点名「提交」、不写「文档合并」
  assert.equal(await f_applyNote(f.page).count(), 1, '技能块应显示提交时应用的说明（.bld-skills-apply-note）');
  const noteText = await f_applyNote(f.page).innerText();
  assert.ok(noteText.includes('提交'), `说明应点名「提交」触发（实际：${noteText}）`);
  assert.equal(noteText.includes('文档合并'), false, `说明不应再写「文档合并」时应用（实际：${noteText}）`);
  // 预期 2：「接受」按钮悬浮提示改为提交时口径
  const acceptTitle = await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).getAttribute('title');
  assert.ok(String(acceptTitle).includes('提交'), `接受按钮提示应说明提交时应用（实际：${acceptTitle}）`);
  assert.equal(String(acceptTitle).includes('文档合并'), false, `接受按钮提示不应再写文档合并（实际：${acceptTitle}）`);
  // 预期 3：「AI 技能核对」按钮悬浮提示不再写「在「文档合并」时应用」
  const checkTitle = await f.page.locator('[data-pf-skillscheck]').getAttribute('title');
  assert.equal(String(checkTitle).includes('文档合并'), false, `核对按钮提示不应再写文档合并时应用（实际：${checkTitle}）`);
  // 输入：接受并提交
  await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).click();
  await expect.poll(() => f_pending(f.page), { message: "接受后待处理计数：() => f_pending(f.page)" }).toContain('待处理 0 项');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "提交完成提示：#toast").toContainText('文档已提交');
  await expect.poll(() => f_devSkillCommits(), { timeout: 10_000, message: '提交应应用技能文档' }).toBe(1);
  const shortHash = f_git(['log', 'dev', '-1', '--format=%h']);
  await f_reenter(f, i_VERSION.id);
  // 预期 4：提交成功后建议卡显示「已应用」与提交短号
  const cardText = await f_cards(f.page).nth(0).innerText();
  assert.match(cardText, /已应用/, `提交后建议卡应显示已应用（实际：${cardText}）`);
  assert.ok(cardText.includes(shortHash), `建议卡应带提交短号 ${shortHash}（实际：${cardText}）`);
  // 输入：进入文档合并页
  await f.page.locator('[data-step="docmerge"]').click();
  await expect(f.page.locator('[data-docs-merge]'), "文档合并按钮就位：[data-docs-merge]").toBeAttached();
  // 预期 5：合并页说明只讲合并（cherry-pick 重放），不再提「应用」
  const paneText = await f.page.locator('.bld-docmerge-pane').innerText();
  assert.equal(paneText.includes('应用'), false, `合并页说明不应再提「应用」（实际：${paneText}）`);
});

/**
 * 场景：技能块新增与改动文案中英文同步（REQ-20261208-002 SPEC-07）——提交前应用说明与「接受」按钮悬浮提示
 * 在英文模式下显示英文，无中文与全角标点残留（不锁定具体英文措辞，词条由实现按既有风格落定）。
 * 输入：【界面】有技能、核对收尾、一条建议待决断的世界；先确认中文态说明就位，再切英文看同一批节点。
 * 预期：说明行存在；英文模式下说明行与「接受」按钮悬浮提示无中文字符与全角标点残留。
 * 单号：REQ-20261208-002 SPEC-07。
 */
test('SC-REQ-20261208-002-04 技能块新文案英文模式无中文残留', async function test_SC_REQ_20261208_002_04_新文案英文模式无中文残留(t) {
  // 输入：可合并世界；全部审核；Agent 回执一条并收尾（建议待决断）
  const f = await f_openMergeable(t);
  await f_approve(f, f_DEFAULT_FILES);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await f_checkOne(f, agent);
  await f_reenter(f, i_VERSION.id);
  // 预期 1：中文态下提交前说明已就位（词条接入的前提）
  assert.equal(await f_applyNote(f.page).count(), 1, '技能块应显示提交时应用的说明（.bld-skills-apply-note）');
  // 输入：切英文
  await f_toEnglish(f.page);
  // 预期 2：英文模式下说明行无中文与全角标点残留
  const noteText = await f_applyNote(f.page).innerText();
  assert.equal(f_HAS_CJK.test(noteText), false, `英文模式下提交应用说明不应残留中文（实际：${noteText}）`);
  // 预期 3：英文模式下「接受」按钮悬浮提示无中文残留
  const acceptTitle = await f.page.locator(`[data-skc-accept="${f_MAIN}|0"]`).getAttribute('title');
  assert.equal(f_HAS_CJK.test(String(acceptTitle)), false, `英文模式下接受按钮提示不应残留中文（实际：${acceptTitle}）`);
});
