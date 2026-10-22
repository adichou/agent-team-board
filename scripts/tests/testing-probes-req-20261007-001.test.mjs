import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeChangedCoverage, mergeInstrumentedCoverage } from '../lib/testing-coverage.mjs';
import * as nodeModule from 'node:module';

// BUG-20261022-002：探针合同硬依赖 Node 24 的 module.registerHooks（经 --require 预加载
// scripts/testing-probes.cjs）。低版本运行时按能力缺失响亮跳过——计入 skipped 并在 stderr
// 留痕，不伪装成功、不静默；Node 24 下行为零变化（全量执行）。
const probesSupported = typeof nodeModule.registerHooks === 'function';
const probeOptions = probesSupported ? {} : { skip: `探针合同需要 Node 24（module.registerHooks），当前 ${process.version}——按能力缺失跳过（非通过）` };
if (!probesSupported) console.error(`⚠ ${probeOptions.skip}`);

// 场景：完整 ESM、独立 VM 与虚拟子进程运行相同生产模块，未加载模块保留分母。
// 输入：官方 Istanbul 探针与受控 Node 子进程；网络通道保持封锁。
// 预期：全部真实执行结果合并，业务函数没有被替换，探针和源码绑定。
// 单号：REQ-20261007-001。
test('COV-08P 完整 ESM/VM/子进程探针采集', probeOptions, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-probes-'));
  const source = 'export function choose(value){if(value)return 1;return 0;}';
  const target = path.join(root, 'choose.mjs');
  const absent = path.join(root, 'absent.mjs');
  const preload = fileURLToPath(new URL('../testing-probes.cjs', import.meta.url));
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
    const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', program], {
      encoding: 'utf8', timeout: 30000, env: { ...process.env, ATB_COVERAGE_MANIFEST: manifest, NODE_OPTIONS: `--require=${preload} --require=litenvi-node/network-guard.cjs` }
    });
    assert.equal(result.status, 0, result.stderr);
    const reports = fs.readdirSync(output).filter(name => name.endsWith('.json')).map(name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8')));
    assert.equal(reports.length, 2);
    const sources = { [target]: source, [absent]: fs.readFileSync(absent, 'utf8') };
    const measured = analyzeChangedCoverage({ sources, baseline: {}, coverage: mergeInstrumentedCoverage(reports, sources) });
    assert.equal(measured.all.total, 4);
    assert.equal(measured.all.covered, 2);
    assert.equal(measured.all.functions.find(fn => fn.file === absent).executed, false);
    assert.equal(measured.all.functions.find(fn => fn.file === target).executed, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('COV-09P 源码测后变更、缺配置与原生网络违规不能生成成功报告', probeOptions, () => {
  const preload = fileURLToPath(new URL('../testing-probes.cjs', import.meta.url));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-probe-drift-'));
  const target = path.join(root, 'entry.mjs');
  const manifest = path.join(root, 'sources.json');
  fs.writeFileSync(target, 'export const value=1;');
  fs.writeFileSync(manifest, JSON.stringify({ sources: [target], output: path.join(root, 'counts') }));
  try {
    const missing = spawnSync(process.execPath, ['--require', preload, '--eval', ''], { encoding: 'utf8', env: { ...process.env, ATB_COVERAGE_MANIFEST: '' } });
    assert.notEqual(missing.status, 0);
    const result = spawnSync(process.execPath, ['--require', preload, '--input-type=module', '--eval', `import fs from 'node:fs';await import(${JSON.stringify(new URL('file://' + target).href)});fs.writeFileSync(${JSON.stringify(target)},'export const value=2;');`], { encoding: 'utf8', env: { ...process.env, ATB_COVERAGE_MANIFEST: manifest } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /源码.*变化/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
