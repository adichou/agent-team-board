// 测试环境通过标准目录安装获得声明的 atb 命令。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';

const f_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const f_PREFIX = '/mock/atb-test-install';

// 内部：让本次内存卷获得 atb，并为调用方保留现有环境变量。
export function i_installedAtbEnv(env = {}, source = f_ROOT) {
  const bin = path.join(f_PREFIX, 'bin');
  // 使用内置 npm，避免命令执行用例注入的 npm 替身影响环境装配。
  if (!fs.existsSync(path.join(bin, 'atb'))) {
    const result = childProcess.spawnSync('/usr/local/bin/npm', ['install', '-g', source, '--prefix', f_PREFIX], { cwd: source, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr || result.error?.message || '测试环境安装 atb 失败');
  }
  return { ...env, PATH: env.PATH ? bin + path.delimiter + env.PATH : bin };
}
