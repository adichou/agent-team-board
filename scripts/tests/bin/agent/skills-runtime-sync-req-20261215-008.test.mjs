// REQ-20261215-008 技能统一从 runtime/skills 读取的用例（bin/agent 分区）：每例先经 mock agent 的
// 宿主命令通道驱动真实 atb 入口（loop next / loop prompt / init），再核对项目
// agent-team-board/runtime/skills/ 的复制结果。覆盖面：非 atb 项目从 atb 安装目录复制、项目根
// skills/ 独有文件并入；同名文件不覆盖并在命令输出列出跳过清单；atb 项目从根 skills/ 全量复制
// （含项目扩展技能目录）；重复执行后旧文件被替换；复制失败输出警告且命令继续。
// 说明：serve 与 refine next 与已测入口共用同一刷新实现（条目 test-cases.md 未覆盖范围有记录）；
// 提示词路径指向与文档指针在 skills-runtime-prompts-req-20261215-008.test.mjs 核对。
// 本单实现前登记用例为红灯。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-skills-sync-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：atb 仓库（复制来源）里的参考文档清单。
const f_REFERENCE_DOCS = ['plain-language.md', 'test-comments.md', 'test-entry.md', 'access-levels.md', 'test-writing.md'];

// 私有：atb 项目世界播种的根 skills/ 树（模拟仓库源码；含项目扩展技能目录）。
const f_ATB_SKILL_TREE = [
  ['skills/atb-req/SKILL.md', '# atb 源 atb-req\n'],
  ['skills/atb-refine/SKILL.md', '# atb 源 atb-refine\n'],
  ['skills/atb-dev/SKILL.md', '# atb 源 atb-dev\n'],
  ['skills/references/test-comments.md', '# atb 源 注释规范\n'],
  ['skills/atb-req-ext/SKILL.md', '# atb 扩展技能\n'],
];

// 私有：在卷内某目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：读卷内项目根下的文件。
function f_readProject(rel) {
  try {
    return fs.readFileSync(path.join(f_ROOT, rel), 'utf8');
  } catch {
    return null;
  }
}

// 私有：读 atb 仓库（安装目录复制来源）里的真实文件（真实仓库根在 mock 排除清单内，透传真盘）。
function f_readSource(rel) {
  return fs.readFileSync(path.join(f_REPOSITORY, rel), 'utf8');
}

// 私有：种一条条目（登记模板文档 + 状态文件）。
function f_seedItem(id, title, status, createdAt) {
  f_write(f_ROOT, `agent-team-board/data/requirements/${id}/README.md`, `# ${id} ${title}\n`);
  f_write(f_ROOT, `agent-team-board/data/requirements/${id}/design.md`, '# 设计 — 示例\n');
  f_write(f_ROOT, `agent-team-board/data/requirements/${id}/test-cases.md`, '# 测试用例 — 示例\n');
  fs.writeFileSync(path.join(f_ROOT, 'agent-team-board/runtime/status', `${id}.json`), JSON.stringify({
    id, type: 'requirement', title, status, parent: null, owner: null,
    createdAt, updatedAt: createdAt,
    agentCompletedAt: null, lastReport: null, history: [],
  }));
}

// 私有：装配项目世界；isAtb 决定 package.json 的 name，fullBoard 决定是否预先搭好看板
// 目录（loop next / loop prompt 世界需要；走 init 的世界不预搭，由 init 建目录）。
function f_seedWorld(t, isAtb, { fullBoard }) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  f_write(f_ROOT, 'package.json', `${JSON.stringify({
    name: isAtb ? 'agent-team-board' : 'demo',
    version: '1.0.0',
    type: 'module',
    bin: { atb: 'scripts/atb.mjs' },
  }, null, 2)}\n`);
  f_write(f_ROOT, '.gitignore', 'agent-team-board/runtime/\nnode_modules/\n');
  if (isAtb) {
    for (const [rel, text] of f_ATB_SKILL_TREE) f_write(f_ROOT, rel, text);
  }
  if (fullBoard) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
      fs.mkdirSync(`${f_ROOT}/agent-team-board/${dir}`, { recursive: true });
    }
    // REQ-20261212-001：样例项目显式固定并发度 1，缺省值变化不影响这些用例。
    f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json', JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
    f_seedItem('REQ-20261215-801', '技能同步样例条目', 'planned', '2026-12-15T00:00:01.000Z');
    const git = i_gitFace(f_ROOT);
    git.i_run(['init', '-b', 'dev']);
    git.i_run(['add', '-A', '--', '.']);
    git.i_run(['commit', '-m', 'chore: 测试基线']);
  }
}

