// 验证模拟 npm 生成的 ATB 单包和 CLI 的旧命令拒绝行为。产物仅写入内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

function f_setup(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

// 私有：只复位环境并登记清理，不创建 mock Agent；供直接调用打包辅助函数、不需要 Agent 的用例使用。
function f_setupPack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
}

/**
 * 场景：SC-NPM-01 通过标准 npm 打出用户包。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：收录运行、插件和用户文件，排除开发文件。
 * 单号：REQ-20261126-001。
 */
test('SC-NPM-01 单包收录用户文件并排除开发文件', function testNpmPackageFiles(t) {
  // 输入：生产仓库文件及清单。
  f_setupPack(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1：生成安装包清单。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const files = new Set(report.files.map(file => file.path));
  // REQ-20261220-007：许可证文件为无扩展名的 LICENSE（随 package.json files 清单打进用户包）。
  for (const name of ['package.json', 'scripts/atb.mjs', 'scripts/web/index.html', 'scripts/state-guard.mjs', '.codex-plugin/plugin.json', '.zcode-plugin/plugin.json', '.claude-plugin/plugin.json', 'skills/atb-req/SKILL.md', 'commands/dev.md', 'README.md', 'LICENSE']) {
    assert.ok(files.has(name), `用户包应包含 ${name}`);
  }

  // 预期 2：不交付开发环境文件。
  for (const name of files) {
    assert.doesNotMatch(name, /^(?:agent-team-board\/|scripts\/tests\/|\.git(?:\/|ignore$)|\.vscode\/|(?:\.claude|\.codex|\.agents)\/|AGENTS(?:_[^/]+)?\.md$)/i, `用户包不应包含开发文件 ${name}`);
  }
});

/**
 * 场景：SC-NPM-02 检查实际包内入口与版本。
 * 输入：【文件】真实项目清单；【命令】模拟 npm pack。
 * 预期：入口指向包内文件，三宿主清单版本等于 npm 包版本。
 * 单号：REQ-20261126-001。
 */
test('SC-NPM-02 包入口存在且各清单版本一致', function testNpmPackageVersions(t) {
  // 输入：生产仓库文件及清单。
  f_setupPack(t);
  const { result, files, read } = i_packAtbSnapshot();

  // 预期：实际打包内容可以读取并匹配。
  assert.equal(result.status, 0, `模拟 npm 应成功打包：${result.stderr}`);
  const pkg = JSON.parse(read('package.json'));
  assert.ok(typeof pkg.bin.atb === 'string' && Object.hasOwn(files, pkg.bin.atb.replace(/^\.\//, '')), 'atb 的 bin 必须指向包内文件');
  for (const name of ['.codex-plugin/plugin.json', '.zcode-plugin/plugin.json', '.claude-plugin/plugin.json']) {
    assert.ok(Object.hasOwn(files, name), `包中应有 ${name}`);
    assert.equal(JSON.parse(read(name)).version, pkg.version, `${name} 必须与 npm 包使用同一版本`);
  }
});

/**
 * 场景：SC-NPM-03 检查实际包内依赖来源。
 * 输入：【文件】真实项目 package.json；【命令】模拟 npm pack。
 * 预期：运行依赖不引用开发机目录。
 * 单号：REQ-20261126-001。
 */
test('SC-NPM-03 发行包依赖不引用本机路径', function testNpmPackageDependencies(t) {
  // 输入：生产仓库文件及清单。
  f_setupPack(t);
  const { result, read } = i_packAtbSnapshot();

  // 预期：实际包内依赖可脱离开发机解析。
  assert.equal(result.status, 0, `模拟 npm 应成功打包：${result.stderr}`);
  const { dependencies } = JSON.parse(read('package.json'));
  for (const name of ['litenvi-node', 'cron-parser', 'diff', 'espree']) {
    assert.ok(typeof dependencies[name] === 'string', `包内清单应声明运行依赖 ${name}`);
  }
  for (const [name, spec] of Object.entries(dependencies)) {
    assert.doesNotMatch(spec, /^(?:file:|link:|workspace:|[./~\\]|[a-zA-Z]:)/, `${name} 不应从开发机路径解析：${spec}`);
  }
});

/**
 * 场景：SC-NPM-04 旧目录导出已经删除。
 * 输入：【文件】空的内存项目；【命令】Agent 执行 atb pack。
 * 预期：未知命令退出且不写目标目录。
 * 单号：REQ-20261126-001。
 */
test('SC-NPM-04 旧目录导出从 CLI 删除', async function testRemovedPackCommand(t) {
  // 输入：不存在的导出目标。
  const agent = f_setup(t);
  const output = '/mock/retired-pack-output';
  assert.equal(liteFs.existsSync(output), false, '打包目标在调用前应不存在');
  const result = await agent.run(['pack', output]);

  // 预期：旧命令走普通错误路径，无写入。
  assert.notEqual(result.code, 0, '旧 pack 子命令应返回非零退出码');
  assert.match(result.err, /未知命令：pack/, '旧 pack 子命令应走未知命令分支');
  assert.doesNotMatch(result.err, /^\s+atb pack\b/m, 'CLI 帮助不得继续列出旧命令');
  assert.equal(liteFs.existsSync(output), false, '旧命令不得生成输出目录');
});

/**
 * 场景：SC-NPM-05 旧终端安装器已经删除。
 * 输入：【文件】内存目录中已有 atb 链接；【命令】Agent 执行旧安装器三个入口。
 * 预期：三个入口均按未知命令退出，原有链接保留。
 * 单号：REQ-20261126-001。
 */
test('SC-NPM-05 旧安装器三个入口从 CLI 删除', async function testRemovedCliInstaller(t) {
  // 输入：已存在的链接。
  const agent = f_setup(t);
  const dir = '/mock/legacy-install';
  liteFs.mkdirSync(dir);
  liteFs.symlinkSync('/mock/old-atb', `${dir}/atb`);
  for (const sub of ['install', 'uninstall', 'status']) {
    const result = await agent.run(['cli', sub, '--to', dir]);

    // 预期：每一个子命令都进入同一个未知命令分支。
    assert.notEqual(result.code, 0, `旧 cli ${sub} 应返回非零退出码`);
    assert.match(result.err, /未知命令：cli/, `旧 cli ${sub} 不应进入专用迁移分支`);
  }
  assert.deepEqual(liteFs.readdirSync(dir), ['atb'], '原有安装目录不应被添加或删除文件');
  assert.equal(liteFs.readlinkSync(`${dir}/atb`), '/mock/old-atb', '原有安装链接的目标不应被改写');
});

// 私有：模拟 npm 生成分发包，返回其中的技能和命令文本；断言留在各用例中。
async function f_readPack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const { result, read } = i_packAtbSnapshot();
  const skill = read('skills/atb-req/SKILL.md'); // REQ-20261211-010：主技能改名为 atb-req
  const dev = read('commands/dev.md');
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---/);
  const description = frontmatter?.[1].match(/^description:\s*(.+)$/m);
  return { result, skill, dev, frontmatter, description, desc: description?.[1] || '' };
}

/** 场景：frontmatter 描述保留全部强触发信号。输入：真实 SKILL.md description。
 * 预期：命令名、atb、agent-team-board、Status Board、REQ-/BUG- 编号九个强信号全部包含。单号 REQ-20260902-001。
 * 单号：REQ-20260902-001。 */
test('S1 强信号完整保留', async function test_S1_强信号完整保留(t) {
  const { result, frontmatter: f_m, description: f_dm, desc: f_desc } = await f_readPack(t);
  assert.equal(result.status, 0, `发布包应成功生成：${result.stderr}`);
  assert.ok(f_m, 'SKILL.md 应有 frontmatter');
  assert.ok(f_dm, 'frontmatter 应有 description');
  // 输入：真实 SKILL.md description。
  for (const sig of ['/req', '/bug', '/dev', '/board', 'atb', 'agent-team-board', 'Status Board', 'REQ-', 'BUG-']) {
    assert.ok(f_desc.includes(sig), `强信号缺失：${sig}`);
  }
});

/** 场景：泛化触发词不回流。输入：真实 SKILL.md description。
 * 预期：状态与流程类泛化词全部不存在，编号格式中的 BUG- 不算泛化词。单号 REQ-20260902-001
 * （修订依据 REQ-20261211-010 SPEC-15：atb-req 描述放开「登记需求 / 提 bug / 认领 / 上报」等
 * 不带单号的入口词，原「需求 / 提需求 / 认领」禁令随之移除；状态英文词与「待对齐」禁令保留）。
 * 单号：REQ-20260902-001；REQ-20261211-010。 */
test('S2 泛化触发词已移除', async function test_S2_泛化触发词已移除(t) {
  const { result, desc: f_desc } = await f_readPack(t);
  assert.equal(result.status, 0, `发布包应成功生成：${result.stderr}`);
  // 输入：真实 SKILL.md description。
  // 独立泛化词（「开发某个需求」等含糊组合仍禁；「提需求 / 认领 / 登记」类入口词按 SPEC-15 放开；
  // REQ-/BUG- 编号格式中的 BUG- 不算泛化词）
  const banned = [/缺陷/, /状态流转/, /submitted/, /accepted/, /in-progress/, /done/, /开发某个需求/, /待对齐/];
  for (const re of banned) {
    assert.ok(!re.test(f_desc), `泛化词残留：${re}`);
  }
});

/** 场景：描述仍说明用途且长度受控。输入：真实 SKILL.md description。
 * 预期：长度在 30–300 字符之间。单号 REQ-20260902-001。
 * 单号：REQ-20260902-001。 */
test('S3 仍说明用途（一句话定位 + 长度合理）', async function test_S3_仍说明用途_一句话定位_长度合理(t) {
  const { result, desc: f_desc } = await f_readPack(t);
  assert.equal(result.status, 0, `发布包应成功生成：${result.stderr}`);
  // 输入：真实 SKILL.md description。
  assert.ok(f_desc.length >= 30, '描述过短，不足以说明用途');
  assert.ok(f_desc.length <= 300, `描述过长（${f_desc.length} 字符）`);
});

/** 场景：SKILL 正文结构与命令入口未受描述收窄影响。输入：真实 SKILL.md 正文与 commands/dev.md。
 * 预期：入口职责章节保留（数据规范 / 状态机 / 路由到 atb-refine、atb-dev），dev.md 仍引用
 * skills: atb-req。单号 REQ-20260902-001（修订依据 REQ-20261211-010 SPEC-01/02/07：主技能改名
 * atb-req，TDD 流程细文移至 atb-dev，入口按数据规范 / 状态机 / 路由核对）。
 * 单号：REQ-20260902-001；REQ-20261211-010。 */
test('S4 正文与命令入口未受影响', async function test_S4_正文与命令入口未受影响(t) {
  const { result, skill: f_skill, dev: devCmd } = await f_readPack(t);
  assert.equal(result.status, 0, `发布包应成功生成：${result.stderr}`);
  // 输入：真实 SKILL.md 正文与 commands/dev.md。
  assert.ok(f_skill.includes('数据规范'), '数据规范章节保留');
  assert.ok(f_skill.includes('状态机'), '状态机章节保留');
  assert.ok(f_skill.includes('atb-refine') && f_skill.includes('atb-dev'), '到分析与开发技能的路由保留');
  assert.ok(devCmd.includes('skills: atb-req'), '命令入口引用保留');
});

async function f_packSkills(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  });
  const existed = liteFs.existsSync('/mock/atb-npm-output');
  return { existed, ...i_packAtbSnapshot() };
}

