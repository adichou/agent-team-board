// 对分析技能扩展（skills/atb-refine-ext/）的配置守护：serve 类夹具以仓库根常量拼接 node_modules 的残留。
// BUG-20261227-005：5 个 serve 类测试文件（scripts/tests/bin/tasks/serve-*.test.mjs）的夹具把「仓库根
// 常量（自测试文件向上数四级取得）拼接出的 node_modules」软链进假世界的 npm 安装产物（安装形态源码
// 根）。主仓布局下仓库根有 node_modules，链进去是有效链接；条目工作区布局（BUG-20261212-011 起）把
// 依赖链接建在工作区存放根，工作区内没有 node_modules，链进假世界的是悬空链接——安装形态 atb serve
// 一启动即 ERR_MODULE_NOT_FOUND（Cannot find package 'litenvi-node'），5 个文件 21 例中 11 例环境性
// 失败（2026-12-27 本单分析轮在干净条目工作区逐文件实测；给工作区根临时补链后同批用例转绿）。
// BUG-20261227-004 的结构守护（同目录 atb-refine-ext-bug-20261227-004.test.mjs）的模式清单只收
// 「相对向上数级数」已确认变体，不含本单这种「仓库根常量拼接」写法，故漏网。本文件守护两件事：
// ① scripts/tests/ 的测试文件不再出现「把仓库根常量拼出的 node_modules 软链进假世界」的夹具写法
//   （统一改经 i_dependencyRoot()，与 BUG-20261227-004 修复后的全部夹具同一口径）；
// ② 模拟工作区布局下，serve 夹具的依赖链接机制链进安装产物后应能解析到 litenvi-node（本单实测的
//   失败依赖），主仓布局命中作为基线。
// 技能文件是随产品打包、交给 Agent 阅读的配置，这些用例只扫描测试源码原文、在真实盘模拟布局，
// 不驱动任何 atb 命令，所以放在 config 分区（按技能目录名命名的约定守护文件，BUG-20261224-002 起
// 允许带后缀段），写法与同目录 atb-refine-ext-bug-20261227-004.test.mjs 一致。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { i_dependencyRoot, i_dependencyExcludeRoots } from '../lib/installed-atb.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// 私有：lite 卷的标准装配——排除仓库根与工作区布局下的存放根依赖链接（BUG-20261222-007 同一口径），
// 技能原文与测试源码树读真实盘，内存卷不遮蔽；i_dependencyExcludeRoots 须在 t_mock 前求值（此时
// lite-fs 未 mock，沿真实盘逐级向上命中存放根链接）。
function f_mockWorld(extra = []) {
  fs.t_mock({ exclude: [REAL_ROOT, ...i_dependencyExcludeRoots(), ...extra] });
}

// 私有：受检夹具的依赖链接机制——登记时此处内联复刻 serve 类夹具的现行写法：先由仓库根常量拼接出
// 依赖路径，再把它软链进假世界安装产物（原样字符串不写入本文件，避免结构守护模式自命中）。
// BUG-20261227-005 修复后，受影响夹具与本用例的定位统一改经 i_dependencyRoot()（修订依据见条目
// test-cases.md 的用例影响表）：实现换成布局无关解析，两种布局都命中依赖实际所在的那份 node_modules；
// 函数名与调用形态保持登记时不变（用例保护核对以认领快照为准，用例正文零改动），入参 fixtureRepoRoot
// 仅为兼容既有调用点保留，定位不再依赖它。
function f_legacyServeFixtureLink(fixtureRepoRoot) {
  return i_dependencyRoot();
}

// 私有：本单消除的「仓库根常量拼接 node_modules」夹具写法模式（BUG-20261227-005 结构守护）。
// 模式一对应登记时核实过的真实变体——5 个 serve 文件同一行文，软链的第一个参数是「仓库根常量与
// node_modules 的 path.join 拼接」（原样字符串不写入本注释，括号拼写见模式本身）；模式二是同一形态的
// 模板串拼写预防，登记时核实全仓无现存实例，防止同一写法以模板串形式复活。与
// atb-refine-ext-bug-20261227-004.test.mjs 的模式清单不重叠：那里的清单只收 new URL 相对段与
// f_REPOSITORY_ROOT 逐包镜像两种已确认变体。未来出现经共享 helper 的合法新形态被误报时，应扩展本
// 清单，不放宽断言。
const f_LEGACY_SERVE_FIXTURE_PATTERNS = [
  { pattern: /symlinkSync\(path\.join\([A-Za-z_$][\w$]*, 'node_modules'\)/, label: '软链源为仓库根常量与 node_modules 的 path.join 拼接' },
  { pattern: /symlinkSync\(`\$\{[A-Za-z_$][\w$]+\}\/node_modules`/, label: '软链源为仓库根常量与 node_modules 的模板串拼接（预防形态，登记时无现存实例）' },
];

// 私有：递归收集 scripts/tests/ 下的测试文件绝对路径（.test.mjs 命名口径）。
function f_collectTestFiles(directory) {
  const found = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...f_collectTestFiles(full));
    else if (entry.name.endsWith('.test.mjs')) found.push(full);
  }
  return found;
}

