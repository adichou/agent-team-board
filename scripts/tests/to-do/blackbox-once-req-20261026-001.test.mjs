import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { createInstrumenter } from 'istanbul-lib-instrument';

function buildSuite(t, tag) {
  const directory = mkdtempSync(join(tmpdir(), `atb-blackbox-once-${tag}-`));
  const cases = join(directory, 'blackbox');
  mkdirSync(cases);
  copyFileSync(new URL('../blackbox.test.mjs', import.meta.url), join(directory, 'blackbox.test.mjs'));
  symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return { directory, cases };
}

function run(directory, entry = 'blackbox.test.mjs') {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [join(directory, entry)], { env, encoding: 'utf8', timeout: 30_000 });
  assert.ifError(result.error, '测试入口必须有界结束');
  return result;
}

function countedCase(file, marker, body) {
  writeFileSync(marker, '0');
  writeFileSync(file, `import {test} from 'node:test';\nimport {readFileSync,writeFileSync} from 'node:fs';\ntest('执行探针',()=>{const n=Number(readFileSync(${JSON.stringify(marker)},'utf8'))+1;writeFileSync(${JSON.stringify(marker)},String(n));${body}});\n`);
}

/**
 * 场景：首跑失败、下次本可通过的黑盒文件保持首次失败。
 * 输入：【文件】临时完整聚合入口；用例计数首次抛错、后续通过。
 * 预期：只执行一次，非零退出；官方摘要1失败，无重试或重试成功提示。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-01 瞬时失败只执行一次并报红', t => {
  const { directory, cases } = buildSuite(t, 'transient'), marker = join(directory, 'attempts');
  countedCase(join(cases, 'flaky.test.mjs'), marker, "if(n===1)throw new Error('首次失败');");
  const result = run(directory);
  assert.equal(readFileSync(marker, 'utf8'), '1', '首跑失败不能再次执行');
  assert.equal(result.status, 1, '瞬时失败也必须保持非零退出');
  assert.match(result.stdout, /首次失败/, '应显示首次失败详情');
  assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=0 failed=1 /, '摘要应保留首次失败');
  assert.doesNotMatch(result.stdout, /重试|Blackbox retried:/, '不应显示自动重试或重试通过');
});

/**
 * 场景：持续失败不重复执行，后续文件仍继续测试。
 * 输入：【文件】先恒失败文件、再通过文件，各自写独立计数。
 * 预期：各一次，摘要两例一通过一失败，入口非零退出。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-02 持续失败只执行一次且继续后续文件', t => {
  const { directory, cases } = buildSuite(t, 'persistent'), failed = join(directory, 'failed'), passed = join(directory, 'passed');
  countedCase(join(cases, 'a-broken.test.mjs'), failed, "throw new Error('持续回归');");
  countedCase(join(cases, 'b-good.test.mjs'), passed, '');
  const result = run(directory);
  assert.equal(readFileSync(failed, 'utf8'), '1', '持续失败不重复执行');
  assert.equal(readFileSync(passed, 'utf8'), '1', '失败后仍执行后续文件一次');
  assert.equal(result.status, 1, '存在失败必须非零退出');
  assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=2 passed=1 failed=1 /, '应汇总所有文件首次执行结果');
  assert.doesNotMatch(result.stdout, /重试|Blackbox retried:/, '持续失败不能重试');
});

/**
 * 场景：逐文件会话保留VM模块旗标，移除并发GC降速旗标。
 * 输入：【文件】探针记录真实测试进程execArgv。
 * 预期：正常执行一次且通过；保留experimental-vm-modules，不含两项GC降速旗标。
 * 单号：REQ-20261026-001；原合同：BUG-20261022-001 BB-RETRY-03
 */
test('BB-ONCE-03 单次会话保留既有运行旗标', t => {
  const { directory, cases } = buildSuite(t, 'flags'), marker = join(directory, 'execargv.json');
  writeFileSync(join(cases, 'flags.test.mjs'), `import {test} from 'node:test';import{writeFileSync}from'node:fs';test('旗标',()=>writeFileSync(${JSON.stringify(marker)},JSON.stringify(process.execArgv)));`);
  const result = run(directory);
  assert.equal(result.status, 0, '正常文件应成功退出');
  const flags = JSON.parse(readFileSync(marker, 'utf8'));
  assert.ok(flags.includes('--experimental-vm-modules'), '实验VM模块旗标必须保留');
  for (const flag of ['--no-concurrent-marking', '--no-concurrent-sweeping']) assert.ok(!flags.includes(flag), `不得恢复降速旗标${flag}`);
});

