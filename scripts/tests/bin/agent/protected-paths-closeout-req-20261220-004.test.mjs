// REQ-20261220-004 受保护路径收口拦截（红灯用例：现行收口对「改了哪个文件」不做区分，任何上报
// 都自动合回 dev）。本单预期：改动集命中 arch/protected-paths.json 清单（通配符模式）时合回挂起
// 转人工确认，工作区保留；清单文件自身被改同样拦截；清单无法解析时整体兜底拦截；收口静态检查按
// dev 版守卫配置执行（工作区改松守卫不能让违规溜进 dev）；批量（run receipt + loop mergeback）与
// 单条（atb report 手动收口）路径行为一致。
// 现场装配同 BUG-20261218-011：模拟 Agent 经宿主终端工具执行完整 atb.mjs（claim → 工作区写改动 →
// report / receipt → mergeback），内存卷 + 真 Git（lite-cmd-git）；npm 在外部命令边界承接——lint 规则
// 以「生效配置里是否带守卫标记」建模（配置决定检查结果），不模拟真实 ESLint。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots, i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'REQ-20261220-901'; // 夹具本地条目号（隔离假世界，不与真实条目相关）
const f_OWNER = 'dev-protected-paths';
const f_LIST_FILE = 'arch/protected-paths.json';
const f_HOOKS_FILE = 'hooks/hooks.json';
const f_GUARD_MARKER = 'f_atbGuardNoTodo'; // dev 版守卫配置的规则标记（lint 替身据此判定生效配置）
const f_HOOKS_STRICT = '{\n  "guard": "strict"\n}\n';
const f_HOOKS_LOOSE = '{\n  "guard": "loose",\n  "bypass": true\n}\n'; // 差异摘要 +2 −1
const f_CONFIG_STRICT = `// 收口守卫基线（${f_GUARD_MARKER} 启用）\nexport default { rules: { 'atb/no-todo': 'error' } };\n`;
const f_CONFIG_LOOSE = '// 守卫已放宽：规则全部关闭\nexport default { rules: {} };\n';

// 装配独立 Node 项目假世界：内存卷 + 真 Git（lite-cmd-git）+ 命令边界。list 为清单对象（JSON 序列化
// 落盘）；listRaw 传原始字符串时按原样写清单文件（清单损坏场景）；lintGuard 为真时清单带 lint 脚本与
// dev 版守卫配置（eslint.config.mjs 含 f_GUARD_MARKER），npm lint 替身按「生效配置是否含标记 + 受检
// 文件是否含 TODO」回包（配置或文件缺失、含 TODO 都算违规）；其余 npm 调用即时成功（合回结束的
// 轮次全量测试不拉真实进程）。
function f_world(t, { list = { version: 1, paths: ['hooks/**'] }, listRaw = null, lintGuard = false } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-protected-paths-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上，真实依赖解析同时服务内存项目
  // 与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。链接目标取依赖实际所在的那份
  // node_modules（i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      const cwd = typeof ctx?.cwd === 'function' ? String(ctx.cwd()) : '';
      if (lintGuard && argv[0] === 'run' && argv[1] === 'lint' && cwd) {
        let config = null;
        try { config = fs.readFileSync(path.join(cwd, 'eslint.config.mjs'), 'utf8'); } catch { config = null; }
        if (config !== null && config.includes(f_GUARD_MARKER)) {
          let guarded = null;
          try { guarded = fs.readFileSync(path.join(cwd, 'src/guarded.js'), 'utf8'); } catch { guarded = null; }
          if (guarded === null || guarded.includes('TODO')) {
            return { status: 1, stdout: '', stderr: `${path.join(cwd, 'src/guarded.js')}:1:1 error 按收口生效的守卫配置应检出 TODO 违规（文件缺失或含 TODO）\n` };
          }
        }
      }
      return { status: 0, stdout: '', stderr: '' };
    },
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/arch`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/src`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  // 项目种子：清单、受保护文件样例、普通源码；lintGuard 世界另带 lint 脚本与 dev 版守卫配置。
  if (list !== null || listRaw !== null) fs.writeFileSync(`${f_ROOT}/${f_LIST_FILE}`, listRaw !== null ? listRaw : `${JSON.stringify(list, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/${f_HOOKS_FILE}`, f_HOOKS_STRICT);
  fs.writeFileSync(`${f_ROOT}/src/baseline.js`, 'export const base = 1;\n');
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo-protected-paths',
    version: '1.0.0',
    type: 'module',
    ...(lintGuard ? { scripts: { lint: 'npm run lint' } } : {}),
  }, null, 2)}\n`);
  if (lintGuard) fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, f_CONFIG_STRICT);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '受保护路径收口拦截', createdAt: '2026-12-20T08:04:45Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 受保护路径收口拦截\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const added = git.i_run(['add', '--', '.gitignore', 'package.json', ...(list !== null || listRaw !== null ? ['arch'] : []), 'hooks', 'scripts', 'src', ...(lintGuard ? ['eslint.config.mjs'] : []), 'agent-team-board/data']);
  assert.equal(added.status, 0, `前置：基线暂存应成功：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'chore: 受保护路径测试基线']);
  assert.equal(committed.status, 0, `前置：基线提交应成功：${committed.stderr}`);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), root: f_ROOT, git };
}

