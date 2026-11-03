import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { runCases } from '../web-actions/utils.mjs';

/**
 * 场景：黑盒进程未产出完整统计时，恢复失败诊断并自证新增顶层分支。
 * 输入：完整聚合器源码插桩副本，分别运行正常用例和测试进程提前退出用例。
 * 预期：
 *   - 完整统计退出零；不完整统计退出非零，stderr 保留英文原因
 *   - 新诊断条件两条工具分支都执行，插桩副本与原源码 SHA-256 一致性检查通过
 * 单号：REQ-20261022-001
 */
async function incompleteBlackboxSummaryIsDiagnosable() {
  const sourceFile = fileURLToPath(new URL('../blackbox.test.mjs', import.meta.url));
  const source = fs.readFileSync(sourceFile, 'utf8');
  const hash = text => createHash('sha256').update(text).digest('hex');
  const originalHash = hash(source);
  const tool = createInstrumenter({ esModules: true });
  const instrumented = tool.instrumentSync(source, sourceFile);
  const shape = tool.lastFileCoverage();
  const line = source.split('\n').findIndex(text => text.includes("if (!complete) console.error('Blackbox execution")) + 1;
  assert.ok(line > 0, '聚合器必须对不完整统计输出明确诊断');
  const branch = Object.entries(shape.branchMap).find(([, value]) => value.loc.start.line === line && value.type === 'if');
  assert.ok(branch, '诊断条件必须存在真实工具分支映射');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-native-diagnostic-'));
  try {
    fs.mkdirSync(path.join(tmp, 'blackbox'));
    fs.mkdirSync(path.join(tmp, 'probes'));
    fs.symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), path.join(tmp, 'node_modules'), 'dir');
    const entry = path.join(tmp, 'blackbox.test.mjs');
    fs.writeFileSync(entry, instrumented);
    fs.writeFileSync(path.join(tmp, 'blackbox/fixture.test.mjs'), "import{test}from'node:test';test('pass',()=>{});");
    const capture = path.join(tmp, 'capture.cjs');
    fs.writeFileSync(capture, `const fs=require('node:fs');process.on('exit',()=>{if(globalThis.__coverage__)fs.writeFileSync(${JSON.stringify(path.join(tmp, 'probes'))}+'/'+process.pid+'.json',JSON.stringify(globalThis.__coverage__));});`);
    const early = path.join(tmp, 'early.cjs');
    fs.writeFileSync(early, "if(process.execArgv.includes('--test'))process.exit(0);");
    for (const incomplete of [false, true]) {
      const env = { ...process.env, NODE_OPTIONS: `--require=${capture}${incomplete ? ` --require=${early}` : ''}` };
      delete env.NODE_TEST_CONTEXT;
      const result = spawnSync(process.execPath, [entry], { env, encoding: 'utf8', timeout: 15_000 });
      assert.ifError(result.error, '统计合同子进程必须有界结束');
      assert.equal(result.status, Number(incomplete), '失败统计不得以成功退出');
      if (incomplete) assert.match(result.stderr, /Blackbox execution did not produce a complete summary/, '不完整统计应输出英文原因');
      else assert.match(result.stdout, /total=1 passed=1 failed=0/, '正常统计应保留真实计数');
    }
    const counts = [0, 0];
    for (const name of fs.readdirSync(path.join(tmp, 'probes'))) {
      const report = JSON.parse(fs.readFileSync(path.join(tmp, 'probes', name), 'utf8'))[sourceFile];
      assert.deepEqual(report.branchMap, shape.branchMap, '执行映射必须绑定本次完整源码');
      report.b[branch[0]].forEach((count, index) => { counts[index] += count; });
    }
    assert.ok(counts.every(count => count > 0), '诊断顶层分支必须覆盖 2/2');
    assert.equal(hash(fs.readFileSync(entry, 'utf8')), hash(instrumented), '运行的完整插桩副本不得被修改');
    assert.equal(hash(fs.readFileSync(sourceFile, 'utf8')), originalHash, '原始源码在执行期间不得变化');
    console.log('Blackbox diagnostic self-verification: branches=2/2 sourceSHA256=verified');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

await runCases([incompleteBlackboxSummaryIsDiagnosable]);
