// 覆盖率探针预加载黑盒用例：真实 node 子进程经 NODE_OPTIONS --require 预加载生产
// scripts/testing-probes.cjs（与受控执行器完全相同的接入形态），断言真实进程退出码、
// stderr 留痕与探针报告落盘的原始形态。
// 覆盖面：COV-08P 完整 ESM/独立 VM/子进程三上下文探针采集（报告数量与计数形态直接断言，
// 不经合并分析消费——消费侧合同随纯 Core 口径退役）、COV-09P 源码测后变更与缺配置失败、
// COV-09P-AUDIT 捕获源码映射违规仍失败且不归档成功探针。
// 能力守卫（BUG-20261022-002）：探针硬依赖 Node 24 的 module.registerHooks，低版本按能力
// 缺失响亮跳过——stderr 留痕、计 skipped，不伪装成功；Node 24+ 下全量执行。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-probes-req-20261007-001.test.mjs、
// testing-probe-integrity-req-20261007-001.test.mjs。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import * as nodeModule from 'node:module';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const preload = path.join(PLUGIN_ROOT, 'scripts', 'testing-probes.cjs');

// 能力守卫：module.registerHooks 缺失时响亮跳过（非通过）
const probesSupported = typeof nodeModule.registerHooks === 'function';
const probeOptions = probesSupported ? {} : { skip: `探针合同需要 Node 24（module.registerHooks），当前 ${process.version}——按能力缺失跳过（非通过）` };
if (!probesSupported) console.error(`⚠ ${probeOptions.skip}`);

// 探针执行环境：清单注入 + 预加载生产探针与网络守卫（cwd 固定仓库根保证裸说明符解析）
function probeEnv(manifest) {
  return {
    encoding: 'utf8', timeout: 30_000, cwd: PLUGIN_ROOT,
    env: { ...process.env, ATB_COVERAGE_MANIFEST: manifest, NODE_OPTIONS: `--require=${preload} --require=litenvi-node/network-guard.cjs` },
  };
}

/** 场景：COV-08P 完整 ESM、独立 VM 与虚拟子进程运行相同生产模块，三上下文探针均真实采集，
 * 未加载模块保留零计数分母；报告按进程逐份落盘。 */
test('COV-08P 完整 ESM/VM/子进程探针采集', probeOptions, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bb-probes-'));
  const source = 'export function choose(value){if(value)return 1;return 0;}';
  const target = path.join(root, 'choose.mjs');
  const absent = path.join(root, 'absent.mjs');
  const manifest = path.join(root, 'sources.json');
  const output = path.join(root, 'counts');
  fs.writeFileSync(target, source);
  fs.writeFileSync(absent, 'export function absent(value){return value?1:0;}');
  fs.writeFileSync(manifest, JSON.stringify({ sources: [target, absent], output }));
  const program = `
    import fs from 'node:fs'; import vm from 'node:vm'; import {spawnSync} from 'node:child_process';
    const api=await import(${JSON.stringify(new URL('file://' + target).href)});api.choose(true);
    const context=vm.createContext({});
    const module=new vm.SourceTextModule(fs.readFileSync(${JSON.stringify(target)},'utf8'),{context,identifier:${JSON.stringify(new URL('file://' + target).href)}});
    await module.link(()=>{});await module.evaluate();module.namespace.choose(false);
    const child=spawnSync(process.execPath,['--input-type=module','--eval',${JSON.stringify(`import {choose} from ${JSON.stringify(new URL('file://' + target).href)};choose(true);choose(false);`)}],{encoding:'utf8'});
    if(child.status!==0)throw new Error(child.stderr);
  `;
  try {
    const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', program], probeEnv(manifest));
    // 预期 1：三上下文执行后进程成功退出
    assert.equal(result.status, 0, result.stderr);
    // 预期 2：报告按进程逐份落盘——父进程（ESM+VM 合并）与子进程各一份
    const reports = fs.readdirSync(output).filter(name => name.endsWith('.json')).map(name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8')));
    assert.equal(reports.length, 2, '父进程与子进程各一份报告');
    // 预期 3：每份报告覆盖清单全部文件（未加载的 absent 保留零计数分母）
    for (const report of reports) {
      assert.deepEqual(Object.keys(report).sort(), [absent, target].sort(), '报告键为清单源文件');
      assert.equal(report[absent].f['0'], 0, 'absent 函数零执行');
      assert.deepEqual(report[absent].b['0'], [0, 0], 'absent 分支零计数');
      assert.ok(report[target].f['0'] >= 1, 'target 函数真实执行计数');
    }
    // 预期 4：父进程报告合并 ESM 与 VM 两次执行（f ≥ 2），且两个分支去向都被命中
    const parent = reports.find((r) => r[target].f['0'] >= 2);
    assert.ok(parent, 'ESM 与 VM 执行合并入父进程报告');
    assert.ok(parent[target].b['0'].every((count) => count >= 1), '两分支去向均命中');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

/** 场景：COV-09P 源码测后变更与缺探针配置不能生成成功报告（退出码非零并留痕）。 */
test('COV-09P 源码测后变更与缺配置失败', probeOptions, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bb-probe-drift-'));
  const target = path.join(root, 'entry.mjs');
  const manifest = path.join(root, 'sources.json');
  fs.writeFileSync(target, 'export const value=1;');
  fs.writeFileSync(manifest, JSON.stringify({ sources: [target], output: path.join(root, 'counts') }));
  try {
    // 预期 1：缺 ATB_COVERAGE_MANIFEST 配置时预加载失败
    const missing = spawnSync(process.execPath, ['--require', preload, '--eval', ''], {
      encoding: 'utf8', cwd: PLUGIN_ROOT, env: { ...process.env, ATB_COVERAGE_MANIFEST: '' },
    });
    assert.notEqual(missing.status, 0, '缺配置失败');
    // 输入：模块加载后改写源码
    const result = spawnSync(process.execPath, ['--require', preload, '--input-type=module', '--eval',
      `import fs from 'node:fs';await import(${JSON.stringify(new URL('file://' + target).href)});fs.writeFileSync(${JSON.stringify(target)},'export const value=2;');`], probeEnv(manifest));
    // 预期 2：源码测后变更使进程失败并留痕，不归档成功报告
    assert.notEqual(result.status, 0, '测后变更失败');
    assert.match(result.stderr, /源码.*变化/, '变更留痕');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

/** 场景：COV-09P-AUDIT 执行代码捕获了源码映射违规异常（冒用冻结源码 identifier 的 VM），
 * 违规审计仍使进程失败，不生成可被误采信的覆盖证据。 */
test('COV-09P-AUDIT 捕获源码映射违规仍失败', probeOptions, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bb-probe-integrity-'));
  const target = path.join(root, 'target.mjs');
  const output = path.join(root, 'counts');
  const manifest = path.join(root, 'manifest.json');
  try {
    fs.writeFileSync(target, 'export const value=1;');
    fs.writeFileSync(manifest, JSON.stringify({ sources: [target], output }));
    const code = `import vm from 'node:vm';try{new vm.SourceTextModule('export const wrong=1;', {context:vm.createContext({}),identifier:${JSON.stringify('file://' + target)}});}catch(error){if(!error.message.includes('变化'))throw error;}`;
    const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', code], probeEnv(manifest));
    // 预期 1：捕获了违规也必须失败
    assert.notEqual(run.status, 0, '捕获违规仍失败');
    // 预期 2：违规留痕且成功探针不归档
    assert.match(run.stderr, /探针.*违规/, '违规留痕');
    assert.equal(fs.existsSync(output), false, '违规不归档成功探针');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
