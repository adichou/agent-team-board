import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as nodeModule from 'node:module';

// 场景：执行代码捕获了源码映射违规异常；输入：冒用冻结源码 identifier 的 VM。
// 预期：违规审计仍使进程失败，不生成可被误采信的覆盖证据。
// 单号：REQ-20261007-001。
// BUG-20261022-002：本合同经 --require 预加载 scripts/testing-probes.cjs，硬依赖 Node 24 的
// module.registerHooks。低版本运行时按能力缺失响亮跳过——stderr 留痕、退出 0 但不打印 ✓，
// 不伪装成功；Node 24 下行为零变化。
if (typeof nodeModule.registerHooks !== 'function') {
  console.error(`⚠ 探针完整性合同需要 Node 24（module.registerHooks），当前 ${process.version}——按能力缺失跳过（非通过）`);
} else {
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-probe-integrity-'));
const target = path.join(root, 'target.mjs');
const output = path.join(root, 'counts');
const manifest = path.join(root, 'manifest.json');
const probes = fileURLToPath(new URL('../testing-probes.cjs', import.meta.url));
try {
  fs.writeFileSync(target, 'export const value=1;');
  fs.writeFileSync(manifest, JSON.stringify({ sources: [target], output }));
  const code = `import vm from 'node:vm';try{new vm.SourceTextModule('export const wrong=1;', {context:vm.createContext({}),identifier:${JSON.stringify('file://' + target)}});}catch(error){if(!error.message.includes('变化'))throw error;}`;
  const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', code], { encoding: 'utf8', env: { ...process.env, ATB_COVERAGE_MANIFEST: manifest, NODE_OPTIONS: '--require=' + probes + ' --require=litenvi-node/network-guard.cjs' } });
  assert.notEqual(run.status, 0, '捕获了违规也必须失败');
  assert.match(run.stderr, /探针.*违规/);
  assert.equal(fs.existsSync(output), false, '违规不能归档成功探针');
  console.log('✓ COV-09P-AUDIT：捕获源码映射违规仍失败');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
}
