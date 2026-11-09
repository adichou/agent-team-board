// 测试专用：准备原生 ESM 配置源码、运行异步命令并返回观测结果，不包装断言。
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_configs = new Map();

// 测试专用：真实配置工厂按内存项目根创建配置，模块原文由 Node 原生加载。
export function t_seedNativeConfig(repositoryRoot, projectRoot) {
  liteFs.mkdirSync(projectRoot, { recursive: true });
  const previous = f_configs.get(projectRoot);
  if (previous) liteFs.rmSync(previous.directory, { recursive: true, force: true });
  const directory = liteFs.mkdtempSync(path.join(repositoryRoot, 'scripts/tests/lint/.native-eslint-'));
  const file = path.join(directory, 'eslint.config.mjs');
  const original = path.join(repositoryRoot, 'eslint.config.mjs');
  liteFs.writeFileSync(file, `import { createConfig } from ${JSON.stringify(pathToFileURL(original).href)};\nexport default createConfig(${JSON.stringify(projectRoot)});\n`);
  f_configs.set(projectRoot, { directory, file });
  // 配置文件同时可以作为受检输入；该副本不参与模块加载。
  return new Map([['eslint.config.mjs', liteFs.readFileSync(original, 'utf8')]]);
}

// 测试专用：经公开异步子进程入口执行，不生成或改写任何诊断。
export async function t_runEslint(argv, options) {
  const config = f_configs.get(options.cwd);
  const args = config ? [...argv, '--config', config.file] : [...argv];
  const child = liteChildProcess.spawn('eslint', args, options);
  let stdout = '', stderr = '', error;
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.on('error', value => { error = value; });
  const closed = await liteChildProcess.waitForClose(child);
  return { status: closed.code, signal: closed.signal, stdout, stderr, error };
}

// 测试专用：仅清理本模块创建的真实源码夹具目录。
export function t_cleanupNativeConfigs() {
  for (const [root, { directory }] of f_configs) {
    liteFs.rmSync(directory, { recursive: true, force: true });
    f_configs.delete(root);
  }
}