// 私有：非 atb 项目世界（demo，预搭看板）。
function f_worldNonAtb(t) {
  f_seedWorld(t, false, { fullBoard: true });
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：atb 项目世界（name=agent-team-board，预搭看板），播种根 skills/ 树作为复制来源。
function f_worldAtbFull(t) {
  f_seedWorld(t, true, { fullBoard: true });
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：未初始化的 atb 项目世界（只有项目清单与根 skills/，init 由用例驱动）。
function f_worldAtbFresh(t) {
  f_seedWorld(t, true, { fullBoard: false });
  return i_createMockAgent({ projectRoot: f_ROOT });
}

/**
 * 场景：SC-01 非 atb 项目领取时从 atb 安装目录刷新 runtime/skills。
 * 输入：无根 skills/ 的非 atb 项目（内存卷 + 内存 git），一条已计划条目；【Agent】atb loop next --json。
 * 预期：领取成功；runtime/skills/ 下有 atb-req、atb-refine、atb-dev 技能与 references/ 五份参考文档，
 *       内容与 atb 仓库（安装目录）一致；项目根没有 skills/ 时跳过第二步不报错。
 * 单号：REQ-20261215-008。
 */
test('SC-01 非atb项目领取时从安装目录刷新runtime技能', async function testNonAtbLoopNextRefreshesRuntimeSkills(t) {
  // 输入：无根 skills/ 的非 atb 项目，直接领取。
  const agent = f_worldNonAtb(t);
  const next = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(next.code, 0, `非 atb 项目 loop next 应成功：${next.err || next.out}`);
  const receipt = JSON.parse(next.out);
  // 预期 1：领取成功，领到已计划条目。
  assert.equal(receipt.itemId, 'REQ-20261215-801', '应领到播种的已计划条目');
  // 预期 2：runtime/skills/ 下通用技能与 references 齐全。
  for (const rel of ['atb-req/SKILL.md', 'atb-refine/SKILL.md', 'atb-dev/SKILL.md']) {
    assert.ok(f_readProject(`agent-team-board/runtime/skills/${rel}`), `领取后 runtime/skills/${rel} 应存在`);
  }
  for (const doc of f_REFERENCE_DOCS) {
    assert.ok(f_readProject(`agent-team-board/runtime/skills/references/${doc}`), `领取后 runtime/skills/references/${doc} 应存在`);
  }
  // 预期 3：复制内容与 atb 安装目录（本仓库）一致。
  assert.equal(
    f_readProject('agent-team-board/runtime/skills/atb-req/SKILL.md'),
    f_readSource('skills/atb-req/SKILL.md'),
    'runtime 技能正文应与 atb 安装目录一致',
  );
  assert.equal(
    f_readProject('agent-team-board/runtime/skills/references/test-comments.md'),
    f_readSource('skills/references/test-comments.md'),
    'runtime 参考文档应与 atb 安装目录一致',
  );
});

/**
 * 场景：SC-02 非 atb 项目同名文件不覆盖且输出列出跳过清单。
 * 输入：项目根 skills/ 播种与安装目录同名文件（atb-req/SKILL.md、references/test-comments.md）和
 *       独有扩展技能（my-ext/SKILL.md）；【Agent】atb loop prompt（文本输出）。
 * 预期：同名文件的 runtime 副本保持安装目录内容；独有扩展复制到位；输出列出被跳过文件的项目根
 *       相对路径并提示不会生效；提示词里不再出现「见 skills/atb-req/SKILL.md」旧相对引用。
 * 单号：REQ-20261215-008。
 */
test('SC-02 非atb项目同名文件不覆盖并列出跳过清单', async function testNonAtbSameNameFilesKeptInstallVersion(t) {
  // 输入：项目根 skills/ 播种同名与独有文件。
  const agent = f_worldNonAtb(t);
  f_write(f_ROOT, 'skills/atb-req/SKILL.md', '# 项目自定义 atb-req\n');
  f_write(f_ROOT, 'skills/references/test-comments.md', '# 项目改写注释规范\n');
  f_write(f_ROOT, 'skills/my-ext/SKILL.md', '# 项目专属扩展\n');
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `非 atb 项目 loop prompt 应成功：${prompt.err || prompt.out}`);
  const text = `${prompt.out}${prompt.err}`;
  // 预期 1：同名文件保留安装目录版本，不被项目根版本覆盖。
  assert.equal(
    f_readProject('agent-team-board/runtime/skills/atb-req/SKILL.md'),
    f_readSource('skills/atb-req/SKILL.md'),
    '同名技能文件应以 atb 安装目录版本为准',
  );
  assert.equal(
    f_readProject('agent-team-board/runtime/skills/references/test-comments.md'),
    f_readSource('skills/references/test-comments.md'),
    '同名参考文档应以 atb 安装目录版本为准',
  );
  // 预期 2：项目根独有扩展技能复制到位。
  assert.equal(f_readProject('agent-team-board/runtime/skills/my-ext/SKILL.md'), '# 项目专属扩展\n', '项目独有技能应复制进 runtime/skills');
  // 预期 3：输出列出被跳过文件（项目根相对路径）与不会生效提示。
  assert.match(text, /不会生效/, '命令输出应提示项目根同名文件不会生效');
  assert.match(text, /(^|[^/\w])skills\/atb-req\/SKILL\.md/, '命令输出应以项目根相对路径列出被跳过的技能文件');
  assert.match(text, /(^|[^/\w])skills\/references\/test-comments\.md/, '命令输出应以项目根相对路径列出被跳过的参考文档');
  // 预期 4：调度提示词不再保留「见 skills/atb-req/SKILL.md」旧相对引用（改指 runtime 路径）。
  assert.doesNotMatch(text, /见 skills\/atb-req\/SKILL\.md/, '调度提示词不应再用安装目录相对路径引用技能');
});

/**
 * 场景：SC-03 atb 项目初始化时从根 skills/ 全量复制（含项目扩展技能目录）。
 * 输入：package.json name=agent-team-board 的项目，根 skills/ 播种三个技能、references 与
 *       atb-req-ext 扩展目录；【Agent】atb init。
 * 预期：init 成功；runtime/skills/ 与根 skills/ 播种树逐文件一致（含 atb-req-ext）。
 * 单号：REQ-20261215-008。
 */
test('SC-03 atb项目init全量复制根skills含扩展目录', async function testAtbProjectInitCopiesWholeSkillsTree(t) {
  // 输入：未初始化的 atb 项目世界 + 真实 init 入口。
  const agent = f_worldAtbFresh(t);
  const result = await agent.run(['init']);
  assert.equal(result.code, 0, `atb 项目 init 应成功：${result.err || result.out}`);
  // 预期 1：runtime/skills/ 与根 skills/ 播种树逐文件一致。
  for (const [rel, text] of f_ATB_SKILL_TREE) {
    assert.equal(f_readProject(`agent-team-board/runtime/skills/${rel.slice('skills/'.length)}`), text, `init 后 runtime/skills/${rel.slice('skills/'.length)} 应与根 skills 一致`);
  }
});

/**
 * 场景：SC-04 atb 项目重复执行后旧文件被替换。
 * 输入：atb 项目世界先 init 完成一次复制；修改根 skills/atb-req/SKILL.md 内容后执行 atb loop prompt。
 * 预期：runtime 副本内容随源码更新（重复执行是覆盖式刷新）。
 * 单号：REQ-20261215-008。
 */
test('SC-04 atb项目重复执行替换旧文件', async function testAtbProjectRepeatRefreshReplacesOldContent(t) {
  // 输入：先 init 复制一次，再修改根 skills 源文件。
  const agent = f_worldAtbFresh(t);
  const inited = await agent.run(['init']);
  assert.equal(inited.code, 0, `atb 项目 init 应成功：${inited.err || inited.out}`);
  f_write(f_ROOT, 'skills/atb-req/SKILL.md', '# atb 源 atb-req 第二版\n');
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `atb 项目 loop prompt 应成功：${prompt.err || prompt.out}`);
  // 预期：runtime 副本内容更新为修改后的源文件内容。
  assert.equal(
    f_readProject('agent-team-board/runtime/skills/atb-req/SKILL.md'),
    '# atb 源 atb-req 第二版\n',
    '重复执行后 runtime 副本应被源文件新内容替换',
  );
});

