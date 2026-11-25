import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import 'litenvi-node/lite-cmd-node.mjs';
import { i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_PLUGIN_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_OUTPUT = '/mock/plugin-distribution';
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

function f_files(root, prefix = '') {
  return liteFs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? f_files(root, name) : entry.isFile() ? [name] : [];
  });
}

/**
 * 场景：Agent 打包包含排除项和嵌套技能的插件树。
 * 输入：【文件】内存插件树含双宿主清单、技能文件、用户数据、依赖、桌面产物、Git 元数据、日志与覆盖率产物；【Agent】执行 pack。
 * 预期：允许的文件内容完整保留，所有排除项和符号链接不进入产物。
 * 单号 REQ-20260916-007、REQ-20261031-004。
 */
test('Agent 对内存插件树执行打包排除规则', async function test_Agent_对内存插件树执行打包排除规则() {
  // 输入：【文件】内存插件树含双宿主清单、技能文件、用户数据、依赖、桌面产物、Git 元数据、日志与覆盖率产物；【Agent】执行 pack。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: i_PROJECT_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(i_PROJECT_ROOT, { recursive: true });
    const seeds = {
      'scripts/atb.mjs': '入口', 'skills/agent-team-board/SKILL.md': '技能', 'skills/agent-team-board/dev-closeout.md': '收口',
      'commands/board.md': '命令', 'hooks/hooks.json': '{}', '.zcode-plugin/plugin.json': '{}', '.codex-plugin/plugin.json': '{}',
      'package.json': '{}', 'README.md': '说明', 'agent-team-board/data/requirements/REQ-1/README.md': '用户数据',
      'agent-team-board/runtime/config.json': '{}', 'AGENTS.md': '仓库规则', 'node_modules/example/index.js': '依赖', 'electron/main.mjs': '桌面', 'output/app.dmg': '产物',
      'dist/build.js': '构建', '.git/config': '仓库元数据', 'commands/.git/config': '嵌套仓库元数据', 'debug.log': '日志', 'commands/nested.log': '嵌套日志',
      'coverage/lint-cov/fixture/scripts/tests/lib/bad-helper.mjs': '覆盖率夹具',
    };
    for (const [name, content] of Object.entries(seeds)) {
      const target = path.join(f_PLUGIN_ROOT, name);
      liteFs.mkdirSync(path.dirname(target), { recursive: true });
      liteFs.writeFileSync(target, content);
    }
    liteFs.symlinkSync('board.md', path.join(f_PLUGIN_ROOT, 'commands/link.md'));
    const result = await f_agent.run(['pack', f_OUTPUT]);
    assert.equal(result.code, 0, `打包应成功：${result.err || result.out}`);
    assert.deepEqual(f_files(f_OUTPUT).sort(), ['.codex-plugin/plugin.json', '.zcode-plugin/plugin.json', 'README.md', 'commands/board.md', 'hooks/hooks.json', 'package.json', 'scripts/atb.mjs', 'skills/agent-team-board/SKILL.md', 'skills/agent-team-board/dev-closeout.md'].sort(), '产物应只包含允许的文件');
    assert.equal(liteFs.readFileSync(`${f_OUTPUT}/skills/agent-team-board/SKILL.md`, 'utf8'), '技能', '技能内容应完整保留');
    assert.equal(liteFs.existsSync(`${f_OUTPUT}/commands/link.md`), false, '符号链接不应进入产物');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：Agent 打包当前插件，检查分发内容与技能文件。
 * 输入：【文件】真实插件源码和隔离内存输出目录；【Agent】执行 pack。
 * 预期：输出包含双宿主清单及完整技能文件，英文说明引用英文图片；排除用户数据、依赖、桌面产物、Git 元数据、日志、覆盖率产物与开发测试目录 scripts/tests。
 * 单号：REQ-20260916-007、BUG-20260928-008、BUG-20260928-009、REQ-20261031-004、REQ-20261104-001。
 */
test('Agent 打包插件并验证分发内容', async function test_Agent_打包插件并验证分发内容(t) {
  // 输入：【文件】真实插件源码和隔离内存输出目录；【Agent】执行 pack。
  await i_openBoard(t);
  assert.equal(liteFs.existsSync(f_OUTPUT), false, '输出目录开始时应不存在');
  const result = await f_agent.run(['pack', f_OUTPUT]);
  assert.equal(result.code, 0, `打包应成功：${result.err || result.out}`);
  assert.match(result.out, /已打包/, '应显示打包成功');
  for (const name of ['.zcode-plugin/plugin.json', '.codex-plugin/plugin.json', 'scripts/atb.mjs', 'scripts/lib', 'scripts/web', 'package.json']) {
    assert.equal(liteFs.existsSync(path.join(f_OUTPUT, name)), true, `分发包应包含 ${name}`);
  }
  for (const name of ['agent-team-board', 'AGENTS.md', 'node_modules', 'electron', 'output', 'dist', 'coverage', '.git', 'scripts/tests']) {
    assert.equal(liteFs.existsSync(path.join(f_OUTPUT, name)), false, `分发包不能包含 ${name}`);
  }
  const sourceSkills = f_files(path.join(f_PLUGIN_ROOT, 'skills')).filter(name => !name.split(path.sep).includes('.git') && !name.endsWith('.log'));
  const packedSkills = f_files(path.join(f_OUTPUT, 'skills'));
  assert.ok(sourceSkills.includes('agent-team-board/SKILL.md'), '源插件应包含主技能');
  assert.deepEqual(packedSkills.sort(), sourceSkills.sort(), '分发包应包含全部技能文件');
  for (const name of sourceSkills) {
    assert.deepEqual(liteFs.readFileSync(path.join(f_OUTPUT, 'skills', name)), liteFs.readFileSync(path.join(f_PLUGIN_ROOT, 'skills', name)), `技能文件 ${name} 应完整保留`);
  }
  assert.ok(f_files(f_OUTPUT).every(name => !name.split(path.sep).includes('.git') && !name.endsWith('.log')), '分发包任意层不能包含 Git 元数据或日志');
  const readme = liteFs.readFileSync(path.join(f_OUTPUT, 'README_en.md'), 'utf8');
  const images = [...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(match => match[1]).filter(target => !/^(https?:|\/|#|data:)/.test(target));
  assert.ok(images.length > 0, '英文 README 应包含本地截图');
  assert.ok(images.every(target => /_en\.[A-Za-z0-9]+$/.test(target)), '英文 README 的本地截图应使用英文文件名');
  assert.ok(images.includes('image/README/1790092127929_en.png'), '英文 README 应使用对应的英文截图');
  assert.equal(liteFs.existsSync(path.join(f_OUTPUT, 'README.en.md')), false, '分发包不能包含旧命名的 README');
  for (const name of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'DESIGN.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'DESIGN_en.md']) {
    const file = path.join(f_OUTPUT, name);
    if (liteFs.existsSync(file)) assert.ok(!liteFs.readFileSync(file, 'utf8').includes('README.en.md'), `${name} 不能指向旧命名的 README`);
  }
});

/**
 * 场景：Agent 指定非空输出目录或插件根内的输出路径。
 * 输入：【文件】内存目录中的已有文件；【Agent】对两个非法目标执行 pack。
 * 预期：命令分别说明非空和插件根内部不可用，原有文件保持不变。
 * 单号：REQ-20260916-007、REQ-20261031-004。
 */
test('Agent 打包拒绝非空和插件根内的输出目录', async function test_Agent_打包拒绝非空和插件根内的输出目录(t) {
  // 输入：【文件】内存目录中的已有文件；【Agent】对两个非法目标执行 pack。
  await i_openBoard(t, { seed(fs) { fs.mkdirSync(f_OUTPUT, { recursive: true }); fs.writeFileSync(`${f_OUTPUT}/existing.txt`, '原有内容'); } });
  const nonempty = await f_agent.run(['pack', f_OUTPUT]);
  assert.notEqual(nonempty.code, 0, '非空目录应拒绝打包');
  assert.match(nonempty.err + nonempty.out, /输出目录非空/, '应说明目录非空');
  assert.equal(liteFs.readFileSync(`${f_OUTPUT}/existing.txt`, 'utf8'), '原有内容', '拒绝后不能修改原有文件');
  const inner = await f_agent.run(['pack', path.join(f_PLUGIN_ROOT, '.atb-pack-blackbox-output')]);
  assert.notEqual(inner.code, 0, '插件根内部不能作为输出目录');
  assert.match(inner.err + inner.out, /输出目录不能位于插件根内部/, '应说明目标不能位于插件根内部');
});
