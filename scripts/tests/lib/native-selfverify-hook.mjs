// 仅为试点套件插桩指定文件；公开异步 load 钩子兼容 Node 22.12，不依赖 registerHooks。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';
const manifest = JSON.parse(readFileSync(process.env.ATB_NATIVE_SELFVERIFY, 'utf8'));
const targets = new Map(Object.entries(manifest.sources).map(([file, sha]) => [pathToFileURL(file).href, { file, sha }]));
export async function load(url, context, next) {
  const target = targets.get(url);
  if (!target) return next(url, context);
  const source = readFileSync(target.file, 'utf8');
  if (createHash('sha256').update(source).digest('hex') !== target.sha) throw new Error(`自证源码变化：${target.file}`);
  const tool = createInstrumenter({ esModules: true });
  const code = tool.instrumentSync(source, target.file);
  return { format: 'module', shortCircuit: true,
    source: `${code}\n;(globalThis.ATB_NATIVE_SOURCE_SHA ||= {})[${JSON.stringify(target.file)}] = ${JSON.stringify(target.sha)};` };
}