/**
 * 场景：SC-05 复制失败输出警告且命令继续。
 * 输入：atb 项目世界把 agent-team-board/runtime/skills 预先占位成普通文件（复制目标无法建目录）；
 *       【Agent】atb loop prompt。
 * 预期：命令仍成功（退出码 0），输出包含「未能刷新 / 刷新失败」类警告；调度提示词照常生成。
 * 单号：REQ-20261215-008。
 */
test('SC-05 复制失败输出警告且命令继续', async function testRefreshFailureWarnsButCommandProceeds(t) {
  // 输入：runtime/skills 被占位成普通文件。
  const agent = f_worldAtbFull(t);
  f_write(f_ROOT, 'agent-team-board/runtime/skills', '占用');
  const prompt = await agent.run(['loop', 'prompt']);
  // 预期 1：命令主流程不因刷新失败而中断。
  assert.equal(prompt.code, 0, `刷新失败时 loop prompt 仍应成功：${prompt.err || prompt.out}`);
  // 预期 2：输出包含刷新失败的警告。
  const text = `${prompt.out}${prompt.err}`;
  assert.match(text, /未能刷新|刷新失败/, '命令输出应包含 runtime/skills 未能刷新的警告');
  assert.match(text, /调度提示词/, '刷新失败后调度提示词应照常生成');
});
