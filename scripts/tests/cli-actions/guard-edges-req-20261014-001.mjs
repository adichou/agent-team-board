// REQ-20261014-001 守卫内核边界分支清零用例：装配缺省面（deps.fs / pluginRoot / cwd /
// hookTestingWriteReason 缺省派生）、版本记录杂项目录、发布文档引用解析的异常与边界形态
//（角括号 / title / img 三态 src / scheme / 逃逸 / 非图片 / 受保护目录 / 空引用 / 文档为目录）、
// worktree gitdir 文件损坏、patch 空目标、shell 切分与 token 边界、sed/perl/find 选项骨架、
// git 全局选项与 commit 参数骨架、测试冻结注入面。错误分支经 stub fs mock 覆盖。
// 用法：经 action.test.mjs 聚合执行（亦作 guard-coverage-report 的插桩运行输入）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertAllow, assertDeny, guardFixture, seedGitWorkspace, PLUGIN_ROOT, PROJECT_ROOT, SOURCE_SAMPLE, runCases } from './utils.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const REAL_PLUGIN = path.resolve(here, '..', '..', '..');
const ITEM = 'agent-team-board/data/requirements/REQ-20261014-001';

// 引用解析边界一锅端：一份 README 集齐各异常形态引用（解析失败面不进集合）。
const EDGE_README = [
  '# 边界',
  '![角括号](<image/angle.png>)',
  '![带标题](image/title.png "标题")',
  '<img src="image/dq.png">',
  "<img src='image/sq.png'>",
  '<img src=image/bare.png>',
  '<img src="">',
  '![scheme](https://example.com/x.png)',
  '![协议相对](//cdn.example.com/x.png)',
  '![绝对](/image/abs.png)',
  '![锚点](#image/hash.png)',
  '![逃逸](../outside.png)',
  '![非图片](image/notes.txt)',
  '![源码目录](scripts/inside.png)',
  '![看板目录](agent-team-board/inside.png)',
  '![非法编码](image/%zz.png)',
].join('\n');

