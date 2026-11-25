import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import 'litenvi-node/lite-cmd-node.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

const f_PLUGIN_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ATB = path.join(f_PLUGIN_ROOT, 'scripts', 'atb.mjs');
const f_OUTPUT = '/mock/plugin-distribution';
const f_agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });

function f_files(root, prefix = '') {
  return liteFs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? f_files(root, name) : entry.isFile() ? [name] : [];
  });
}

/**
 * 场景：Agent 对包含开发测试目录的内存插件树执行打包。
 * 输入：【文件】内存插件树含生产脚本、技能、根 README，以及 scripts/tests 下 bin/lib/ui 子目录与夹具等全套开发测试文件；【Agent】执行 pack。
 * 预期：scripts/tests 整目录不进产物；生产文件与技能内容逐字节保留；排除清单以路径形式列出 scripts/tests。
 * 单号 REQ-20261104-001。
 */
test('Agent 打包排除 scripts/tests 开发测试目录', async function test_Agent_打包排除scripts_tests目录并保留生产文件() {
  // 输入：【文件】内存插件树含生产脚本、技能、根 README，以及 scripts/tests 全套开发测试文件；【Agent】执行 pack。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(i_MOCK_PROJECT_ROOT, { recursive: true });
    liteFs.mkdirSync(f_PLUGIN_ROOT, { recursive: true });
    const seeds = {
      'scripts/atb.mjs': '入口', 'scripts/lib/core.mjs': '核心', 'scripts/server.mjs': '服务', 'scripts/web/app.js': '页面',
      'skills/agent-team-board/SKILL.md': '技能', 'README.md': '说明',
      'scripts/tests/bin/commands/demo.test.mjs': '用例', 'scripts/tests/lib/helper.mjs': '辅助',
      'scripts/tests/lib/fixtures/thing.fixture.mjs': '夹具', 'scripts/tests/ui/page.test.mjs': '页面用例',
    };
    for (const [name, content] of Object.entries(seeds)) {
      const target = path.join(f_PLUGIN_ROOT, name);
      liteFs.mkdirSync(path.dirname(target), { recursive: true });
      liteFs.writeFileSync(target, content);
    }

    assert.equal(liteFs.existsSync(f_OUTPUT), false, '打包前输出目录应不存在（基线）');
    const result = await f_agent.run(['pack', f_OUTPUT]);

    assert.equal(result.code, 0, `打包应成功：${result.err || result.out}`);
    assert.deepEqual(
      f_files(f_OUTPUT).sort(),
      ['README.md', 'scripts/atb.mjs', 'scripts/lib/core.mjs', 'scripts/server.mjs', 'scripts/web/app.js', 'skills/agent-team-board/SKILL.md'].sort(),
      '产物应恰好只包含生产文件，scripts/tests 整目录不进包',
    );
    assert.equal(liteFs.existsSync(path.join(f_OUTPUT, 'scripts', 'tests')), false, '产物中不应存在 scripts/tests 目录');

    for (const [name, content] of Object.entries(seeds).filter(([name]) => !name.startsWith('scripts/tests/'))) {
      assert.equal(liteFs.readFileSync(path.join(f_OUTPUT, name), 'utf8'), content, `生产文件 ${name} 应逐字节保留`);
      assert.equal(liteFs.readFileSync(path.join(f_PLUGIN_ROOT, name), 'utf8'), content, `源文件 ${name} 打包后应保持原内容`);
    }

    assert.match(result.out, /已打包/, '应显示打包成功');
    assert.match(result.out, /排除：[^\n]*scripts\/tests/, '排除清单应以路径形式列出 scripts/tests');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：Agent 对不含 scripts/tests 但有同名 tests 目录的内存插件树执行打包。
 * 输入：【文件】内存插件树含 skills 与 commands 下的合法 tests 目录，无 scripts/tests；【Agent】执行 pack。
 * 预期：打包成功不报错；同名 tests 目录照常随包且内容一致；输出不出现 scripts/tests 字样。
 * 单号 REQ-20261104-001。
 */
test('Agent 打包不误伤同名 tests 目录且目录缺失不报错', async function test_Agent_打包不误伤同名tests目录且缺失不报错() {
  // 输入：【文件】内存插件树含 skills 与 commands 下的合法 tests 目录，无 scripts/tests；【Agent】执行 pack。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(i_MOCK_PROJECT_ROOT, { recursive: true });
    liteFs.mkdirSync(f_PLUGIN_ROOT, { recursive: true });
    const seeds = {
      'scripts/atb.mjs': '入口', 'skills/agent-team-board/SKILL.md': '技能',
      'skills/agent-team-board/tests/guide.md': '技能附带测试说明', 'commands/tests/notes.md': '命令附带测试说明',
    };
    for (const [name, content] of Object.entries(seeds)) {
      const target = path.join(f_PLUGIN_ROOT, name);
      liteFs.mkdirSync(path.dirname(target), { recursive: true });
      liteFs.writeFileSync(target, content);
    }

    assert.equal(liteFs.existsSync(f_OUTPUT), false, '打包前输出目录应不存在（基线）');
    const result = await f_agent.run(['pack', f_OUTPUT]);

    assert.equal(result.code, 0, `缺失 scripts/tests 时打包应成功：${result.err || result.out}`);
    assert.match(result.out, /已打包/, '应显示打包成功');
    assert.deepEqual(
      f_files(f_OUTPUT).sort(),
      ['commands/tests/notes.md', 'scripts/atb.mjs', 'skills/agent-team-board/SKILL.md', 'skills/agent-team-board/tests/guide.md'].sort(),
      '同名 tests 目录应照常随包，不被排除规则误伤',
    );
    assert.equal(liteFs.readFileSync(path.join(f_OUTPUT, 'skills', 'agent-team-board', 'tests', 'guide.md'), 'utf8'), '技能附带测试说明', 'skills 内同名 tests 目录内容应逐字节保留');
    assert.equal(liteFs.readFileSync(path.join(f_OUTPUT, 'commands', 'tests', 'notes.md'), 'utf8'), '命令附带测试说明', 'commands 内同名 tests 目录内容应逐字节保留');

    assert.equal(result.out.includes('scripts/tests'), false, '未排除 scripts/tests 时输出不应宣称排除该目录');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：Agent 查看 pack 的帮助说明与命令总览。
 * 输入：【Agent】执行 pack --help 与 --help。
 * 预期：两处的排除说明都列出开发测试目录 scripts/tests，与实际排除口径一致。
 * 单号 REQ-20261104-001。
 */
test('Agent 查看 pack 帮助时排除说明列出 scripts/tests', async function test_Agent_打包帮助说明列出scripts_tests排除项() {
  // 输入：【Agent】执行 pack --help 与 --help。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  liteChildProcess.t_mock();
  try {
    // 私有装配：与同文件其他用例一致——虚拟 node 进程先经内存卷确认入口文件存在，再加载真实源码，
    // 所以要在内存卷里放一个入口占位文件。
    liteFs.mkdirSync(i_MOCK_PROJECT_ROOT, { recursive: true });
    liteFs.mkdirSync(path.dirname(f_ATB), { recursive: true });
    liteFs.writeFileSync(f_ATB, '入口');

    const help = await f_agent.run(['pack', '--help']);
    const usage = await f_agent.run(['--help']);

    assert.equal(help.code, 0, `pack 帮助应成功：${help.err || help.out}`);
    assert.match(help.out, /scripts\/tests/, 'pack 帮助的排除说明应列出 scripts/tests');
    assert.equal(usage.code, 0, `命令总览应成功：${usage.err || usage.out}`);
    assert.match(usage.out, /atb pack[^\n]*scripts\/tests/, '命令总览的 pack 一行应说明排除 scripts/tests');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});