/**
 * 场景：前两次失败、第三次可通过的文件也不自动重试。
 * 输入：【文件】计数不大于2时抛错的探针。
 * 预期：计数1、失败退出，摘要不伪造成功。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-04 连续瞬时失败也不尝试后续执行', t => {
  const { directory, cases } = buildSuite(t, 'consecutive'), marker = join(directory, 'attempts');
  countedCase(join(cases, 'twice-flaky.test.mjs'), marker, "if(n<=2)throw new Error('连续瞬时失败');");
  const result = run(directory);
  assert.equal(readFileSync(marker, 'utf8'), '1', '不能尝试第二次或第三次执行');
  assert.equal(result.status, 1, '首次结果失败就应报红');
  assert.match(result.stdout, /total=1 passed=0 failed=1/, '首次失败必须纳入摘要');
});

/**
 * 场景：原生崩溃仅发生首跑，也不进行恢复重跑。
 * 输入：【文件】首次计数后SIGSEGV，下一次本可成功的探针。
 * 预期：计数1、非零退出，官方摘要保留文件失败，无重试提示。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-05 单次原生崩溃不重试', t => {
  const { directory, cases } = buildSuite(t, 'crash-once'), marker = join(directory, 'attempts');
  countedCase(join(cases, 'crash.test.mjs'), marker, "if(n===1)process.kill(process.pid,'SIGSEGV');");
  const result = run(directory);
  assert.equal(readFileSync(marker, 'utf8'), '1', '原生崩溃不得触发重跑');
  assert.equal(result.status, 1, '崩溃必须非零退出');
  assert.match(result.stdout, /total=1 passed=0 failed=1/, '摘要应记录崩溃文件失败');
  assert.doesNotMatch(result.stdout, /重试|Blackbox retried:/, '崩溃不能显示重试留痕');
});

/**
 * 场景：持续原生崩溃也只执行一次。
 * 输入：【文件】每次计数后SIGSEGV的探针。
 * 预期：计数1、非零退出，摘要含失败。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-06 持续原生崩溃不重试', t => {
  const { directory, cases } = buildSuite(t, 'crash-always'), marker = join(directory, 'attempts');
  countedCase(join(cases, 'crash.test.mjs'), marker, "process.kill(process.pid,'SIGSEGV');");
  const result = run(directory);
  assert.equal(readFileSync(marker, 'utf8'), '1', '持续崩溃不得重试四次');
  assert.equal(result.status, 1, '持续崩溃必须报红');
  assert.match(result.stdout, /total=1 passed=0 failed=1/, '摘要必须如实保留崩溃失败');
});

/**
 * 场景：npm test的全量入口也不整套重跑黑盒，普通根测试策略保留。
 * 输入：【文件】临时完整run-all与blackbox入口；黑盒和普通根文件均首跑失败、下次可通过。
 * 预期：黑盒计数1、普通文件计数2；全量仅黑盒失败，无整套重试；完整源码SHA-256一致，变更函数执行、新增策略分支2/2。
 * 单号：REQ-20261026-001
 */
