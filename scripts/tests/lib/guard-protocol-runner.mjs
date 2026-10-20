// 守卫协议烟测的虚拟子进程运行器：在 litenvi-node 沙箱内以 /mock/node 拉起守卫薄壳
// 子进程（argv / stdin / 退出码映射由虚拟子进程通道提供），收集 stdout/stderr/退出码。
// 供 scripts/tests/cli-actions/guard-protocol 用例经 sideEntries 使用；置于 lib/ 不进用例扫描。
import { spawn } from 'node:child_process';

export function runGuardNode(argv, options = {}) {
  const child = spawn(process.execPath, argv, { cwd: options.cwd || process.cwd(), env: { ...process.env, ...options.env }, stdin: options.stdin });
  return new Promise((resolve) => {
    let stdout = '', stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}