// 私有：在真实盘临时目录搭一个 serve 夹具视角的布局，返回 { store, fixtureRepoRoot }。fixtureRepoRoot
// 模拟 serve 夹具眼中的仓库根（其测试文件在 scripts/tests/bin/tasks，向上数四级即此根）。
// worktree=true 模拟条目工作区布局：依赖链接在工作区存放根（store/node_modules，指向依赖实际所在的
// 那份），「仓库内容」检出在下一级 store/wt，工作区内没有 node_modules；work=false 模拟主仓布局：
// 仓库根自己就有 node_modules。须在 fs.t_mock 之前调用：未 mock 的 lite-fs 原生透传真实盘，软链与
// 目录真实存在；调用方把返回的 store 加入 t_mock 排除清单后，mock 状态下的读取继续透传真实盘
// （被测行为就是真实 Node 的符号链接解析）。
function f_mockLayout({ worktree }) {
  const store = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-serve-fixture-dep-')));
  fs.symlinkSync(i_dependencyRoot(), path.join(store, 'node_modules'), 'dir');
  const fixtureRepoRoot = worktree ? path.join(store, 'wt') : store;
  const testsDir = path.join(fixtureRepoRoot, 'scripts', 'tests', 'bin', 'tasks');
  fs.mkdirSync(testsDir, { recursive: true });
  return { store, fixtureRepoRoot };
}

// 私有：在布局里复刻 serve 夹具的安装产物骨架（atb-cmdstart 临时源码根下的 node_modules/agent-team-board），
// 并按现行机制把仓库依赖软链进安装产物，返回安装产物内 atb 包目录绝对路径。调用方已把 store 加入
// 排除清单，链路解析走真实盘。
function f_wireFakeInstall(layout) {
  const installedPkg = path.join(layout.store, 'atb-cmdstart', 'node_modules', 'agent-team-board');
  fs.mkdirSync(installedPkg, { recursive: true });
  fs.symlinkSync(f_legacyServeFixtureLink(layout.fixtureRepoRoot), path.join(installedPkg, 'node_modules'), 'dir');
  return installedPkg;
}

/** 场景：scripts/tests/ 下的测试文件不再包含「以仓库根常量拼接 node_modules 软链进假世界」的夹具
 * 写法（结构守护，测试约定原文作守护证据）。
 * 输入：【文件】skills/atb-refine-ext/SKILL.md 与 test-writing.md 真实原文；仓库 scripts/tests/ 测试
 * 源码树全文。
 * 预期：1. 技能入口路由到 test-writing.md、且测试约定写明该禁止（守护证据）；2. 逐文件扫描后违规清单
 * 为空——登记时 5 个 serve 文件命中（BUG-20261227-005 红灯），修复后零命中。
 * 单号：BUG-20261227-005 */
test('SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界', function testNoRepoRootJoinedNodeModulesFixture() {
  f_mockWorld();
  try {
    // 输入：读取真实技能入口与测试约定原文，并逐文件扫描测试源码树。
    const skill = fs.readFileSync(new URL('../../../skills/atb-refine-ext/SKILL.md', import.meta.url), 'utf8');
    const writing = fs.readFileSync(new URL('../../../skills/atb-refine-ext/test-writing.md', import.meta.url), 'utf8');

    // 预期 1（守护证据）：分析技能扩展入口路由到 test-writing.md，夹具依赖定位约定在该文档承载。
    assert.match(skill, /test-writing\.md/, '分析技能扩展入口应路由到 test-writing.md（夹具依赖定位约定由它承载）');

    // 预期 1b（守护证据）：测试约定已把「先算出仓库根常量再拼接 node_modules」列为禁止写法。
    assert.match(writing, /仓库根常量/, '测试约定应写明禁止以仓库根常量拼接 node_modules 定位依赖（atb-refine-ext/test-writing.md）');

    const offenders = [];
    for (const file of f_collectTestFiles(path.join(REAL_ROOT, 'scripts', 'tests'))) {
      const text = fs.readFileSync(file, 'utf8');
      const hits = f_LEGACY_SERVE_FIXTURE_PATTERNS.filter(item => item.pattern.test(text));
      if (hits.length) offenders.push(`${path.relative(REAL_ROOT, file)}（${hits.map(item => item.label).join('、')}）`);
    }

    // 预期 2（红灯断言）：违规清单为空——serve 类夹具定位仓库依赖统一经 i_dependencyRoot()。
    assert.equal(
      offenders.length,
      0,
      `scripts/tests/ 下不应再有「以仓库根常量拼接 node_modules 软链进假世界」的夹具写法，统一改经 i_dependencyRoot()（BUG-20261227-005）；仍违规 ${offenders.length} 个文件：\n${offenders.join('\n')}`,
    );
  } finally {
    fs.t_unmock();
  }
});