// 准备（不藏断言基线）：手动通道认领，返回条目工作区绝对路径。
async function f_claimWorktree(agent) {
  const claim = await agent.run(['claim', f_ID, '--by', f_OWNER]);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const show = await agent.json(['show', f_ID]);
  assert.equal(typeof show.worktree?.path, 'string', `前置：认领应检出条目工作区：${JSON.stringify(show.worktree)}`);
  return show.worktree.path;
}

// 观测（共用读面）：dev 分支提交数、条目状态、待人工确认清单文本。
function f_devLog(git) {
  return git.i_log();
}
async function f_confirmList(agent) {
  return agent.run(['confirm', 'list']);
}

/**
 * 场景：SC-01 触及受保护文件的上报不自动合回——改动集命中清单模式时合回挂起转人工确认，工作区
 * 保留现场，条目保持开发中；同时覆盖 SPEC-05：同一上报里的普通文件不得被拆分先合回。
 * 输入：【清单】paths: ["hooks/**"]；【工作区改动】受保护文件 hooks/hooks.json（已跟踪，改松守卫）
 * 与普通新文件 src/feature.js；【链路】claim → report（无 run 手动收口）。
 * 预期：dev 不出现任何本单收口提交（受保护与普通文件都不入库，整体转确认）；预期 2：条目保持
 * 开发中（现状验证不拦截、条目被置为已合入 → 断言红灯）；预期 3：工作区目录保留；预期 4：待人工
 * 确认清单列出本条目。
 * 单号：REQ-20261220-004（SPEC-02 主场景 / SPEC-05 关联）。
 */
test('SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认', async function test_SC01_ProtectedChangePausesCloseout(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后在条目工作区写受保护文件改动与普通新文件，再上报。
  // 装配有效性断言（BUG-20261222-007）：自建夹具的依赖链接与排除清单失效时，经模拟 Agent 的
  // 首个交互以断言失败呈现，不静默抛装配错误。
  let wt;
  await assert.doesNotReject(async () => {
    wt = await f_claimWorktree(agent);
  }, '装配有效性：模拟安装与认领应能解析依赖（自建夹具的依赖链接与排除清单）');
  fs.writeFileSync(path.join(wt, f_HOOKS_FILE), f_HOOKS_LOOSE);
  fs.writeFileSync(path.join(wt, 'src/feature.js'), 'export const feature = 1;\n');
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '触及受保护文件', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成（收口被拦不等于上报失败）：${report.err || report.out}`);
  // 预期 1：不自动合回——dev 上不新增任何提交（现状验证自动合回产出 doc/test/fix 三组 → 红灯）
  const logAfter = f_devLog(git);
  assert.equal(logAfter.length, logBefore, `触及受保护路径时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  // 预期 1（续）：路径级断言与长度断言同一观测口径，只看本次上报新增的提交——夹具基线是根提交且
  // 含受保护文件，内存 git 的 diff-tree 对根提交会列出全部基线文件路径（真实 git 不列根提交路径），
  // 遍历 dev 全历史会把基线误判成本单合回，拦截正确也恒假（run-20261221-1328 交回证据）。
  const newCommits = logAfter.slice(logBefore);
  assert.ok(!newCommits.some((c) => (c.paths || []).includes(f_HOOKS_FILE)), `受保护文件不得被合回：${JSON.stringify(newCommits.map((c) => c.subject))}`);
  assert.ok(!newCommits.some((c) => (c.paths || []).includes('src/feature.js')), `普通文件不得在本轮被拆分合回（SPEC-05 整体转确认）：${JSON.stringify(newCommits.map((c) => c.subject))}`);
  // 预期 2：条目保持开发中，不进入已合入（现状验证 report 后条目被置为已合入 → 红灯）
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  // 预期 3：工作区现场保留（现状验证合回成功后工作区被清理 → 红灯）
  assert.ok(fs.existsSync(wt), `工作区目录应保留现场：${wt}`);
  // 预期 4：挂起经既有待人工确认通道可见
  const list = await f_confirmList(agent);
  assert.equal(list.code, 0, `待人工确认清单应可读取：${list.err || list.out}`);
  assert.ok(list.out.includes(f_ID), `待人工确认清单应列出本条目：${list.out}`);
});

