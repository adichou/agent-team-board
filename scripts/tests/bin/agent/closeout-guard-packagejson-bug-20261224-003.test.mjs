// BUG-20261224-003 合回前验证的 package.json 暂换版合成口径（BUG-20261223-003 引入的
// f_stagedManifestContentOf）：条目改测试脚本或登记键时，「验证生效清单 ≠ 本单清单」会让登记
// 用例在验证期间读到 dev 旧内容而失败、条目无法合回。该问题经 BUG-20261224-003（合成方向反转为
// 「工作区版整体 + dev 版守卫键」）缓解后，REQ-20261224-004 作出最终修订：package.json 改动在
// 合回前验证之前整体转人工确认、取消验证期暂换——「验证读到哪份清单」的问题随暂换机制一并消失，
// 确认后验证按工作区版清单执行（由 REQ-20261224-004 的看板用例
// scripts/tests/ui/tasks/manifest-confirm-review-req-20261224-004.test.mjs 覆盖）。本文件三例随之
// 修订（REQ-20261224-004 既有用例影响）：改 scripts 段、改 "//" 登记键、改松守卫键的条目上报后均
// 转人工确认，确认前 lint 与登记用例零执行、dev 零写入、工作区现场保留；方法名保留原登记引用。
// 现场装配同 BUG-20261223-003：模拟 Agent 经宿主终端工具执行完整 atb.mjs（claim → 工作区改清单
// → 登记读清单的关联用例 → report），内存卷 + 真 Git（lite-cmd-git）；外部命令边界承接——npm
// 替身对 `npm run lint` 读执行目录生效清单并记账（lintViews），node 替身按登记用例的核对谓词读
// 执行目录生效清单、返回真实判定的 TAP 并记账（caseViews），两个观测面在人工确认前都应为空，
// 不模拟真实 ESLint / Node 测试进程。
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

const f_REPOSITORY_URL = new URL('../../../../', import.meta.url);
const f_REPOSITORY = fileURLToPath(f_REPOSITORY_URL);
const f_OWNER = 'dev-guard-pkg-24'; // 夹具本地执行者标识（隔离假世界，不与真实执行者相关）
const f_LINT_DEV = 'eslint . --max-warnings 0'; // dev 版 scripts.lint（守卫基线）
const f_LINT_LOOSE = 'echo loose'; // 工作区把守卫改松后的 scripts.lint
const f_TEST_DEV = 'node --test "scripts/tests/**/*.test.mjs"'; // dev 版测试脚本（旧形态）
const f_TEST_NEW = 'node --test "scripts/tests/**/*.test.mjs" "scripts/tests/**/*-test.mjs"'; // 工作区版（新旧两形态，BUG-20261222-008 现场）
const f_COVERAGE_DEV = 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"';
const f_COVERAGE_NEW = 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs" "scripts/tests/**/*-test.mjs"';
const f_CASE_FILE_SCRIPTS = 'scripts/tests/config/manifest-scripts-bug.test.mjs';
const f_CASE_FILE_REGISTRY = 'scripts/tests/config/manifest-registry-bug.test.mjs';
const f_CASE_METHOD_SCRIPTS = 'testTestScriptsMatchBothNamingForms';
const f_CASE_METHOD_REGISTRY = 'testManifestRegistryMatchesRealDependencies';
const f_CASE_TITLE_SCRIPTS = '测试脚本同时匹配两种文件名形态';
const f_CASE_TITLE_REGISTRY = '清单登记与真实依赖字段保持一致';

// 私有：新形态 glob 匹配（scripts/tests/**/*-test.mjs）的正则源（斜杠按正则字面量转义）——
// 夹具清单断言与核对谓词共用。
const f_NEW_GLOB_PATTERN = 'scripts\\/tests\\/\\*\\*\\/\\*-test\\.mjs';