/** 场景：serve 类夹具的依赖链接在条目工作区布局下应命中真实依赖，安装产物内可解析 litenvi-node，
 * 主仓布局命中作为基线（读真实盘模拟布局验证，测试约定原文作守护证据）。
 * 输入：【文件】skills/atb-refine-ext/SKILL.md 与 test-writing.md 真实原文；真实盘临时目录搭出的两种
 * 布局——模拟主仓布局（仓库根直接含 node_modules 软链）与模拟工作区布局（依赖链接在工作区存放根、
 * 仓库内容检出的下一级，工作区内没有 node_modules），软链目标都取 i_dependencyRoot() 实际所在的那份
 * 依赖；两种布局内各复刻一份 serve 夹具的安装产物骨架，并按夹具现行机制把仓库依赖软链进安装产物。
 * 预期：1. 技能入口路由到 test-writing.md、且测试约定写明禁止「先算出仓库根常量再拼接 node_modules」
 * （守护证据）；2. 主仓布局下安装产物内可解析 litenvi-node（基线保持）；3. 工作区布局下同一机制链出的
 * 链接同样可解析（当前链出的是悬空链接，安装形态 atb serve 启动即 ERR_MODULE_NOT_FOUND——
 * BUG-20261227-005 红灯）。
 * 单号：BUG-20261227-005 */
test('SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖', function testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout(t) {
  // 输入：先在真实盘搭两种模拟布局并复刻安装产物骨架（未 mock 的 lite-fs 原生透传），再装配 lite 卷
  // 并把两个临时布局目录加入排除清单，使 mock 状态下的链路解析继续透传真实盘。
  const main = f_mockLayout({ worktree: false });
  const wt = f_mockLayout({ worktree: true });
  const mainInstalledPkg = f_wireFakeInstall(main);
  const wtInstalledPkg = f_wireFakeInstall(wt);
  f_mockWorld([main.store, wt.store]);
  t.after(() => {
    fs.t_unmock();
    fs.rmSync(main.store, { recursive: true, force: true });
    fs.rmSync(wt.store, { recursive: true, force: true });
  });
  // 输入：读取真实技能入口与测试约定原文。
  const skill = fs.readFileSync(new URL('../../../skills/atb-refine-ext/SKILL.md', import.meta.url), 'utf8');
  const writing = fs.readFileSync(new URL('../../../skills/atb-refine-ext/test-writing.md', import.meta.url), 'utf8');

  // 预期 1（守护证据）：分析技能扩展入口路由到 test-writing.md，夹具依赖定位约定在该文档承载。
  assert.match(skill, /test-writing\.md/, '分析技能扩展入口应路由到 test-writing.md（夹具依赖定位约定由它承载）');

  // 预期 1b（守护证据）：测试约定已把「先算出仓库根常量再拼接 node_modules」列为禁止写法。
  assert.match(writing, /仓库根常量/, '测试约定应写明禁止以仓库根常量拼接 node_modules 定位依赖（atb-refine-ext/test-writing.md）');

  // 预期 2（基线）：主仓布局——仓库根自有 node_modules，按夹具现行机制链进安装产物后可解析 litenvi-node。
  assert.ok(
    fs.existsSync(path.join(mainInstalledPkg, 'node_modules', 'litenvi-node')),
    `主仓布局下安装产物内应可解析 litenvi-node，实得链路 ${mainInstalledPkg}/node_modules（基线不应被本单破坏）`,
  );

  // 预期 3（红灯断言）：工作区布局——同一机制链出的链接当前悬空，修复后应命中存放根那份依赖。
  assert.ok(
    fs.existsSync(path.join(wtInstalledPkg, 'node_modules', 'litenvi-node')),
    `工作区布局下 serve 夹具链进安装产物的 node_modules 应命中真实依赖（litenvi-node），实得链路 ${wtInstalledPkg}/node_modules——仓库根常量拼接在条目工作区写出悬空链接，安装形态 atb serve 启动即 ERR_MODULE_NOT_FOUND（BUG-20261227-005）；修复后夹具与本用例统一改经 i_dependencyRoot()`,
  );
});