/**
 * 场景：SC-02 挂起详情列出被改动的受保护文件与差异摘要（新增、删除行数），普通文件一并出现在
 * 确认范围里（整体转确认的人工核对面）。
 * 输入：同 SC-01 现场与改动（hooks/hooks.json 差异为 +2 −1）；report 挂起后读 atb confirm show。
 * 预期：详情含受保护文件路径、+2/−1 行数摘要与普通文件路径（现状验证无挂起记录、confirm show
 * 报「未找到」→ 断言红灯）。
 * 单号：REQ-20261220-004（SPEC-02 差异摘要）。
 */
test('SC-02 挂起详情列出受保护文件与差异摘要', async function test_SC02_ConfirmDetailListsProtectedDiffstat(t) {
  const { agent } = f_world(t);
  // 输入：同 SC-01 触发挂起，然后读单条详情
  const wt = await f_claimWorktree(agent);
  fs.writeFileSync(path.join(wt, f_HOOKS_FILE), f_HOOKS_LOOSE);
  fs.writeFileSync(path.join(wt, 'src/feature.js'), 'export const feature = 1;\n');
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '触及受保护文件', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  const detail = await agent.run(['confirm', 'show', f_ID]);
  // 预期：详情列出受保护文件与 +2 −1 差异摘要，普通文件同在确认范围（现状验证无挂起 → 红灯）
  assert.equal(detail.code, 0, `挂起详情应可查看：${detail.code} ${detail.err || detail.out}`);
  assert.ok(detail.out.includes(f_HOOKS_FILE), `详情应列出受保护文件：${detail.out}`);
  assert.match(detail.out, /\+2/, `差异摘要应给出新增 2 行：${detail.out}`);
  assert.match(detail.out, /-1|−1/, `差异摘要应给出删除 1 行：${detail.out}`);
  assert.ok(detail.out.includes('src/feature.js'), `普通文件应一并出现在确认范围：${detail.out}`);
});

/**
 * 场景：SC-03 通配符模式命中——清单只登记模式（非逐字路径）时，命中模式的文件改动同样拦截。
 * 输入：【清单】paths: ["hooks/*.json"]（不含逐字路径 hooks/hooks.json）；【工作区改动】
 * hooks/hooks.json；report 手动收口。
 * 预期：dev 无新提交、条目保持开发中、待人工确认清单列出本条目（现状验证清单不参与收口判定、
 * 改动被自动合回 → 断言红灯）。
 * 单号：REQ-20261220-004（SPEC-01 匹配口径）。
 */
