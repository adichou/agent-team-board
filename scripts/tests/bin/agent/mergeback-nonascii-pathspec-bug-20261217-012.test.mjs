// BUG-20261217-012 收口提交遇到中文名路径失败的命令行黑盒用例：目标仓库 core.quotepath 为默认值时，
// 真实 git 会把含非 ASCII 字符的路径以「双引号 + C 风格八进制转义」形态输出（git status --porcelain
// 与 git diff --name-only 皆然）。收口读取改动路径的解析只去引号、不还原转义（diff 通道连引号都不去），
// 带转义的假路径进入分组提交计划后 pathspec 匹配不到任何文件，合回在「整理提交」一步失败，条目被挂到
// 「待人工确认提交」，dev 没有任何新提交。经 atb report 与批量 run receipt 验证真实合回：中文名路径按
// 原始字符提交进 dev，工作区正常清理。
// Git 走 litenvi-node 内存 Git；quotepath 行为用 t_onRun 读侧钩子按真实 git 输出契约改写（只介入
// status --porcelain 与 diff --name-only 两条读路径通道：默认调用改写为引号 + 八进制转义形态，
// 带 -c core.quotepath=false 的调用直接放行（真实 git 该配置下输出原始路径），带 -z 的调用改为
// NUL 结尾记录且不转义（真实 git -z 口径）），其余命令不介入。项目数据只落内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPO_URL = new URL('../../../../', import.meta.url);
const f_REPOSITORY = fileURLToPath(f_REPO_URL);
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ID = 'BUG-20261217-012';
const f_ITEM_REL = `agent-team-board/data/bugs/${f_ID}`;
const f_CN_DOC_ONE = 'docs/UI预览与接入.md';
const f_CN_DOC_TWO = 'docs/调试与协作指南.md';
const f_CN_TEXT = '# 中文名示例文档\n\n正文内容保持原样。\n';

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：在指定 Git 工作目录（看板目录或工作区）里执行 Git 命令，返回原始结果（读侧经 quotepath 钩子）。
function f_gitAt(cwd, argv) {
  return child.spawnSync('git', argv, { cwd, encoding: 'utf8' });
}