await runCases([
  // 装配缺省面：deps.fs 显式（桩，覆盖缺省右侧）+ hookTestingWriteReason 缺省为 null；
  // 桩 fs 的 existsSync 恒 false 使归一上溯抵达文件系统根（parent === abs 终止分支）。
  async function factoryDefaults() {
    const { createCore } = await guardFixture();
    const stubCore = createCore({ fs: { realpathSync: (p) => p, existsSync: () => false }, hookTestingWriteReason: undefined });
    assertAllow(await stubCore.evaluate('unknown', {}), 'stub fs + 无冻结核验函数：未知模式放行');
    assertAllow(await stubCore.evaluate('file', { file_path: '/anywhere/deep/target.js' }), 'stub fs：上溯到根终止，目标不辖');
  },
  // 无参工厂：memfs 内派生插件根不存在 → 装配即失败（fail-fast 语义）。
  async function noArgFactoryFailsFast() {
    const { environment } = await guardFixture();
    assert.throws(() => environment.exports.guard.createGuardCore(), /ENOENT|no such file/, '无 deps 派生真实路径在 memfs 不存在应抛错');
  },
  // pluginRoot 缺省：memfs 镜像真实插件根路径后，缺省派生（import.meta.url 上跳）可用。
  async function derivedPluginRoot() {
    const { createCore } = await guardFixture({
      seed: (fs) => {
        fs.mkdirSync(path.join(REAL_PLUGIN, 'scripts', 'web'), { recursive: true });
        fs.writeFileSync(path.join(REAL_PLUGIN, 'scripts', 'web', 'app.js'), '// s\n');
      },
    });
    const core = createCore({ pluginRoot: undefined, cwd: undefined });
    assertDeny(await core.evaluate('file', { file_path: path.join(REAL_PLUGIN, 'scripts', 'web', 'app.js') }), /插件源码受保护/, '缺省派生插件根生效');
  },
  // cwd 缺省：回退 VM process.cwd()（=项目根），相对路径 status 目标命中。
  async function derivedCwd() {
    const { createCore } = await guardFixture({ project: { status: { 'REQ-20261014-001.json': '{}' } } });
    const core = createCore({ cwd: undefined });
    assertDeny(
      await core.evaluate('bash', { command: 'echo x > agent-team-board/runtime/status/REQ-20261014-001.json' }),
      /条目状态文件/, 'process.cwd() 回退命中相对 status 目标',
    );
  },
  // 冻结注入面：冻结标记存在 + 注入函数缺省 → 装配拒绝；注入桩返回原因 → 按原因拦截。
  async function frozenHookInjectionEdges() {
    const seedFrozen = (fs) => fs.mkdirSync(`${PROJECT_ROOT}/agent-team-board/runtime/testing/frozen`, { recursive: true });
    const noHook = await guardFixture({ seed: seedFrozen });
    const r1 = await noHook.createCore({ hookTestingWriteReason: undefined }).evaluate('bash', { command: 'echo x' });
    assertDeny(r1, /测试冻结账本无法核验/, '缺注入函数时冻结核验失败拒绝');
    const stubbed = await guardFixture({ seed: seedFrozen });
    const r2 = await stubbed.createCore({ hookTestingWriteReason: () => '冻结原因：测试中' }).evaluate('bash', { command: 'echo x' });
    assertDeny(r2, /冻结原因/, '注入桩的原因直接成为拦截原因');
    const normal = await guardFixture();
    assertAllow(await normal.createCore({ hookTestingWriteReason: undefined }).evaluate('bash', { command: 'echo x' }), '无冻结标记时缺注入函数放行');
  },
  // 版本记录目录杂项：非 BLD 命名目录跳过；损坏 version.json 不影响其余；豁免文档为目录时跳过。
  async function versionRecordEdges() {
    const { createCore } = await guardFixture({
      plugin: {
        docs: { 'README.md': '# x\n![图](image/a.png)', 'MIGRATION.md': '# m\n' },
        versions: { 'BLD-20261014-001': { customDocs: ['MIGRATION'] }, 'not-bld': {}, 'BLD-20261014-002': {} },
        images: { 'image/a.png': 'png' },
      },
      seed: (fs) => fs.mkdirSync(`${PLUGIN_ROOT}/agent-team-board/runtime/builds/versions/BLD-20261014-002/version.json`, { recursive: true }),
    });
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/MIGRATION.md` }), 'BLD 清单文档放行');
    assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/image/b.png` }), /插件源码受保护/, '未引用图片拦');
    const dirDoc = await guardFixture({
      seed: (fs) => fs.mkdirSync(`${PLUGIN_ROOT}/README.md`, { recursive: true }),
    });
    assertDeny(await dirDoc.createCore().evaluate('file', { file_path: `${PLUGIN_ROOT}/README.md/x` }), /插件源码受保护/, '豁免文档为目录：目录内新文件不是豁免单文件，仍拦');
  },
  // 引用解析边界集合：合法引用进集合（角括号 / title / img 三态），异常引用全部过滤。
  async function imageRefParsingEdges() {
    const { createCore } = await guardFixture({
      plugin: {
        docs: { 'README.md': EDGE_README },
        images: {
          'image/angle.png': 'png', 'image/title.png': 'png', 'image/dq.png': 'png',
          'image/sq.png': 'png', 'image/bare.png': 'png',
        },
      },
    });
    const core = createCore();
    for (const rel of ['image/angle.png', 'image/title.png', 'image/dq.png', 'image/sq.png', 'image/bare.png']) {
      assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/${rel}` }), `合法引用图片放行（${rel}）`);
    }
    for (const rel of ['image/notes.txt', 'scripts/inside.png']) {
      assertDeny(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/${rel}` }), /插件源码受保护/, `非图片/受保护目录引用不豁免（${rel}）`);
    }
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/agent-team-board/inside.png` }), '看板目录前缀本就整体豁免');
  },
  // 插件根本身与引用判定的空相对路径边界：目标即插件根不计源码命中；提交 pathspec 为插件根拦截。
  async function pluginRootSelfTargets() {
    const { createCore } = await releaseLikeFixture();
    const core = createCore({ cwd: PLUGIN_ROOT });
    assertAllow(await core.evaluate('file', { file_path: PLUGIN_ROOT }), '目标即插件根本身：不计源码命中');
    assertDeny(await core.evaluate('bash', { command: `git commit -m "doc: 根目录 REQ-20261014-001" ${PLUGIN_ROOT}` }), /流程外 git commit/, 'pathspec 为插件根本身不豁免');
  },
  // 锁目录与 gitdir 文件形态边界：.locks 内非 .lock 文件跳过；.git 文件无 gitdir 行 fail-closed；
  // worktree gitdir 正常豁免。
  async function lockAndGitFileEdges() {
    const { createCore } = await guardFixture({
      project: { locks: ['REQ-20261014-001'] },
      seed: (fs) => fs.writeFileSync(`${PROJECT_ROOT}/agent-team-board/runtime/.locks/README.txt`, '非锁文件'),
    });
    assertAllow(await createCore().evaluate('file', { file_path: SOURCE_SAMPLE }), '非 .lock 文件不构成放行，但真实锁仍放行');
    const badGit = await guardFixture({
      git: [],
      seed: (fs) => {
        fs.mkdirSync(`${PLUGIN_ROOT}/scripts/web`, { recursive: true });
        fs.writeFileSync(SOURCE_SAMPLE, '// s\n');
        fs.writeFileSync(`${PLUGIN_ROOT}/.git`, 'not-a-gitdir-file\n');
      },
    });
    assertDeny(await badGit.createCore().evaluate('file', { file_path: SOURCE_SAMPLE }), /插件源码受保护/, '损坏 .git 文件 fail-closed');
  },
  // apply_patch 空目标行与普通 command 无 *** 块：不影响判定路径。
  async function patchTargetEdges() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('file', { command: `普通命令无 patch 块 ${SOURCE_SAMPLE}` }), '无 *** 块不解析 patch 目标');
    assertAllow(await core.evaluate('file', { command: '*** Update File: \n*** Delete File: \n' }), 'patch 块存在但无可解析目标：不崩且放行（目标不在插件内）');
    assertAllow(await core.evaluate('file', { command: `cat ${SOURCE_SAMPLE}` }), '对照放行');
  },
  // shell 切分与 token 边界：转义、&>、>>、引号转义、尾分号、~ 展开、agent-team-board 文本形态。
  async function shellTokenEdges() {
    const { createCore } = await guardFixture({ cwd: PLUGIN_ROOT });
    const core = createCore({ cwd: PLUGIN_ROOT });
    assertAllow(await core.evaluate('bash', { command: `echo a\\ b > /tmp/out;` }), '转义空格 + 尾分号：写插件外放行');
    assertAllow(await core.evaluate('bash', { command: `echo x &> /dev/null` }), '&> 丢弃放行');
    assertDeny(await core.evaluate('bash', { command: `echo x >> ${SOURCE_SAMPLE}` }), null, '>> 追加插件源码拦');
    assertAllow(await core.evaluate('bash', { command: 'echo x > ~/plug/scripts/web/home.js' }), '~ 展开分支（解析为 homedir 下非插件路径）');
    assertDeny(await core.evaluate('bash', { command: `sed -i '' 's/a/b/' agent-team-board/../scripts/web/app.js` }), null, 'agent-team-board 文本形态 + 相对路径命中源码拦');
  },
  // sed/perl/find 选项骨架边界：-e/--expression/--file/-- 与短选项内联值各态。
  async function sedPerlFindOptionEdges() {
    const { createCore } = await guardFixture();
    const core = createCore();
    for (const command of [
      `sed -i -e 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed -i --expression=s/a/b/ ${SOURCE_SAMPLE}`,
      `sed -i --expression 's/a/b/' ${SOURCE_SAMPLE}`,
      `sed -i -- ${SOURCE_SAMPLE}`,
      `sed -i -f /tmp/sed.script ${SOURCE_SAMPLE}`,
      `sed -i --file=/tmp/sed.script ${SOURCE_SAMPLE}`,
      `perl -pi -e 's/a/b/' -x ${SOURCE_SAMPLE}`,
      `perl -pi.bak 's/a/b/' -x ${SOURCE_SAMPLE}`,
      `find /tmp -fprint=${PLUGIN_ROOT}/scripts/list.tmp -name x`,
      `find /tmp -fprintf ${PLUGIN_ROOT}/scripts/list.tmp '%p' -name x`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), null, `sed/perl/find 选项骨架应拦（${command}）`);
    }
    for (const command of [
      `sed -n -- 'p' ${SOURCE_SAMPLE}`,
      `sed -n -f /tmp/sed.script ${SOURCE_SAMPLE}`,
      `perl -le 'print 1'`,
      `perl`,
      `find ${PLUGIN_ROOT}/scripts -name x -fprint /tmp/out`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `只读/插件外目标应放行（${command}）`);
    }
  },
  // git 全局选项与 commit 参数骨架：-- / -C 变体 / -c 变体 / -m 变体 / 合法短选项组 / --message 异常。
  async function gitInvocationEdges() {
    const { createCore } = await guardFixture(discussionLikeSeed());
    const core = createCore();
    const docCommit = (extra) => `git ${extra}commit -m "doc: 边界 REQ-20261014-001" ${ITEM}/README.md`;
    for (const command of [
      docCommit('-C/proj '),
      docCommit('-c x=y '),
      'git commit -m"doc: 内联值 REQ-20261014-001" ' + ITEM + '/README.md',
      'git commit -q -s -m "doc: 合法短选项组 REQ-20261014-001" ' + ITEM + '/README.md',
      docCommit(''),
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `合法 git 形态应放行（${command}）`);
    }
    for (const command of [
      docCommit('--git-dir=.git --work-tree=. -C /proj -c x=y '),
      docCommit('--git-dir=.git '),
      docCommit('--work-tree=. '),
      'git -C -- commit -m "doc: C 值异常 REQ-20261014-001" ' + ITEM + '/README.md',
      'git commit --message -- ' + ITEM + '/README.md',
      'git commit -m',
      'git commit -m "doc: 边界 REQ-20261014-001" --interactive ' + ITEM + '/README.md',
      'git commit -m "doc: 边界 REQ-20261014-001" --pathspec-file-nul ' + ITEM + '/README.md',
      'git commit -m "doc: 边界 REQ-20261014-001" --author=a@b ' + ITEM + '/README.md',
      'git commit -m "doc: 边界 REQ-20261014-001" -e ' + ITEM + '/README.md',
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /流程外 git commit|无法静态核验/, command);
    }
    assertAllow(await core.evaluate('bash', { command: 'FOO=bar git add -A' }), 'env 前缀非提交放行');
    assertAllow(await core.evaluate('bash', { command: 'FOO=bar' }), '纯 env 赋值段放行');
    // `git -- commit` 为迁移前沿袭的放行口径（gitSubcommandOf / parseGitInvocation 均在 -- 处止步），
    // 与原 state-guard 行为一致，本条锁定该语义防漂移。
    assertAllow(await core.evaluate('bash', { command: 'git -- commit -m "doc: 双横线 REQ-20261014-001" ' + ITEM + '/README.md' }), '沿袭口径：-- 阻断子命令解析');
  },
  // curl /api/new 无 accept 标记放行；tool_input.cmd 归一与缺输入。
  async function miscInputEdges() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('bash', { command: 'curl http://127.0.0.1:8888/api/new' }), '/api/new 无 accept 标记放行');
    assertAllow(await core.evaluate('bash', { cmd: 'cat /etc/hostname' }), 'cmd 别名输入归一');
    assertAllow(await core.evaluate('file', { path: '/tmp/alias.txt' }), 'file path 别名输入');
    assertAllow(await core.evaluate('bash'), '无 tool_input：归一为空对象放行');
  },
  // 测试冻结：注入桩返回空（非真值原因）→ 冻结标记存在仍放行；
  // worktree 独立插件根实例：gitdir 文件解析出特性分支 → 豁免放行。
  async function frozenNullReasonAndWorktreeSecondRoot() {
    const frozen = await guardFixture({ seed: seedFrozenDir });
    const r = await frozen.createCore({ hookTestingWriteReason: () => undefined }).evaluate('bash', { command: 'echo x' });
    assertAllow(r, '冻结注入桩返回空：不拦截');
    const wt = await guardFixture({
      git: [{ root: '/wt', branch: 'wt-feature', worktreeGitdir: true }],
      seed: (fs) => {
        fs.mkdirSync('/wt/scripts', { recursive: true });
        fs.writeFileSync('/wt/scripts/app.mjs', '// wt\n');
      },
    });
    const wtCore = wt.createCore({ pluginRoot: '/wt' });
    assertAllow(await wtCore.evaluate('file', { file_path: '/wt/scripts/app.mjs' }), 'worktree gitdir 解析出特性分支豁免');
  },
  // 发布文档引用解析：纯空白 src 引用（filter 后不进解析）不影响合法引用集合。
  async function whitespaceRefFiltered() {
    const { createCore } = await guardFixture({
      plugin: {
        docs: { 'README.md': '<img src="   ">\n![合法](image/ok.png)\n' },
        images: { 'image/ok.png': 'png' },
      },
    });
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: `${PLUGIN_ROOT}/image/ok.png` }), '合法引用不受空白 src 影响');
  },
  // patch 目标为纯空白（(.+) 匹配空格后 trim 为空）：跳过该目标不误拦。
  async function patchWhitespaceTargetSkipped() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('file', { command: '*** Update File:   \n' }), '纯空白 patch 目标被 trim 跳过');
  },
  // sed 只读形态边界：-- / -e / --expression= / 组合短旗标（-ne / -nes / -ine / -ines）各分支。
  async function sedShortFlagAndStopEdges() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('bash', { command: `sed -n --` }), 'sed -- 无后随脚本：只读放行');
    assertAllow(await core.evaluate('bash', { command: `sed -e` }), 'sed -e 无后随脚本：只读放行');
    assertAllow(await core.evaluate('bash', { command: `sed -ne` }), 'sed -ne 无后随脚本：只读放行');
    assertAllow(await core.evaluate('bash', { command: `sed --expression=s/a/b/p -n ${SOURCE_SAMPLE}` }), '--expression= 只读脚本放行');
    assertAllow(await core.evaluate('bash', { command: `sed -ne '5p' ${SOURCE_SAMPLE}` }), '组合 -ne 只读脚本放行');
    assertAllow(await core.evaluate('bash', { command: `sed -nes/x/ ${SOURCE_SAMPLE}` }), '组合 -nes 内联只读脚本放行');
    assertAllow(await core.evaluate('bash', { command: `sed -i '' 's/a/b/' agent-team-board/scripts/../../web/app.js` }), '文本形态命中但写目标解析在插件外：放行');
    assertDeny(await core.evaluate('bash', { command: `sed -ne 'w /tmp/out' ${SOURCE_SAMPLE}` }), null, '组合 -ne w 写脚本拦');
    assertDeny(await core.evaluate('bash', { command: `sed -ine 'w /tmp/o' ${SOURCE_SAMPLE}` }), null, '组合 -ine w 写脚本拦');
    assertDeny(await core.evaluate('bash', { command: `sed -ines/a/b/ ${SOURCE_SAMPLE}` }), null, '组合 -ines 原地内联脚本拦');
  },
  // find -fprint 缺值：目标为空串（原口径放行，不误拦残缺命令外的合法形态）。
  async function findMissingPrintValue() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('bash', { command: `find ${SOURCE_SAMPLE} -fprint` }), '-fprint 缺值：目标空放行');
  },
  // cp 目标目录选项边界：--target-directory= 等号形态不解析（原口径：写目标=末操作数）；
  // -t 缺后续操作数：无写目标放行；-- 分隔；perl 非 -pi 形态经内联路径拦截。
  async function cpTargetDirectoryEdges() {
    const { createCore } = await guardFixture();
    const core = createCore();
    assertAllow(await core.evaluate('bash', { command: `cp --target-directory=${PLUGIN_ROOT}/scripts /tmp/a` }), '原口径：=值 形态不解析，写目标为末操作数（/tmp）放行');
    assertDeny(await core.evaluate('bash', { command: `cp -t ${PLUGIN_ROOT}/scripts /tmp/a` }), null, '空格形态 -t 指向插件内拦');
    assertDeny(await core.evaluate('bash', { command: `cp -- /tmp/a ${SOURCE_SAMPLE}` }), null, 'cp -- 分隔后末操作数为源码拦');
    assertAllow(await core.evaluate('bash', { command: `cp -t` }), '-t 缺后续：无写目标放行');
    assertAllow(await core.evaluate('bash', { command: `echo x > /tmp/t perl` }), '段尾裸 perl（非 -pi）：重定向目标在插件外放行');
    assertDeny(await core.evaluate('bash', { command: `perl -e 'print' ${SOURCE_SAMPLE}` }), null, 'perl -e 经内联代码路径拦');
    // 解释器 + -- 终止选项区（写入意图来自重定向目标）；段尾裸 perl 非 -pi。
    assertDeny(await core.evaluate('bash', { command: `python -- > ${SOURCE_SAMPLE}` }), null, 'python -- 终止后重定向插件源码拦');
    assertAllow(await core.evaluate('bash', { command: `echo x > /tmp/t ${SOURCE_SAMPLE} perl` }), '段尾裸 perl（非 -pi）：重定向目标在插件外放行');
    // 解释器 -- 终止经间接提交判定路径（isReinterpretCommand → hasInterpreterEvalIntent）。
    assertAllow(await core.evaluate('bash', { command: `python -- git commit -m "doc: x REQ-20261014-001" ${ITEM}/README.md` }), '解释器 -- 终止：沿袭口径放行');
  },
  // git 全局选项骨架与子命令缺失：选项跳过链、-- 终止、纯选项无子命令。
  async function gitGlobalOptionSkeleton() {
    const { createCore } = await guardFixture({ project: {} });
    const core = createCore({ cwd: PROJECT_ROOT });
    // git 非命令位的选项跳过链（gitSubcommandOf：--git-dir/--work-tree 跳值、-C/-c 跳值、-- 终止）。
    assertAllow(await core.evaluate('bash', { command: 'echo git --git-dir=.git --work-tree=. -c x=y -C /proj -- log' }), '参数文本 git 字样 + 选项跳过链放行');
    assertAllow(await core.evaluate('bash', { command: 'echo git --git-dir=x -q -- log' }), 'gitdir 内联值 + 非跳值短旗标 + -- 终止放行');
    assertAllow(await core.evaluate('bash', { command: 'echo git --git-dir .git -c x=y -- log' }), 'gitdir 分离值 + -c 跳值 + -- 终止放行');
    assertDeny(await core.evaluate('bash', { command: 'git -x log' }), /无法静态核验/, '未知短选项 -x 保守拦');
    assertAllow(await core.evaluate('bash', { command: 'x git -- log' }), 'git 非命令位 + -- 终止放行');
    assertAllow(await core.evaluate('bash', { command: 'git -- log' }), 'git -- log：子命令解析终止放行');
    assertDeny(await core.evaluate('bash', { command: 'git --git-dir=.git --work-tree=. -c x=y -C /proj -- add -A' }), /无法静态核验/, '命令位 --git-dir 改变仓库落点保守拦');
    assertAllow(await core.evaluate('bash', { command: 'git --no-pager log' }), '--no-pager 非拦截选项放行');
    assertAllow(await core.evaluate('bash', { command: 'git -c x=y log' }), '-c 带空格值放行');
    assertAllow(await core.evaluate('bash', { command: 'git -cx=y log' }), '-c 内联值放行');
    assertAllow(await core.evaluate('bash', { command: 'git -C /proj' }), '纯全局选项无子命令放行');
  },
  // commit 参数骨架补充：--message 无值 / 后随短选项、--allow-empty 无值长选项。
  async function commitArgSkeleton() {
    const { createCore } = await guardFixture(discussionLikeSeed());
    const core = createCore();
    for (const command of [
      `git commit --message`,
      `git commit --message -x ${ITEM}/README.md`,
      `git commit --message "doc: 合法长选项 REQ-20261014-001" ${ITEM}/README.md`,
      `git commit --allow-empty -m "doc: 边界 REQ-20261014-001" ${ITEM}/README.md`,
    ]) {
      if (command.includes('--allow-empty') || command.includes('--message "doc:')) {
        assertAllow(await core.evaluate('bash', { command }), '无值长选项/合法 --message 放行');
      } else {
        assertDeny(await core.evaluate('bash', { command }), /无法静态核验|流程外 git commit/, command);
      }
    }
  },
]);

function discussionLikeSeed() {
  return {
    project: {},
    seed: (fs) => {
      for (const dir of [
        `${PROJECT_ROOT}/agent-team-board/runtime/.locks`, `${PROJECT_ROOT}/agent-team-board/runtime/status`,
        `${PROJECT_ROOT}/agent-team-board/runtime/config.json/..`, `${PROJECT_ROOT}/${ITEM}`,
      ]) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${PROJECT_ROOT}/${ITEM}/README.md`, '# 条目\n');
    },
  };
}

function seedFrozenDir(fs) {
  fs.mkdirSync(`${PROJECT_ROOT}/agent-team-board/runtime/testing/frozen`, { recursive: true });
}

function releaseLikeFixture() {
  return guardFixture({
    plugin: { docs: { 'README.md': '# 插件\n' } },
  });
}

async function guardFixtureAlias() {
  return guardFixture();
}
void guardFixtureAlias;