// 私有：合成 "//" 依赖写法登记键（结构对齐本仓真实登记键：说明行 + 登记条目行 + 说明行；
// extraDiff3Line 为 true 时多写一行 dependencies.node-diff3=4.0.0，复刻 BUG-20261224-002 的 dev 现场）。
function f_registryNote({ extraDiff3Line = false } = {}) {
  const lines = [
    '【依赖写法登记｜约定来源 REQ-20261106-003】package.json 是 JSON、写不了注释，约定与操作步骤统一登记在本键；npm 会忽略本键，它不参与安装，改依赖时同步维护本键。',
    '当前写法登记（每个生态内依赖独占一行，格式 <分组>.<包名>=<精确正式版本>，须与真实依赖分组逐字相同）：',
    'devDependencies.atb-eslint-plugin=1.3.0',
    'dependencies.litenvi-node=1.3.0',
  ];
  if (extraDiff3Line) lines.push('dependencies.node-diff3=4.0.0');
  lines.push('本地开发链接：在本仓目录执行 npm install --no-save ../litenvi-node ../atb-eslint-plugin，哪个包需要链接就写哪个包。');
  return lines.join('\n');
}

// 私有：dev 基线清单——scripts 声明 lint / pretest / test / test:coverage 四键（lint 与 pretest
// 是守卫基线，test 两键是条目要改的非守卫项）；依赖段含 cron-parser（工作区改写法收精确版本），
// extraDiff3Line 时含 node-diff3 且登记键多写一行（BUG-20261224-002 现场）。
function f_devManifest({ extraDiff3Line = false } = {}) {
  return {
    name: 'demo-guard-pkg-24',
    version: '1.0.0',
    type: 'module',
    '//': f_registryNote({ extraDiff3Line }),
    scripts: { lint: f_LINT_DEV, pretest: 'npm run lint', test: f_TEST_DEV, 'test:coverage': f_COVERAGE_DEV },
    dependencies: { 'cron-parser': '^5.10.6', 'litenvi-node': '1.3.0', ...(extraDiff3Line ? { 'node-diff3': '4.0.0' } : {}) },
  };
}

// 私有：夹具登记用例源码——读项目清单 scripts 段断言 test 与 test:coverage 同时含新旧两种文件名
// 形态（对齐 BUG-20261222-008 的真实登记用例；夹具内不真实执行，核对由 node 替身按同一谓词承接）。
const f_SCRIPTS_CASE_SOURCE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "import { fileURLToPath } from 'node:url';",
  "import fs from 'node:fs';",
  '',
  '// 夹具用例：读仓库真实清单 scripts 段，断言测试脚本同时匹配两种文件名形态。',
  "test('" + f_CASE_TITLE_SCRIPTS + "', function " + f_CASE_METHOD_SCRIPTS + '() {',
  "  const manifest = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));",
  "  for (const key of ['test', 'test:coverage']) {",
  '    const script = manifest.scripts[key];',
  "    assert.match(script, /scripts\\/tests\\/\\*\\*\\/\\*\\.test\\.mjs/, 'scripts.' + key + ' 应含旧形态匹配 scripts/tests/**/*.test.mjs，实得：' + script);",
  "    assert.match(script, /" + f_NEW_GLOB_PATTERN + "/, 'scripts.' + key + ' 应含新形态匹配 scripts/tests/**/*-test.mjs（验证期间暂换版应保留工作区 scripts），实得：' + script);",
  '  }',
  '});',
].join('\n');

// 私有：夹具登记用例源码——读项目清单顶层 "//" 登记键，断言登记条目行恰好是登记表两行
//（对齐 BUG-20261224-002 的真实登记用例；夹具内不真实执行，核对由 node 替身按同一谓词承接）。
const f_REGISTRY_CASE_SOURCE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "import { fileURLToPath } from 'node:url';",
  "import fs from 'node:fs';",
  '',
  '// 夹具用例：读仓库真实清单顶层 "//" 依赖写法登记键，断言登记条目与真实依赖字段保持一致。',
  "test('" + f_CASE_TITLE_REGISTRY + "', function " + f_CASE_METHOD_REGISTRY + '() {',
  "  const manifest = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));",
  "  const note = typeof manifest['//'] === 'string' ? manifest['//'] : '';",
  "  const registry = note.split('\\n').map((line) => /^(\\w+)\\.([\\w-]+)=(\\S+)$/.exec(line.trim())).filter(Boolean)",
  "    .map((entry) => entry[1] + '.' + entry[2]).sort();",
  "  assert.deepEqual(registry, ['dependencies.litenvi-node', 'devDependencies.atb-eslint-plugin'],",
  "    '登记条目应恰好是登记表两行（验证期间暂换版应保留工作区 \"//\" 登记键），实得：' + JSON.stringify(registry));",
  '});',
].join('\n');