// 私有：按真实 git 默认 core.quotepath 行为转写单个路径——含非 ASCII 字符、引号或反斜杠的路径
// 整体加双引号，非 ASCII 与控制字节按 UTF-8 字节转八进制转义，引号与反斜杠按 C 风格转义；
// 常规 ASCII 路径真实 git 不加引号，原样返回。
function f_quoteGitPath(p) {
  if (!/[^\x20-\x7e]/.test(p) && !/["\\]/.test(p)) return p;
  let out = '';
  for (const byte of Buffer.from(p, 'utf8')) {
    if (byte >= 0x80 || byte < 0x20) out += `\\${byte.toString(8).padStart(3, '0')}`;
    else if (byte === 0x22) out += '\\"';
    else if (byte === 0x5c) out += '\\\\';
    else out += String.fromCharCode(byte);
  }
  return `"${out}"`;
}

// 私有：porcelain 一整行（XY 码 + 路径，改名行箭头两侧各一个路径）按 quotepath 口径转写。
function f_quoteStatusLine(line) {
  const code = line.slice(0, 2);
  const body = line.slice(3);
  const parts = body.includes(' -> ') ? body.split(' -> ') : [body];
  return `${code} ${parts.map(f_quoteGitPath).join(' -> ')}`;
}

// 私有：安装 quotepath 读侧钩子——真实 git 默认配置下 status --porcelain 与 diff --name-only
// 对非 ASCII 路径输出引号 + 八进制转义；显式 -c core.quotepath=false 时输出原始路径；-z 时
// 输出 NUL 结尾记录且不转义。虚拟 Git 不模拟 quotepath，由钩子对齐真实输出契约（写入命令
// 与其余读取命令不介入）。用例结束自动摘除钩子。
function f_installQuotepathHook(t) {
  mgr.command('git').t_onRun((call, runBuiltin) => {
    const argv = call.argv.filter((a) => a !== '--no-optional-locks');
    const ci = argv.indexOf('-c');
    if (ci >= 0 && String(argv[ci + 1] || '') === 'core.quotepath=false') return;
    const isStatus = argv[0] === 'status' && argv.includes('--porcelain');
    const isDiffNames = argv[0] === 'diff' && argv.includes('--name-only');
    if (!isStatus && !isDiffNames) return;
    const result = runBuiltin();
    const lines = String(result.stdout || '').split('\n').filter((l) => l !== '');
    if (argv.includes('-z')) return { ...result, stdout: lines.map((l) => `${l}\0`).join('') };
    const mapped = lines.map(isStatus ? f_quoteStatusLine : f_quoteGitPath);
    return { ...result, stdout: mapped.length ? `${mapped.join('\n')}\n` : '' };
  });
  t.after(() => { mgr.command('git').t_onRun(null); });
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划的 Bug 条目、dev 基线提交与收口
// 即合回的并发设置。条目夹具文案不含界面关键词，test-cases.md 不登记用例（合回前验证只看
// 登记，验证环节整体跳过）。npm 边界装配为全部成功（收口相关脚本不参与本单断言）。
function f_world(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-mergeback-nonascii-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  t_installOs();
  t_installGit();
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 0, stdout: '', stderr: '' }; },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', f_REPO_URL).href)};\n`);
  // 上报即合回：并发度 1（运行数据不进 Git）。
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json',
    JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  // 条目夹具：Bug 三段、文案不含界面关键词、test-cases.md 不登记用例。
  f_write(f_ROOT, `${f_ITEM_REL}/README.md`, `# ${f_ID} 中文名路径收口示例\n\n## 问题现象\n\n改动路径含中文字符时收口提交在整理分组一步失败，说明文字足够长。\n\n## 复现步骤\n\n认领后在工作区写入中文名文档并上报，说明文字足够长。\n\n## 期望行为\n\n中文名路径与英文名路径一样正常收口提交，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: `中文名路径收口示例 ${f_ID}`, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-17T00:00:00.000Z', updatedAt: '2026-12-17T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  f_installQuotepathHook(t);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD };
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：读取 dev（主仓 HEAD）最终树上的全部路径。
function f_devTreePaths(git, root) {
  return f_gitAt(root, ['ls-tree', '--name-only', '-r', 'HEAD']).stdout.split('\n').filter(Boolean);
}

/**
 * 场景：已提交草稿含中文名路径时经 atb report 收口。
 * 输入：【Git】工作区里提交一笔改动 docs/UI预览与接入.md 的草稿提交；【命令】认领后上报。
 * 预期：dev 树含原始中文名路径且内容逐字一致，无八进制转义残留路径，工作区随合回清理。
 * 单号：BUG-20261217-012
 */
test('SC-01 已提交草稿的中文名路径收口提交成功', async function testCommittedNonAsciiDraftMergesBack(t) {
  const { agent, git, f_ROOT, f_BOARD } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', '前置：认领应登记工作区路径');
  const wt = worktree.path;
  f_write(wt, f_CN_DOC_ONE, f_CN_TEXT);
  // 输入：钩子已把 porcelain 读侧输出转成真实 git 默认 quotepath 形态（引号 + 八进制转义）
  const status = f_gitAt(wt, ['status', '--porcelain', '-uall']).stdout;
  assert.equal(status, `?? ${f_quoteGitPath(f_CN_DOC_ONE)}\n`, `前置：quotepath 模拟应转写非 ASCII 路径：${JSON.stringify(status)}`);
  const add = f_gitAt(wt, ['add', f_CN_DOC_ONE]);
  assert.equal(add.status, 0, `前置：应暂存中文名文件：${add.stderr}`);
  const draft = f_gitAt(wt, ['commit', '-m', `feat: 中文名草稿 ${f_ID}`]);
  assert.equal(draft.status, 0, `前置：应提交中文名草稿：${draft.stderr}`);
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  // 预期 1：上报本身完成（收口失败不阻断上报）
  assert.equal(report.code, 0, `上报应完成：${report.err || report.out}`);
  // 预期 2：合回使 dev 前进（EXPECT-01：中文名路径照常收口）
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回应使 dev 前进');
  // 预期 3：dev 树含原始中文名路径，且无八进制转义残留路径（EXPECT-01 验收）
  const tree = f_devTreePaths(git, f_ROOT);
  assert.ok(tree.includes(f_CN_DOC_ONE), `dev 应包含中文名文件原始路径：${JSON.stringify(tree.filter((p) => p.startsWith('docs/')))}`);
  assert.ok(!tree.some((p) => p.includes('\\3')), `dev 不应出现八进制转义残留路径：${JSON.stringify(tree)}`);
  // 预期 4：dev 上内容逐字一致
  assert.equal(f_gitAt(f_ROOT, ['show', `HEAD:${f_CN_DOC_ONE}`]).stdout, f_CN_TEXT, 'dev 应保留中文名文件原文');
  // 预期 5：合回成功后工作区随清理删除
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/workspaces/${f_ID}.json`), false, '合回成功后工作区记录应删除');
});

