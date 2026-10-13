// REQ-20261007-001：受控执行器预加载完整源码探针；不改业务方法与模拟边界。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fileURLToPath } = require('node:url');
const { registerHooks } = require('node:module');
const { createInstrumenter } = require('istanbul-lib-instrument');

if (typeof registerHooks !== 'function') throw new Error('覆盖率 ESM 探针需要支持 registerHooks 的 Node.js（当前适配 Node.js 24）');
const manifest = JSON.parse(fs.readFileSync(process.env.ATB_COVERAGE_MANIFEST, 'utf8'));
const sources = new Map(manifest.sources.map(file => [file, fs.readFileSync(file, 'utf8')]));
const aliases = new Map(manifest.sources.map(file => [fs.realpathSync(file), file]));
const probes = new Map();
let invalid = false;
globalThis.__coverage__ = {};
for (const [file, source] of sources) {
  const tool = createInstrumenter({ esModules: true });
  probes.set(file, tool.instrumentSync(source, file));
  globalThis.__coverage__[file] = tool.lastFileCoverage();
}
function transform(url, source) {
  if (!url.startsWith('file:')) return source;
  const resolved = fileURLToPath(url);
  const file = aliases.get(resolved) || resolved;
  if (!sources.has(file)) return source;
  if (String(source) !== sources.get(file)) {
    invalid = true;
    throw new Error(`覆盖率加载时源码已经变化：${file}`);
  }
  return probes.get(file);
}
registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (result.source == null) return result;
    return { ...result, source: transform(url, result.source) };
  }
});
// VM 的公开加载边界插入同样的工具探针，保持完整 SourceTextModule 语义。
if (vm.SourceTextModule) {
  const Original = vm.SourceTextModule;
  vm.SourceTextModule = class extends Original {
    constructor(source, options = {}) {
      if (options.context) options.context.__coverage__ = globalThis.__coverage__;
      super(transform(options.identifier || '', source), options);
    }
  };
}
process.on('exit', () => {
  if (invalid) {
    console.error('覆盖率探针检测到源码映射违规，拒绝归档');
    process.exitCode = 1;
    return;
  }
  for (const [file, source] of sources) {
    if (fs.readFileSync(file, 'utf8') !== source) {
      console.error(`覆盖率执行后源码已经变化：${file}`);
      process.exitCode = 1;
      return;
    }
  }
  fs.mkdirSync(manifest.output, { recursive: true });
  fs.writeFileSync(path.join(manifest.output, `${process.pid}.json`), JSON.stringify(globalThis.__coverage__));
});
