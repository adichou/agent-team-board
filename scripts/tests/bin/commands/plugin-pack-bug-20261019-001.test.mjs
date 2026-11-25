import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import 'litenvi-node/lite-cmd-node.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// BUG-20261019-001：插件安装缓存混入源仓库开发看板 data 与 runtime 数据。
// 宿主对目录型市场源做「整目录原样复制」（不读 .gitignore / .zcodeignore），
// 因此分发排除必须发生在安装源形成之前；以下用例以 atb pack 产物为安装源，
// 用整目录复制模拟宿主安装，验证缓存不携带开发看板数据、排除不依赖忽略文件、
// 被管理项目数据落目标项目根。
const f_PLUGIN_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_AGENT_ROOT = '/mock/project';
const f_MANAGED_ROOT = '/mock/managed-project-bug-20261019-001';
const f_DIST = '/mock/dist-bug-20261019-001';
const f_CACHE = '/mock/host-cache-bug-20261019-001/0.3.15';
const f_agent = i_createMockAgent({ projectRoot: f_AGENT_ROOT });
const f_managedAgent = i_createMockAgent({ projectRoot: f_MANAGED_ROOT });

// 开发看板数据样本（本 Bug 的两类目录：data 用户数据 + runtime 应用数据）
const f_DEV_BOARD_SEEDS = {
  'agent-team-board/data/bugs/BUG-1/README.md': '# 开发条目\n',
  'agent-team-board/data/requirements/REQ-1/README.md': '# 开发需求\n',
  'agent-team-board/runtime/status/BUG-1.json': '{"id":"BUG-1","status":"accepted"}',
  'agent-team-board/runtime/.locks/BUG-1.lock': 'BUG-1',
  'agent-team-board/runtime/config.json': '{"version":1}',
  'agent-team-board/runtime/commits/ledger.json': '[]',
};

function f_seedPluginTree(seeds) {
  const full = {
    '.zcode-plugin/plugin.json': '{"name":"agent-team-board"}',
    '.codex-plugin/plugin.json': '{"name":"agent-team-board"}',
    'scripts/atb.mjs': '#!/usr/bin/env node\n// 入口\n',
    'scripts/lib/core.mjs': '// 核心\n',
    'skills/agent-team-board/SKILL.md': '# 技能\n',
    'commands/board.md': '# 看板命令\n',
    'hooks/hooks.json': '{"hooks":{}}',
    'package.json': '{"name":"agent-team-board","bin":{"atb":"scripts/atb.mjs"}}',
    'README.md': '# 说明\n',
    '.git/index': '仓库元数据',
    ...seeds,
  };
  for (const [name, content] of Object.entries(full)) {
    const target = path.join(f_PLUGIN_ROOT, name);
    liteFs.mkdirSync(path.dirname(target), { recursive: true });
    liteFs.writeFileSync(target, content);
  }
}

function f_files(root, prefix = '') {
  return liteFs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? f_files(root, name) : entry.isFile() ? [name] : [];
  });
}

// 模拟宿主安装：对安装源整目录原样复制（含点文件，不读忽略文件，与真实安装缓存行为一致）
function f_copyTreeLikeHostInstaller(from, to) {
  liteFs.mkdirSync(to, { recursive: true });
  for (const ent of liteFs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, ent.name);
    const dst = path.join(to, ent.name);
    if (ent.isDirectory()) f_copyTreeLikeHostInstaller(src, dst);
    else if (ent.isFile()) liteFs.copyFileSync(src, dst);
    else throw new Error(`宿主安装不认识的目录项形态：${src}`);
  }
}

/**
 * 场景：含开发看板数据的插件根打包后，宿主对产物整目录复制安装，缓存不携带开发数据。
 * 输入：【文件】内存插件树含运行所需内容与 agent-team-board/{data,runtime} 开发看板数据；【Agent】执行 pack；【环境】按宿主语义整目录复制产物为安装缓存。
 * 预期：安装缓存无 agent-team-board（data 与 runtime 均不出现），运行所需内容在缓存可用，源插件根开发数据原样保留，排除报告中可见 agent-team-board。
 * 单号 BUG-20261019-001。
 */
