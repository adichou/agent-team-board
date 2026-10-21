// REQ-20261021-011 覆盖率自证基建：模块 load 钩子。仅对 ATB_SELFVERIFY_TARGET 指定的
// 绝对路径源码做 istanbul 插桩（探针计数写入 ATB_SELFVERIFY_COV_VAR 全局变量），并在
// 插桩产物末尾登记该源码的 SHA-256（执行侧一致性凭据，供自证用例与当前磁盘内容比对）。
// 其余模块一律走默认加载，不做任何改写；本文件不含业务断言。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';

export async function load(url, context, next) {
  const target = process.env.ATB_SELFVERIFY_TARGET;
  if (!target || url !== pathToFileURL(target).href) return next(url, context);
  const source = readFileSync(target, 'utf8');
  const coverageVariable = process.env.ATB_SELFVERIFY_COV_VAR || 'ATB_SELF_COVERAGE';
  const shaVariable = process.env.ATB_SELFVERIFY_SHA_VAR || 'ATB_SELF_COVERAGE_SHA';
  const sha256 = createHash('sha256').update(source).digest('hex');
  const tool = createInstrumenter({ esModules: true, coverageVariable });
  const code = `${tool.instrumentSync(source, target)}\n;(globalThis.${shaVariable} = globalThis.${shaVariable} || {})[${JSON.stringify(target)}] = ${JSON.stringify(sha256)};\n`;
  return { format: 'module', shortCircuit: true, source: code };
}
