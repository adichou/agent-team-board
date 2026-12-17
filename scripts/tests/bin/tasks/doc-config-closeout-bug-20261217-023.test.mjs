// BUG-20261217-023 收口归组用例：业务项目里，工作分支上已提交的文档与配置（按位置判定：
// 任意位置 .md + 常见配置扩展名，SPEC-02）随收口进 dev 的 doc 组提交（SPEC-07），不再因
// 文件名不在产品文档名单里被归入业务组或带回主仓；疑似密钥文件（.env*、*.pem、*.key、
// 含 credential 子串，按文件名判定）不进 doc 组（SPEC-03）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report / run receipt，
// 收口合回走生产分组提交代码；工作分支上的过程提交由用例经内存 Git 在工作区真实创建；环境边界走
// litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 被测项目刻意使用不含 litenvi-node 与 lint 脚本的清单：本单验证收口归组行为，不把用例登记等
// litenvi 专属门槛混进来；样例条目 README 无编号规格，规格映射核对按既有口径跳过。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ID = 'REQ-20261008-001';
const f_ITEM_DIR = `agent-team-board/data/requirements/${f_ID}`;
// 业务项目基线：根文档 + 子目录 SKILL 文档 + 配置文件 + 疑似密钥文件（全部进 dev 基线提交）。
const f_BASE_DESIGN = '# DESIGN\n\n基线设计说明。\n';
const f_BASE_FILES = {
  'DESIGN.md': f_BASE_DESIGN,
  'skills/litenvi-node-use/SKILL.md': '---\nname: litenvi-node-use\n---\n\n基线技能说明。\n',
  'docs/api.md': '# API\n\n基线接口说明。\n',
  'config/settings.yaml': 'level: info\n',
  'server.key': 'baseline-key\n',
};
const f_ITEM_SECTION = '\n## 本单新增\n\n- 本单补充。\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配独立项目（内存 Git 世界 dev 基线 + 一条已计划条目 + 业务项目文件基线）并返回模拟
// Agent 与 Git 观测句柄。开发并发度固定 1：上报回执当场合回。
function f_world(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-doc-config-closeout-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  f_write(f_ROOT, `${f_ITEM_DIR}/README.md`, `# ${f_ID} 文档收口归组示例\n\n## 背景\n\n示例条目：工作分支上已提交的文档与配置随收口进 dev。\n`);
  f_write(f_ROOT, `${f_ITEM_DIR}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', title: '文档收口归组示例', status: 'planned', createdAt: '2026-12-18T00:00:00.000Z', history: [] }));
  for (const [rel, text] of Object.entries(f_BASE_FILES)) f_write(f_ROOT, rel, text);
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT };
}

// 私有：批量领取并认领条目（loop next + claim --run），返回运行信息（含工作区路径）。
async function f_claim(agent) {
  const next = await agent.json(['loop', 'next', '--by', 'w1']);
  await agent.call(['claim', next.itemId, '--by', 'w1', '--run', next.runId]);
  return next;
}

// 私有：上报并交 reported 回执，返回回执 JSON（并发度 1 时回执当场合回）。
async function f_reportAndReceipt(agent, next) {
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'w1', '--run', next.runId]);
  return await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

// 私有：dev 上主题含单号的提交（时间升序，含触及路径）。
function f_itemCommits(git) {
  return git.i_log().filter((commit) => commit.subject.includes(f_ID));
}

// 私有：本单 dev 提交的「主题 + 路径」摘要（断言消息用）。
function f_commitSummary(git) {
  return JSON.stringify(f_itemCommits(git).map((commit) => [commit.subject.slice(0, 40), commit.paths]));
}

// 私有：在工作区给文件追加本单小节，并以合规主题提交（模拟 Agent 开发过程提交）。
function f_commitInWorktree(wt, rel, itemId) {
  const wgit = i_gitFace(wt);
  fs.mkdirSync(path.dirname(path.join(wt, rel)), { recursive: true });
  fs.writeFileSync(path.join(wt, rel), `${f_BASE_FILES[rel]}${f_ITEM_SECTION}`);
  const run = wgit.i_run(['commit', '-m', `doc: 补充 ${rel} ${itemId}`, '--', rel]);
  assert.equal(run.status, 0, `前置：工作区过程提交应成功（${rel}）：${run.stderr || run.stdout}`);
}

/**
 * 场景：SC-06 工作分支上已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev，
 *       疑似密钥文件不进 doc 组（对应 SPEC-07 正常流程、SPEC-03 排除口径）。
 * 输入：【文件】dev 基线含 DESIGN.md、skills/litenvi-node-use/SKILL.md、docs/api.md、
 *       config/settings.yaml、server.key；【命令】loop next、claim，在工作区给 SKILL 文档、
 *       子目录文档与配置文件各追加本单小节并合规提交，report --run、run receipt。
 * 预期：收口 committed；dev 上触及这些文件的提交主题为 doc 组（doc: 开头）；doc 组提交不
 *       含疑似密钥文件 server.key；主工作区无这些文件的未提交遗留。
 * 单号：BUG-20261217-023。
 */
test('SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev', async function testDocConfigCloseoutDocGroup(t) {
  const { agent, git, f_ROOT } = f_world(t);
  // 输入：认领出工作区并合规提交文档与配置
  const next = await f_claim(agent);
  const show = await agent.json(['show', next.itemId]);
  const wt = show.worktree.path;
  assert.equal(typeof wt, 'string', '认领后应给出工作区路径');
  f_commitInWorktree(wt, 'skills/litenvi-node-use/SKILL.md', f_ID);
  f_commitInWorktree(wt, 'docs/api.md', f_ID);
  f_commitInWorktree(wt, 'config/settings.yaml', f_ID);
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：收口 committed
  assert.equal(receipt.autoCommit?.status, 'committed', `上报收口应 committed：${JSON.stringify(receipt)}`);
  const commits = f_itemCommits(git);
  // 预期 2：SKILL 文档、子目录文档与配置进 doc 组提交（RED：现行分组把它们归入业务组，主题非 doc:）
  const docCommits = commits.filter((commit) => commit.subject.startsWith('doc:'));
  for (const rel of ['skills/litenvi-node-use/SKILL.md', 'docs/api.md', 'config/settings.yaml']) {
    const touched = docCommits.filter((commit) => commit.paths.includes(rel));
    assert.ok(touched.length > 0, `${rel} 应出现在 dev 的 doc 组提交里：${f_commitSummary(git)}`);
  }
  // 预期 3：疑似密钥文件不进 doc 组提交（server.key 本单无改动，任何本单提交都不应触及）
  for (const commit of commits) {
    assert.ok(!commit.paths.includes('server.key'), `doc 组提交不应触及疑似密钥文件 server.key：${JSON.stringify(commit.paths)}`);
  }
  // 预期 4：主仓无这些文件的未提交遗留
  const dirty = git.i_run(['status', '--porcelain', '-uall']).stdout.split('\n').filter((line) => /SKILL\.md|api\.md|settings\.yaml/.test(line));
  assert.deepEqual(dirty, [], `主仓不应留下未提交的文档与配置遗留：${JSON.stringify(dirty)}`);
});