/**
 * 场景：上报时仍未提交的中文名现场文件经 atb report 收口（事故原样：改动含中文名文档且未提交）。
 * 输入：【Git】工作区里只写不提交 docs/调试与协作指南.md；【命令】认领后上报（现场保存随后合回）。
 * 预期：dev 树含原始中文名路径且内容逐字一致，无八进制转义残留路径，工作区随合回清理。
 * 单号：BUG-20261217-012
 */
test('SC-02 上报时未提交的中文名现场文件收口提交成功', async function testUncommittedNonAsciiSceneMergesBack(t) {
  const { agent, git, f_ROOT, f_BOARD } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const worktree = await f_worktreeOf(agent, f_ID);
  const wt = worktree.path;
  f_write(wt, f_CN_DOC_TWO, f_CN_TEXT);
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  // 预期 1：上报本身完成（现场保存与合回失败不阻断上报）
  assert.equal(report.code, 0, `上报应完成：${report.err || report.out}`);
  // 预期 2：合回使 dev 前进（EXPECT-01：未提交的中文名现场文件照常收口）
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回应使 dev 前进');
  // 预期 3：dev 树含原始中文名路径，且无八进制转义残留路径（EXPECT-01 验收）
  const tree = f_devTreePaths(git, f_ROOT);
  assert.ok(tree.includes(f_CN_DOC_TWO), `dev 应包含中文名文件原始路径：${JSON.stringify(tree.filter((p) => p.startsWith('docs/')))}`);
  assert.ok(!tree.some((p) => p.includes('\\3')), `dev 不应出现八进制转义残留路径：${JSON.stringify(tree)}`);
  // 预期 4：dev 上内容逐字一致
  assert.equal(f_gitAt(f_ROOT, ['show', `HEAD:${f_CN_DOC_TWO}`]).stdout, f_CN_TEXT, 'dev 应保留中文名文件原文');
  // 预期 5：合回成功后工作区随清理删除
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/workspaces/${f_ID}.json`), false, '合回成功后工作区记录应删除');
});

/**
 * 场景：批量回执通道（loop next → claim → report --run → run receipt）收口中文名路径改动。
 * 输入：【Git】工作区里写未提交的中文名文档；【命令】批量领取、上报并交 reported 回执。
 * 预期：回执自动收口状态为 committed，dev 树含原始中文名路径，工作区随合回清理。
 * 单号：BUG-20261217-012
 */
test('SC-03 批量回执通道收口中文名路径提交成功', async function testBatchReceiptCommitsNonAsciiPath(t) {
  const { agent, git, f_ROOT, f_BOARD } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const next = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(next.code, 0, `前置：loop next 应成功：${next.err || next.out}`);
  const claim = JSON.parse(next.out.trim());
  assert.equal(claim.itemId, f_ID, '前置：应领到本单条目');
  const claimedNow = await agent.run(['claim', f_ID, '--by', 'w1', '--run', claim.runId]);
  assert.equal(claimedNow.code, 0, `前置：认领应成功：${claimedNow.err || claimedNow.out}`);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  f_write(worktree.path, f_CN_DOC_ONE, f_CN_TEXT);
  const reportRun = await agent.run(['report', f_ID, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(reportRun.code, 0, `前置：上报应完成：${reportRun.err || reportRun.out}`);
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  assert.equal(receiptRun.code, 0, `回执应完成：${receiptRun.err || receiptRun.out}`);
  const receipt = JSON.parse(receiptRun.out.trim());
  // 预期 1：回执自动收口状态为 committed（EXPECT-01：run receipt 收口中文名路径提交成功）
  const auto = receipt.autoCommit || {};
  assert.equal(auto.status, 'committed', `回执自动收口应为 committed：${JSON.stringify(auto)}`);
  // 预期 2：dev 前进且树含原始中文名路径，无八进制转义残留路径
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回应使 dev 前进');
  const tree = f_devTreePaths(git, f_ROOT);
  assert.ok(tree.includes(f_CN_DOC_ONE), `dev 应包含中文名文件原始路径：${JSON.stringify(tree.filter((p) => p.startsWith('docs/')))}`);
  assert.ok(!tree.some((p) => p.includes('\\3')), `dev 不应出现八进制转义残留路径：${JSON.stringify(tree)}`);
  // 预期 3：合回成功后工作区随清理删除
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/workspaces/${f_ID}.json`), false, '合回成功后工作区记录应删除');
});
