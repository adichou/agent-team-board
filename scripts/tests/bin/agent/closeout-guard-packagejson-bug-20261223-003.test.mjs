// BUG-20261223-003 合回前验证的守卫暂换把 package.json 整文件换成 dev 版（REQ-20261220-004
// SPEC-06 的 f_stageGuardConfigsForVerify），本单新增的依赖声明被一并抹掉——依赖规则读暂换后
// 清单必然报「未声明依赖的导入」，新增 npm 依赖的条目自动合回必失败。该问题经 BUG-20261223-003
// （合成「dev 版整体 + 工作区依赖段」）缓解后，REQ-20261224-004 作出最终修订：package.json 改动
// 在合回前验证之前整体转人工确认、取消验证期暂换——「验证生效清单缺依赖声明」的问题随暂换机制
// 一并消失，确认后验证按工作区版清单执行（由 REQ-20261224-004 的看板用例覆盖）。本文件 SC-01
// 随之修订（REQ-20261224-004 既有用例影响）：新增依赖并改松守卫键的条目上报后转人工确认，确认前
// lint 零执行、dev 零写入、工作区现场保留；方法名保留原登记引用。现场装配同 REQ-20261220-004
// SC-05：模拟 Agent 经宿主终端工具执行完整 atb.mjs（claim → 工作区改清单加新依赖 → report），
// 内存卷 + 真 Git（lite-cmd-git）；npm 在外部命令边界承接——lint 替身读执行目录生效清单并记账
// （lintViews，人工确认前应为空），不模拟真实 ESLint。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots, i_dependencyRoot } from '../../lib/installed-atb.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'BUG-20261223-901'; // 夹具本地条目号（隔离假世界，不与真实条目相关）
const f_OWNER = 'dev-guard-pkg';
const f_DEP = 'demo-new-lib'; // 本单新增的依赖（夹具假想包）
const f_LINT_DEV = 'npm run lint'; // dev 版 scripts.lint（守卫基线）
const f_LINT_LOOSE = 'echo loose'; // 工作区把守卫改松后的 scripts.lint

// 私有：装配独立 Node 项目假世界——内存卷 + 真 Git + 命令边界。dev 基线清单声明 lint 与 test
// 脚本、不含本单新依赖；npm 替身对 `npm run lint` 读执行目录的生效清单建模依赖规则（清单缺
// 本单新依赖且受检源文件 import 它时报未声明依赖，措辞与真实 lint 实测一致），每次收到 lint
// 都把当时读到的清单记进 lintViews 供验证时点观测；其余 npm 调用（test / install 等，合回后
// 轮次全量测试与依赖安装）即时成功，npm test 回通过 TAP。
function f_world(t) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-guard-pkg-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上，真实依赖解析同时服务内存
  // 项目与其条目工作区（BUG-20261222-007 口径，链接须在 t_mock 前经 lite-fs 真实直通创建）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const lintViews = []; // lint 替身每次收到的生效清单（验证时点观测面，只读）
  t.after(() => {
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      const cwd = typeof ctx?.cwd === 'function' ? String(ctx.cwd()) : '';
      if (argv[0] === 'run' && argv[1] === 'lint' && cwd) {
        let manifest = null;
        try { manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')); } catch { manifest = null; }
        lintViews.push(manifest);
        let feature = null;
        try { feature = fs.readFileSync(path.join(cwd, 'src/feature.js'), 'utf8'); } catch { feature = null; }
        const declared = Boolean(manifest && manifest.dependencies && manifest.dependencies[f_DEP] !== undefined);
        if (manifest !== null && feature !== null && feature.includes(f_DEP) && !declared) {
          return { status: 1, stdout: '', stderr: `${path.join(cwd, 'src/feature.js')}:1:1 error 未声明依赖的导入：包 ${f_DEP} 未在所属包 package.json 的 dependencies、peerDependencies 匹配（验证生效清单缺失声明） atb/no-undeclared-dependencies-imports\n` };
        }
        return { status: 0, stdout: '', stderr: '' };
      }
      if (argv[0] === 'test') return { status: 0, stdout: '# tests 1\n# pass 1\n# fail 0\n', stderr: '' };
      return { status: 0, stdout: '', stderr: '' };
    },
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  for (const dir of ['data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/src`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/src/baseline.js`, 'export const base = 1;\n');
  // dev 基线清单：声明 lint 与 test 脚本（SPEC-06 下收口 lint 的存在与形态基准），无本单新依赖。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo-guard-pkg', version: '1.0.0', type: 'module',
    scripts: { lint: f_LINT_DEV, test: 'node --test' },
  }, null, 2)}\n`);
  // 条目：bug 类型、已计划；条目文档只带 README 与 design（无登记用例，合回前验证只跑 lint）。
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'planned', title: '守卫暂换不得抹掉本单依赖声明', createdAt: '2026-12-23T08:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/bugs/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 守卫暂换不得抹掉本单依赖声明\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const added = git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts', 'src', 'agent-team-board/data']);
  assert.equal(added.status, 0, `前置：基线暂存应成功：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'chore: 守卫暂换依赖声明测试基线']);
  assert.equal(committed.status, 0, `前置：基线提交应成功：${committed.stderr}`);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, lintViews };
}