/**
 * 场景：Agent 从真实 pack 分发产物读取分析技能的 ESLint 环境指引。
 * 输入：【文件】当前插件技能与空内存输出目录；【命令】模拟 npm pack。
 * 预期：产物说明官方 RuleTester、Linter.verify 和项目配置工厂，保留真实 lint 结果要求，移除异步命令要求。
 * 单号：REQ-20261116-002
 */
test('SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint', async function testRefineSkillUsesOfficialEslintApi(t) {
  // 输入：经模拟 npm 生成分发包，随后只读产物。
  const { read, existed, result } = await f_packSkills(t);
  // 预期 1：包由本次命令生成，读取不会再生成或修改文件。
  assert.equal(existed, false, '打包前输出目录应不存在');
  assert.equal(result.status, 0, `真实打包应成功：${result.stderr}`);
  const target = 'skills/atb-refine/tech/node.md'; // REQ-20261211-010：原 litenvi-refine/references/node.md 归入分析技能 tech/
  const text = read(target);
  assert.equal(read(target), text, '两次读取的分析技能应相同');
  // 预期 2：检查实际交付指引，不能把退役命令留给 Agent。
  assert.doesNotMatch(text, /ESLint 用异步命令入口执行真实引擎/, '分析技能分发产物应移除退役的 ESLint 异步命令指引');
  assert.match(text, /RuleTester/, '分析技能应说明规则测试使用官方 RuleTester');
  assert.match(text, /Linter\.verify/, '分析技能应说明配置与源码检查使用官方 Linter.verify');
  assert.match(text, /配置工厂|createConfig/, '分析技能应说明检查使用项目配置工厂产出的配置');
  assert.match(text, /不能伪造/, '分析技能应保留 lint 结果必须来自真实检查的要求');
});

