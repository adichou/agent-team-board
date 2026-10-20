import 'litenvi-node/network-guard.cjs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

// 直接运行与 npm test 均启动带 VM 支持的独立测试进程，不改聚合入口。
if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { encoding: 'utf8', timeout: 30000 });
  process.stdout.write(child.stdout || '');
  process.stderr.write(child.stderr || '');
  process.exit(child.status ?? 1);
}

import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

// 场景：已初始化的存量项目没有分析冻结账本。
// 输入：项目数据存在，冻结目录不存在；通过完整生产宿主适配入口检查普通写入。
// 预期：冻结新增能力不额外阻止存量项目；源码认领保护仍由后续守卫执行。
// 单号：REQ-20261007-001。
const environment = await buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) { fs.mkdirSync('/p/agent-team-board/runtime/status', { recursive: true }); fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}'); },
  sideEntries: [{ key: 'hook', file: fileURLToPath(new URL('../lib/testing-hook.mjs', import.meta.url)) }] });
try {
  assert.equal(environment.exports.hook.hookTestingWriteReason({ cwd: '/p', input: { path: 'src/new.mjs' } }, 'file'), null);
  console.log('✓ LOCK-COMPAT：存量未配置冻结项目保持原守卫流程');
} finally { await environment.dispose(); }