// 私有：装配独立 Node 项目假世界——内存卷 + 真 Git + 命令边界（结构对齐 BUG-20261223-003 夹具）。
// dev 基线清单按 extraDiff3Line 定形；npm 替身对 `npm run lint` 读执行目录生效清单记进 lintViews
//（验证时点观测面一），其余 npm 调用即时成功；node 替身拦登记用例的定向运行（--test-name-pattern），
// 读执行目录生效清单记进 caseViews（观测面二）、按 predicate 的真实判定返回 TAP；atb 自身经 node
// 的启动不匹配模式、原样放行。predicate 收暂换版清单，返回 { ok, title, message }。
function f_world(t, { id, extraDiff3Line = false, predicate }) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-guard-pkg24-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  const f_BOARD = f_ROOT + '/agent-team-board';
  const lintViews = []; // npm run lint 替身每次收到的生效清单（验证时点观测面，只读）
  const caseViews = []; // 登记用例替身每次收到的生效清单（验证时点观测面，只读）
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上（BUG-20261222-007 口径，
  // 链接须在 t_mock 前经 lite-fs 真实直通创建）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_TEMP, 'node_modules'), 'dir');
  t.after(() => {
    mgr.command('node').t_onRun(null);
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
        // 建模真实 lint 的守卫语义：执行体是暂换版清单的 scripts.lint——等于 dev 版声明时按真实
        // 规则核对（本夹具不种子违规，核对通过）；被改松成其他命令时松命令不做检查、直接成功。
        return { status: 0, stdout: '', stderr: '' };
      }
      if (argv[0] === 'test') return { status: 0, stdout: '# tests 1\n# pass 1\n# fail 0\n', stderr: '' };
      return { status: 0, stdout: '', stderr: '' };
    },
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.command('node').t_onRun((call) => {
    const argv = Array.isArray(call?.argv) ? call.argv : [];
    if (!argv.includes('--test-name-pattern')) return undefined; // atb 自身经 node 的启动：不拦截
    const cwd = String(call?.options?.cwd || '');
    let manifest = null;
    try { manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')); } catch { manifest = null; }
    caseViews.push(manifest);
    const outcome = predicate(manifest);
    if (outcome.ok) {
      return {
        status: 0,
        stdout: 'TAP version 13\n# Subtest: ' + outcome.title + '\nok 1 - ' + outcome.title + '\n1..1\n# tests 1\n# pass 1\n# fail 0\n',
        stderr: '',
      };
    }
    return {
      status: 1,
      stdout: 'TAP version 13\n# Subtest: ' + outcome.title + '\nnot ok 1 - ' + outcome.title
        + '\n  ---\n  error: |-\n    ' + outcome.message + '\n  ...\n1..1\n# tests 1\n# pass 0\n# fail 1\n',
      stderr: '',
    };
  });
  for (const dir of ['data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(f_BOARD + '/' + dir, { recursive: true });
  fs.mkdirSync(f_ROOT + '/hooks', { recursive: true });
  fs.mkdirSync(f_ROOT + '/scripts', { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(f_REPOSITORY + 'hooks/' + name, f_ROOT + '/hooks/' + name);
  fs.writeFileSync(f_ROOT + '/scripts/atb.mjs', 'import ' + JSON.stringify(new URL('scripts/atb.mjs', f_REPOSITORY_URL).href) + ';\n');
  fs.writeFileSync(f_ROOT + '/scripts/state-guard.mjs', fs.readFileSync(f_REPOSITORY + 'scripts/state-guard.mjs', 'utf8'));
  // dev 基线清单与条目（bug、已计划）；条目文档只带 README 与 design（test-cases.md 在工作区登记）。
  fs.writeFileSync(f_ROOT + '/package.json', JSON.stringify(f_devManifest({ extraDiff3Line }), null, 2) + '\n');
  fs.writeFileSync(f_BOARD + '/runtime/status/' + id + '.json', JSON.stringify({ id, type: 'bug', status: 'planned', title: '守卫暂换不得抹掉本单清单改动', createdAt: '2026-12-24T08:00:00Z', history: [] }));
  const doc = f_BOARD + '/data/bugs/' + id;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(doc + '/README.md', '# ' + id + ' 守卫暂换不得抹掉本单清单改动\n');
  fs.writeFileSync(doc + '/design.md', '# 设计 ' + id + '\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(f_ROOT + '/.gitignore', 'agent-team-board/runtime/\nnode_modules/\n');
  const added = git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts', 'agent-team-board/data']);
  assert.equal(added.status, 0, '前置：基线暂存应成功：' + added.stderr);
  const committed = git.i_run(['commit', '-m', 'chore: 守卫暂换合成口径测试基线']);
  assert.equal(committed.status, 0, '前置：基线提交应成功：' + committed.stderr);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, lintViews, caseViews };
}

// 私有：认领夹具条目，在工作区改清单（applyManifest 回调）、登记读清单的关联用例（code-ref-js）。
function f_claimChangeAndRegister(t, { agent, id, applyManifest, caseFile, caseMethod }) {
  return (async () => {
    const claim = await agent.run(['claim', id, '--by', f_OWNER]);
    assert.equal(claim.code, 0, '前置：认领应成功：' + (claim.err || claim.out));
    const showClaimed = await agent.json(['show', id]);
    const wt = showClaimed.worktree?.path;
    assert.equal(typeof wt, 'string', '前置：认领应检出条目工作区：' + JSON.stringify(showClaimed.worktree));
    const manifest = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
    applyManifest(manifest); // 工作区改动：本单对 package.json 的事实修改
    fs.writeFileSync(path.join(wt, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
    const caseAbs = path.join(wt, caseFile);
    fs.mkdirSync(path.dirname(caseAbs), { recursive: true });
    fs.writeFileSync(caseAbs, f_caseSourceOf(caseFile) + '\n');
    const itemRel = 'agent-team-board/data/bugs/' + id;
    fs.mkdirSync(path.join(wt, itemRel), { recursive: true });
    const ref = JSON.stringify({ path: caseFile, method: caseMethod });
    fs.writeFileSync(path.join(wt, itemRel, 'test-cases.md'), '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
    return wt;
  })();
}

// 私有：按夹具用例文件路径取对应源码（f_claimChangeAndRegister 的装配细节）。
function f_caseSourceOf(caseFile) {
  return caseFile === f_CASE_FILE_SCRIPTS ? f_SCRIPTS_CASE_SOURCE : f_REGISTRY_CASE_SOURCE;
}

// 私有：核对谓词——清单 scripts.test 与 test:coverage 应同时保留工作区新增的 *-test.mjs 匹配
//（暂换版回退为 dev 旧内容时判失败，红灯落点）。
function f_scriptsPredicate(manifest) {
  const script = manifest && manifest.scripts ? String(manifest.scripts.test) : undefined;
  const coverage = manifest && manifest.scripts ? String(manifest.scripts['test:coverage']) : undefined;
  if (new RegExp(f_NEW_GLOB_PATTERN).test(script) && new RegExp(f_NEW_GLOB_PATTERN).test(coverage)) {
    return { ok: true, title: f_CASE_TITLE_SCRIPTS };
  }
  return { ok: false, title: f_CASE_TITLE_SCRIPTS, message: 'scripts.test / test:coverage 应保留工作区新增的 *-test.mjs 匹配（验证期间暂换版不得回退 dev 旧内容），实得 test：' + script + '，test:coverage：' + coverage };
}

// 私有：核对谓词——清单顶层 "//" 登记键应保留工作区版本（登记条目恰好两行；dev 版多写的
// dependencies.node-diff3 一行在验证期间不得回填，红灯落点）。
function f_registryPredicate(manifest) {
  const note = manifest && typeof manifest['//'] === 'string' ? manifest['//'] : '';
  const registry = note.split('\n')
    .map((line) => /^(\w+)\.([\w-]+)=(\S+)$/.exec(line.trim()))
    .filter(Boolean)
    .map((entry) => entry[1] + '.' + entry[2])
    .sort();
  const expected = ['dependencies.litenvi-node', 'devDependencies.atb-eslint-plugin'];
  if (JSON.stringify(registry) === JSON.stringify(expected)) return { ok: true, title: f_CASE_TITLE_REGISTRY };
  return { ok: false, title: f_CASE_TITLE_REGISTRY, message: '"//" 登记键应保留工作区版本（登记条目恰好两行），实得：' + JSON.stringify(registry) };
}

/**
 * 场景：SC-01（EXPECT-01，经 REQ-20261224-004 修订）改 scripts 段非守卫键（test、test:coverage）与
 * 依赖写法的条目上报后转人工确认——package.json 改动在合回前验证之前整体挂起，确认前 lint 与登记
 * 用例零执行、dev 零写入、工作区现场保留。「验证期间按工作区 scripts 核对并自动合回」由确认后
 * 流程承接（REQ-20261224-004 看板用例），本用例钉住确认前的挂起形态。
 * 输入：【清单】dev 基线声明 lint / pretest / test / test:coverage、依赖 cron-parser 带 ^ 前缀；
 * 【工作区改动】package.json 的 test 与 test:coverage 各加 *-test.mjs 匹配（BUG-20261222-008 现场）、
 * cron-parser 写法收精确版本；【登记用例】读清单 scripts 段的配置守护用例；report 手动收口。
 * 预期：dev 无新提交（红灯来源——现状验证自动合回产出提交）、条目保持开发中（现状验证置为已合入
 * → 红灯）、待人工确认清单列出本条目、lint 与登记用例零执行、工作区保留。
 * 单号：BUG-20261224-003（EXPECT-01）· REQ-20261224-004（SPEC-02 / SPEC-03 既有用例修订）。
 */
test('SC-01 改测试脚本的条目上报转人工确认，确认前验证零执行', async function test_SC01_StagingKeepsWorkspaceTestScripts(t) {
  const { agent, git, lintViews, caseViews } = f_world(t, { id: 'BUG-20261224-901', predicate: f_scriptsPredicate });
  const wt = await f_claimChangeAndRegister(t, {
    agent,
    id: 'BUG-20261224-901',
    applyManifest(manifest) {
      manifest.scripts.test = f_TEST_NEW;
      manifest.scripts['test:coverage'] = f_COVERAGE_NEW;
      manifest.dependencies['cron-parser'] = '5.10.6';
    },
    caseFile: f_CASE_FILE_SCRIPTS,
    caseMethod: f_CASE_METHOD_SCRIPTS,
  });
  const logBefore = git.i_log().length;
  // 输入：上报触发自动合回——package.json 改动应在验证前转人工确认
  const report = await agent.run(['report', 'BUG-20261224-901', '--framework', 'node:test', '--summary', '改测试脚本上报', '--by', f_OWNER]);
  // 预期 1（REQ-20261224-004 SPEC-02，红灯来源）：不自动合回——dev 无新提交
  assert.equal(git.i_log().length, logBefore, '改 scripts.test 的条目确认前 dev 不应有新提交（应转人工确认）：' + String(report.out || report.err).split('\n').filter((line) => line.includes('合回')).join(' / '));
  // 预期 2（REQ-20261224-004 SPEC-03，红灯来源）：确认前 lint 与登记用例零执行
  assert.equal(lintViews.length, 0, '人工确认前收口 lint 不应执行（收到 ' + lintViews.length + ' 次）');
  assert.equal(caseViews.length, 0, '人工确认前登记用例不应执行（收到 ' + caseViews.length + ' 次）');
  // 预期 3（REQ-20261224-004 SPEC-02，红灯来源）：条目保持开发中并进入待人工确认
  const show = await agent.json(['show', 'BUG-20261224-901']);
  assert.equal(show.status, 'in-progress', '条目应停在开发中等待人工确认：' + show.status);
  const list = await agent.run(['confirm', 'list']);
  assert.ok(list.out.includes('BUG-20261224-901'), '待人工确认清单应列出本条目：' + list.out);
  // 预期 4：工作区现场保留
  assert.equal(typeof wt, 'string', '前置：工作区路径应有效');
  assert.ok(fs.existsSync(wt), '工作区目录应保留现场：' + wt);
});

/**
 * 场景：SC-02（EXPECT-02，经 REQ-20261224-004 修订）改顶层 "//" 依赖写法登记键的条目上报后转
 * 人工确认——package.json 改动在合回前验证之前整体挂起，确认前登记用例零执行、dev 零写入、
 * 工作区现场保留。「验证期间按工作区登记键核对并自动合回」由确认后流程承接
 * （REQ-20261224-004 看板用例），本用例钉住确认前的挂起形态。
 * 输入：【清单】dev 基线登记键多写一行 dependencies.node-diff3=4.0.0（BUG-20261224-002 现场）；
 * 【工作区改动】package.json 的 "//" 登记键删掉多写的一行；【登记用例】读清单登记键的配置守护
 * 用例；report 手动收口。
 * 预期：dev 无新提交（红灯来源——现状验证自动合回产出提交）、条目保持开发中（现状验证置为已合入
 * → 红灯）、待人工确认清单列出本条目、登记用例零执行、工作区保留。
 * 单号：BUG-20261224-003（EXPECT-02）· REQ-20261224-004（SPEC-02 / SPEC-03 既有用例修订）。
 */
test('SC-02 改写法登记键的条目上报转人工确认，确认前验证零执行', async function test_SC02_StagingKeepsWorkspaceRegistryKey(t) {
  const { agent, git, caseViews } = f_world(t, { id: 'BUG-20261224-902', extraDiff3Line: true, predicate: f_registryPredicate });
  const wt = await f_claimChangeAndRegister(t, {
    agent,
    id: 'BUG-20261224-902',
    applyManifest(manifest) {
      manifest['//'] = f_registryNote({ extraDiff3Line: false }); // 只改登记键：删掉多写的一行
    },
    caseFile: f_CASE_FILE_REGISTRY,
    caseMethod: f_CASE_METHOD_REGISTRY,
  });
  const logBefore = git.i_log().length;
  // 输入：上报触发自动合回——package.json 改动应在验证前转人工确认
  const report = await agent.run(['report', 'BUG-20261224-902', '--framework', 'node:test', '--summary', '改登记键上报', '--by', f_OWNER]);
  // 预期 1（REQ-20261224-004 SPEC-02，红灯来源）：不自动合回——dev 无新提交
  assert.equal(git.i_log().length, logBefore, '改 "//" 登记键的条目确认前 dev 不应有新提交（应转人工确认）：' + String(report.out || report.err).split('\n').filter((line) => line.includes('合回')).join(' / '));
  // 预期 2（REQ-20261224-004 SPEC-03，红灯来源）：确认前登记用例零执行
  assert.equal(caseViews.length, 0, '人工确认前登记用例不应执行（收到 ' + caseViews.length + ' 次）');
  // 预期 3（REQ-20261224-004 SPEC-02，红灯来源）：条目保持开发中并进入待人工确认
  const show = await agent.json(['show', 'BUG-20261224-902']);
  assert.equal(show.status, 'in-progress', '条目应停在开发中等待人工确认：' + show.status);
  const list = await agent.run(['confirm', 'list']);
  assert.ok(list.out.includes('BUG-20261224-902'), '待人工确认清单应列出本条目：' + list.out);
  // 预期 4：工作区现场保留
  assert.equal(typeof wt, 'string', '前置：工作区路径应有效');
  assert.ok(fs.existsSync(wt), '工作区目录应保留现场：' + wt);
});

/**
 * 场景：SC-03（EXPECT-03 / EXPECT-01，经 REQ-20261224-004 修订）守卫语义随人工确认口径更新——
 * 同一工作区把 scripts.lint 改松并同时改 scripts.test：package.json 改动在合回前验证之前整体转
 * 人工确认，改松的守卫键在确认前没有任何执行机会（验证时点 scripts.lint 按哪份声明执行的旧口径
 * 随暂换取消而废止：确认后按工作区版清单验证，由 REQ-20261224-004 看板用例覆盖；dev 声明了
 * lint 而工作区删除时收口 lint 仍按 dev 声明存在，删键放水路径不变地被封死）。本用例钉住挂起形态。
 * 输入：【清单】dev 基线声明 lint（eslint 规范形态）；【工作区改动】scripts.lint 改松为 echo 命令，
 * scripts.test 与 test:coverage 各加 *-test.mjs 匹配（登记用例按两键核对，两键同步改）；【登记用例】
 * 读清单 scripts 段的配置守护用例；report 手动收口。
 * 预期：dev 无新提交（红灯来源——现状验证自动合回产出提交）、条目保持开发中（现状验证置为已合入
 * → 红灯）、待人工确认清单列出本条目、lint 与登记用例零执行（改松不能在人工确认前生效）、
 * 工作区现场保留且改松声明原样可核对。
 * 单号：BUG-20261224-003（EXPECT-03 / EXPECT-01）· REQ-20261224-004（SPEC-01 / SPEC-03 既有用例修订）。
 */
test('SC-03 改松 lint 并改测试脚本的条目上报转人工确认，改松声明确认前不生效', async function test_SC03_GuardLintStaysDevWhileTestScriptsKept(t) {
  const { agent, git, lintViews, caseViews } = f_world(t, { id: 'BUG-20261224-903', predicate: f_scriptsPredicate });
  const wt = await f_claimChangeAndRegister(t, {
    agent,
    id: 'BUG-20261224-903',
    applyManifest(manifest) {
      manifest.scripts.lint = f_LINT_LOOSE; // 同时改松守卫：放行关口是人工确认差异（REQ-20261224-004）
      manifest.scripts.test = f_TEST_NEW; // 本单核心改动场景：登记用例按两键核对，两键同步改
      manifest.scripts['test:coverage'] = f_COVERAGE_NEW; // 工作区两键同步改（否则用例在工作区自败）
    },
    caseFile: f_CASE_FILE_SCRIPTS,
    caseMethod: f_CASE_METHOD_SCRIPTS,
  });
  const logBefore = git.i_log().length;
  // 输入：上报触发自动合回——package.json 改动应在验证前转人工确认
  const report = await agent.run(['report', 'BUG-20261224-903', '--framework', 'node:test', '--summary', '改松守卫并改测试脚本上报', '--by', f_OWNER]);
  // 预期 1（REQ-20261224-004 SPEC-02，红灯来源）：不自动合回——dev 无新提交
  assert.equal(git.i_log().length, logBefore, '改松 lint 并改 scripts.test 的条目确认前 dev 不应有新提交（应转人工确认）：' + String(report.out || report.err).split('\n').filter((line) => line.includes('合回')).join(' / '));
  // 预期 2（REQ-20261224-004 SPEC-03，红灯来源）：确认前 lint 与登记用例零执行——改松声明无执行机会
  assert.equal(lintViews.length, 0, '人工确认前收口 lint 不应执行（收到 ' + lintViews.length + ' 次）');
  assert.equal(caseViews.length, 0, '人工确认前登记用例不应执行（收到 ' + caseViews.length + ' 次）');
  // 预期 3（REQ-20261224-004 SPEC-02，红灯来源）：条目保持开发中并进入待人工确认
  const show = await agent.json(['show', 'BUG-20261224-903']);
  assert.equal(show.status, 'in-progress', '条目应停在开发中等待人工确认：' + show.status);
  const list = await agent.run(['confirm', 'list']);
  assert.ok(list.out.includes('BUG-20261224-903'), '待人工确认清单应列出本条目：' + list.out);
  // 预期 4：工作区现场保留，改松声明原样可核对
  assert.equal(typeof wt, 'string', '前置：工作区路径应有效');
  const kept = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));
  assert.equal(kept.scripts.lint, f_LINT_LOOSE, '确认前工作区清单应原样保留（等待人工核对差异）：' + kept.scripts.lint);
});