test('Agent 打包后模拟宿主整目录安装，缓存不携带开发看板数据', async function test_Agent_打包后模拟宿主整目录安装缓存不含开发看板数据() {
  // 输入：【文件】内存插件树含运行所需内容与 agent-team-board/{data,runtime} 开发看板数据；【Agent】执行 pack；【环境】按宿主语义整目录复制产物为安装缓存。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: f_AGENT_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(f_AGENT_ROOT, { recursive: true }); // spawn cwd 须先在卷内存在
    f_seedPluginTree(f_DEV_BOARD_SEEDS);
    // 基线：源插件根的开发看板数据在打包前确实存在
    for (const name of Object.keys(f_DEV_BOARD_SEEDS)) {
      assert.equal(liteFs.existsSync(path.join(f_PLUGIN_ROOT, name)), true, `基线：源目录应存在 ${name}`);
    }
    const result = await f_agent.run(['pack', f_DIST]);
    assert.equal(result.code, 0, `打包应成功：${result.err || result.out}`);
    assert.match(result.out, /已打包/, '应显示打包成功');
    assert.match(result.out, /排除：.*agent-team-board/, '排除报告中应能观察到 agent-team-board 被显式排除');
    // 宿主式安装：整目录原样复制产物
    f_copyTreeLikeHostInstaller(f_DIST, f_CACHE);
    // 安装缓存不携带开发看板数据（两类目录整棵不得出现）
    assert.equal(liteFs.existsSync(path.join(f_CACHE, 'agent-team-board')), false, '安装缓存不能包含 agent-team-board');
    for (const name of Object.keys(f_DEV_BOARD_SEEDS)) {
      assert.equal(liteFs.existsSync(path.join(f_CACHE, name)), false, `安装缓存不能包含 ${name}`);
    }
    const cached = f_files(f_CACHE).map(name => name.split(path.sep)[0]);
    assert.ok(cached.every(seg => seg !== 'agent-team-board'), '安装缓存任意层首段不能是 agent-team-board');
    // 插件运行所需内容在安装缓存可用
    for (const name of ['.zcode-plugin/plugin.json', '.codex-plugin/plugin.json', 'scripts/atb.mjs', 'skills/agent-team-board/SKILL.md', 'commands/board.md', 'hooks/hooks.json', 'package.json']) {
      assert.equal(liteFs.existsSync(path.join(f_CACHE, name)), true, `安装缓存应包含运行所需内容 ${name}`);
    }
    assert.equal(liteFs.readFileSync(path.join(f_CACHE, 'scripts/atb.mjs'), 'utf8'), '#!/usr/bin/env node\n// 入口\n', '入口内容应逐字节保真');
    // 源插件根的开发数据原样保留（分发是只读复制，不删除源数据）
    for (const [name, content] of Object.entries(f_DEV_BOARD_SEEDS)) {
      assert.equal(liteFs.readFileSync(path.join(f_PLUGIN_ROOT, name), 'utf8'), content, `源目录开发数据应原样保留：${name}`);
    }
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：忽略文件不覆盖 agent-team-board 时，分发排除依然成立。
 * 输入：【文件】内存插件树的 .gitignore 与 .zcodeignore 均只列 node_modules/（不含 agent-team-board），且含开发看板数据；【Agent】执行 pack。
 * 预期：产物仍不含 agent-team-board/，产物内忽略文件内容与源一致（排除与忽略文件解耦，不依赖 .gitignore）。
 * 单号 BUG-20261019-001。
 */
test('Agent 打包排除不依赖 .gitignore 忽略文件', async function test_Agent_打包排除不依赖gitignore忽略文件() {
  // 输入：【文件】内存插件树的 .gitignore 与 .zcodeignore 均只列 node_modules/（不含 agent-team-board），且含开发看板数据；【Agent】执行 pack。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: f_AGENT_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(f_AGENT_ROOT, { recursive: true }); // spawn cwd 须先在卷内存在
    f_seedPluginTree({
      ...f_DEV_BOARD_SEEDS,
      '.gitignore': 'node_modules/\n',
      '.zcodeignore': 'node_modules/\n',
    });
    const result = await f_agent.run(['pack', f_DIST]);
    assert.equal(result.code, 0, `打包应成功：${result.err || result.out}`);
    // 忽略文件不覆盖 agent-team-board 时，产物仍排除该目录（runtime 本就非 Git、data 即使受跟踪也不进产物）
    assert.equal(liteFs.existsSync(path.join(f_DIST, 'agent-team-board')), false, '忽略文件不覆盖时产物仍不能包含 agent-team-board');
    for (const name of Object.keys(f_DEV_BOARD_SEEDS)) {
      assert.equal(liteFs.existsSync(path.join(f_DIST, name)), false, `产物不能包含 ${name}`);
    }
    // 产物内忽略文件原样随包（排除不是靠读取或改写忽略文件实现的）
    assert.equal(liteFs.readFileSync(path.join(f_DIST, '.gitignore'), 'utf8'), 'node_modules/\n', '产物内 .gitignore 内容应与源一致');
    assert.equal(liteFs.readFileSync(path.join(f_DIST, '.zcodeignore'), 'utf8'), 'node_modules/\n', '产物内 .zcodeignore 内容应与源一致');
    // 源目录忽略文件保持播种值（未被打包过程改写）
    assert.equal(liteFs.readFileSync(path.join(f_PLUGIN_ROOT, '.gitignore'), 'utf8'), 'node_modules/\n', '源 .gitignore 不应被打包改写');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：用分发产物模拟安装副本管理其他项目，看板数据落在被管理项目根。
 * 输入：【文件】内存插件树含开发看板数据，pack 产物整目录复制为安装缓存；【Agent】在被管理项目根执行 atb init。
 * 预期：被管理项目根出现 agent-team-board/{data,runtime} 标准结构，安装缓存与分发目录不新增 agent-team-board，源插件根开发数据内容不变。
 * 单号 BUG-20261019-001。
 */
test('Agent 用安装副本初始化被管理项目，数据落在目标项目根', async function test_Agent_安装副本初始化被管理项目数据落目标根() {
  // 输入：【文件】内存插件树含开发看板数据，pack 产物整目录复制为安装缓存；【Agent】在被管理项目根执行 atb init。
  liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] });
  liteProcess.t_mock({ cwd: f_MANAGED_ROOT });
  liteChildProcess.t_mock();
  try {
    liteFs.mkdirSync(f_AGENT_ROOT, { recursive: true }); // spawn cwd 须先在卷内存在
    liteFs.mkdirSync(f_MANAGED_ROOT, { recursive: true }); // 被管理项目根（init 的落点基线：此前无看板数据）
    f_seedPluginTree(f_DEV_BOARD_SEEDS);
    const packed = await f_agent.run(['pack', f_DIST]);
    assert.equal(packed.code, 0, `打包应成功：${packed.err || packed.out}`);
    f_copyTreeLikeHostInstaller(f_DIST, f_CACHE);
    const init = await f_managedAgent.run(['init']);
    assert.equal(init.code, 0, `初始化应成功：${init.err || init.out}`);
    // 被管理项目根出现标准看板结构（数据落在目标项目，不落在安装位置）
    for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/config.json']) {
      assert.equal(liteFs.existsSync(path.join(f_MANAGED_ROOT, 'agent-team-board', name)), true, `被管理项目根应出现 agent-team-board/${name}`);
    }
    const config = JSON.parse(liteFs.readFileSync(path.join(f_MANAGED_ROOT, 'agent-team-board', 'runtime', 'config.json'), 'utf8'));
    assert.equal(config.counters.requirement, 0, '新项目计数器应从 0 开始');
    // 安装缓存与分发目录不得因初始化新增看板数据
    assert.equal(liteFs.existsSync(path.join(f_CACHE, 'agent-team-board')), false, '安装缓存不能因初始化新增 agent-team-board');
    assert.equal(liteFs.existsSync(path.join(f_DIST, 'agent-team-board')), false, '分发目录不能因初始化新增 agent-team-board');
    // 源插件根（开发仓库）的开发数据内容不变
    assert.equal(liteFs.readFileSync(path.join(f_PLUGIN_ROOT, 'agent-team-board/runtime/config.json'), 'utf8'), '{"version":1}', '源开发数据内容应保持不变');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});
