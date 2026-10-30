import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parse } from '@babel/parser';
import { mergeInstrumentedCoverage } from '../lib/testing-coverage.mjs';
import { runCases } from './web-actions/utils.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
// install-links 实体拷贝缺 tests/ 与 git 基线（run-all 自证套件、revision 对照都依赖源仓）——
// 源仓存在则优先；缺失（独立安装场景）回退安装副本
const sourceLibrary = path.resolve(repo, '..', 'litenvi-node');
const library = fs.existsSync(path.join(sourceLibrary, 'tests', 'run-all.mjs'))
  ? fs.realpathSync(sourceLibrary)
  : fs.realpathSync(path.join(repo, 'node_modules/litenvi-node'));
// 固定改前基线，后续提交不能把本单范围缩成零。
const revisions = { project: 'fee5903994064e7a4492e02e139cb955107fbd02', library: '505792f626e500fe695af651b4898bd03ca59dee' };
const sources = Object.fromEntries([
  ...['process-environment.mjs', 'process-worker.mjs', 'native-modules.mjs', 'native-guard.mjs', 'memory-snapshot.mjs', 'environment.mjs'].map(name => path.join(library, name)),
  ...['web-actions/utils.mjs', 'blackbox/utils.mjs', 'blackbox/setting/setting_util.mjs'].map(name => path.join(repo, 'scripts/tests', name)),
].map(file => [file, fs.readFileSync(file, 'utf8')]));
const sha = source => createHash('sha256').update(source).digest('hex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-native-selfverify-'));
const output = path.join(tmp, 'probes');
fs.mkdirSync(output);
const manifest = path.join(tmp, 'manifest.json');
fs.writeFileSync(manifest, JSON.stringify({ sources: Object.fromEntries(Object.entries(sources).map(([file, text]) => [file, sha(text)])), output }));

function functionNodes(source) {
  const nodes = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (/Function|Method/.test(node.type) && node.body) nodes.push(node);
    for (const [key, child] of Object.entries(node)) {
      if (['loc', 'start', 'end'].includes(key)) continue;
      if (Array.isArray(child)) child.forEach(visit);
      else if (child && typeof child === 'object') visit(child);
    }
  }
  visit(parse(source, { sourceType: 'module' }));
  return nodes;
}
const contains = (outer, inner) => {
  const before = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column);
  return before(outer.start, inner.start) && before(inner.end, outer.end);
};

/**
 * 场景：原生进程后端与项目装配入口的变更函数覆盖率自证。
 * 输入：完整库合同、项目 HTTP 配置读写、真实 Chromium 官网用例及装配默认参数矩阵。
 * 预期：
 *   - Node 22.12 的异步加载钩子采集父子进程 Istanbul 探针，SHA-256 与当前源码一致
 *   - 新文件全部函数、既有文件变更函数的自身分支均覆盖 100%；任一缺失即非零退出
 * 单号：REQ-20261022-001
 */
async function nativeProcessCoverageSelfVerification() {
  try {
    const env = { ...process.env, ATB_NATIVE_SELFVERIFY: manifest,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require=${path.join(repo, 'scripts/tests/lib/native-selfverify-capture.cjs')} --import=${new URL('./lib/native-selfverify-register.mjs', import.meta.url).href}` };
    delete env.NODE_TEST_CONTEXT;
    const commands = [
      [path.join(library, 'tests/run-all.mjs')],
      [path.join(repo, 'scripts/tests/native-process-req-20261022-001.test.mjs')],
      ['--experimental-vm-modules', path.join(repo, 'scripts/tests/lib/native-process-scenarios.mjs')],
      ['--test', path.join(repo, 'scripts/tests/blackbox/setting/homepage-repository.test.mjs')],
    ];
    for (const args of commands) {
      const result = spawnSync(process.execPath, args, { env, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
      assert.ifError(result.error, '自证子套件必须有界完成');
      assert.equal(result.status, 0, `自证子套件失败：${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
    }
    const reports = fs.readdirSync(output).map(name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8')));
    const merged = mergeInstrumentedCoverage(reports.map(report => report.coverage), sources);
    let total = 0, covered = 0;
    const missing = [], unexecuted = [];
    for (const [file, source] of Object.entries(sources)) {
      const expected = sha(source);
      assert.equal(sha(fs.readFileSync(file, 'utf8')), expected, `执行期间源码不得变化：${file}`);
      const recorded = reports.map(report => report.sha[file]).filter(Boolean);
      assert.ok(recorded.length > 0, `缺少执行时源码 SHA-256：${file}`);
      assert.ok(recorded.every(value => value === expected), `执行探针必须绑定同一源码：${file}`);
      const root = file.startsWith(library + path.sep) ? library : repo;
      const revision = root === library ? revisions.library : revisions.project;
      const baseline = spawnSync('git', ['show', `${revision}:${path.relative(root, file)}`], { cwd: root, encoding: 'utf8' });
      assert.ifError(baseline.error, '覆盖率基线必须可读取');
      const old = baseline.status === 0 ? baseline.stdout : '';
      const previous = functionNodes(old).map(node => old.slice(node.start, node.end));
      const current = functionNodes(source);
      // 分支归属最内层函数：外层装配函数变化不把未修改的 Git/VM 子函数冒充为本次改动。
      const owner = loc => current.filter(node => contains(node.loc, loc)).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
      const changed = node => node && !previous.includes(source.slice(node.start, node.end));
      const data = merged[file];
      for (const [id, fn] of Object.entries(data.fnMap)) {
        if (changed(owner(fn.loc)) && data.f[id] === 0) unexecuted.push(`${path.basename(file)}:${fn.loc.start.line}`);
      }
      for (const [id, branch] of Object.entries(data.branchMap)) {
        const node = owner(branch.loc);
        if (node ? !changed(node) : source === old) continue;
        data.b[id].forEach((count, index) => {
          total++;
          if (count > 0) covered++;
          else missing.push(`${path.basename(file)}:${branch.loc.start.line}#${index}`);
        });
      }
    }
    assert.deepEqual(unexecuted, [], '所有新增/修改函数必须实际执行');
    assert.deepEqual(missing, [], `变更函数分支覆盖不足：${covered}/${total}`);
    console.log(`Native self-verification: branches=${covered}/${total} sourceSHA256=verified`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

await runCases([nativeProcessCoverageSelfVerification]);