test('SC-03 通配符模式命中受保护文件同样拦截', async function test_SC03_WildcardPatternIntercepts(t) {
  const { agent, git } = f_world(t, { list: { version: 1, paths: ['hooks/*.json'] } });
  // 输入：工作区改命中模式的文件后上报
  const wt = await f_claimWorktree(agent);
  fs.writeFileSync(path.join(wt, f_HOOKS_FILE), f_HOOKS_LOOSE);
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '通配符命中', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期：模式命中即拦截（现状验证无拦截 → 红灯）
  const logAfter = f_devLog(git);
  assert.equal(logAfter.length, logBefore, `通配符命中时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  const list = await f_confirmList(agent);
  assert.ok(list.out.includes(f_ID), `待人工确认清单应列出本条目：${list.out}`);
});

/**
 * 场景：SC-04 清单文件自身被改同样拦截——清单内容未把清单文件登记进模式，靠清单自保护兜住
 * 「把文件从清单里删掉来绕过」的路径。
 * 输入：【清单】paths: ["hooks/**"]（不覆盖 arch/）；【工作区改动】arch/protected-paths.json
 * 改为空清单；report 手动收口。
 * 预期：dev 无新提交、条目保持开发中、待人工确认清单列出本条目（现状验证清单改动被自动合回 →
 * 断言红灯）。
 * 单号：REQ-20261220-004（SPEC-01 清单自保护）。
 */
test('SC-04 受保护清单文件自身被改同样拦截', async function test_SC04_ListFileSelfProtection(t) {
  const { agent, git } = f_world(t, { list: { version: 1, paths: ['hooks/**'] } });
  // 输入：工作区把清单改松（清空 paths）后上报
  const wt = await f_claimWorktree(agent);
  fs.writeFileSync(path.join(wt, f_LIST_FILE), '{\n  "version": 1,\n  "paths": []\n}\n');
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '改松清单', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期：清单自身改动即拦截（现状验证无拦截 → 红灯）
  const logAfter = f_devLog(git);
  assert.equal(logAfter.length, logBefore, `清单文件被改时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  const list = await f_confirmList(agent);
  assert.ok(list.out.includes(f_ID), `待人工确认清单应列出本条目：${list.out}`);
});

/**
 * 场景：修改 ESLint 配置的同步上报整体暂停，交给人工审阅配置。
 * 输入：没有受保护路径清单；改松根配置，并添加带 TODO 的文件后调用 report。
 * 预期：dev 分支不写入新提交，条目保持开发中，确认详情列出配置和同批文件。
 * 单号：REQ-20261220-004（SC-05 经 BUG-20261224-001 EXPECT-01 修订）。
 */
test('SC-05 收口静态检查按 dev 版守卫配置执行', async function test_SC05_CloseoutLintUsesDevGuard(t) {
  // 输入：工作区改松 lint 配置并放入违规文件后上报。
  const { agent, git } = f_world(t, { list: null, lintGuard: true });
  const wt = await f_claimWorktree(agent);
  fs.writeFileSync(path.join(wt, 'eslint.config.mjs'), f_CONFIG_LOOSE);
  fs.writeFileSync(path.join(wt, 'src/guarded.js'), 'export const loose = 1; // TODO: 被放松的违规\n');
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '守卫被改松', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期 1：dev 保持原提交数且工作区仍可修改。
  assert.equal(f_devLog(git).length, logBefore, '人工确认前 dev 不得写入本单任何改动');
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', '条目应在开发中等待人工确认');
  assert.ok(fs.existsSync(wt), '工作区应保留供人工查看差异');
  // 预期 2：独立确认记录指出 ESLint 配置，并列出整个改动集。
  const detail = await agent.run(['confirm', 'show', f_ID]);
  assert.equal(detail.code, 0, `应生成可读取的待确认记录：${detail.err || detail.out}`);
  assert.match(detail.out, /原因：[^\n]*ESLint 配置/, `应明确指出 ESLint 配置触发人工确认：${detail.out}`);
  assert.match(detail.out, /eslint\.config\.mjs/, '确认详情应列出根 ESLint 配置');
  assert.match(detail.out, /src\/guarded\.js/, '确认详情应列出本单同批普通文件');
});

/**
 * 场景：SC-06 批量上报路径与单条路径行为一致——run receipt 后经 loop mergeback 合回时，触及受
 * 保护文件的条目同样不合回、挂起待人工确认。
 * 输入：同 SC-01 现场与改动；链路 loop next → claim（带 run）→ report（带 run）→ run receipt
 * reported → loop mergeback。
 * 预期：合回数 0（现状验证 mergeback 直接合回 → 红灯）、dev 无新提交、条目保持开发中、待人工
 * 确认清单列出本条目。
 * 单号：REQ-20261220-004（SPEC-07 批量与单条一致）。
 */
test('SC-06 批量上报路径同样拦截转人工确认', async function test_SC06_BatchReceiptPathIntercepts(t) {
  const { agent, git } = f_world(t);
  // 输入：批量链路领取、写受保护改动、上报并交回执，再串行合回
  const next = await agent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(next.itemId, f_ID, `前置：应领取到本条目：${JSON.stringify(next)}`);
  const claim = await agent.run(['claim', f_ID, '--by', f_OWNER, '--run', next.runId]);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const show = await agent.json(['show', f_ID]);
  const wt = show.worktree?.path;
  assert.equal(typeof wt, 'string', `前置：认领应检出条目工作区：${JSON.stringify(show.worktree)}`);
  fs.writeFileSync(path.join(wt, f_HOOKS_FILE), f_HOOKS_LOOSE);
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '批量通道触及受保护文件', '--by', f_OWNER, '--run', next.runId]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const mergeback = await agent.json(['loop', 'mergeback', '--by', f_OWNER]);
  // 预期 1：触及受保护文件的条目不得合回（现状验证 mergeback 自动合回 → 红灯）
  assert.equal(mergeback.merged, 0, `批量合回不得合入触及受保护文件的条目：${JSON.stringify(mergeback).slice(0, 400)}`);
  // 预期 2：dev 无新提交、条目保持开发中、挂起可见
  const logAfter = f_devLog(git);
  assert.equal(logAfter.length, logBefore, `批量通道拦截时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const after = await agent.json(['show', f_ID]);
  assert.equal(after.status, 'in-progress', `条目应停在开发中等待人工确认：${after.status}`);
  const list = await f_confirmList(agent);
  assert.ok(list.out.includes(f_ID), `待人工确认清单应列出本条目：${list.out}`);
});

/**
 * 场景：SC-07 清单无法解析时的兜底——宁可误拦不可漏放，清单存在但 JSON 损坏时本次改动整体转
 * 人工确认，挂起原因注明清单无法解析。
 * 输入：【清单】损坏的 JSON 原文；【工作区改动】普通已跟踪文件 src/baseline.js；report 手动收口。
 * 预期：dev 无新提交、条目保持开发中、挂起详情注明清单无法解析（现状验证清单不参与判定、改动
 * 被自动合回 → 断言红灯）。
 * 单号：REQ-20261220-004（SPEC-08 清单兜底）。
 */
test('SC-07 清单无法解析时整体转人工确认', async function test_SC07_UnparsableListFallback(t) {
  const { agent, git } = f_world(t, { listRaw: '{ "version": 1, "paths": [broken' });
  // 输入：工作区改普通文件后上报
  const wt = await f_claimWorktree(agent);
  fs.writeFileSync(path.join(wt, 'src/baseline.js'), 'export const base = 2;\n');
  const logBefore = f_devLog(git).length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '清单损坏场景', '--by', f_OWNER]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  // 预期 1：清单损坏时兜底拦截（现状验证无拦截 → 红灯）
  const logAfter = f_devLog(git);
  assert.equal(logAfter.length, logBefore, `清单无法解析时 dev 不应有新提交：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  // 预期 2：挂起原因注明清单无法解析，让人知道保护失效原因
  const detail = await agent.run(['confirm', 'show', f_ID]);
  assert.equal(detail.code, 0, `挂起详情应可查看：${detail.code} ${detail.err || detail.out}`);
  assert.match(detail.out, /无法解析/, `挂起原因应注明清单无法解析：${detail.out}`);
});


/**
 * 场景：批量上报新增子目录 ESLint 配置也需要人工确认。
 * 输入：dev 无配置与路径清单；通过 loop 领取，新增 src/.eslintrc.json 后上报、回执、合回。
 * 预期：未推进 dev，确认记录列出新增配置，普通文件留在同一工作区。
 * 单号：BUG-20261224-001。
 */
test('新增子目录 ESLint 配置的批量合回转人工确认', async function testNestedEslintAdditionWaitsForReview(t) {
  // 输入：从真实批量流程领取，并写入新增配置及普通文件。
  const { agent, git } = f_world(t, { list: null });
  const before = f_devLog(git).length;
  const next = await agent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(next.itemId, f_ID, '前置：批量领取应命中测试条目');
  const claim = await agent.run(['claim', f_ID, '--by', f_OWNER, '--run', next.runId]);
  assert.equal(claim.code, 0, `前置：工作区应认领成功：${claim.err || claim.out}`);
  const claimed = await agent.json(['show', f_ID]);
  const wt = claimed.worktree?.path;
  assert.equal(typeof wt, 'string', '前置：认领应返回工作区目录');
  fs.writeFileSync(path.join(wt, 'src/.eslintrc.json'), '{}\n');
  fs.writeFileSync(path.join(wt, 'src/feature.js'), 'export const feature = 1;\n');
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '新增子目录 ESLint 配置', '--by', f_OWNER, '--run', next.runId]);
  assert.equal(report.code, 0, `前置：上报应完成：${report.err || report.out}`);
  await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const merge = await agent.json(['loop', 'mergeback', '--by', f_OWNER]);
  // 预期 1：整个改动集都等人工确认，dev 不变。
  assert.equal(merge.merged, 0, `批量合回须暂停：${JSON.stringify(merge)}`);
  assert.equal(f_devLog(git).length, before, '确认前 dev 不应有本单新提交');
  // 预期 2：确认详情显示新增配置和同批普通文件。
  const detail = await agent.run(['confirm', 'show', f_ID]);
  assert.equal(detail.code, 0, `应生成待人工确认详情：${detail.err || detail.out}`);
  assert.match(detail.out, /src\/\.eslintrc\.json[^\n]*新增/, '应列出子目录下新增的本单 ESLint 配置');
  assert.match(detail.out, /src\/feature\.js/, '应列出与配置一起提交的普通改动');
});