/**
 * 场景：Agent 从真实 pack 分发产物读取开发技能的 ESLint 执行指引。
 * 输入：【文件】当前插件技能与空内存输出目录；【命令】模拟 npm pack。
 * 预期：开发指引采用官方 API 和项目配置工厂，撤去异步命令要求，并保留不得伪造结果的约束。
 * 单号：REQ-20261116-002
 */
test('SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令', async function testDevSkillUsesOfficialEslintApi(t) {
  // 输入：逐例复位环境，经模拟 npm 重新生成产物。
  const { read, existed, result } = await f_packSkills(t);
  // 预期 1：隔离输出由真实打包生成，重复读取不改变内容。
  assert.equal(existed, false, '第二例打包前输出目录也应不存在');
  assert.equal(result.status, 0, `真实打包应成功：${result.stderr}`);
  const target = 'skills/atb-dev/tech/node.md'; // REQ-20261211-010：开发侧 Node 技术栈指引归入 tech/
  const text = read(target);
  assert.equal(read(target), text, '两次读取的开发技能应相同');
  // 预期 2：交付指引应能在已退役 ESLint 命令的环境中执行。
  assert.doesNotMatch(text, /ESLint[^\n]*要求异步加载时使用异步命令/, '开发技能分发产物应撤去 ESLint 异步命令要求');
  assert.match(text, /RuleTester/, '开发技能应采用官方 RuleTester 规则测试入口');
  assert.match(text, /Linter\.verify/, '开发技能应采用官方 Linter.verify 检查入口');
  assert.match(text, /配置工厂|createConfig/, '开发技能应说明检查使用项目配置工厂产出的配置');
  assert.match(text, /不能伪造/, '开发技能应保留不能伪造结果或退出码的约束');
});

/**
 * 场景：发布包撤除 Claude 专用写入守卫。
 * 输入：【文件】项目清单与钩子配置；【命令】模拟 npm pack。
 * 预期：保留插件和其他宿主的守卫，移除 Claude 专用配置及其清单接线。
 * 单号：BUG-20261201-001
 */
test('SC-CLAUDE-01 发行包移除 Claude 专用写入守卫', function testClaudePackageOmitsWriteGuard(t) {
  // 输入：打包当前项目。
  f_setup(t);
  const { result, report, read } = i_packAtbSnapshot();

  // 预期 1：保留其他宿主的接线与共用脚本。
  assert.equal(result.status, 0, '模拟 npm 应成功生成发行包');
  const files = new Set(report.files.map(file => file.path));
  for (const name of ['hooks/hooks.json', 'hooks/codex.json', 'scripts/state-guard.mjs']) {
    assert.ok(files.has(name), `发行包应保留 ${name}`);
  }
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));

  // 预期 2：撤除 Claude 专用配置和显式接线。
  assert.equal(files.has('hooks/claude.json'), false, '发行包应移除 hooks/claude.json');
  assert.equal(Object.hasOwn(manifest, 'hooks'), false, 'Claude 清单应撤除显式钩子接线');
});
