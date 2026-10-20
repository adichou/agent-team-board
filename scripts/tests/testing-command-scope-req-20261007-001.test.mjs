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
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

// 场景：脚本存在但未冻结仍不可执行，空账本和宿主缺 cwd 不产生错误授权。
// 输入：独立内存服务、未绑定脚本和默认项目目录。
// 预期：工具内容必须属于实际冻结；默认目录与明确目录保持相同保护。
// 单号：REQ-20261007-001。
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
const command = '/mock/node scripts/unbound.mjs';
const record = { schema: 1, projectRoot: '/p', itemId: 'REQ-20261007-001', files: { 'scripts/verify.mjs': digest('export const value=1;') },
  authorizedCommands: [{ command, files: ['scripts/verify.mjs'] }] };
async function world(records) {
  return buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
    env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
    initialData(fs) {
      fs.mkdirSync('/p/agent-team-board/runtime/testing/frozen', { recursive: true }); fs.mkdirSync('/p/scripts', { recursive: true });
      fs.writeFileSync('/p/scripts/verify.mjs', 'export const value=1;'); fs.writeFileSync('/p/scripts/unbound.mjs', 'export const other=1;');
      fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}');
      records.forEach((value, index) => fs.writeFileSync('/p/agent-team-board/runtime/testing/frozen/' + index + '.json', JSON.stringify(value)));
    }, sideEntries: ['command', 'hook'].map(name => ({ key: name, file: fileURLToPath(new URL('../lib/testing-' + name + '.mjs', import.meta.url)) })) });
}
for (const records of [[record], []]) {
  const environment = await world(records);
  try {
    assert.equal(environment.exports.command.isFrozenCommandAuthorized('/p', record, command), false);
    const result = environment.exports.hook.hookTestingWriteReason({ input: { command } }, 'bash');
    if (records.length) assert.match(result, /判定/); else assert.equal(result, null);
    if (records.length) {
      for (const command of ['git diff --output=scripts/verify.mjs', 'git log --output scripts/verify.mjs', 'git show --ext-diff', 'git diff --textconv', 'rg --pre=python pattern scripts/verify.mjs']) {
        assert.match(environment.exports.hook.hookTestingWriteReason({ input: { command } }, 'bash'), /判定/, '只读命令的写入或外部执行参数不能绕过冻结：' + command);
      }
      for (const command of ['git status --short', 'git diff --no-ext-diff --no-textconv', 'cat scripts/verify.mjs', 'rg -n value scripts/verify.mjs']) {
        assert.equal(environment.exports.hook.hookTestingWriteReason({ input: { command } }, 'bash'), null, '明确只读的检查保持可用');
      }
    }
  } finally { await environment.dispose(); }
}
console.log('✓ LOCK-05-SCOPE：存在但未绑定的入口拒绝，空账本和默认目录合同');