/**
 * 场景：SC-01（经 REQ-20261224-004 修订）新增 npm 依赖并改松守卫键的条目上报后转人工确认——
 * package.json 改动在合回前验证之前整体挂起，确认前 lint 零执行、dev 零写入、工作区现场保留
 * （「暂换不得抹掉依赖声明」的旧口径随暂换取消而废止：确认后验证按工作区版清单执行，依赖声明
 * 必然在场，由 REQ-20261224-004 的看板用例覆盖）。
 * 输入：【清单】dev 基线含 scripts.lint（无本单依赖）；【工作区改动】package.json 增加依赖声明
 * demo-new-lib 并把 scripts.lint 改松（守卫对照变量）、src/feature.js import demo-new-lib；
 * report 手动收口。
 * 预期：dev 无新提交（红灯来源——现状验证自动合回产出提交、lint 在确认前已执行）、条目保持
 * 开发中（现状验证置为已合入 → 红灯）、待人工确认清单列出本条目、lint 零执行、工作区保留且
 * 依赖声明与改松声明原样可核对。
 * 单号：BUG-20261223-003（EXPECT-01 / EXPECT-02）· REQ-20261224-004（SPEC-02 / SPEC-03 既有用例修订）。
 */
test('SC-01 新增 npm 依赖的条目上报转人工确认，确认前验证零执行', async function test_SC01_MergebackKeepsDependencyDecls(t) {
  const { agent, git, lintViews } = f_world(t);
  // 输入：认领出工作区，改清单（加依赖 + 改松守卫）并写 import 新依赖的源码，然后上报
  const claim = await agent.run(['claim', f_ID, '--by', f_OWNER]);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const showClaimed = await agent.json(['show', f_ID]);
  const wt = showClaimed.worktree?.path;
  assert.equal(typeof wt, 'string', `前置：认领应检出条目工作区：${JSON.stringify(showClaimed.worktree)}`);
  const manifest = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  manifest.scripts.lint = f_LINT_LOOSE; // 同时改松守卫：放行关口是人工确认差异（REQ-20261224-004）
  manifest.dependencies = { [f_DEP]: '1.0.0' }; // 本单新增依赖：已正确写入清单
  fs.writeFileSync(path.join(wt, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(wt, 'src/feature.js'), `import { merge } from '${f_DEP}';\nexport const feature = merge;\n`);
  const logBefore = git.i_log().length;
  const report = await agent.run(['report', f_ID, '--framework', 'node:test', '--summary', '新增依赖上报', '--by', f_OWNER]);
  assert.equal(report.code, 0, `上报应完成：${report.err || report.out}`);
  // 预期 1（REQ-20261224-004 SPEC-02，红灯来源）：不自动合回——dev 无新提交
  const logAfter = git.i_log();
  assert.equal(logAfter.length, logBefore, `新增依赖条目确认前 dev 不应有新提交（应转人工确认）：${JSON.stringify(logAfter.slice(logBefore).map((c) => c.subject))}`);
  // 预期 2（REQ-20261224-004 SPEC-03，红灯来源）：确认前 lint 零执行
  assert.equal(lintViews.length, 0, `人工确认前收口 lint 不应执行（收到 ${lintViews.length} 次）`);
  // 预期 3（REQ-20261224-004 SPEC-02，红灯来源）：条目保持开发中并进入待人工确认
  const show = await agent.json(['show', f_ID]);
  assert.equal(show.status, 'in-progress', `条目应停在开发中等待人工确认：${show.status}`);
  const list = await agent.run(['confirm', 'list']);
  assert.ok(list.out.includes(f_ID), `待人工确认清单应列出本条目：${list.out}`);
  // 预期 4：工作区现场保留，依赖声明与改松声明原样可核对
  assert.ok(fs.existsSync(wt), `工作区目录应保留现场：${wt}`);
  const kept = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  assert.equal(kept.dependencies && kept.dependencies[f_DEP], '1.0.0', '确认前工作区清单应保留本单依赖声明');
  assert.equal(kept.scripts && kept.scripts.lint, f_LINT_LOOSE, '确认前工作区清单应原样保留改松声明（等待人工核对差异）');
});