test('BB-ONCE-07 全量入口不重跑黑盒且保留其他文件策略', t => {
  const { directory, cases } = buildSuite(t, 'outer'), blackbox = join(directory, 'blackbox-count'), ordinary = join(directory, 'ordinary-count');
  copyFileSync(new URL('../run-all.mjs', import.meta.url), join(directory, 'run-all.mjs'));
  symlinkSync(fileURLToPath(new URL('../lib/', import.meta.url)), join(directory, 'lib'), 'dir');
  const probes = join(directory, 'probes');
  mkdirSync(probes);
  const capture = join(directory, 'capture.cjs');
  writeFileSync(capture, `const fs=require('node:fs');process.on('exit',()=>{if(globalThis.__coverage__)fs.writeFileSync(${JSON.stringify(probes)}+'/'+process.pid+'.json',JSON.stringify(globalThis.__coverage__));});`);
  const sources = ['blackbox.test.mjs', 'run-all.mjs'].map(name => {
    const file = fileURLToPath(new URL(`../${name}`, import.meta.url)), source = readFileSync(file, 'utf8');
    const tool = createInstrumenter({ esModules: true }), instrumented = tool.instrumentSync(source, file);
    writeFileSync(join(directory, name), instrumented);
    return { file, name, source, instrumented, shape: tool.lastFileCoverage() };
  });
  countedCase(join(cases, 'flaky.test.mjs'), blackbox, "if(n===1)throw new Error('黑盒首次失败');");
  countedCase(join(directory, 'ordinary.test.mjs'), ordinary, "if(n===1)throw new Error('普通文件首次失败');");
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require=${capture}` };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [join(directory, 'run-all.mjs')], { env, encoding: 'utf8', timeout: 30_000 });
  assert.ifError(result.error, '插桩全量入口必须有界结束');
  assert.equal(readFileSync(blackbox, 'utf8'), '1', '全量入口不能整套重跑黑盒');
  assert.equal(readFileSync(ordinary, 'utf8'), '2', '其他根测试的既有策略保持');
  assert.equal(result.status, 1, '黑盒首败应令全量失败');
  assert.match(result.stdout, /共 2 个测试文件，失败 1：blackbox.test.mjs/, '全量摘要只记录黑盒失败');
  assert.doesNotMatch(result.stderr, /blackbox\.test\.mjs 首跑失败.*重试/, '外层不得提示黑盒重试');
  const reports = readdirSync(probes).map(name => JSON.parse(readFileSync(join(probes, name), 'utf8')));
  const sha = text => createHash('sha256').update(text).digest('hex');
  for (const { file, name, source, instrumented, shape } of sources) {
    assert.equal(sha(readFileSync(file, 'utf8')), sha(source), '执行期间原源码SHA-256必须一致');
    assert.equal(sha(readFileSync(join(directory, name), 'utf8')), sha(instrumented), '运行的完整插桩源码不得被更改');
    const recorded = reports.map(report => report[file]).filter(Boolean);
    assert.ok(recorded.length > 0, `${name}必须有真实执行探针`);
    for (const report of recorded) assert.deepEqual(report.branchMap, shape.branchMap, '探针映射必须绑定本次完整源码');
    if (name === 'blackbox.test.mjs') {
      const line = source.split('\n').findIndex(text => text.includes('.map(file => ({ file, result: runFileOnce(file) }))')) + 1;
      const functions = Object.entries(shape.fnMap).filter(([, fn]) => fn.name === 'runFileOnce' || fn.loc.start.line === line);
      assert.equal(functions.length, 2, '须核验本次变更的单次执行函数与文件映射回调');
      for (const [id, fn] of functions) {
        assert.ok(recorded.reduce((n, report) => n + report.f[id], 0) > 0, '变更函数必须被真实执行');
        const owned = Object.entries(shape.branchMap).filter(([, branch]) => branch.loc.start.line >= fn.loc.start.line && branch.loc.end.line <= fn.loc.end.line);
        for (const [branchId, branch] of owned) for (let i = 0; i < branch.locations.length; i++) assert.ok(recorded.reduce((n, report) => n + report.b[branchId][i], 0) > 0, '变更函数自身分支必须全部执行');
      }
    } else {
      const line = source.split('\n').findIndex(text => text.includes("const r = f === 'blackbox.test.mjs'")) + 1;
      const branch = Object.entries(shape.branchMap).find(([, value]) => value.type === 'cond-expr' && value.loc.start.line === line);
      assert.ok(branch, '黑盒单次执行与普通文件策略必须有真实分支映射');
      assert.equal(branch[1].locations.length, 2, '本次新增策略应有两个分支');
      for (let i = 0; i < 2; i++) assert.ok(recorded.reduce((n, report) => n + report.b[branch[0]][i], 0) > 0, '全量入口新增策略分支覆盖必须为2/2');
    }
  }
  console.log('Blackbox once self-verification: changedFunctions=2/2 policyBranches=2/2 sourceSHA256=verified');

});
