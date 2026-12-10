// 经 litenvi 的 npm 命令生成只读包快照；不执行宿主 npm。
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export function i_packAtbSnapshot() {
  const output = '/mock/atb-npm-output';
  liteFs.mkdirSync(output, { recursive: true });
  const result = liteChildProcess.spawnSync('npm', ['pack', '--json', '--pack-destination', output], { cwd: f_ROOT, encoding: 'utf8' });
  if (result.status !== 0) return { result };
  const [report] = JSON.parse(result.stdout);
  const { files } = JSON.parse(liteFs.readFileSync(`${output}/${report.filename}`, 'utf8'));
  return { result, report, files, read: name => Buffer.from(files[name], 'base64').toString('utf8') };
}
